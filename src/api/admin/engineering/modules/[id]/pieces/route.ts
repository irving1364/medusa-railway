import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { actorEmail, assertEditable, engService, nextSort, serializePiece, type Loose } from "../../../helpers"

/** POST /admin/engineering/modules/:id/pieces — new piece of a module. */
export async function POST(req: AuthenticatedMedusaRequest<Loose>, res: MedusaResponse) {
  const service = engService(req)
  const module = await service.retrieveEngModule(req.params.id)
  await assertEditable(req, module.dossier_id)
  const siblings = await service.listEngPieces({ module_id: module.id }, { select: ["id", "sort_order"] })
  const body = req.validatedBody
  const piece = await service.createEngPieces({
    ...body, dossier_id: module.dossier_id, module_id: module.id,
    variant_ids: body.variant_ids?.length ? body.variant_ids : null, fields: body.fields || [], files: body.files || [],
    sort_order: body.sort_order ?? nextSort(siblings),
  } as Loose)
  await service.touch(module.dossier_id, await actorEmail(req))
  res.status(201).json({ piece: serializePiece(piece) })
}
