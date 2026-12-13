import { model } from "@medusajs/framework/utils"

/** Prueba técnica / criterio de aceptación with its result and evidence. */
const EngTest = model.define("eng_test", {
  id: model.id({ prefix: "etest" }).primaryKey(),
  dossier_id: model.text().index(),
  name: model.text(),
  method: model.text().nullable(),
  criterion: model.text().nullable(),
  result: model.text().nullable(),
  state: model.enum(["pending", "pass", "fail", "na"]).default("pending"),
  owner: model.text().nullable(),
  tested_on: model.text().nullable(),
  files: model.json().nullable(),
  sort_order: model.number().default(0),
})

export default EngTest
