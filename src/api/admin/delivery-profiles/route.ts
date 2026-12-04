import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { deliveryService } from "../delivery-notes/helpers"

/** GET /admin/delivery-profiles — numbering and form code of both companies (created with defaults on first use). */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const service = deliveryService(req)
  const profiles = await Promise.all((["fabmetal", "karven"] as const).map((c) => service.profileFor(c)))
  res.json({ profiles: profiles.map((p) => ({ ...p, next_number: Number(p.next_number) || 1 })) })
}
