import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { deliveryService, type Loose } from "../../delivery-notes/helpers"

/** POST /admin/delivery-profiles/:company — prefix, next number (to continue a paper sequence), form code and revision. */
export async function POST(req: AuthenticatedMedusaRequest<Loose>, res: MedusaResponse) {
  const company = req.params.company
  if (company !== "fabmetal" && company !== "karven") throw new MedusaError(MedusaError.Types.INVALID_DATA, "Empresa desconocida")
  const service = deliveryService(req)
  const profile = await service.profileFor(company)
  const updated = await service.updateDeliveryProfiles({ id: profile.id, ...req.validatedBody } as Loose)
  res.json({ profile: { ...updated, next_number: Number(updated.next_number) || 1 } })
}
