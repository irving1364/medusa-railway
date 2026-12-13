import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { actorEmail, engService, fail, notAllowed, productInfo, type Loose } from "../helpers"

const LIST_FIELDS = ["id", "product_id", "product_title", "product_handle", "thumbnail", "line", "code", "status", "rev", "owner", "actor_email", "created_at", "updated_at"]

/** GET /admin/engineering/dossiers?q=&status=&line= — the list, counts per status and every product that already has a dossier. */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const q = req.query as Record<string, string | undefined>
  const service = engService(req)
  const filters: Loose = {}
  if (q.status) filters.status = q.status
  if (q.line) filters.line = q.line
  if (q.q?.trim()) filters.$or = [{ product_title: { $ilike: `%${q.q.trim()}%` } }, { code: { $ilike: `%${q.q.trim()}%` } }]
  const dossiers = await service.listEngDossiers(filters, { select: LIST_FIELDS, order: { updated_at: "DESC" }, take: 500 } as Loose)
  const all = await service.listEngDossiers({}, { select: ["id", "product_id", "status"], take: 5000 } as Loose)
  const stats = { total: all.length, development: 0, review: 0, approved: 0 }
  for (const d of all) {
    if (["idea", "development", "prototype"].includes(d.status)) stats.development += 1
    if (d.status === "review") stats.review += 1
    if (d.status === "approved") stats.approved += 1
  }
  res.json({ dossiers, stats, products: Object.fromEntries(all.map((d) => [d.product_id, d.id])) })
}

/** POST /admin/engineering/dossiers { product_id } — opens the dossier of a catalogue product (one per product). */
export async function POST(req: AuthenticatedMedusaRequest<{ product_id: string }>, res: MedusaResponse) {
  const service = engService(req)
  const { product_id } = req.validatedBody
  const [existing] = await service.listEngDossiers({ product_id }, { take: 1 })
  if (existing) throw notAllowed("Este producto ya tiene expediente técnico")
  const product = await productInfo(req, product_id)
  if (!product) throw fail("El producto no existe")
  const dims = Object.fromEntries(product.variants.map((v) => [v.id, {}]))
  const dossier = await service.createEngDossiers({
    product_id, product_title: product.title, product_handle: product.handle, thumbnail: product.thumbnail, line: product.line,
    code: product.variants.length === 1 ? product.variants[0].sku : null,
    status: "development", rev: "00",
    design: { tolerance: null, finish: null, notes: null, dims }, design_files: [], custom: [], sections: [], files: [],
    actor_email: await actorEmail(req),
  } as Loose)
  res.status(201).json({ dossier })
}
