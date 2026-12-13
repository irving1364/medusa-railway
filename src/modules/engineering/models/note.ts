import { model } from "@medusajs/framework/utils"

/** Apunte de ingeniería (idea, problema, decisión técnica…): Desarrollo shows some types, Bitácora all of them. */
const EngNote = model.define("eng_note", {
  id: model.id({ prefix: "enote" }).primaryKey(),
  dossier_id: model.text().index(),
  type: model.text(),
  state: model.text().default("Pendiente"),
  title: model.text(),
  body: model.text().nullable(),
  files: model.json().nullable(),
  actor_email: model.text().nullable(),
})

export default EngNote
