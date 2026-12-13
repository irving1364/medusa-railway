import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { textField } from "../../../../../../modules/engineering/service"
import { actorEmail, assertEditable, engService, fail, nextSort, serializeModule, type Loose } from "../../../helpers"

/** POST /admin/engineering/dossiers/:id/modules { name?, template_id? } — new module, with the template's reference fields. */
export async function POST(req: AuthenticatedMedusaRequest<{ name?: string; template_id?: string | null }>, res: MedusaResponse) {
  const service = engService(req)
  const dossier = await assertEditable(req, req.params.id)
  const { name, template_id } = req.validatedBody
  const template = template_id ? await service.retrieveEngTemplate(template_id).catch(() => null) : null
  if (template_id && !template) throw fail("La plantilla ya no existe")
  const finalName = name?.trim() || template?.name
  if (!finalName) throw fail("Indique el nombre del módulo o elija una plantilla")
  const siblings = await service.listEngModules({ dossier_id: dossier.id }, { select: ["id", "sort_order"] })
  const module = await service.createEngModules({
    dossier_id: dossier.id, name: finalName, template: template?.name || null,
    fields: ((template?.fields as string[] | undefined) || []).map(textField), notes: null, files: [], sort_order: nextSort(siblings),
  } as Loose)
  const actor = await actorEmail(req)
  await service.touch(dossier.id, actor)
  res.status(201).json({ module: serializeModule(module) })
}
