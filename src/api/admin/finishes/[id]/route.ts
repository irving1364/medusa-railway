import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CATALOG_MODULE } from "../../../../modules/catalog"
import type CatalogModuleService from "../../../../modules/catalog/service"
import type { FinishInput } from "../validators"

type Loose = Record<string, any>

/** POST /admin/finishes/:id — edit name, code, swatch, description, extra cost, order or active flag. */
export async function POST(req: AuthenticatedMedusaRequest<Partial<FinishInput>>, res: MedusaResponse) {
  const service = req.scope.resolve(CATALOG_MODULE) as CatalogModuleService
  const body = req.validatedBody
  const current = await service.retrieveFinish(req.params.id)
  if (body.name) {
    const clash = await service.listFinishes({ group: body.group || current.group, name: { $ilike: body.name } })
    if (clash.some((f) => f.id !== current.id)) {
      res.status(400).json({ type: "invalid_data", message: `Ya existe el color "${body.name}" en este grupo` })
      return
    }
  }
  const finish = await service.updateFinishes({ id: current.id, ...body } as Loose)
  res.json({ finish })
}

/**
 * DELETE /admin/finishes/:id — removes the colour from the palette. Products that listed it simply stop
 * showing it; quotes and orders keep the name they were sent with.
 */
export async function DELETE(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(CATALOG_MODULE) as CatalogModuleService
  await service.softDeleteFinishes([req.params.id])
  res.json({ id: req.params.id, object: "finish", deleted: true })
}
