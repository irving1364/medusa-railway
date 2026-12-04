import { model } from "@medusajs/framework/utils"

/**
 * Nota de entrega (form FM-NE-01): what was handed to the customer, always made from a workshop order (which
 * may come from a quote). Lines are JSON: { id, source_line_id, ref, description, quantity, ordered }.
 * `source_line_id` is the quote line the order delivers (or "wo_<order id>"), so partial deliveries add up.
 */
const DeliveryNote = model.define("delivery_note", {
  id: model.id({ prefix: "dnote" }).primaryKey(),
  number: model.text().unique(),
  company: model.enum(["fabmetal", "karven"]),
  /** draft = prepared, not yet received · delivered = received by the customer · cancelled */
  status: model.enum(["draft", "delivered", "cancelled"]).default("draft"),
  delivery_date: model.text(),
  customer_id: model.text().nullable(),
  client_name: model.text().searchable(),
  client_ruc: model.text().nullable(),
  place: model.text().nullable(),
  quote_id: model.text().nullable(),
  quote_number: model.text().nullable(),
  work_order_id: model.text().nullable(),
  work_order_number: model.text().nullable(),
  /** The customer's own purchase order, "si aplica" */
  customer_po: model.text().nullable(),
  lines: model.json(),
  /** complete / partial against what was ordered (all notes of the source added up) */
  scope: model.enum(["complete", "partial"]).default("complete"),
  observations: model.text().nullable(),
  delivered_by: model.text().nullable(),
  received_by: model.text().nullable(),
  received_at: model.dateTime().nullable(),
  /** Photo or scan of the signed paper */
  signed_url: model.text().nullable(),
  signed_file_id: model.text().nullable(),
  actor_email: model.text().nullable(),
  metadata: model.json().nullable(),
})

export default DeliveryNote
