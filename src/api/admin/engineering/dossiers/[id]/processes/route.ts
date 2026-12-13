import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { actorEmail, assertEditable, engService, nextSort, serializeProcess, type Loose } from "../../../helpers"

/** POST /admin/engineering/dossiers/:id/processes — new operation at the end of the route. */
export async function POST(req: AuthenticatedMedusaRequest<Loose>, res: MedusaResponse) {
  const service = engService(req)
  const dossier = await assertEditable(req, req.params.id)
  const siblings = await service.listEngProcesses({ dossier_id: dossier.id }, { select: ["id", "sort_order"] })
  const proc = await service.createEngProcesses({ ...req.validatedBody, files: req.validatedBody.files || [], dossier_id: dossier.id, sort_order: nextSort(siblings) } as Loose)
  await service.touch(dossier.id, await actorEmail(req))
  res.status(201).json({ process: serializeProcess(proc) })
}
