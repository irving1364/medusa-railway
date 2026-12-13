import { model } from "@medusajs/framework/utils"

/**
 * Expediente técnico (ETP): design and manufacturing memory of one catalogue product. One per product; the
 * product's variants live inside it (design dimensions per variant, pieces that apply to some variants only).
 * Product title/handle/thumbnail are cached so the list does not need the product module.
 * JSON shapes: design = { tolerance, finish, notes, dims: { [variant_id]: { length, width, height, load, weight } } },
 * custom = Field[], sections = { id, name, fields: Field[] }[], files / design_files = File[] (see service).
 */
const EngDossier = model.define("eng_dossier", {
  id: model.id({ prefix: "edos" }).primaryKey(),
  product_id: model.text().unique(),
  product_title: model.text().searchable(),
  product_handle: model.text().nullable(),
  thumbnail: model.text().nullable(),
  /** MED / VET / TEC, from the product category code */
  line: model.text().nullable(),
  code: model.text().searchable().nullable(),
  /** review and approved are set by the revision flow (phase 3), not by hand */
  status: model.enum(["idea", "development", "prototype", "review", "approved", "obsolete"]).default("development"),
  rev: model.text().default("00"),
  owner: model.text().nullable(),
  intended_use: model.text().nullable(),
  purpose: model.text().nullable(),
  need: model.text().nullable(),
  environment: model.text().nullable(),
  requirements: model.text().nullable(),
  restrictions: model.text().nullable(),
  design: model.json().nullable(),
  design_files: model.json().nullable(),
  custom: model.json().nullable(),
  sections: model.json().nullable(),
  files: model.json().nullable(),
  /** Last person who changed the dossier or any of its parts */
  actor_email: model.text().nullable(),
  metadata: model.json().nullable(),
})

export default EngDossier
