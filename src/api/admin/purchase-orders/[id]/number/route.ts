import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { logEvent, purchaseService, serialize, type Loose } from "../../../purchases/helpers"

/**
 * POST /admin/purchase-orders/:id/number — renumbers an order (e.g. to continue the paper or Odoo sequence).
 * Accepts "26" or "P00026"; the company prefix and 5 digits are applied. If the new number is at or past the
 * counter, the counter moves to the following one, so the next order continues the sequence.
 */
export async function POST(req: AuthenticatedMedusaRequest<{ number: string }>, res: MedusaResponse) {
  const service = purchaseService(req)
  const order = await service.retrievePurchaseOrder(req.params.id)
  const profile = await service.profileFor(order.company as "fabmetal" | "karven")
  const prefix = String(profile.number_prefix || "")
  const raw = req.validatedBody.number.trim().toUpperCase()
  const digits = raw.startsWith(prefix.toUpperCase()) ? raw.slice(prefix.length) : raw
  if (!/^\d{1,9}$/.test(digits) || Number(digits) < 1) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, `Escriba solo el número (ej. 26) o el número completo (ej. ${prefix}00026)`)
  }
  const seq = Number(digits)
  const number = `${prefix}${String(seq).padStart(5, "0")}`
  if (number === order.number) { res.json({ order: serialize(order), next_number: Number(profile.next_number) }); return }

  // Numbers are never reused, not even those of deleted orders
  const clash = await service.listPurchaseOrders({ number }, { withDeleted: true, select: ["id", "deleted_at"] } as Loose)
  if (clash.some((o) => o.id !== order.id)) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, `El número ${number} ya ${clash.some((o) => o.deleted_at) ? "lo usó una orden eliminada" : "está en uso"}`)
  }

  const previous = order.number
  const updated = await service.updatePurchaseOrders({ id: order.id, number } as Loose)
  let next = Number(profile.next_number) || 1
  if (seq >= next) {
    next = seq + 1
    await service.updatePurchaseProfiles({ id: profile.id, next_number: next } as Loose)
  }
  await logEvent(req, order.id, "renumbered", `Número cambiado de ${previous} a ${number}`, { from: previous, to: number })
  res.json({ order: serialize(updated), next_number: next })
}
