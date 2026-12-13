import { model } from "@medusajs/framework/utils"

/**
 * An approved revision of a dossier: a frozen copy (snapshot) of everything it contained when it was approved
 * (dossier, product variants, modules, pieces, BOM, processes, tests, notes). Never edited or deleted by the API.
 */
const EngRevision = model.define("eng_revision", {
  id: model.id({ prefix: "erev" }).primaryKey(),
  dossier_id: model.text().index(),
  rev: model.text(),
  /** Why this revision was made ("Emisión inicial" for REV 00) */
  reason: model.text().nullable(),
  snapshot: model.json(),
  submitted_by: model.text().nullable(),
  submitted_at: model.dateTime().nullable(),
  approved_by: model.text().nullable(),
  approved_at: model.dateTime(),
  /** Comment of the approver */
  note: model.text().nullable(),
})

export default EngRevision
