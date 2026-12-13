import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { purchaseService } from "../../../../purchases/helpers"
import { actorEmail, assertEditable, engService, fail, nextSort, serializeBom, type Loose } from "../../../helpers"

/**
 * POST /admin/engineering/dossiers/:id/bom — new material line. With item_id the name and unit come from the
 * Compras item (quantity is in that unit); otherwise a free line with its own name and unit.
 */
export async function POST(req: AuthenticatedMedusaRequest<Loose>, res: MedusaResponse) {
  const service = engService(req)
  const dossier = await assertEditable(req, req.params.id)
  const body = req.validatedBody
  let item: Loose | null = null
  if (body.item_id) {
    item = await purchaseService(req).retrievePurchaseItem(body.item_id).catch(() => null)
    if (!item) throw fail("El material de Compras ya no existe")
  }
  const siblings = await service.listEngBomLines({ dossier_id: dossier.id }, { select: ["id", "sort_order"] })
  const line = await service.createEngBomLines({
    dossier_id: dossier.id, item_id: item?.id || null,
    name: item ? item.name : String(body.name).trim(), unit: item ? item.unit || "Unidades" : body.unit || "Unidades",
    quantity: body.quantity, waste_pct: body.waste_pct ?? null, variant_ids: body.variant_ids?.length ? body.variant_ids : null,
    use: body.use || null, sort_order: body.sort_order ?? nextSort(siblings),
  } as Loose)
  await service.touch(dossier.id, await actorEmail(req))
  res.status(201).json({ line: serializeBom(line, item) })
}
