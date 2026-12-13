import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { MONITOR_MODULE } from "../../../../modules/monitor"
import type MonitorModuleService from "../../../../modules/monitor/service"
import type { MonitorSettings } from "../../../../modules/monitor/service"

/** POST /admin/server/settings — who receives the alerts and at which percentage they fire. */
export async function POST(req: AuthenticatedMedusaRequest<Partial<MonitorSettings>>, res: MedusaResponse) {
  const service = req.scope.resolve(MONITOR_MODULE) as MonitorModuleService
  const next = { ...(await service.settings()), ...req.validatedBody }
  if (next.recipients) next.recipients = [...new Set(next.recipients.map((r) => r.toLowerCase()))]
  if (next.crit_pct <= next.warn_pct) throw new MedusaError(MedusaError.Types.INVALID_DATA, "El nivel crítico debe ser mayor que el de aviso")
  await service.write("settings", next)
  res.json({ settings: next })
}
