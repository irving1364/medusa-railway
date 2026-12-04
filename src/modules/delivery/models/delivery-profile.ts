import { model } from "@medusajs/framework/utils"

/** Per-company numbering and form code of the delivery notes. */
const DeliveryProfile = model.define("delivery_profile", {
  id: model.id({ prefix: "dprof" }).primaryKey(),
  company: model.enum(["fabmetal", "karven"]).unique(),
  number_prefix: model.text().default("NE-"),
  next_number: model.number().default(1),
  /** Printed in the footer, e.g. "FM-NE-01 | Rev. 01" */
  form_code: model.text().default("FM-NE-01"),
  form_rev: model.text().default("01"),
})

export default DeliveryProfile
