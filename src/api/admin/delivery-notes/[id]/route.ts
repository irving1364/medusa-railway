import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { bodyToRow, checkQuantities, deliveryService, normaliseLines, serialize, sourceOf, type Loose } from "../helpers"

/** GET /admin/delivery-notes/:id — the note, what its source still has pending and the other notes of that source. */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const service = deliveryService(req)
  const note = await service.retrieveDeliveryNote(req.params.id)
  let pending: Loose[] = []
  let siblings: Loose[] = []
  if (note.work_order_id) {
    try { pending = (await sourceOf(req, { work_order_id: note.work_order_id })).rows } catch { pending = [] }
    siblings = (await service.listDeliveryNotes({ work_order_id: note.work_order_id }, { order: { created_at: "ASC" } })).filter((n) => n.id !== note.id).map(serialize)
  }
  res.json({ note: serialize(note), pending, siblings })
}

/** POST /admin/delivery-notes/:id — edit while the note is a draft (a received note only takes observations). */
export async function POST(req: AuthenticatedMedusaRequest<Loose>, res: MedusaResponse) {
  const service = deliveryService(req)
  const note = await service.retrieveDeliveryNote(req.params.id)
  const body = req.validatedBody
  if (note.status !== "draft") {
    const keys = Object.keys(body).filter((k) => k !== "observations")
    if (keys.length) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, note.status === "cancelled" ? "La nota está anulada" : "La nota ya fue recibida; solo se pueden editar las observaciones")
  }
  const row = bodyToRow(body)
  if (body.lines) {
    const rows = note.work_order_id ? (await sourceOf(req, { work_order_id: note.work_order_id }, note.id)).rows : []
    row.lines = normaliseLines(body.lines, rows)
    row.scope = checkQuantities(row.lines, rows)
  }
  const updated = await service.updateDeliveryNotes({ id: note.id, ...row } as Loose)
  res.json({ note: serialize(updated) })
}

/** DELETE /admin/delivery-notes/:id — only drafts; a note that was received is annulled instead (status). */
export async function DELETE(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const service = deliveryService(req)
  const note = await service.retrieveDeliveryNote(req.params.id)
  if (note.status === "delivered") throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "Una nota recibida no se elimina; anúlela para conservar el registro")
  await service.softDeleteDeliveryNotes([note.id])
  res.json({ id: note.id, object: "delivery_note", deleted: true })
}
