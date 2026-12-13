import { model } from "@medusajs/framework/utils"

/** Pieza of a module. `variant_ids` null = every variant of the product; otherwise only those variants use it. */
const EngPiece = model.define("eng_piece", {
  id: model.id({ prefix: "epiece" }).primaryKey(),
  dossier_id: model.text().index(),
  module_id: model.text().index(),
  name: model.text(),
  code: model.text().nullable(),
  location: model.text().nullable(),
  material: model.text().nullable(),
  quantity: model.number().default(1),
  variant_ids: model.json().nullable(),
  cut: model.text().nullable(),
  finished: model.text().nullable(),
  bends: model.text().nullable(),
  holes: model.text().nullable(),
  join_method: model.text().nullable(),
  tolerance: model.text().nullable(),
  notes: model.text().nullable(),
  fields: model.json().nullable(),
  files: model.json().nullable(),
  sort_order: model.number().default(0),
})

export default EngPiece
