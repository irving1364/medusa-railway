import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { runMonitor } from "../../../../modules/monitor/collect"
import { MONITOR_MODULE } from "../../../../modules/monitor"
import type MonitorModuleService from "../../../../modules/monitor/service"

/** POST /admin/server/check — runs the checks now and sends the alerts that are due (same as the hourly job). */
export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const result = await runMonitor(req.scope)
  await (req.scope.resolve(MONITOR_MODULE) as MonitorModuleService).write("last_run", { at: new Date().toISOString() })
  res.json(result)
}
