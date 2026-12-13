import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { engService, notAllowed, type Loose } from "../../helpers"

/** POST /admin/engineering/templates/:id — changing a template does not change modules already created from it. */
export async function POST(req: AuthenticatedMedusaRequest<Loose>, res: MedusaResponse) {
  const service = engService(req)
  const template = await service.retrieveEngTemplate(req.params.id)
  const body = { ...req.validatedBody }
  if (body.name) {
    body.name = String(body.name).trim()
    const all = await service.templates()
    if (all.some((t) => t.id !== template.id && t.name.toLowerCase() === body.name.toLowerCase())) throw notAllowed(`Ya existe la plantilla «${body.name}»`)
  }
  res.json({ template: await service.updateEngTemplates({ id: template.id, ...body } as Loose) })
}

/** DELETE /admin/engineering/templates/:id — modules created from it stay as they are. */
export async function DELETE(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const service = engService(req)
  const template = await service.retrieveEngTemplate(req.params.id)
  await service.softDeleteEngTemplates([template.id])
  res.json({ id: template.id, object: "eng_template", deleted: true })
}
