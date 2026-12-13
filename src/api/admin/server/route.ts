import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { cachedStatus } from "../../../modules/monitor/collect"
import { MONITOR_MODULE } from "../../../modules/monitor"
import type MonitorModuleService from "../../../modules/monitor/service"

/** GET /admin/server — current status of the server against the plan (?fresh=1 skips the one-minute cache). */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MONITOR_MODULE) as MonitorModuleService
  const [status, settings, alerts, lastRun] = await Promise.all([
    cachedStatus(req.scope, req.query.fresh === "1"),
    service.settings(),
    service.read("alerts", {}),
    service.read<{ at: string | null }>("last_run", { at: null }),
  ])
  res.json({ status, settings, alerts, last_run: lastRun.at, token_configured: !!process.env.RAILWAY_API_TOKEN, email_configured: !!process.env.RESEND_API_KEY })
}
