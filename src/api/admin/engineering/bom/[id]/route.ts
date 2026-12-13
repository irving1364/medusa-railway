import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { purchaseService } from "../../../purchases/helpers"
import { actorEmail, assertEditable, engService, fail, serializeBom, type Loose } from "../../helpers"

/** POST /admin/engineering/bom/:id — changing the item brings its name and unit. */
export async function POST(req: AuthenticatedMedusaRequest<Loose>, res: MedusaResponse) {
  const service = engService(req)
  const before = await service.retrieveEngBomLine(req.params.id)
  await assertEditable(req, before.dossier_id)
  const body = { ...req.validatedBody }
  if ("variant_ids" in body) body.variant_ids = body.variant_ids?.length ? body.variant_ids : null
  const itemId = "item_id" in body ? body.item_id || null : before.item_id
  let item: Loose | null = null
  if (itemId) {
    item = await purchaseService(req).retrievePurchaseItem(itemId).catch(() => null)
    if (!item && "item_id" in body) throw fail("El material de Compras ya no existe")
  }
  if ("item_id" in body) {
    if (item) { body.name = item.name; body.unit = item.unit || "Unidades" }
    else if (!body.name?.trim()) body.name = before.name // unlinking keeps the name as free text
  } else if (item) { delete body.name; delete body.unit } // linked lines take name and unit from Compras
  const line = await service.updateEngBomLines({ id: before.id, ...body } as Loose)
  await service.touch(before.dossier_id, await actorEmail(req))
  res.json({ line: serializeBom(line, item) })
}

/** DELETE /admin/engineering/bom/:id */
export async function DELETE(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const service = engService(req)
  const line = await service.retrieveEngBomLine(req.params.id)
  await assertEditable(req, line.dossier_id)
  await service.softDeleteEngBomLines([line.id])
  await service.touch(line.dossier_id, await actorEmail(req))
  res.json({ id: line.id, object: "eng_bom_line", deleted: true })
}
