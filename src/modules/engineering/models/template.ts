import { model } from "@medusajs/framework/utils"

/** Plantilla de módulo: a name and the reference fields a new module of that kind starts with. */
const EngTemplate = model.define("eng_template", {
  id: model.id({ prefix: "etpl" }).primaryKey(),
  name: model.text().unique(),
  fields: model.json(),
  sort_order: model.number().default(0),
})

export default EngTemplate
