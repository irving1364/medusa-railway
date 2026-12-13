import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { actorEmail, engService, pruneFiles, serializeNote, type Loose } from "../../helpers"

/** POST /admin/engineering/notes/:id — the author stays the one who wrote it. */
export async function POST(req: AuthenticatedMedusaRequest<Loose>, res: MedusaResponse) {
  const service = engService(req)
  const before = await service.retrieveEngNote(req.params.id)
  const note = await service.updateEngNotes({ id: before.id, ...req.validatedBody } as Loose)
  await pruneFiles(req, before.files, req.validatedBody.files, before.dossier_id)
  await service.touch(before.dossier_id, await actorEmail(req))
  res.json({ note: serializeNote(note) })
}

/** DELETE /admin/engineering/notes/:id */
export async function DELETE(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const service = engService(req)
  const note = await service.retrieveEngNote(req.params.id)
  await service.softDeleteEngNotes([note.id])
  await service.touch(note.dossier_id, await actorEmail(req))
  res.json({ id: note.id, object: "eng_note", deleted: true })
}
