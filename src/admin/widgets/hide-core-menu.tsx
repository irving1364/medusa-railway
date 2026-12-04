import { defineWidgetConfig } from "@medusajs/admin-sdk"

/**
 * Hides Medusa's own sidebar entries that the client does not use (only Orders stays).
 * The pages still exist and open from links: this only declutters the menu.
 * Widget modules are imported when the admin boots, so the style is injected on every page;
 * the widget itself renders nothing.
 */
const HIDDEN = ["products", "inventory", "customers", "promotions", "price-lists"]

if (typeof document !== "undefined" && !document.getElementById("karven-hide-core-menu")) {
  const style = document.createElement("style")
  style.id = "karven-hide-core-menu"
  style.textContent = HIDDEN.map((p) => `nav > div.px-3:has(a[href$="/${p}"])`).join(",\n") + " { display: none !important; }"
  document.head.appendChild(style)
}

const HideCoreMenu = () => null

export const config = defineWidgetConfig({ zone: "order.list.before" })

export default HideCoreMenu
