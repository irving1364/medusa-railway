import type { MedusaContainer } from "@medusajs/framework/types"
import { runMonitor } from "../modules/monitor/collect"
import { MONITOR_MODULE } from "../modules/monitor"
import type MonitorModuleService from "../modules/monitor/service"

/** Every hour: compares Railway usage with the plan and notifies what got close to a limit. */
export default async function serverMonitor(container: MedusaContainer) {
  try {
    const { raised } = await runMonitor(container)
    await (container.resolve(MONITOR_MODULE) as MonitorModuleService).write("last_run", { at: new Date().toISOString() })
    if (raised.length) console.warn(`[monitor] avisos enviados: ${raised.join(", ")}`)
  } catch (e) {
    console.error("[monitor] falló la revisión del servidor", e)
  }
}

export const config = { name: "server-monitor", schedule: "7 * * * *" }
