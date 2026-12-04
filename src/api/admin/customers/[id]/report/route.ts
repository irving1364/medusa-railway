import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { lineAmount, type QuoteLine } from "../../../../../modules/quote/service"
import { quoteService, serialize as serializeQuote, type Loose } from "../../../quotes/helpers"
import { serializeOrder, workshopService } from "../../../workshop/helpers"
import { deliveryService, serialize as serializeNote } from "../../../delivery-notes/helpers"

const DAY = 86400000
/** Panama calendar day / month of a timestamp (UTC−5). */
const pa = (d: string | Date) => new Date(new Date(d).getTime() - 5 * 3600000).toISOString()
const dayOf = (d: string | Date | null | undefined) => (d ? pa(d).slice(0, 10) : null)
const monthOf = (d: string | Date) => pa(d).slice(0, 7)
const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
/** Timestamps come back as Date objects: compare and send them as ISO strings. */
const iso = (d: unknown) => (d ? new Date(d as string).toISOString() : "")
const newestFirst = (key: string) => (a: Loose, b: Loose) => iso(b[key]).localeCompare(iso(a[key]))
const CLOSED_STAGES = ["delivered", "closed", "cancelled"]

/**
 * GET /admin/customers/:id/report — everything the customer has done: quotes (linked to the customer or sent
 * to the same e-mail), workshop orders (theirs or born from their quotes) and web quote requests, with totals,
 * a 12-month series, the products they buy and a single activity timeline.
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const customers = req.scope.resolve(Modules.CUSTOMER)
  const customer = await customers.retrieveCustomer(req.params.id)
  const email = (customer.email || "").trim().toLowerCase()

  // Quotes: linked by id, or (older ones) by the same e-mail
  const qs = quoteService(req)
  const byId = await qs.listQuotes({ customer_id: customer.id } as Loose, { order: { issue_date: "DESC" } } as Loose)
  const byEmail = email ? await qs.listQuotes({ customer_email: { $ilike: email } } as Loose, { order: { issue_date: "DESC" } } as Loose) : []
  const quoteMap = new Map<string, Loose>()
  for (const q of [...byId, ...byEmail]) quoteMap.set(q.id, serializeQuote(q))
  const quotes = [...quoteMap.values()].sort(newestFirst("issue_date"))

  // Workshop orders: the customer's, plus those created from their quotes
  const ws = workshopService(req)
  const quoteIds = quotes.map((q) => q.id)
  const ordersA = await ws.listWorkOrders({ customer_id: customer.id } as Loose)
  const ordersB = quoteIds.length ? await ws.listWorkOrders({ quote_id: quoteIds } as Loose) : []
  const orderMap = new Map<string, Loose>()
  for (const o of [...ordersA, ...ordersB]) orderMap.set(o.id, serializeOrder(o))
  const workOrders = [...orderMap.values()].sort(newestFirst("created_at"))

  // Delivery notes: the customer's, or made from their workshop orders
  const ds = deliveryService(req)
  const workIds = workOrders.map((o) => o.id)
  const notesA = await ds.listDeliveryNotes({ customer_id: customer.id } as Loose)
  const notesB = workIds.length ? await ds.listDeliveryNotes({ work_order_id: workIds } as Loose) : []
  const noteMap = new Map<string, Loose>()
  for (const n of [...notesA, ...notesB]) noteMap.set(n.id, serializeNote(n))
  const deliveryNotes = [...noteMap.values()].sort(newestFirst("created_at"))
  const liveNotes = deliveryNotes.filter((n) => n.status !== "cancelled")

  // Web quote requests (Medusa orders) by customer or e-mail
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const orderFields = ["id", "display_id", "status", "created_at", "email", "items.id", "items.title", "items.product_title", "items.variant_title", "items.quantity", "items.metadata", "metadata"]
  const webMap = new Map<string, Loose>()
  for (const filters of [{ customer_id: customer.id }, ...(email ? [{ email }] : [])]) {
    try {
      const { data } = await query.graph({ entity: "order", fields: orderFields, filters: filters as Loose })
      for (const o of data as Loose[]) webMap.set(o.id, o)
    } catch { /* orders are optional for the report */ }
  }
  const webOrders = [...webMap.values()].sort(newestFirst("created_at")).map((o) => ({
    id: o.id, display_id: o.display_id, status: o.status, created_at: o.created_at,
    message: (o.metadata as Loose | null)?.inquiry_message || null,
    items: (o.items || []).map((i: Loose) => ({ title: i.product_title || i.title, variant: i.variant_title && !/^(est[aá]ndar|default)/i.test(i.variant_title) ? i.variant_title : null, quantity: Number(i.quantity) || 0, finishes: (i.metadata as Loose | null)?.finish_label || null })),
  }))

  /* ─── Quotes summary ─── */
  const st = (q: Loose) => q.effective_status as string
  const issued = quotes.filter((q) => st(q) !== "draft")
  const approved = quotes.filter((q) => st(q) === "approved")
  const rejected = quotes.filter((q) => st(q) === "rejected")
  const pending = quotes.filter((q) => st(q) === "sent")
  const sum = (list: Loose[]) => round(list.reduce((t, q) => t + (Number(q.total) || 0), 0))
  const decided = approved.length + rejected.length

  /* ─── Workshop summary ─── */
  const today = dayOf(new Date())!
  const delivered = workOrders.filter((o) => o.delivered_at)
  const promised = (o: Loose) => o.original_due_date || o.due_date || null
  const withDue = delivered.filter((o) => promised(o))
  const onTime = withDue.filter((o) => (dayOf(o.delivered_at) as string) <= promised(o))
  const open = workOrders.filter((o) => !CLOSED_STAGES.includes(o.stage))
  const overdue = open.filter((o) => o.due_date && o.due_date < today)
  const workRows = workOrders.map((o) => {
    const due = promised(o)
    const deliveredDay = dayOf(o.delivered_at)
    const lateDays = deliveredDay && due ? Math.round((new Date(deliveredDay).getTime() - new Date(due).getTime()) / DAY) : null
    return {
      id: o.id, number: o.number, title: o.title, type: o.type, stage: o.stage, company: o.company, quantity: o.quantity,
      quote_id: o.quote_id, quote_number: o.quote_number, due_date: o.due_date, original_due_date: o.original_due_date,
      delivered_at: o.delivered_at, created_at: o.created_at, blocked: o.blocked,
      punctuality: deliveredDay && due ? (lateDays! <= 0 ? "on_time" : "late") : (!CLOSED_STAGES.includes(o.stage) && o.due_date && o.due_date < today ? "overdue" : null),
      late_days: lateDays && lateDays > 0 ? lateDays : null,
    }
  })

  /* ─── 12-month series (quoted by issue month, approved by approval month) ─── */
  const months: string[] = []
  const now = new Date(pa(new Date()))
  for (let i = 11; i >= 0; i--) { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)); months.push(d.toISOString().slice(0, 7)) }
  const series = months.map((m) => ({
    month: m,
    quoted: round(issued.filter((q) => monthOf(q.issue_date) === m).reduce((t, q) => t + q.total, 0)),
    approved: round(approved.filter((q) => monthOf(q.approved_at || q.issue_date) === m).reduce((t, q) => t + q.total, 0)),
    quotes: issued.filter((q) => monthOf(q.issue_date) === m).length,
  }))

  /* ─── Products the customer asks for / buys ─── */
  const products = new Map<string, Loose>()
  for (const q of issued) {
    for (const l of (q.lines || []) as QuoteLine[]) {
      const name = String(l.title || "").trim()
      if (!name) continue
      const key = name.toLowerCase()
      const p = products.get(key) || { name, ref: l.ref || null, quotes: new Set<string>(), quoted_qty: 0, approved_qty: 0, approved_amount: 0, last_price: null as number | null, last_date: "" }
      p.quotes.add(q.id)
      p.quoted_qty += Number(l.quantity) || 0
      if (st(q) === "approved") { p.approved_qty += Number(l.quantity) || 0; p.approved_amount += lineAmount(l) }
      if (iso(q.issue_date) > p.last_date) { p.last_date = iso(q.issue_date); p.last_price = Number(l.unit_price) || 0 }
      products.set(key, p)
    }
  }
  const productRows = [...products.values()].map((p) => ({ name: p.name, ref: p.ref, times: p.quotes.size, quoted_qty: p.quoted_qty, approved_qty: p.approved_qty, approved_amount: round(p.approved_amount), last_price: p.last_price }))
    .sort((a, b) => b.approved_amount - a.approved_amount || b.times - a.times || a.name.localeCompare(b.name))

  /* ─── Activity timeline ─── */
  const events: Loose[] = []
  for (const q of quotes) {
    const ref = { kind: "quote", id: q.id, number: q.number, amount: q.total }
    events.push({ ...ref, at: q.issue_date || q.created_at, type: "quote_created", text: `Cotización ${q.number} emitida` })
    if (q.sent_at) events.push({ ...ref, at: q.sent_at, type: "quote_sent", text: `Cotización ${q.number} enviada` })
    if (q.viewed_at) events.push({ ...ref, at: q.viewed_at, type: "quote_viewed", text: `El cliente abrió la cotización ${q.number}${q.view_count > 1 ? ` (${q.view_count} veces)` : ""}` })
    if (q.changes_requested_at) events.push({ ...ref, at: q.changes_requested_at, type: "quote_changes", text: `Pidió cambios en la cotización ${q.number}` })
    if (q.approved_at) events.push({ ...ref, at: q.approved_at, type: "quote_approved", text: `Aprobó la cotización ${q.number}` })
    if (q.rejected_at) events.push({ ...ref, at: q.rejected_at, type: "quote_rejected", text: `Rechazó la cotización ${q.number}` })
  }
  for (const o of workOrders) {
    const ref = { kind: "work_order", id: o.id, number: o.number }
    events.push({ ...ref, at: o.created_at, type: "work_created", text: `Orden de taller ${o.number} · ${o.title}` })
    if (o.released_at) events.push({ ...ref, at: o.released_at, type: "work_released", text: `${o.number} liberada por calidad` })
    if (o.delivered_at) events.push({ ...ref, at: o.delivered_at, type: "work_delivered", text: `${o.number} entregada${o.delivery_note ? ` · ${o.delivery_note}` : ""}` })
  }
  for (const n of deliveryNotes) {
    const ref = { kind: "delivery_note", id: n.id, number: n.number }
    events.push({ ...ref, at: n.created_at, type: "note_created", text: `Nota de entrega ${n.number} preparada · ${n.units} unidad${n.units === 1 ? "" : "es"}${n.work_order_number ? ` (${n.work_order_number})` : ""}` })
    if (n.received_at && n.status === "delivered") events.push({ ...ref, at: n.received_at, type: "note_received", text: `Nota de entrega ${n.number} recibida por ${n.received_by}${n.scope === "partial" ? " · entrega parcial" : ""}` })
  }
  for (const o of webOrders) events.push({ kind: "web_order", id: o.id, number: `#${o.display_id}`, at: o.created_at, type: "web_request", text: `Solicitud desde la web #${o.display_id} · ${o.items.length} producto${o.items.length === 1 ? "" : "s"}` })
  for (const e of events) e.at = iso(e.at)
  events.sort((a, b) => b.at.localeCompare(a.at))

  const dates = events.map((e) => e.at as string).filter(Boolean).sort()
  res.json({
    customer: { id: customer.id, created_at: customer.created_at },
    summary: {
      quotes: quotes.length, drafts: quotes.length - issued.length, issued: issued.length,
      approved: approved.length, rejected: rejected.length, pending: pending.length, expired: quotes.filter((q) => st(q) === "expired").length,
      quoted_total: sum(issued), approved_total: sum(approved), pending_total: sum(pending),
      win_rate: decided ? Math.round((approved.length / decided) * 100) : null,
      avg_approved: approved.length ? round(sum(approved) / approved.length) : null,
      work_orders: workOrders.length, work_open: open.length, work_overdue: overdue.length,
      delivered: delivered.length, on_time: onTime.length, on_time_pct: withDue.length ? Math.round((onTime.length / withDue.length) * 100) : null,
      web_orders: webOrders.length,
      delivery_notes: liveNotes.length, notes_received: liveNotes.filter((n) => n.status === "delivered").length, notes_pending: liveNotes.filter((n) => n.status === "draft").length,
      units_delivered: Math.round(liveNotes.filter((n) => n.status === "delivered").reduce((t, n) => t + n.units, 0) * 1000) / 1000,
      first_activity: dates[0] || customer.created_at, last_activity: dates[dates.length - 1] || null,
    },
    series,
    quotes: quotes.map((q) => ({ id: q.id, number: q.number, store: q.store, status: q.effective_status, issue_date: q.issue_date, valid_until: q.valid_until, approved_at: q.approved_at, total: q.total, lines: (q.lines || []).length, title: ((q.lines || []) as QuoteLine[]).map((l) => l.title).filter(Boolean).slice(0, 2).join(" · "), work_orders: workOrders.filter((o) => o.quote_id === q.id).length, view_count: q.view_count })),
    work_orders: workRows,
    web_orders: webOrders,
    delivery_notes: deliveryNotes.map((n) => ({ id: n.id, number: n.number, company: n.company, status: n.status, scope: n.scope, delivery_date: n.delivery_date, received_at: n.received_at, received_by: n.received_by, place: n.place, units: n.units, lines: n.lines.length, title: n.lines.map((l: Loose) => l.description).slice(0, 2).join(" · "), quote_id: n.quote_id, quote_number: n.quote_number, work_order_id: n.work_order_id, work_order_number: n.work_order_number, signed: !!n.signed_url })),
    products: productRows,
    activity: events.slice(0, 60),
  })
}
