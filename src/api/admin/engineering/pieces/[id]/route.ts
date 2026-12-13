import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { actorEmail, assertEditable, engService, pruneFiles, serializePiece, type Loose } from "../../helpers"

/** POST /admin/engineering/pieces/:id */
export async function POST(req: AuthenticatedMedusaRequest<Loose>, res: MedusaResponse) {
  const service = engService(req)
  const before = await service.retrieveEngPiece(req.params.id)
  await assertEditable(req, before.dossier_id)
  const body = { ...req.validatedBody }
  if ("variant_ids" in body) body.variant_ids = body.variant_ids?.length ? body.variant_ids : null
  const piece = await service.updateEngPieces({ id: before.id, ...body } as Loose)
  await pruneFiles(req, before.files, body.files, before.dossier_id)
  await service.touch(before.dossier_id, await actorEmail(req))
  res.json({ piece: serializePiece(piece) })
}

/** DELETE /admin/engineering/pieces/:id */
export async function DELETE(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const service = engService(req)
  const piece = await service.retrieveEngPiece(req.params.id)
  await assertEditable(req, piece.dossier_id)
  await service.softDeleteEngPieces([piece.id])
  await service.touch(piece.dossier_id, await actorEmail(req))
  res.json({ id: piece.id, object: "eng_piece", deleted: true })
}
