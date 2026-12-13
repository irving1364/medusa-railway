import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MANUAL_STATUSES, nextRev } from "../../../../../../modules/engineering/service"
import { actorEmail, engService, fail, isApprover, listApprovers, listEvents, listRevisions, loadDossierData, logEngEvent, missingRequired, notAllowed, serializeDossier, type Loose } from "../../../helpers"

type Action = "submit" | "approve" | "return" | "revise" | "obsolete"

/**
 * POST /admin/engineering/dossiers/:id/flow { action, note } — the revision flow:
 * - submit: idea/development/prototype → review (required custom fields must be filled; an approver must exist)
 * - approve (approvers): review → approved; freezes a copy of everything as revision REV xx
 * - return (approvers, or whoever submitted it): review → development, with the reason
 * - revise: approved/obsolete → development with the next REV (the approved copy stays in the history)
 * - obsolete (approvers): approved → obsolete
 */
export async function POST(req: AuthenticatedMedusaRequest<{ action: Action; note?: string | null }>, res: MedusaResponse) {
  const service = engService(req)
  const { action } = req.validatedBody
  const note = req.validatedBody.note?.trim() || null
  const dossier = await service.retrieveEngDossier(req.params.id)
  const meta = ((dossier.metadata || {}) as Loose)
  const me = await actorEmail(req)
  const status = dossier.status as string
  let patch: Loose = {}

  if (action === "submit") {
    if (!(MANUAL_STATUSES as readonly string[]).includes(status)) throw notAllowed(status === "review" ? "El expediente ya está en revisión" : "Cree una nueva revisión antes de enviarlo otra vez a revisión")
    if (!(await listApprovers(req)).length) throw notAllowed("Todavía no hay aprobadores. Configúrelos en Ingeniería → Aprobadores.")
    const missing = missingRequired(await loadDossierData(req, dossier.id))
    if (missing.length) throw fail(`Faltan campos obligatorios: ${missing.slice(0, 6).join("; ")}${missing.length > 6 ? ` y ${missing.length - 6} más` : ""}`)
    patch = { status: "review", metadata: { ...meta, review: { by: me, at: new Date().toISOString(), note, from: status } } }
  } else if (action === "approve") {
    if (status !== "review") throw notAllowed("Solo se aprueba un expediente que está en revisión")
    if (!(await isApprover(req))) throw notAllowed("Solo un aprobador puede aprobar el expediente")
    const data = await loadDossierData(req, dossier.id)
    const review = (meta.review || {}) as Loose
    const now = new Date()
    const snapshot = { ...data, dossier: { ...data.dossier, status: "approved" }, approval: { rev: dossier.rev, approved_by: me, approved_at: now.toISOString(), submitted_by: review.by || null, reason: meta.revision_reason || (dossier.rev === "00" ? "Emisión inicial" : null), note } }
    await service.createEngRevisions({
      dossier_id: dossier.id, rev: dossier.rev, reason: snapshot.approval.reason, snapshot,
      submitted_by: review.by || null, submitted_at: review.at ? new Date(review.at) : null, approved_by: me, approved_at: now, note,
    } as Loose)
    const { review: _r, ...rest } = meta
    patch = { status: "approved", metadata: rest }
  } else if (action === "return") {
    if (status !== "review") throw notAllowed("El expediente no está en revisión")
    const review = (meta.review || {}) as Loose
    const submitter = !!me && review.by === me
    if (!submitter && !(await isApprover(req))) throw notAllowed("Solo un aprobador o quien lo envió puede devolverlo a desarrollo")
    if (!submitter && !note) throw fail("Indique qué hay que corregir")
    const { review: _r, ...rest } = meta
    patch = { status: (MANUAL_STATUSES as readonly string[]).includes(review.from) ? review.from : "development", metadata: rest }
  } else if (action === "revise") {
    if (status !== "approved" && status !== "obsolete") throw notAllowed("Solo se crea una nueva revisión desde un expediente aprobado u obsoleto")
    if (!note) throw fail("Indique el motivo de la nueva revisión")
    patch = { status: "development", rev: nextRev(dossier.rev), metadata: { ...meta, revision_reason: note } }
  } else if (action === "obsolete") {
    if (status !== "approved") throw notAllowed("Solo un expediente aprobado se marca como obsoleto")
    if (!(await isApprover(req))) throw notAllowed("Solo un aprobador puede marcarlo como obsoleto")
    patch = { status: "obsolete" }
  }

  const updated = await service.updateEngDossiers({ id: dossier.id, ...patch, actor_email: me } as Loose)
  await logEngEvent(req, dossier.id, action, updated.rev, note)
  const [revisions, events] = await Promise.all([listRevisions(req, dossier.id), listEvents(req, dossier.id)])
  res.json({ dossier: serializeDossier(updated), revisions, events })
}
