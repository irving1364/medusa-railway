import type { AuthenticatedMedusaRequest } from "@medusajs/framework/http"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import { DELIVERY_MODULE } from "../../../modules/delivery"
import type DeliveryModuleService from "../../../modules/delivery/service"
import { roundQty, type DeliveryCompany, type DeliveryLine } from "../../../modules/delivery/service"
import type { QuoteLine } from "../../../modules/quote/service"
import { actorEmail, quoteService } from "../quotes/helpers"
import { workshopService } from "../workshop/helpers"

export type Loose = Record<string, any>
export { actorEmail }

export const deliveryService = (req: { scope: any }) => req.scope.resolve(DELIVERY_MODULE) as DeliveryModuleService

const fail = (message: string) => new MedusaError(MedusaError.Types.INVALID_DATA, message)
const today = () => new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10)
const lineId = () => `dl_${Math.random().toString(36).slice(2, 10)}`
/** Key of the line that delivers a workshop order not linked to a quote line. */
export const woKey = (id: string) => `wo_${id}`

export const serialize = (n: Loose) => ({
  ...n,
  lines: ((n.lines || []) as DeliveryLine[]).map((l) => ({ ...l, quantity: Number(l.quantity) || 0, ordered: l.ordered === null || l.ordered === undefined ? null : Number(l.ordered) })),
  units: roundQty(((n.lines || []) as DeliveryLine[]).reduce((t, l) => t + (Number(l.quantity) || 0), 0)),
})

export interface PendingRow { source_line_id: string; ref: string | null; description: string; ordered: number; delivered: number; pending: number }
export interface Source { company: DeliveryCompany; customer_id: string | null; client_name: string; client_ruc: string | null; quote_id: string | null; quote_number: string | null; work_order_id: string | null; work_order_number: string | null; rows: PendingRow[]; quote?: Loose; order?: Loose }

async function fiscalOf(req: { scope: any }, customerId: string | null): Promise<string | null> {
  if (!customerId) return null
  try {
    const c = await req.scope.resolve(Modules.CUSTOMER).retrieveCustomer(customerId)
    const m = (c.metadata || {}) as Loose
    return m.ruc ? `${m.ruc}${m.dv ? ` DV ${m.dv}` : ""}` : null
  } catch { return null }
}

/**
 * What a workshop order asks to deliver and what is still pending, adding up every note that is not cancelled
 * (`except` leaves out the note being edited). Delivery notes are only made from workshop orders; when the order
 * comes from a quote, the note carries the quote number and never exceeds what that quote line still has pending.
 */
export async function sourceOf(req: { scope: any }, ref: { work_order_id?: string | null }, except?: string): Promise<Source> {
  const ds = deliveryService(req)
  if (ref.work_order_id) {
    const order = await workshopService(req).retrieveWorkOrder(ref.work_order_id)
    if (order.stage === "cancelled") throw fail(`La orden ${order.number} está cancelada`)
    const quoteLineId = (order.metadata as Loose | null)?.quote_line_id ? String((order.metadata as Loose).quote_line_id) : null
    let quote: Loose | null = null
    if (order.quote_id) { try { quote = await quoteService(req).retrieveQuote(order.quote_id) } catch { quote = null } }
    const qline = quote && quoteLineId ? ((quote.lines || []) as QuoteLine[]).find((l) => l.id === quoteLineId) : null
    const key = qline ? qline.id : woKey(order.id)
    const ordered = Number(order.quantity) || 1
    // Delivered for this order: its own notes; for a quote line, also notes made directly from the quote
    const own = await ds.delivered({ work_order_id: order.id }, except)
    const delivered = own.byLine.get(key) || 0
    let pending = roundQty(Math.max(0, ordered - delivered))
    if (qline && quote) {
      // Never more than what the quote line still has pending (it may also be delivered straight from the quote)
      const fromQuote = (await ds.delivered({ quote_id: quote.id }, except)).byLine.get(qline.id) || 0
      pending = Math.min(pending, roundQty(Math.max(0, (Number(qline.quantity) || 0) - fromQuote)))
    }
    return {
      company: order.company as DeliveryCompany, customer_id: order.customer_id || quote?.customer_id || null,
      client_name: quote?.customer_company || order.client_name || quote?.customer_name || "", client_ruc: quote?.customer_ruc || (await fiscalOf(req, order.customer_id)),
      quote_id: order.quote_id || null, quote_number: order.quote_number || quote?.number || null, work_order_id: order.id, work_order_number: order.number,
      rows: [{ source_line_id: key, ref: qline?.ref || null, description: qline?.title || order.title, ordered, delivered, pending }],
      order,
    }
  }
  throw fail("La nota de entrega se crea desde una orden de taller")
}

/** Lines from the body: trimmed, positive quantities; `ordered` comes from the source, never from the client. */
export function normaliseLines(input: Loose[] | undefined, rows: PendingRow[]): DeliveryLine[] {
  const byKey = new Map(rows.map((r) => [r.source_line_id, r]))
  return (input || []).map((l) => {
    const src = l.source_line_id && byKey.has(String(l.source_line_id)) ? byKey.get(String(l.source_line_id))! : null
    return {
      id: String(l.id || lineId()),
      source_line_id: src ? src.source_line_id : null,
      ref: String(l.ref ?? src?.ref ?? "").trim() || null,
      description: String(l.description ?? src?.description ?? "").trim(),
      quantity: roundQty(Number(l.quantity) || 0),
      ordered: src ? src.ordered : null,
    }
  }).filter((l) => l.description && l.quantity > 0)
}

/** Refuses to deliver more than what is pending on each source line, and tells whether the source is now complete. */
export function checkQuantities(lines: DeliveryLine[], rows: PendingRow[]): "complete" | "partial" {
  if (!lines.length) throw fail("Agregue al menos una línea con cantidad")
  const sum = new Map<string, number>()
  for (const l of lines) if (l.source_line_id) sum.set(l.source_line_id, roundQty((sum.get(l.source_line_id) || 0) + l.quantity))
  for (const r of rows) {
    const q = sum.get(r.source_line_id) || 0
    if (q > r.pending + 1e-9) throw fail(`«${r.description}»: ${r.delivered ? `ya se entregaron ${r.delivered} de ${r.ordered}; quedan ${r.pending}` : `se pidieron ${r.ordered}`}. No se pueden entregar ${q}.`)
  }
  if (!rows.length) return "complete"
  return rows.every((r) => r.delivered + (sum.get(r.source_line_id) || 0) >= r.ordered - 1e-9) ? "complete" : "partial"
}

/** Body → columns (only known fields). */
export function bodyToRow(body: Loose): Loose {
  const row: Loose = {}
  for (const k of ["delivery_date", "client_name", "client_ruc", "place", "customer_po", "observations", "delivered_by", "received_by", "customer_id"]) {
    if (k in body) row[k] = typeof body[k] === "string" ? body[k].trim() || null : body[k] ?? null
  }
  if (row.delivery_date === null) row.delivery_date = today()
  if ("client_name" in row && !row.client_name) throw fail("Indique el cliente")
  return row
}

export { today }
export type { AuthenticatedMedusaRequest }
