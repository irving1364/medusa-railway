import { sdk } from "./sdk"

export type Level = "ok" | "warning" | "critical" | "unknown"

export interface Check {
  key: string
  group: "cost" | "service" | "volume" | "local"
  title: string
  service: string | null
  used: number
  limit: number
  unit: string
  pct: number
  level: Level
  advice: string | null
}

export interface ServiceStat {
  id: string
  name: string
  memory: { current_gb: number | null; peak_gb: number | null; limit_gb: number | null }
  cpu: { current: number | null; peak: number | null; limit: number | null }
  volumes: { name: string; mount: string | null; used_mb: number; size_mb: number }[]
}

export interface MonitorStatus {
  checked_at: string
  level: Level
  railway: {
    connected: boolean
    error: string | null
    plan: string | null
    period: { start: string; end: string } | null
    current_usd: number | null
    estimated_usd: number | null
    breakdown: { label: string; usd: number }[]
    usage_limit: { soft: number | null; hard: number | null } | null
    services: ServiceStat[]
  }
  local: { rss_mb: number; container_used_mb: number | null; container_limit_mb: number | null; uploads_mb: number | null; database_mb: number | null; uptime_s: number; node: string }
  checks: Check[]
}

export interface MonitorSettings {
  recipients: string[]
  email_enabled: boolean
  warn_pct: number
  crit_pct: number
  included_usd: number
}

export interface ServerOverview {
  status: MonitorStatus
  settings: MonitorSettings
  alerts: Record<string, { level: Level; at: string }>
  last_run: string | null
  token_configured: boolean
  email_configured: boolean
}

export const getServer = (fresh = false) => sdk.client.fetch<ServerOverview>(`/admin/server${fresh ? "?fresh=1" : ""}`)
export const checkServer = () => sdk.client.fetch<{ status: MonitorStatus; raised: string[]; sent: { email: boolean; feed: boolean; error: string | null } | null }>("/admin/server/check", { method: "POST" })
export const saveServerSettings = (body: Partial<MonitorSettings>) => sdk.client.fetch<{ settings: MonitorSettings }>("/admin/server/settings", { method: "POST", body })
export const testServerAlert = () => sdk.client.fetch<{ sent: { email: boolean; feed: boolean; error: string | null }; recipients: string[] }>("/admin/server/test", { method: "POST" })

export const LEVEL: Record<Level, { label: string; color: "green" | "orange" | "red" | "grey"; bar: string }> = {
  ok: { label: "Bien", color: "green", bar: "bg-ui-tag-green-icon" },
  warning: { label: "Aviso", color: "orange", bar: "bg-ui-tag-orange-icon" },
  critical: { label: "Crítico", color: "red", bar: "bg-ui-tag-red-icon" },
  unknown: { label: "Sin datos", color: "grey", bar: "bg-ui-tag-neutral-icon" },
}

export const errorMessage = (e: unknown, fallback: string) => (e && typeof e === "object" && "message" in e && typeof (e as { message: unknown }).message === "string" ? (e as { message: string }).message : fallback)

export const usd = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `$${n.toFixed(2)}`)
export const size = (mb: number | null | undefined) => (mb === null || mb === undefined ? "—" : mb >= 1000 ? `${(mb / 1000).toFixed(mb >= 10000 ? 0 : 2)} GB` : `${Math.round(mb)} MB`)
export const gbSize = (gb: number | null | undefined) => (gb === null || gb === undefined ? "—" : size(gb * 1000))
export const vcpu = (n: number | null | undefined) => (n === null || n === undefined ? "—" : n < 0.01 ? "< 0.01" : n.toFixed(2))
export const fmtDateTime = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString("es-PA", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—")
export const fmtDate = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("es-PA", { day: "2-digit", month: "short" }) : "—")
export const uptime = (s: number) => {
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60)
  return d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : `${m} min`
}
