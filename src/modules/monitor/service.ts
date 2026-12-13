import { MedusaService } from "@medusajs/framework/utils"
import MonitorState from "./models/state"

type Loose = Record<string, any>

export interface MonitorSettings {
  /** E-mails that receive the alerts */
  recipients: string[]
  email_enabled: boolean
  /** % of a limit that turns a check into a warning / critical */
  warn_pct: number
  crit_pct: number
  /** Usage included in the plan each billing period (Hobby: 5 USD) */
  included_usd: number
}
export const DEFAULT_SETTINGS: MonitorSettings = { recipients: [], email_enabled: true, warn_pct: 80, crit_pct: 95, included_usd: 5 }

class MonitorModuleService extends MedusaService({ MonitorState }) {
  async read<T>(key: string, fallback: T): Promise<T> {
    const [row] = await this.listMonitorStates({ key }, { take: 1 })
    return row ? ({ ...(fallback as Loose), ...(row.data as Loose) } as T) : fallback
  }

  async write(key: string, data: Loose) {
    const [row] = await this.listMonitorStates({ key }, { take: 1 })
    if (row) await this.updateMonitorStates({ id: row.id, data } as Loose)
    else await this.createMonitorStates({ key, data } as Loose)
  }

  settings() { return this.read<MonitorSettings>("settings", DEFAULT_SETTINGS) }
}

export default MonitorModuleService
