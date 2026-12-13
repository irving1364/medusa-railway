import { model } from "@medusajs/framework/utils"

/** Operación de la ruta de fabricación, in order. `hours` = expected time per finished unit (decimal). */
const EngProcess = model.define("eng_process", {
  id: model.id({ prefix: "eproc" }).primaryKey(),
  dossier_id: model.text().index(),
  name: model.text(),
  body: model.text().nullable(),
  hours: model.number().nullable(),
  tools: model.text().nullable(),
  files: model.json().nullable(),
  sort_order: model.number().default(0),
})

export default EngProcess
