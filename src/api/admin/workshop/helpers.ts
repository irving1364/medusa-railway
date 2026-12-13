import type { AuthenticatedMedusaRequest } from "@medusajs/framework/http"
import { COMPANY_MODULE } from "../../../modules/company"
import { WORKSHOP_MODULE } from "../../../modules/workshop"
import type WorkshopModuleService from "../../../modules/workshop/service"
import { MedusaError } from "@medusajs/framework/utils"
import { actorEmail, purchaseService } from "../purchases/helpers"
import { quoteService } from "../quotes/helpers"

export type Loose = Record<string, any>
export { actorEmail }

export const workshopService = (req: { scope: any }) => req.scope.resolve(WORKSHOP_MODULE) as WorkshopModuleService

/** Every work order is born from an approved quote: returns it or explains why not. */
export async function approvedQuote(req: { scope: any }, id: unknown) {
  if (!id || typeof id !== "string") throw new MedusaError(MedusaError.Types.INVALID_DATA, "Toda orden de taller nace de una cotización aprobada. Seleccione la cotización.")
  const [quote] = await quoteService(req).listQuotes({ id }, { take: 1 })
  if (!quote) throw new MedusaError(MedusaError.Types.INVALID_DATA, "La cotización seleccionada no existe.")
  if (quote.status !== "approved") throw new MedusaError(MedusaError.Types.INVALID_DATA, `La cotización ${quote.number} no está aprobada. Solo una cotización aprobada puede pasar al taller.`)
  return quote as Loose
}

const num = (v: unknown, fallback = 0) => { const n = Number(v); return Number.isFinite(n) ? n : fallback }

export const serializeActivity = (a: Loose) => ({ ...a, hours: num(a.hours, 0), actual_hours: a.actual_hours === null || a.actual_hours === undefined ? null : num(a.actual_hours) })
export const serializeResource = (r: Loose): Loose => ({ ...r, weekly_capacity: num(r.weekly_capacity, 40), daily_capacity: num(r.daily_capacity, 9) })
export const serializeOrder = (o: Loose) => ({ ...o, quantity: num(o.quantity, 1), checklist: Array.isArray(o.checklist) ? o.checklist : [] })

/**
 * Material line with the stock of its catalogue item: what is still needed and what has to be bought.
 * A free-text line has no stock; what was received for it on this job's purchase orders (received) covers it
 * until it is consumed.
 */
export const serializeMaterial = (m: Loose, item?: Loose | null, received: number | null = null): Loose => {
  const required = num(m.required, 0), consumed = num(m.consumed, 0)
  const remaining = Math.max(0, Math.round((required - consumed) * 1000) / 1000)
  const stock = item ? num(item.stock, 0) : null
  const freeOnHand = Math.max(0, (received || 0) - consumed)
  const shortfall = remaining === 0 ? 0 : stock === null ? Math.max(0, Math.round((remaining - freeOnHand) * 1000) / 1000) : Math.max(0, Math.round((remaining - Math.max(0, stock)) * 1000) / 1000)
  return { ...m, required, consumed, remaining, stock, received: m.item_id ? null : received || 0, min_stock: item?.min_stock === null || item?.min_stock === undefined ? null : num(item.min_stock), last_price: item?.last_price === null || item?.last_price === undefined ? null : num(item.last_price), item_ref: item?.ref || null, shortfall }
}

const freeKey = (name: unknown) => String(name || "").trim().toLowerCase()

/** Quantities received for free-text lines on the purchase orders linked to each work order (by line name). */
async function freeReceived(req: { scope: any }, orderIds: string[]): Promise<Map<string, Map<string, number>>> {
  const out = new Map<string, Map<string, number>>()
  const orders = await workshopService(req).listWorkOrders({ id: orderIds }, { select: ["id", "metadata"] })
  const poToOrder = new Map<string, string>()
  for (const o of orders) for (const p of ((((o.metadata || {}) as Loose).purchase_orders || []) as Loose[])) if (p?.id) poToOrder.set(p.id, o.id)
  if (!poToOrder.size) return out
  const pos = await purchaseService(req).listPurchaseOrders({ id: [...poToOrder.keys()] }, { select: ["id", "lines"] })
  for (const po of pos as Loose[]) {
    const orderId = poToOrder.get(po.id) as string
    const byName = out.get(orderId) || new Map<string, number>()
    for (const l of (po.lines || []) as Loose[]) {
      if (l.item_id || !(num(l.received_qty) > 0)) continue
      byName.set(freeKey(l.title), Math.round(((byName.get(freeKey(l.title)) || 0) + num(l.received_qty)) * 1000) / 1000)
    }
    out.set(orderId, byName)
  }
  return out
}

