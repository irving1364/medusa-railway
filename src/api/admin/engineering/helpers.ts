import type { AuthenticatedMedusaRequest } from "@medusajs/framework/http"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import { ENGINEERING_MODULE } from "../../../modules/engineering"
import type EngineeringModuleService from "../../../modules/engineering/service"
import type { EngFile } from "../../../modules/engineering/service"
import { actorEmail } from "../quotes/helpers"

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
