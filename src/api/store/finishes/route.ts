import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CATALOG_MODULE } from "../../../modules/catalog"
import type CatalogModuleService from "../../../modules/catalog/service"

type Loose = Record<string, any>

/** GET /store/finishes — active colours of the palette. Products reference them by id in metadata.finishes. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(CATALOG_MODULE) as CatalogModuleService
  const rows = await service.listFinishes({ active: true }, { order: { group: "ASC", sort_order: "ASC", name: "ASC" } as Loose })
  const finishes = rows.map((f) => ({ id: f.id, group: f.group, name: f.name, code: f.code, hex: f.hex, metallic: f.metallic, description: f.description, extra_cost: f.extra_cost }))
  res.json({ finishes })
}
