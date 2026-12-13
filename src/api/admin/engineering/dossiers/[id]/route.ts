import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { actorEmail, engService, productInfo, pruneFiles, serializeDossier, serializeModule, serializeNote, serializePiece, type Loose } from "../../helpers"

/** GET /admin/engineering/dossiers/:id — the dossier with the live product (variants), its modules, pieces and notes. */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const service = engService(req)
  let dossier = await service.retrieveEngDossier(req.params.id)
  const product = await productInfo(req, dossier.product_id)
  // Keep the cached product data in step with the catalogue (renamed product, new photo, new category)
  if (product && (product.title !== dossier.product_title || product.thumbnail !== dossier.thumbnail || product.handle !== dossier.product_handle || product.line !== dossier.line)) {
    dossier = await service.updateEngDossiers({ id: dossier.id, product_title: product.title, thumbnail: product.thumbnail, product_handle: product.handle, line: product.line } as Loose)
  }
  const [modules, pieces, notes] = await Promise.all([
    service.listEngModules({ dossier_id: dossier.id }, { order: { sort_order: "ASC", created_at: "ASC" } } as Loose),
    service.listEngPieces({ dossier_id: dossier.id }, { order: { sort_order: "ASC", created_at: "ASC" } } as Loose),
    service.listEngNotes({ dossier_id: dossier.id }, { order: { created_at: "DESC" } } as Loose),
  ])
  res.json({ dossier: serializeDossier(dossier), product, modules: modules.map(serializeModule), pieces: pieces.map(serializePiece), notes: notes.map(serializeNote) })
}

/** POST /admin/engineering/dossiers/:id — General, Diseño, custom fields and sections, files. */
export async function POST(req: AuthenticatedMedusaRequest<Loose>, res: MedusaResponse) {
  const service = engService(req)
  const before = await service.retrieveEngDossier(req.params.id)
  const body = { ...req.validatedBody }
  if (body.design) body.design = { ...((before.design as Loose) || {}), ...body.design }
  const dossier = await service.updateEngDossiers({ id: before.id, ...body, actor_email: await actorEmail(req) } as Loose)
  await pruneFiles(req, before.files, body.files)
  await pruneFiles(req, before.design_files, body.design_files)
  res.json({ dossier: serializeDossier(dossier) })
}

/** DELETE /admin/engineering/dossiers/:id — removes the dossier with its modules, pieces and notes (soft delete; files are kept). */
export async function DELETE(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const service = engService(req)
  const dossier = await service.retrieveEngDossier(req.params.id)
  const [modules, pieces, notes] = await Promise.all([
    service.listEngModules({ dossier_id: dossier.id }, { select: ["id"] }),
    service.listEngPieces({ dossier_id: dossier.id }, { select: ["id"] }),
    service.listEngNotes({ dossier_id: dossier.id }, { select: ["id"] }),
  ])
  if (pieces.length) await service.softDeleteEngPieces(pieces.map((p) => p.id))
  if (modules.length) await service.softDeleteEngModules(modules.map((m) => m.id))
  if (notes.length) await service.softDeleteEngNotes(notes.map((n) => n.id))
  await service.softDeleteEngDossiers([dossier.id])
  res.json({ id: dossier.id, object: "eng_dossier", deleted: true })
}
