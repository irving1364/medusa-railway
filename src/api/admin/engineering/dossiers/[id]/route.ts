import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { actorEmail, engService, loadBom, productInfo, pruneFiles, serializeDossier, serializeModule, serializeNote, serializePiece, serializeProcess, serializeTest, type Loose } from "../../helpers"

/** GET /admin/engineering/dossiers/:id — the dossier with the live product (variants), its modules, pieces and notes. */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const service = engService(req)
  let dossier = await service.retrieveEngDossier(req.params.id)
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
  res.json({
    dossier: serializeDossier(dossier), product, modules: modules.map(serializeModule), pieces: pieces.map(serializePiece), notes: notes.map(serializeNote),
    bom, processes: processes.map(serializeProcess), tests: tests.map(serializeTest),
  })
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
  const only = { select: ["id"] }
  const [modules, pieces, notes, bom, processes, tests] = await Promise.all([
    service.listEngModules({ dossier_id: dossier.id }, only),
    service.listEngPieces({ dossier_id: dossier.id }, only),
    service.listEngNotes({ dossier_id: dossier.id }, only),
    service.listEngBomLines({ dossier_id: dossier.id }, only),
    service.listEngProcesses({ dossier_id: dossier.id }, only),
    service.listEngTests({ dossier_id: dossier.id }, only),
  ])
  const ids = (rows: { id: string }[]) => rows.map((r) => r.id)
  if (pieces.length) await service.softDeleteEngPieces(ids(pieces))
  if (modules.length) await service.softDeleteEngModules(ids(modules))
  if (notes.length) await service.softDeleteEngNotes(ids(notes))
  if (bom.length) await service.softDeleteEngBomLines(ids(bom))
  if (processes.length) await service.softDeleteEngProcesses(ids(processes))
  if (tests.length) await service.softDeleteEngTests(ids(tests))
  await service.softDeleteEngDossiers([dossier.id])
  res.json({ id: dossier.id, object: "eng_dossier", deleted: true })
}
