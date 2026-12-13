import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { engService, nextSort, notAllowed, type Loose } from "../helpers"

/** GET /admin/engineering/templates — module templates (the default list is created the first time). */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  res.json({ templates: await engService(req).templates() })
}

/** POST /admin/engineering/templates { name, fields } */
export async function POST(req: AuthenticatedMedusaRequest<Loose>, res: MedusaResponse) {
  const service = engService(req)
  const all = await service.templates()
  const name = String(req.validatedBody.name).trim()
  if (all.some((t) => t.name.toLowerCase() === name.toLowerCase())) throw notAllowed(`Ya existe la plantilla «${name}»`)
  const template = await service.createEngTemplates({ ...req.validatedBody, name, sort_order: req.validatedBody.sort_order ?? nextSort(all) } as Loose)
  res.status(201).json({ template })
}
