import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { actorEmail, assertEditable, engService, pruneFiles, serializeModule, type Loose } from "../../helpers"

/** POST /admin/engineering/modules/:id — name, fields, instructions, files, order. */
export async function POST(req: AuthenticatedMedusaRequest<Loose>, res: MedusaResponse) {
  const service = engService(req)
  const before = await service.retrieveEngModule(req.params.id)
  await assertEditable(req, before.dossier_id)
  const module = await service.updateEngModules({ id: before.id, ...req.validatedBody } as Loose)
  await pruneFiles(req, before.files, req.validatedBody.files, before.dossier_id)
  await service.touch(before.dossier_id, await actorEmail(req))
  res.json({ module: serializeModule(module) })
}

/** DELETE /admin/engineering/modules/:id — the module and its pieces. */
export async function DELETE(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const service = engService(req)
  const module = await service.retrieveEngModule(req.params.id)
  await assertEditable(req, module.dossier_id)
  const pieces = await service.listEngPieces({ module_id: module.id }, { select: ["id"] })
  if (pieces.length) await service.softDeleteEngPieces(pieces.map((p) => p.id))
  await service.softDeleteEngModules([module.id])
  await service.touch(module.dossier_id, await actorEmail(req))
  res.json({ id: module.id, object: "eng_module", deleted: true })
}
