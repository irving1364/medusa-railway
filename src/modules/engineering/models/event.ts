import { model } from "@medusajs/framework/utils"

/** History of the revision flow of a dossier: submitted, returned, approved, new revision, obsolete. */
const EngEvent = model.define("eng_event", {
  id: model.id({ prefix: "eevt" }).primaryKey(),
  dossier_id: model.text().index(),
  action: model.text(),
  rev: model.text().nullable(),
  note: model.text().nullable(),
  actor_email: model.text().nullable(),
})

export default EngEvent
