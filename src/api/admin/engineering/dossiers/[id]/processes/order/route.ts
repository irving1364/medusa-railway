import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { actorEmail, assertEditable, engService, fail, serializeProcess, type Loose } from "../../../../helpers"

/** POST /admin/engineering/dossiers/:id/processes/order { ids } — the route in the new order (every operation, once). */
export async function POST(req: AuthenticatedMedusaRequest<{ ids: string[] }>, res: MedusaResponse) {
  const service = engService(req)
  const dossier = await assertEditable(req, req.params.id)
  const current = await service.listEngProcesses({ dossier_id: dossier.id }, { select: ["id"] })
  const ids = req.validatedBody.ids
  if (ids.length !== current.length || new Set(ids).size !== ids.length || !current.every((p) => ids.includes(p.id))) throw fail("La lista de operaciones cambió; recargue la página")
  await service.updateEngProcesses(ids.map((id, i) => ({ id, sort_order: i })) as Loose[])
  await service.touch(dossier.id, await actorEmail(req))
  const list = await service.listEngProcesses({ dossier_id: dossier.id }, { order: { sort_order: "ASC" } } as Loose)
  res.json({ processes: list.map(serializeProcess) })
}