/** Material lines of one or more orders with their catalogue items (one query each). */
export async function loadMaterials(req: { scope: any }, orderIds: string[]) {
  if (!orderIds.length) return []
  const lines = await workshopService(req).listWorkMaterials({ order_id: orderIds }, { order: { sort_order: "ASC", created_at: "ASC" } })
  const itemIds = [...new Set(lines.map((l) => l.item_id).filter(Boolean))] as string[]
  const items = itemIds.length ? await purchaseService(req).listPurchaseItems({ id: itemIds }, { withDeleted: true } as Loose) : []
  const byId = new Map(items.map((i) => [i.id, i as Loose]))
  const free = lines.some((l) => !l.item_id) ? await freeReceived(req, [...new Set(lines.filter((l) => !l.item_id).map((l) => l.order_id))]) : new Map()
  // what was received is handed out to the free lines of the same name in order, so two lines never count it twice
  const left = new Map<string, number>()
  return lines.map((l) => {
    if (l.item_id) return serializeMaterial(l, byId.get(l.item_id))
    const k = `${l.order_id}|${freeKey(l.name)}`
    const pool = left.has(k) ? (left.get(k) as number) : free.get(l.order_id)?.get(freeKey(l.name)) || 0
    const mine = Math.min(pool, Math.max(num(l.required), num(l.consumed)))
    left.set(k, Math.max(0, pool - mine))
    return serializeMaterial(l, null, mine)
  })
}

/**
 * What is already ordered for this job: quantities still to be received on its open purchase orders
 * (draft, sent, confirmed, partial), matched by catalogue item or, for free lines, by name. A material line then
 * has to_buy = shortfall − on_order, so «Comprar lo que falta» does not order the same thing twice.
 */
export const withOnOrder = (lines: Loose[], orders: Loose[]): Loose[] => {
  const pending = new Map<string, { qty: number; numbers: Set<string> }>()
  const keyOf = (itemId: unknown, name: unknown) => (itemId ? `i:${itemId}` : `n:${String(name || "").trim().toLowerCase()}`)
  for (const po of orders) {
    if (po.status === "received" || po.status === "cancelled") continue
    for (const l of (po.lines || []) as Loose[]) {
      const left = Math.max(0, num(l.quantity) - num(l.received_qty))
      if (!left) continue
      const k = keyOf(l.item_id, l.title)
      const e = pending.get(k) || { qty: 0, numbers: new Set<string>() }
      e.qty += left; e.numbers.add(po.number); pending.set(k, e)
    }
  }
  return lines.map((m) => {
    const e = pending.get(keyOf(m.item_id, m.name))
    const use = e ? Math.min(e.qty, m.shortfall) : 0
    if (e) e.qty = Math.round((e.qty - use) * 1000) / 1000
    const on_order = Math.round(use * 1000) / 1000
    return { ...m, on_order, on_order_numbers: e && on_order > 0 ? [...e.numbers] : [], to_buy: Math.max(0, Math.round((m.shortfall - on_order) * 1000) / 1000) }
  })
}

/** Order with its activities (in sequence), materials, purchase orders and history (newest first). */
export async function loadOrder(req: { scope: any }, id: string) {
  const service = workshopService(req)
  const order = await service.retrieveWorkOrder(id)
  const [activities, events, material_lines, photos] = await Promise.all([
    service.listWorkActivities({ order_id: id }, { order: { sort_order: "ASC", created_at: "ASC" } }),
    service.listWorkEvents({ order_id: id }, { order: { created_at: "DESC" }, take: 100 }),
    loadMaterials(req, [id]),
    service.listWorkImages({ order_id: id }, { order: { created_at: "ASC" } }),
  ])
  // Purchase orders made for this job, with their current status.
  const linked = (((order.metadata || {}) as Loose).purchase_orders || []) as Loose[]
  let purchase_orders: Loose[] = []
  let found: Loose[] = []
  if (linked.length) {
    found = await purchaseService(req).listPurchaseOrders({ id: linked.map((p) => p.id) }, { select: ["id", "number", "status", "supplier_name", "expected_date", "total", "lines"] }) as Loose[]
    purchase_orders = found.map(({ lines: _lines, ...p }) => ({ ...p, total: num(p.total) }))
  }
  return { ...serializeOrder(order), activities: activities.map(serializeActivity), material_lines: withOnOrder(material_lines, found), purchase_orders, photos, events }
}

const MAT_LABEL: Loose = { pending: "Pendientes", partial: "Parciales", complete: "Completos" }

/**
 * With material lines, the materials state of the order follows them: complete when every line is consumed
 * or covered by stock, partial when some are, pending otherwise. The note lists what is missing.
 */
export async function syncMaterials(req: AuthenticatedMedusaRequest, orderId: string) {
  const service = workshopService(req)
  const lines = await loadMaterials(req, [orderId])
  if (!lines.length) return
  const covered = lines.filter((l) => l.shortfall === 0)
  const state = covered.length === lines.length ? "complete" : covered.length > 0 || lines.some((l) => l.consumed > 0) ? "partial" : "pending"
  const missing = lines.filter((l) => l.shortfall > 0).map((l) => `${l.name} (${l.shortfall} ${String(l.unit).toLowerCase()})`).join(", ").slice(0, 1900) || null
  const order = await service.retrieveWorkOrder(orderId)
  if (order.materials === state && (order.materials_note || null) === missing) return
  await service.updateWorkOrders({ id: orderId, materials: state, materials_note: missing } as Loose)
  if (order.materials !== state) await logEvent(req, orderId, "updated", `Materiales: ${MAT_LABEL[state]} (automático)`)
}

