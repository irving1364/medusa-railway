import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { actorEmail, assertEditable, engService, pruneFiles, serializeProcess, type Loose } from "../../helpers"

/** POST /admin/engineering/processes/:id */
export async function POST(req: AuthenticatedMedusaRequest<Loose>, res: MedusaResponse) {
  const service = engService(req)
  const before = await service.retrieveEngProcess(req.params.id)
  await assertEditable(req, before.dossier_id)
  const proc = await service.updateEngProcesses({ id: before.id, ...req.validatedBody } as Loose)
  await pruneFiles(req, before.files, req.validatedBody.files, before.dossier_id)
  await service.touch(before.dossier_id, await actorEmail(req))
  res.json({ process: serializeProcess(proc) })
}

/** DELETE /admin/engineering/processes/:id */
export async function DELETE(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const service = engService(req)
  const proc = await service.retrieveEngProcess(req.params.id)
  await assertEditable(req, proc.dossier_id)
  await service.softDeleteEngProcesses([proc.id])
  await service.touch(proc.dossier_id, await actorEmail(req))
  res.json({ id: proc.id, object: "eng_process", deleted: true })
}
