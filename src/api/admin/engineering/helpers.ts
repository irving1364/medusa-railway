import type { AuthenticatedMedusaRequest } from "@medusajs/framework/http"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import { ENGINEERING_MODULE } from "../../../modules/engineering"
import type EngineeringModuleService from "../../../modules/engineering/service"
import { LOCKED_STATUSES, type EngFile } from "../../../modules/engineering/service"
import { actorEmail } from "../quotes/helpers"
import { purchaseService } from "../purchases/helpers"

export type Loose = Record<string, any>
export { actorEmail }

export const engService = (req: { scope: any }) => req.scope.resolve(ENGINEERING_MODULE) as EngineeringModuleService

export const fail = (message: string) => new MedusaError(MedusaError.Types.INVALID_DATA, message)
export const notAllowed = (message: string) => new MedusaError(MedusaError.Types.NOT_ALLOWED, message)

const arr = (v: unknown) => (Array.isArray(v) ? v : [])

export const serializeDossier = (d: Loose): Loose => ({
  ...d,
  design: { tolerance: null, finish: null, notes: null, dims: {}, ...((d.design as Loose) || {}) },
  design_files: arr(d.design_files),
  custom: arr(d.custom),
  sections: arr(d.sections).map((s: Loose) => ({ ...s, fields: arr(s.fields) })),
  files: arr(d.files),
})
export const serializeModule = (m: Loose): Loose => ({ ...m, fields: arr(m.fields), files: arr(m.files) })
export const serializePiece = (p: Loose): Loose => ({ ...p, variant_ids: Array.isArray(p.variant_ids) && p.variant_ids.length ? p.variant_ids : null, fields: arr(p.fields), files: arr(p.files) })
export const serializeNote = (n: Loose): Loose => ({ ...n, files: arr(n.files) })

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

/** Ids of every file kept in an approved revision of the dossier (objects with id + url inside its snapshots). */
async function frozenFileIds(req: { scope: any }, dossierId: string): Promise<Set<string>> {
  const out = new Set<string>()
  const revisions = await engService(req).listEngRevisions({ dossier_id: dossierId }, { select: ["id", "snapshot"] })
  const walk = (v: unknown) => {
    if (Array.isArray(v)) { v.forEach(walk); return }
    if (!v || typeof v !== "object") return
    const o = v as Loose
    if (typeof o.id === "string" && typeof o.url === "string") out.add(o.id)
    Object.values(o).forEach(walk)
  }
  revisions.forEach((r) => walk(r.snapshot))
  return out
}

/**
 * Files removed from a list are deleted from storage (only ids that were stored on this record), except the
 * ones an approved revision still shows: those stay so old revisions and their PDFs keep their pictures.
 */
export async function pruneFiles(req: { scope: any }, before: unknown, after: unknown, dossierId: string) {
  if (after === undefined) return
  const keep = new Set(arr(after).map((f: EngFile) => f.id))
  let gone = arr(before).map((f: EngFile) => f.id).filter((id: string) => id && !keep.has(id))
  if (!gone.length) return
  const frozen = await frozenFileIds(req, dossierId)
  gone = gone.filter((id: string) => !frozen.has(id))
  if (!gone.length) return
  try { await req.scope.resolve(Modules.FILE).deleteFiles(gone) } catch { /* a missing file is not an error */ }
}

const LOCK_MESSAGE: Loose = {
  review: "El expediente está en revisión: no se puede modificar hasta que lo aprueben o lo devuelvan a desarrollo.",
  approved: "El expediente está aprobado. Cree una nueva revisión para modificarlo.",
  obsolete: "El expediente está obsoleto. Cree una nueva revisión para modificarlo.",
}

