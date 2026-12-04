import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { logEvent as logWorkEvent, workshopService } from "../../../workshop/helpers"
import { actorEmail, deliveryService, serialize, type Loose } from "../../helpers"

/**
 * POST /admin/delivery-notes/:id/deliver — the customer received it: who, when, and optionally the photo of the
 * signed paper. A note made from a workshop order that is already released and now fully delivered moves the
 * order to "Entregado" (the note is its delivery evidence).
 */
export async function POST(req: AuthenticatedMedusaRequest<Loose>, res: MedusaResponse) {
  const service = deliveryService(req)
  const note = await service.retrieveDeliveryNote(req.params.id)
  if (note.status === "cancelled") throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "La nota está anulada")
  const b = req.validatedBody
  const patch: Loose = { status: "delivered", received_by: b.received_by.trim(), received_at: b.received_at ? new Date(b.received_at) : note.received_at || new Date() }
  for (const k of ["delivered_by", "observations", "signed_url", "signed_file_id"]) if (k in b) patch[k] = typeof b[k] === "string" ? b[k].trim() || null : b[k] ?? null
  const updated = await service.updateDeliveryNotes({ id: note.id, ...patch } as Loose)

  let work_order: Loose | null = null
  if (note.work_order_id && note.status !== "delivered") {
    const ws = workshopService(req)
    try {
      const order = await ws.retrieveWorkOrder(note.work_order_id)
      const { total } = await service.delivered({ work_order_id: order.id })
      const complete = total >= (Number(order.quantity) || 1) - 1e-9
      const text = `Nota de entrega ${note.number} · Recibido por ${patch.received_by}`
      if (order.stage === "released" && complete) {
        const stagePatch = ws.stageChange(order, "delivered", await actorEmail(req))
        await ws.updateWorkOrders({ id: order.id, ...stagePatch, delivery_note: order.delivery_note || text } as Loose)
        await logWorkEvent(req, order.id, "stage", `Liberado → Entregado · ${text}`, { from: "released", to: "delivered", delivery_note_id: note.id })
        work_order = { id: order.id, number: order.number, moved: true }
      } else {
        await logWorkEvent(req, order.id, "delivery_note", `${text}${complete ? "" : " (entrega parcial)"}`, { delivery_note_id: note.id })
        work_order = { id: order.id, number: order.number, moved: false, stage: order.stage, complete }
      }
    } catch { /* the note stays received even if the order cannot move */ }
  }
  res.json({ note: serialize(updated), work_order })
}
