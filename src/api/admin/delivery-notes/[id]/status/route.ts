import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { checkQuantities, deliveryService, serialize, sourceOf, type Loose } from "../../helpers"
import type { DeliveryLine } from "../../../../../modules/delivery/service"

/**
 * POST /admin/delivery-notes/:id/status { status } — "cancelled" annuls the note (its quantities become pending
 * again); "draft" reopens it (from cancelled only if those quantities are still pending, or from received to fix it).
 */
export async function POST(req: AuthenticatedMedusaRequest<{ status: "draft" | "cancelled" }>, res: MedusaResponse) {
  const service = deliveryService(req)
  const note = await service.retrieveDeliveryNote(req.params.id)
  const { status } = req.validatedBody
  if (note.status === status) { res.json({ note: serialize(note) }); return }
  const patch: Loose = { status }
  if (status === "draft") {
    if (note.status === "cancelled" && note.work_order_id) {
      const rows = (await sourceOf(req, { work_order_id: note.work_order_id }, note.id)).rows
      try { patch.scope = checkQuantities((note.lines || []) as unknown as DeliveryLine[], rows) } catch (e) {
        throw new MedusaError(MedusaError.Types.NOT_ALLOWED, `No se puede reabrir: ${(e as Error).message}`)
      }
    }
    if (note.status === "delivered") Object.assign(patch, { received_at: null })
  }
  const updated = await service.updateDeliveryNotes({ id: note.id, ...patch } as Loose)
  res.json({ note: serialize(updated) })
}
