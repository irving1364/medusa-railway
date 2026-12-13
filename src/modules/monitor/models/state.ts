import { model } from "@medusajs/framework/utils"

/** Small key/value store of the server monitor: "settings" (recipients, thresholds) and "alerts" (last level notified per check). */
const MonitorState = model.define("monitor_state", {
  id: model.id({ prefix: "mon" }).primaryKey(),
  key: model.text().unique(),
  data: model.json(),
})

export default MonitorState
