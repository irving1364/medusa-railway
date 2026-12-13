import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { sendAlert } from "../../../../modules/monitor/collect"
import { MONITOR_MODULE } from "../../../../modules/monitor"
import type MonitorModuleService from "../../../../modules/monitor/service"

/** POST /admin/server/test — sends a test alert to the recipients and the admin bell. */
export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const settings = await (req.scope.resolve(MONITOR_MODULE) as MonitorModuleService).settings()
  const sent = await sendAlert(req.scope, { ...settings, email_enabled: true }, "Prueba: alertas del servidor", [
    "Este es un aviso de prueba del panel Servidor.",
    "Cuando algún recurso del plan de Railway pase el nivel de aviso o el crítico, llegará un correo como este.",
  ])
  res.json({ sent, recipients: settings.recipients })
}
