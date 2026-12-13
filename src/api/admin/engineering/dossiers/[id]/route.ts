import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { actorEmail, assertEditable, engService, isApprover, listApprovers, listEvents, listRevisions, loadDossierData, notAllowed, pruneFiles, serializeDossier, type Loose } from "../../helpers"

/**
 * GET /admin/engineering/dossiers/:id — the dossier with the live product (variants), modules, pieces, notes, BOM,
 * processes and tests; plus its approved revisions (without snapshots), the revision history and who can approve.
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const data = await loadDossierData(req, req.params.id)
  const [revisions, events, approvers, canApprove] = await Promise.all([listRevisions(req, data.dossier.id), listEvents(req, data.dossier.id), listApprovers(req), isApprover(req)])
  res.json({ ...data, revisions, events, approval: { can_approve: canApprove, approvers: approvers.map((a) => a.email).filter(Boolean) } })
}

/** POST /admin/engineering/dossiers/:id — General, Diseño, custom fields and sections, files (only while it is editable). */
export async function POST(req: AuthenticatedMedusaRequest<Loose>, res: MedusaResponse) {
  const service = engService(req)
  const before = await assertEditable(req, req.params.id)
  const body = { ...req.validatedBody }
  if (body.design) body.design = { ...((before.design as Loose) || {}), ...body.design }
  const dossier = await service.updateEngDossiers({ id: before.id, ...body, actor_email: await actorEmail(req) } as Loose)
  await pruneFiles(req, before.files, body.files, before.id)
  await pruneFiles(req, before.design_files, body.design_files, before.id)
  res.json({ dossier: serializeDossier(dossier) })
}

/**
 * DELETE /admin/engineering/dossiers/:id — removes the dossier with all its parts (soft delete; files are kept).
 * A dossier with approved revisions can only be deleted by an approver.
 */
export async function DELETE(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const service = engService(req)
  const dossier = await service.retrieveEngDossier(req.params.id)
  const only = { select: ["id"] }
  const [modules, pieces, notes, bom, processes, tests, revisions, events] = await Promise.all([
    service.listEngModules({ dossier_id: dossier.id }, only),
    service.listEngPieces({ dossier_id: dossier.id }, only),
    service.listEngNotes({ dossier_id: dossier.id }, only),
    service.listEngBomLines({ dossier_id: dossier.id }, only),
    service.listEngProcesses({ dossier_id: dossier.id }, only),
    service.listEngTests({ dossier_id: dossier.id }, only),
    service.listEngRevisions({ dossier_id: dossier.id }, only),
    service.listEngEvents({ dossier_id: dossier.id }, only),
  ])
  if (revisions.length && !(await isApprover(req))) throw notAllowed("Este expediente tiene revisiones aprobadas: solo un aprobador puede eliminarlo.")
  const ids = (rows: { id: string }[]) => rows.map((r) => r.id)
  if (pieces.length) await service.softDeleteEngPieces(ids(pieces))
  if (modules.length) await service.softDeleteEngModules(ids(modules))
  if (notes.length) await service.softDeleteEngNotes(ids(notes))
  if (bom.length) await service.softDeleteEngBomLines(ids(bom))
  if (processes.length) await service.softDeleteEngProcesses(ids(processes))
  if (tests.length) await service.softDeleteEngTests(ids(tests))
  if (revisions.length) await service.softDeleteEngRevisions(ids(revisions))
  if (events.length) await service.softDeleteEngEvents(ids(events))
  await service.softDeleteEngDossiers([dossier.id])
  res.json({ id: dossier.id, object: "eng_dossier", deleted: true })
}
