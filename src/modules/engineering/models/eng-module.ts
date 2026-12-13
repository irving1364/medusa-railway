import { model } from "@medusajs/framework/utils"

/** Subconjunto técnico of a dossier (Estructura, Gavetas, Tapicería…): its own fields, instructions and files; holds pieces. */
const EngModule = model.define("eng_module", {
  id: model.id({ prefix: "emod" }).primaryKey(),
  dossier_id: model.text().index(),
  name: model.text(),
  /** Template it was created from (name), for reference */
  template: model.text().nullable(),
  fields: model.json().nullable(),
  notes: model.text().nullable(),
  files: model.json().nullable(),
  sort_order: model.number().default(0),
})

export default EngModule
