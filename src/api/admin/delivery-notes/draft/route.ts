import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { deliveryService, serialize, sourceOf, today } from "../helpers"

/**
 * GET /admin/delivery-notes/draft?work_order_id= — a note filled from the workshop order: customer, quote and order
 * numbers and the quantity still pending, plus the notes already made for it.
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const { work_order_id } = req.query as Record<string, string | undefined>
  const source = await sourceOf(req, { work_order_id })
  const notes = await deliveryService(req).listDeliveryNotes({ work_order_id: source.work_order_id }, { order: { created_at: "DESC" } })
  res.json({
    draft: {
      company: source.company, customer_id: source.customer_id, client_name: source.client_name, client_ruc: source.client_ruc,
      quote_id: source.quote_id, quote_number: source.quote_number, work_order_id: source.work_order_id, work_order_number: source.work_order_number,
      delivery_date: today(), place: null, customer_po: null, observations: null, delivered_by: null, received_by: null,
      lines: source.rows.filter((r) => r.pending > 0).map((r) => ({ source_line_id: r.source_line_id, ref: r.ref, description: r.description, quantity: r.pending, ordered: r.ordered })),
    },
    pending: source.rows,
    notes: notes.map(serialize),
  })
}
