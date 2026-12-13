import type { AuthenticatedMedusaRequest } from "@medusajs/framework/http"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import { ENGINEERING_MODULE } from "../../../modules/engineering"
import type EngineeringModuleService from "../../../modules/engineering/service"
import type { EngFile } from "../../../modules/engineering/service"
import { actorEmail } from "../quotes/helpers"
import { purchaseService } from "../purchases/helpers"

export type Loose = Record<string, any>
export { actorEmail }

export const engService = (req: { scope: any }) => req.scope.resolve(ENGINEERING_MODULE) as EngineeringModuleService

export const fail = (message: string) => new MedusaError(MedusaError.Types.INVALID_DATA, message)
export const notAllowed = (message: string) => new MedusaError(MedusaError.Types.NOT_ALLOWED, message)

const arr = (v: unknown) => (Array.isArray(v) ? v : [])

export const serializeDossier = (d: Loose) => ({
  ...d,
  design: { tolerance: null, finish: null, notes: null, dims: {}, ...((d.design as Loose) || {}) },
  design_files: arr(d.design_files),
  custom: arr(d.custom),
  sections: arr(d.sections).map((s: Loose) => ({ ...s, fields: arr(s.fields) })),
  files: arr(d.files),
})
export const serializeModule = (m: Loose) => ({ ...m, fields: arr(m.fields), files: arr(m.files) })
export const serializePiece = (p: Loose) => ({ ...p, variant_ids: Array.isArray(p.variant_ids) && p.variant_ids.length ? p.variant_ids : null, fields: arr(p.fields), files: arr(p.files) })
export const serializeNote = (n: Loose) => ({ ...n, files: arr(n.files) })

export interface ProductInfo {
  id: string; title: string; handle: string | null; thumbnail: string | null; status: string | null; line: string | null
  variants: { id: string; title: string; sku: string | null }[]
}

/** Live product data: title, photo, variants and line (MED/VET/TEC from the category code). Null if the product was deleted. */
export async function productInfo(req: { scope: any }, productId: string): Promise<ProductInfo | null> {
  try {
    const p = await req.scope.resolve(Modules.PRODUCT).retrieveProduct(productId, { relations: ["variants", "categories"] })
    const codes = ((p.categories || []) as Loose[]).map((c) => String((c.metadata as Loose | null)?.code || c.handle || "").toUpperCase())
    const line = codes.map((c) => c.split("-")[0]).find((c) => ["MED", "VET", "TEC"].includes(c)) || null
    const variants = ((p.variants || []) as Loose[])
      .sort((a, b) => (a.variant_rank ?? 0) - (b.variant_rank ?? 0) || String(a.created_at).localeCompare(String(b.created_at)))
      .map((v) => ({ id: v.id, title: v.title || "Estándar", sku: v.sku || null }))
    return { id: p.id, title: p.title, handle: p.handle || null, thumbnail: p.thumbnail || null, status: p.status || null, line, variants }
  } catch {
    return null
  }
}

/** Files removed from a list are deleted from storage (only ids that were stored on this record). */
export async function pruneFiles(req: { scope: any }, before: unknown, after: unknown) {
  if (after === undefined) return
  const keep = new Set(arr(after).map((f: EngFile) => f.id))
  const gone = arr(before).map((f: EngFile) => f.id).filter((id: string) => id && !keep.has(id))
  if (!gone.length) return
  try { await req.scope.resolve(Modules.FILE).deleteFiles(gone) } catch { /* a missing file is not an error */ }
}

/** The dossier a request is about, or 404. */
export async function dossierOf(req: AuthenticatedMedusaRequest, id: string) {
  return engService(req).retrieveEngDossier(id)
}

export const nextSort = (rows: Loose[]) => rows.reduce((m, r) => Math.max(m, Number(r.sort_order) || 0), -1) + 1

/* ─── Phase 2: BOM, processes, tests ─── */

const num = (v: unknown, fallback: number | null = null) => (v === null || v === undefined || v === "" ? fallback : Number(v))
export const round3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000

/** BOM line with the live Compras item (ref, stock, unit); `item_missing` when the item was deleted. */
export const serializeBom = (l: Loose, item?: Loose | null) => ({
  ...l,
  quantity: num(l.quantity, 0),
  waste_pct: num(l.waste_pct),
  variant_ids: Array.isArray(l.variant_ids) && l.variant_ids.length ? l.variant_ids : null,
  item: item ? { id: item.id, ref: item.ref || null, name: item.name, unit: item.unit, stock: num(item.stock, 0), min_stock: num(item.min_stock), active: item.active !== false, last_price: num(item.last_price) } : null,
  item_missing: !!l.item_id && !item,
})
export const serializeProcess = (p: Loose) => ({ ...p, hours: num(p.hours), files: arr(p.files) })
export const serializeTest = (t: Loose) => ({ ...t, files: arr(t.files) })

/** Compras items by id (deleted ones are simply absent). */
export async function itemsById(req: { scope: any }, ids: (string | null | undefined)[]) {
  const wanted = [...new Set(ids.filter(Boolean) as string[])]
  if (!wanted.length) return new Map<string, Loose>()
  const items = await purchaseService(req).listPurchaseItems({ id: wanted }, { take: wanted.length } as Loose)
  return new Map(items.map((i: Loose) => [i.id, i]))
}

export async function loadBom(req: { scope: any }, dossierId: string) {
  const lines = await engService(req).listEngBomLines({ dossier_id: dossierId }, { order: { sort_order: "ASC", created_at: "ASC" } } as Loose)
  const items = await itemsById(req, lines.map((l) => l.item_id))
  return lines.map((l) => serializeBom(l, l.item_id ? items.get(l.item_id) : null))
}

/** Does a line or piece apply to this variant? (no variant chosen, or no restriction → yes) */
export const appliesTo = (variantIds: unknown, variantId: string | null | undefined) =>
  !variantId || !Array.isArray(variantIds) || !variantIds.length || variantIds.includes(variantId)

/** Quantity a workshop order needs for one BOM line: per unit × units × (1 + scrap). */
export const requiredFor = (line: { quantity: unknown; waste_pct?: unknown }, units: number) =>
  round3((Number(line.quantity) || 0) * units * (1 + (Number(line.waste_pct) || 0) / 100))