export async function logEvent(req: AuthenticatedMedusaRequest, order_id: string, action: string, note: string | null = null, data: Loose | null = null) {
  await workshopService(req).createWorkEvents({ order_id, action, note, data, actor_email: await actorEmail(req) } as Loose)
}

/** "" → null for optional text fields coming from the forms. */
export const clean = (body: Loose, keys: string[]) => {
  const row: Loose = {}
  for (const k of keys) if (k in body) row[k] = typeof body[k] === "string" && body[k].trim() === "" ? null : body[k]
  return row
}

export const ORDER_FIELDS = ["company", "type", "title", "description", "client_name", "customer_id", "quote_id", "quote_number", "quantity", "due_date", "finish_date", "priority", "materials", "materials_note", "owner_id", "next_action", "notes", "delivery_note", "metadata"]
export const ACTIVITY_FIELDS = ["name", "date", "resource_id", "hours", "actual_hours", "status", "sort_order", "notes"]
export const RESOURCE_FIELDS = ["name", "role", "weekly_capacity", "daily_capacity", "active", "sort_order"]

/** Stock of these materials changed in Compras (receipt, count): refresh the materials state of the open orders that use them. */
/** After goods for free-text lines arrive, the work order they were bought for refreshes its materials state. */
export async function resyncForOrder(req: AuthenticatedMedusaRequest, orderId: string) {
  try {
    const open = await workshopService(req).listWorkOrders({ id: [orderId], stage: ["preparation", "scheduled", "in_progress", "inspection"] } as Loose, { select: ["id"] })
    if (open.length) await syncMaterials(req, orderId)
  } catch { /* the work order was deleted meanwhile */ }
}

export async function resyncForItems(req: AuthenticatedMedusaRequest, itemIds: string[]) {
  if (!itemIds.length) return
  try {
    const service = workshopService(req)
    const lines = await service.listWorkMaterials({ item_id: itemIds }, { select: ["order_id"] })
    const orderIds = [...new Set(lines.map((l) => l.order_id))]
    if (!orderIds.length) return
    const open = await service.listWorkOrders({ id: orderIds, stage: ["preparation", "scheduled", "in_progress", "inspection"] } as Loose, { select: ["id"] })
    for (const o of open) await syncMaterials(req, o.id)
  } catch { /* the workshop view refreshes on the next change anyway */ }
}

/** Planner data for a date range: planned activities, still-to-plan activities of open orders, the orders involved, the people. */
export async function loadSchedule(req: { scope: any }, from: string, to: string, company: string | null) {
  const service = workshopService(req)
  const OPEN = ["preparation", "scheduled", "in_progress", "inspection"]
  const [planned, resources, openOrders] = await Promise.all([
    service.listWorkActivities({ date: { $gte: from, $lte: to } } as Loose, { order: { date: "ASC", sort_order: "ASC" } }),
    service.listWorkshopResources({}, { order: { sort_order: "ASC", name: "ASC" }, withDeleted: true } as Loose),
    service.listWorkOrders({ stage: OPEN, ...(company ? { company } : {}) } as Loose, { order: { due_date: "ASC" } }),
  ])
  const openIds = openOrders.map((o) => o.id)
  const unscheduled = openIds.length ? await service.listWorkActivities({ order_id: openIds, date: null, status: ["pending", "in_progress"] } as Loose, { order: { sort_order: "ASC" } }) : []
  // Orders referenced by the planned activities may be closed already (history of the week).
  const known = new Set(openIds)
  const missing = [...new Set(planned.map((a) => a.order_id).filter((id) => !known.has(id)))]
  const others = missing.length ? await service.listWorkOrders({ id: missing, ...(company ? { company } : {}) } as Loose) : []
  const orders = [...openOrders, ...others]
  const visible = new Set(orders.map((o) => o.id))
  return {
    from, to,
    resources: resources.map(serializeResource),
    orders: orders.map(serializeOrder),
    activities: planned.filter((a) => visible.has(a.order_id)).map(serializeActivity),
    unscheduled: unscheduled.map(serializeActivity),
  }
}

/** Letterhead of a company (Empresas): name, logo, colour. */
export async function identityOf(req: { scope: any }, code: string): Promise<Loose> {
  try {
    const companies = req.scope.resolve(COMPANY_MODULE) as { byCode: (c: string) => Promise<Loose | null> }
    return (await companies.byCode(code)) || { name: code.toUpperCase(), brand_line: code.toUpperCase() }
  } catch {
    return { name: code.toUpperCase(), brand_line: code.toUpperCase() }
  }
}
