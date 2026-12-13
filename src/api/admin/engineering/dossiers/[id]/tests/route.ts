import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { actorEmail, assertEditable, engService, nextSort, serializeTest, type Loose } from "../../../helpers"

/** POST /admin/engineering/dossiers/:id/tests — new test / acceptance criterion. */
export async function POST(req: AuthenticatedMedusaRequest<Loose>, res: MedusaResponse) {
  const service = engService(req)
  const dossier = await assertEditable(req, req.params.id)
  const siblings = await service.listEngTests({ dossier_id: dossier.id }, { select: ["id", "sort_order"] })
  const test = await service.createEngTests({ ...req.validatedBody, files: req.validatedBody.files || [], dossier_id: dossier.id, sort_order: nextSort(siblings) } as Loose)
  await service.touch(dossier.id, await actorEmail(req))
  res.status(201).json({ test: serializeTest(test) })
}
