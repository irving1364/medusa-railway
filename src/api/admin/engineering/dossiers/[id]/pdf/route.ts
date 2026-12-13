import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { PDF_PRESETS, PDF_SECTIONS, renderDossierPdf } from "../../../../../../modules/engineering/pdf"
import { identityOf } from "../../../../workshop/helpers"
import { engService, fail, listRevisions, loadDossierData, type Loose } from "../../../helpers"

/**
 * GET /admin/engineering/dossiers/:id/pdf?preset=full|workshop|cut&sections=a,b&variant=<id>&revision=<erev id>
 * Printable dossier (letter size). With `revision`, prints that approved copy exactly as it was frozen; without it,
 * the current data (marked as an unapproved working copy unless the dossier is approved/obsolete at this REV).
 * `sections` (comma-separated keys) overrides the preset's sections. `?download=1` downloads.
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const q = req.query as Record<string, string | undefined>
  const service = engService(req)
  const dossier = await service.retrieveEngDossier(req.params.id)
  const allRevisions = await listRevisions(req, dossier.id)
  let data: Loose, approval: Loose | null = null, revisions = allRevisions
  if (q.revision) {
    const rev = await service.retrieveEngRevision(q.revision).catch(() => null)
    if (!rev || rev.dossier_id !== dossier.id) throw fail("Esa revisión no existe")
    data = rev.snapshot as Loose
    approval = { rev: rev.rev, approved_by: rev.approved_by, approved_at: rev.approved_at, submitted_by: rev.submitted_by, reason: rev.reason }
    revisions = allRevisions.filter((r) => new Date(r.approved_at).getTime() <= new Date(rev.approved_at).getTime())
  } else {
    data = await loadDossierData(req, dossier.id)
    const current = allRevisions.find((r) => r.rev === dossier.rev)
    if (current && (dossier.status === "approved" || dossier.status === "obsolete")) approval = { rev: current.rev, approved_by: current.approved_by, approved_at: current.approved_at, submitted_by: current.submitted_by, reason: current.reason }
  }
  const preset = PDF_PRESETS[q.preset || "full"] || PDF_PRESETS.full
  const custom = ((data.dossier?.sections || []) as Loose[]).map((s) => `sec-${s.id}`)
  const all = [...PDF_SECTIONS.map(([k]) => k), ...custom]
  const wanted = q.sections ? q.sections.split(",").map((s) => s.trim()) : preset.sections === "all" ? all : preset.sections
  const sections = all.filter((k) => wanted.includes(k))
  if (!sections.length) throw fail("Elija al menos una sección")
  const variants = ((data.product?.variants || []) as Loose[])
  const variantId = q.variant && variants.some((v) => v.id === q.variant) ? q.variant : null
  const title = q.sections && !q.preset ? "EXPEDIENTE TÉCNICO (EXTRACTO)" : preset.title

  const pdf = await renderDossierPdf({ data, revisions, approval, sections, title, variantId, identity: await identityOf(req, "fabmetal") })
  const code = String(data.dossier?.code || "expediente").replace(/[^\w.-]+/g, "-")
  const name = `${code}-REV${approval?.rev || data.dossier?.rev || "00"}-${q.preset || "extracto"}.pdf`
  res.setHeader("Content-Type", "application/pdf")
  res.setHeader("Content-Disposition", `${q.download ? "attachment" : "inline"}; filename="${name}"`)
  res.setHeader("Cache-Control", "no-store")
  res.send(pdf)
}
