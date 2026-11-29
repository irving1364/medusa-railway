import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CATALOG_MODULE } from "../../../modules/catalog"
import type CatalogModuleService from "../../../modules/catalog/service"
import type { FinishInput } from "./validators"

type Loose = Record<string, any>

export const FINISH_ORDER = { group: "ASC", sort_order: "ASC", name: "ASC" } as const

/** GET /admin/finishes — the whole palette (structure first, then upholstery), including inactive colours. */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(CATALOG_MODULE) as CatalogModuleService
  const finishes = await service.listFinishes({}, { order: FINISH_ORDER as Loose })
  res.json({ finishes })
}

/** POST /admin/finishes — adds a colour to a group. Names are unique within a group (case-insensitive). */
export async function POST(req: AuthenticatedMedusaRequest<FinishInput>, res: MedusaResponse) {
  const service = req.scope.resolve(CATALOG_MODULE) as CatalogModuleService
  const body = req.validatedBody
  const clash = await service.listFinishes({ group: body.group, name: { $ilike: body.name } })
  if (clash.length) {
    res.status(400).json({ type: "invalid_data", message: `Ya existe el color "${clash[0].name}" en este grupo` })
    return
  }
  const all = await service.listFinishes({ group: body.group }, { select: ["sort_order"] })
  const sort_order = body.sort_order ?? (all.reduce((m, r) => Math.max(m, r.sort_order || 0), 0) + 10)
  const finish = await service.createFinishes({ ...body, sort_order } as Loose)
  res.status(201).json({ finish })
}
