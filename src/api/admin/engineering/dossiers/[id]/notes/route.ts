import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { actorEmail, engService, serializeNote, type Loose } from "../../../helpers"

/** POST /admin/engineering/dossiers/:id/notes — new engineering note (author = the signed-in user). */
export async function POST(req: AuthenticatedMedusaRequest<Loose>, res: MedusaResponse) {
  const service = engService(req)
  const dossier = await service.retrieveEngDossier(req.params.id)
  const actor = await actorEmail(req)
  const note = await service.createEngNotes({ ...req.validatedBody, files: req.validatedBody.files || [], dossier_id: dossier.id, actor_email: actor } as Loose)
  await service.touch(dossier.id, actor)
  res.status(201).json({ note: serializeNote(note) })
}
