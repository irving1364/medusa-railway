import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules } from "@medusajs/framework/utils"
import { appliesTo, engService, fail, itemsById, requiredFor, round3 } from "../../../../../engineering/helpers"
import { quoteService } from "../../../../../quotes/helpers"
import { loadOrder, logEvent, syncMaterials, workshopService, type Loose } from "../../../../helpers"

/** Product and variant an order is about: its own metadata (orders converted from a quote) or its quote line. */
async function productOf(req: { scope: any }, order: Loose): Promise<{ product_id: string | null; variant_id: string | null }> {
  const meta = (order.metadata || {}) as Loose
  if (meta.product_id) return { product_id: String(meta.product_id), variant_id: meta.variant_id ? String(meta.variant_id) : null }
  if (order.quote_id && meta.quote_line_id) {
    try {
      const quote = await quoteService(req).retrieveQuote(order.quote_id)
      const line = ((quote.lines || []) as Loose[]).find((l) => l.id === meta.quote_line_id)
      if (line?.product_id) return { product_id: line.product_id, variant_id: line.variant_id || null }
    } catch { /* quote gone */ }
  }
  return { product_id: null, variant_id: null }
}

/**
 * GET /admin/workshop/orders/:id/materials/from-dossier — the dossier that matches the order's product (if any)
 * and earlier loads, so the drawer can warn before adding the same materials twice.
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const order = await workshopService(req).retrieveWorkOrder(req.params.id)
  const { product_id, variant_id } = await productOf(req, order)
  let suggestion: Loose | null = null
  if (product_id) {
    const [dossier] = await engService(req).listEngDossiers({ product_id }, { select: ["id", "product_title", "code", "rev"], take: 1 })
    if (dossier) suggestion = { dossier_id: dossier.id, product_title: dossier.product_title, code: dossier.code, rev: dossier.rev, variant_id }
  }
  const events = await workshopService(req).listWorkEvents({ order_id: order.id, action: "material" }, { order: { created_at: "DESC" }, take: 50 } as Loose)
  const previous = events.filter((e) => (e.data as Loose | null)?.dossier_id).map((e) => ({ at: e.created_at, note: e.note, actor_email: e.actor_email, dossier_id: (e.data as Loose).dossier_id }))
  res.json({ suggestion, previous, quantity: Number(order.quantity) || 1 })
}

/**
 * POST /admin/workshop/orders/:id/materials/from-dossier { dossier_id, variant_id, quantity, line_ids }
 * Adds the chosen BOM lines × units (+ scrap). A Compras item already in the order adds to its line; free lines
 * add to a free line with the same name. Quantities are computed here from the dossier, not taken from the client.
 */
export async function POST(req: AuthenticatedMedusaRequest<Loose>, res: MedusaResponse) {
  const ws = workshopService(req)
  const order = await ws.retrieveWorkOrder(req.params.id)
  if (["closed", "cancelled"].includes(order.stage)) throw fail(`La orden ${order.number} está ${order.stage === "closed" ? "cerrada" : "cancelada"}`)
  const { dossier_id, variant_id, quantity, line_ids } = req.validatedBody as { dossier_id: string; variant_id?: string | null; quantity: number; line_ids: string[] }
  const eng = engService(req)
  const dossier = await eng.retrieveEngDossier(dossier_id)
  const bom = (await eng.listEngBomLines({ dossier_id: dossier.id, id: line_ids } as Loose, { order: { sort_order: "ASC" } } as Loose))
    .filter((l) => appliesTo(l.variant_ids, variant_id))
  if (!bom.length) throw fail("Ninguno de los materiales marcados aplica a esa variante")
  const items = await itemsById(req, bom.map((l) => l.item_id))
  const existing = await ws.listWorkMaterials({ order_id: order.id })
  const ref = `${dossier.code || dossier.product_title} REV ${dossier.rev}`
  const source = `Expediente ${ref}`
  let added = 0
  let sort = existing.length
  for (const l of bom) {
    const required = requiredFor(l, quantity)
    if (!(required > 0)) continue
    const item = l.item_id ? items.get(l.item_id) : null
    const same = item
      ? existing.find((m) => m.item_id === item.id)
      : existing.find((m) => !m.item_id && String(m.name).trim().toLowerCase() === String(l.name).trim().toLowerCase())
    if (same) {
      const next = round3((Number(same.required) || 0) + required)
      await ws.updateWorkMaterials({ id: same.id, required: next } as Loose)
      same.required = next
    } else {
      const row = await ws.createWorkMaterials({
        order_id: order.id, item_id: item?.id || null, name: item ? item.name : l.name, unit: item ? item.unit || "Unidades" : l.unit || "Unidades",
        required, note: source, sort_order: sort++,
      } as Loose)
      existing.push(row)
    }
    added += 1
  }
  await syncMaterials(req, order.id)
  const variantName = variant_id ? await variantTitle(req, variant_id) : null
  await logEvent(req, order.id, "material", `Materiales del expediente ${ref}${variantName ? ` (${variantName})` : ""} × ${quantity}: ${added} línea${added === 1 ? "" : "s"}`, { dossier_id: dossier.id, variant_id: variant_id || null, quantity, lines: added, product_title: dossier.product_title })
  res.json({ order: await loadOrder(req, order.id), added })
}

async function variantTitle(req: { scope: any }, id: string): Promise<string | null> {
  try { return (await req.scope.resolve(Modules.PRODUCT).retrieveProductVariant(id))?.title || null } catch { return null }
}
