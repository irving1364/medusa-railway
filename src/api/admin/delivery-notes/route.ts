import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import type { DeliveryCompany } from "../../../modules/delivery/service"
import { actorEmail, bodyToRow, checkQuantities, deliveryService, normaliseLines, serialize, sourceOf, today, type Loose } from "./helpers"

/** GET /admin/delivery-notes?company=&status=&customer_id=&quote_id=&work_order_id=&q=&limit=&offset= */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const q = req.query as Record<string, string | undefined>
  const filters: Loose = {}
  for (const k of ["company", "status", "customer_id", "quote_id", "work_order_id"]) if (q[k]) filters[k] = q[k]
  if (q.q?.trim()) filters.$or = [{ number: { $ilike: `%${q.q.trim()}%` } }, { client_name: { $ilike: `%${q.q.trim()}%` } }, { quote_number: { $ilike: `%${q.q.trim()}%` } }, { work_order_number: { $ilike: `%${q.q.trim()}%` } }]
  const limit = Math.min(Number(q.limit) || 50, 200)
  const offset = Number(q.offset) || 0
  const [notes, count] = await deliveryService(req).listAndCountDeliveryNotes(filters, { order: { created_at: "DESC" }, take: limit, skip: offset } as Loose)
  res.json({ notes: notes.map(serialize), count, limit, offset })
}

/** POST /admin/delivery-notes — new note for a workshop order; the lines are checked against what is still pending. */
export async function POST(req: AuthenticatedMedusaRequest<Loose>, res: MedusaResponse) {
  const body = req.validatedBody
  const service = deliveryService(req)
  const source = await sourceOf(req, { work_order_id: body.work_order_id })
  const company = source.company as DeliveryCompany
  const lines = normaliseLines(body.lines, source.rows)
  const scope = checkQuantities(lines, source.rows)
  const row = bodyToRow(body)
  const client_name = row.client_name || source.client_name
  if (!client_name) throw new MedusaError(MedusaError.Types.INVALID_DATA, "Indique el cliente")
  const note = await service.createDeliveryNotes({
    number: await service.nextNumber(company), company, status: "draft",
    delivery_date: row.delivery_date || today(),
    ...row,
    client_name, client_ruc: row.client_ruc ?? source.client_ruc ?? null,
    customer_id: source.customer_id, quote_id: source.quote_id, quote_number: source.quote_number,
    work_order_id: source.work_order_id, work_order_number: source.work_order_number,
    lines, scope, actor_email: await actorEmail(req),
  } as Loose)
  res.status(201).json({ note: serialize(note) })
}
