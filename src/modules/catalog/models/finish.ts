import { model } from "@medusajs/framework/utils"

/**
 * Colour/finish palette offered on the web ("Colores y acabados"): structure paint (RAL) and upholstery.
 * Each product chooses which ones apply in metadata.finishes; the web shows them as swatches.
 */
const Finish = model.define("finish", {
  id: model.id({ prefix: "fin" }).primaryKey(),
  group: model.enum(["structure", "upholstery"]),
  name: model.text().searchable(),
  /** Reference shown next to the name, e.g. "RAL 9016" */
  code: model.text().nullable(),
  /** Swatch colour (#rrggbb) */
  hex: model.text(),
  /** Bare metal (stainless steel): the swatch is drawn with a brushed-metal gradient */
  metallic: model.boolean().default(false),
  /** Short line under the name, e.g. "Institucional y atemporal." */
  description: model.text().nullable(),
  /** Shown as "Costo adicional" on the web */
  extra_cost: model.boolean().default(false),
  /** Companies (codes) whose web offers this colour, e.g. ["karven"]. Column default set in Migration20261228100000. */
  companies: model.json().nullable(),
  active: model.boolean().default(true),
  sort_order: model.number().default(0),
})

export default Finish