/** Throws when the technical content of the dossier is frozen (in review, approved or obsolete). Returns the dossier. */
export async function assertEditable(req: { scope: any }, dossierOrId: string | Loose) {
  const dossier = typeof dossierOrId === "string" ? await engService(req).retrieveEngDossier(dossierOrId) : dossierOrId
  if ((LOCKED_STATUSES as readonly string[]).includes(dossier.status)) throw notAllowed(LOCK_MESSAGE[dossier.status])
  return dossier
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

/* ─── Phase 3: revisions, approvers, history ─── */

/** Everything a dossier contains, as the page and the PDFs show it (also what an approved revision freezes). */
export async function loadDossierData(req: { scope: any }, id: string) {
  const service = engService(req)
  let dossier = await service.retrieveEngDossier(id)
  const product = await productInfo(req, dossier.product_id)
  // Keep the cached product data in step with the catalogue (renamed product, new photo, new category)
  if (product && (product.title !== dossier.product_title || product.thumbnail !== dossier.thumbnail || product.handle !== dossier.product_handle || product.line !== dossier.line)) {
    dossier = await service.updateEngDossiers({ id: dossier.id, product_title: product.title, thumbnail: product.thumbnail, product_handle: product.handle, line: product.line } as Loose)
  }
  const byOrder = { order: { sort_order: "ASC", created_at: "ASC" } } as Loose
  const [modules, pieces, notes, bom, processes, tests] = await Promise.all([
    service.listEngModules({ dossier_id: dossier.id }, byOrder),
    service.listEngPieces({ dossier_id: dossier.id }, byOrder),
    service.listEngNotes({ dossier_id: dossier.id }, { order: { created_at: "DESC" } } as Loose),
    loadBom(req, dossier.id),
    service.listEngProcesses({ dossier_id: dossier.id }, byOrder),
    service.listEngTests({ dossier_id: dossier.id }, byOrder),
  ])
  return {
    dossier: serializeDossier(dossier), product, modules: modules.map(serializeModule), pieces: pieces.map(serializePiece), notes: notes.map(serializeNote),
    bom, processes: processes.map(serializeProcess), tests: tests.map(serializeTest),
  }
}
export type DossierData = Awaited<ReturnType<typeof loadDossierData>>

/** Revision list without the (large) snapshots, newest first. */
export async function listRevisions(req: { scope: any }, dossierId: string) {
  return engService(req).listEngRevisions({ dossier_id: dossierId }, { select: ["id", "dossier_id", "rev", "reason", "submitted_by", "submitted_at", "approved_by", "approved_at", "note"], order: { approved_at: "DESC" } } as Loose)
}

export async function listEvents(req: { scope: any }, dossierId: string) {
  return engService(req).listEngEvents({ dossier_id: dossierId }, { order: { created_at: "DESC" }, take: 200 } as Loose)
}

export async function logEngEvent(req: AuthenticatedMedusaRequest, dossierId: string, action: string, rev: string | null, note: string | null = null) {
  await engService(req).createEngEvents({ dossier_id: dossierId, action, rev, note, actor_email: await actorEmail(req) } as Loose)
}

/** Approver list with the e-mail of each user. */
export async function listApprovers(req: { scope: any }) {
  return engService(req).listEngApprovers({}, { order: { created_at: "ASC" } } as Loose)
}

/** Is the logged-in user an approver? */
export async function isApprover(req: AuthenticatedMedusaRequest) {
  const me = req.auth_context?.actor_id
  if (!me) return false
  return (await engService(req).listEngApprovers({ user_id: me }, { select: ["id"] })).length > 0
}

/** Required custom fields left empty (dossier, sections, modules, pieces), as readable labels. */
export function missingRequired(data: DossierData): string[] {
  const empty = (f: Loose) => f?.required && !String(f.value ?? "").trim()
  const out: string[] = []
  for (const f of data.dossier.custom as Loose[]) if (empty(f)) out.push(`General › ${f.name}`)
  for (const sec of data.dossier.sections as Loose[]) for (const f of sec.fields as Loose[]) if (empty(f)) out.push(`${sec.name} › ${f.name}`)
  const moduleName = new Map(data.modules.map((m) => [m.id, m.name]))
  for (const m of data.modules) for (const f of m.fields as Loose[]) if (empty(f)) out.push(`Despiece › ${m.name} › ${f.name}`)
  for (const p of data.pieces) for (const f of p.fields as Loose[]) if (empty(f)) out.push(`Despiece › ${moduleName.get(p.module_id) || "Módulo"} › ${p.name} › ${f.name}`)
  return out
}
