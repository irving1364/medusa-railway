import { model } from "@medusajs/framework/utils"

/**
 * Línea de la lista de materiales (BOM): quantity per ONE finished unit, in the unit of the Compras item.
 * `item_id` points to purchase_item (stock, "comprar lo que falta"); without it the line is free text and only
 * reaches a workshop order as a checklist line. `waste_pct` adds scrap when the materials go to an order.
 * `variant_ids` null = every variant. Numbers are numeric columns (decimals), read with Number().
 */
const EngBomLine = model.define("eng_bom_line", {
  id: model.id({ prefix: "ebom" }).primaryKey(),
  dossier_id: model.text().index(),
  item_id: model.text().nullable(),
  name: model.text(),
  unit: model.text().default("Unidades"),
  quantity: model.number().default(1),
  waste_pct: model.number().nullable(),
  variant_ids: model.json().nullable(),
  use: model.text().nullable(),
  sort_order: model.number().default(0),
})

export default EngBomLine
