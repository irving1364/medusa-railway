import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { renderDeliveryPdf } from "../../../../../modules/delivery/pdf"
import { identityOf } from "../../../workshop/helpers"
import { deliveryService, serialize } from "../../helpers"

/** GET /admin/delivery-notes/:id/pdf — the FM-NE-01 form filled in (inline; `?download=1` downloads). */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const service = deliveryService(req)
  const note = await service.retrieveDeliveryNote(req.params.id)
  const [identity, profile] = await Promise.all([identityOf(req, note.company), service.profileFor(note.company as "fabmetal" | "karven")])
  const pdf = await renderDeliveryPdf(serialize(note), identity, profile)
  res.setHeader("Content-Type", "application/pdf")
  res.setHeader("Content-Disposition", `${req.query.download ? "attachment" : "inline"}; filename="Nota-de-entrega-${note.number}.pdf"`)
  res.setHeader("Cache-Control", "no-store")
  res.send(pdf)
}
