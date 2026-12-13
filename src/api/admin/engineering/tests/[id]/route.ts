import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { actorEmail, engService, pruneFiles, serializeTest, type Loose } from "../../helpers"

/** POST /admin/engineering/tests/:id */
export async function POST(req: AuthenticatedMedusaRequest<Loose>, res: MedusaResponse) {
  const service = engService(req)
  const before = await service.retrieveEngTest(req.params.id)
  const test = await service.updateEngTests({ id: before.id, ...req.validatedBody } as Loose)
  await pruneFiles(req, before.files, req.validatedBody.files)
  await service.touch(before.dossier_id, await actorEmail(req))
  res.json({ test: serializeTest(test) })
}

/** DELETE /admin/engineering/tests/:id */
export async function DELETE(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const service = engService(req)
  const test = await service.retrieveEngTest(req.params.id)
  await service.softDeleteEngTests([test.id])
  await service.touch(test.dossier_id, await actorEmail(req))
  res.json({ id: test.id, object: "eng_test", deleted: true })
}
