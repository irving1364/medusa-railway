import { readFile, readdir, stat } from "node:fs/promises"
import path from "node:path"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { MONITOR_MODULE } from "./index"
import type MonitorModuleService from "./service"
import type { MonitorSettings } from "./service"

type Loose = Record<string, any>
type Scope = { resolve: (key: string) => any }
export type Level = "ok" | "warning" | "critical" | "unknown"

/**
 * Railway Hobby prices (USD). Usage comes from Railway in units per minute (GB-minutes, vCPU-minutes);
 * a month is billed as 30 days = 43 200 minutes. Checked against `railway usage` on 2026-12-13 (same estimate).
 */
const MINUTES_PER_MONTH = 43_200
const PRICE: Record<string, { label: string; perUnit: number }> = {
  MEMORY_USAGE_GB: { label: "Memoria", perUnit: 10 / MINUTES_PER_MONTH },
  CPU_USAGE: { label: "CPU", perUnit: 20 / MINUTES_PER_MONTH },
  NETWORK_TX_GB: { label: "Tráfico de salida", perUnit: 0.05 },
  DISK_USAGE_GB: { label: "Discos (volúmenes)", perUnit: 0.15 / MINUTES_PER_MONTH },
  BACKUP_USAGE_GB: { label: "Respaldos", perUnit: 0.15 / MINUTES_PER_MONTH },
}
/** Hobby: a volume can grow up to 5 GB. */
export const HOBBY_MAX_VOLUME_MB = 5000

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
  id: string; name: string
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

/* ─── Railway public API ─── */

const RAILWAY_API = "https://backboard.railway.com/graphql/v2"
async function gql<T>(query: string, variables: Loose = {}): Promise<T> {
  const token = process.env.RAILWAY_API_TOKEN
  if (!token) throw new Error("Falta la variable RAILWAY_API_TOKEN")
  const res = await fetch(RAILWAY_API, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(15_000),
  })
  const body = (await res.json().catch(() => ({}))) as Loose
  if (!res.ok || body.errors?.length) throw new Error(body.errors?.[0]?.message || `Railway respondió ${res.status}`)
  return body.data as T
}

const last = (values: { ts: number; value: number }[]) => (values.length ? values[values.length - 1].value : null)
const peak = (values: { ts: number; value: number }[]) => (values.length ? Math.max(...values.map((v) => v.value)) : null)

async function railwayStatus(): Promise<MonitorStatus["railway"]> {
  const empty: MonitorStatus["railway"] = { connected: false, error: null, plan: null, period: null, current_usd: null, estimated_usd: null, breakdown: [], usage_limit: null, services: [] }
  const projectId = process.env.RAILWAY_PROJECT_ID
  const environmentId = process.env.RAILWAY_ENVIRONMENT_ID
  if (!process.env.RAILWAY_API_TOKEN) return { ...empty, error: "Sin token de Railway" }
  if (!projectId) return { ...empty, error: "El servidor no está corriendo en Railway (falta RAILWAY_PROJECT_ID)" }
  try {
    const since = new Date(Date.now() - 24 * 3600_000).toISOString()
    const data = await gql<Loose>(`query($p: String!, $e: String, $since: DateTime!) {
      project(id: $p) {
        workspaceId
        services { edges { node { id name } } }
        volumes { edges { node { name volumeInstances { edges { node { currentSizeMB sizeMB mountPath serviceId } } } } } }
      }
      metrics(projectId: $p, environmentId: $e, measurements: [MEMORY_USAGE_GB, MEMORY_LIMIT_GB, CPU_USAGE, CPU_LIMIT], startDate: $since, sampleRateSeconds: 900, groupBy: [SERVICE_ID]) { measurement tags { serviceId } values { ts value } }
    }`, { p: projectId, e: environmentId || null, since })
    // Railway answers "Not Authorized" when estimatedUsage shares a request with project, so it goes on its own.
    const usage = await gql<Loose>(`query($p: String!) {
      estimatedUsage(projectId: $p, measurements: [MEMORY_USAGE_GB, CPU_USAGE, NETWORK_TX_GB, DISK_USAGE_GB, BACKUP_USAGE_GB]) { measurement estimatedValue }
    }`, { p: projectId }).catch(() => null)
    const project = data.project as Loose
    const breakdown = ((usage?.estimatedUsage || []) as Loose[])
      .map((u) => ({ label: PRICE[u.measurement]?.label || u.measurement, usd: Math.round((Number(u.estimatedValue) || 0) * (PRICE[u.measurement]?.perUnit || 0) * 100) / 100 }))
      .filter((b) => b.usd > 0)
    const estimated = usage ? Math.round(breakdown.reduce((t, b) => t + b.usd, 0) * 100) / 100 : null
    const series = (data.metrics || []) as Loose[]
    const of = (serviceId: string, m: string) => (series.find((s) => s.measurement === m && s.tags?.serviceId === serviceId)?.values || []) as { ts: number; value: number }[]
    const volumes = ((project.volumes?.edges || []) as Loose[]).flatMap((v) => ((v.node.volumeInstances?.edges || []) as Loose[]).map((i) => ({ name: v.node.name, ...i.node })))
    const services: ServiceStat[] = ((project.services?.edges || []) as Loose[]).map(({ node }) => ({
      id: node.id, name: node.name,
      memory: { current_gb: last(of(node.id, "MEMORY_USAGE_GB")), peak_gb: peak(of(node.id, "MEMORY_USAGE_GB")), limit_gb: last(of(node.id, "MEMORY_LIMIT_GB")) },
      cpu: { current: last(of(node.id, "CPU_USAGE")), peak: peak(of(node.id, "CPU_USAGE")), limit: last(of(node.id, "CPU_LIMIT")) },
      volumes: volumes.filter((v) => v.serviceId === node.id).map((v) => ({ name: v.name, mount: v.mountPath || null, used_mb: Number(v.currentSizeMB) || 0, size_mb: Number(v.sizeMB) || 0 })),
    }))
    // Billing of the workspace (needs a token with access to the workspace; optional)
    let plan: string | null = null, period: MonitorStatus["railway"]["period"] = null, current: number | null = null, limit: MonitorStatus["railway"]["usage_limit"] = null
    try {
      const w = await gql<Loose>(`query($w: String!) { workspace(workspaceId: $w) { plan customer { currentUsage billingPeriod { start end } usageLimit { softLimit hardLimit } } } }`, { w: project.workspaceId })
      plan = w.workspace?.plan || null
      const c = w.workspace?.customer
      if (c) {
        current = Math.round((Number(c.currentUsage) || 0) * 100) / 100
        period = c.billingPeriod ? { start: c.billingPeriod.start, end: c.billingPeriod.end } : null
        limit = c.usageLimit ? { soft: c.usageLimit.softLimit ?? null, hard: c.usageLimit.hardLimit ?? null } : null
      }
    } catch { /* project-only token: no billing data, the estimate still works */ }
    return { connected: true, error: null, plan, period, current_usd: current, estimated_usd: estimated, breakdown, usage_limit: limit, services }
  } catch (e) {
    return { ...empty, error: (e as Error).message }
  }
}

/* ─── What the server can measure by itself ─── */

async function readNumber(file: string): Promise<number | null> {
  try { const v = (await readFile(file, "utf8")).trim(); return v === "max" ? null : Number(v) } catch { return null }
}
async function dirSize(dir: string, budget = { files: 30_000 }): Promise<number> {
  let total = 0
  let entries
  try { entries = await readdir(dir, { withFileTypes: true }) } catch { return 0 }
  for (const e of entries) {
    if (--budget.files < 0) break
    const p = path.join(dir, e.name)
    if (e.isDirectory()) total += await dirSize(p, budget)
    else if (e.isFile()) { try { total += (await stat(p)).size } catch { /* gone */ } }
  }
  return total
}
async function localStatus(scope: Scope): Promise<MonitorStatus["local"]> {
  const mb = (b: number | null) => (b === null ? null : Math.round((b / 1048576) * 10) / 10)
  const [used, limit] = await Promise.all([readNumber("/sys/fs/cgroup/memory.current"), readNumber("/sys/fs/cgroup/memory.max")])
  const uploadsDir = process.env.RAILWAY_VOLUME_MOUNT_PATH || path.resolve(process.cwd(), "static")
  let database: number | null = null
  try {
    const pg = scope.resolve(ContainerRegistrationKeys.PG_CONNECTION)
    const r = await pg.raw("select pg_database_size(current_database()) as size")
    database = Number((r.rows || r)[0]?.size) || null
  } catch { /* not available */ }
  return {
    rss_mb: mb(process.memoryUsage().rss) as number,
    container_used_mb: mb(used), container_limit_mb: limit && limit < 1e15 ? mb(limit) : null,
    uploads_mb: mb(await dirSize(uploadsDir)), database_mb: mb(database),
    uptime_s: Math.round(process.uptime()), node: process.version,
  }
}

/* ─── Checks ─── */

const RANK: Record<Level, number> = { unknown: 0, ok: 1, warning: 2, critical: 3 }
const levelOf = (pct: number, s: MonitorSettings): Level => (pct >= s.crit_pct ? "critical" : pct >= s.warn_pct ? "warning" : "ok")
const money = (n: number) => `$${n.toFixed(2)}`
const gb = (n: number) => `${n.toFixed(n < 10 ? 2 : 1)} GB`

function evaluate(st: Omit<MonitorStatus, "checks" | "level">, s: MonitorSettings): Check[] {
  const out: Check[] = []
  const push = (c: Omit<Check, "pct" | "level"> & { pct?: number }) => {
    const pct = c.pct ?? (c.limit > 0 ? Math.round((c.used / c.limit) * 1000) / 10 : 0)
    out.push({ ...c, pct, level: c.limit > 0 ? levelOf(pct, s) : "unknown" })
  }
  const r = st.railway
  if (r.connected && r.estimated_usd !== null) {
    const extra = r.estimated_usd - s.included_usd
    push({
      key: "cost", group: "cost", title: "Costo estimado del mes", service: null, used: r.estimated_usd, limit: s.included_usd, unit: "USD",
      advice: extra > 0 ? `La proyección (${money(r.estimated_usd)}) supera los ${money(s.included_usd)} incluidos en el plan Hobby: Railway cobrará ~${money(extra)} extra. La memoria es lo que más consume; revise qué servicio la usa.` : `Al ritmo actual el mes cerrará en ~${money(r.estimated_usd)}. Si pasa de ${money(s.included_usd)}, Railway cobra la diferencia aparte (no se apaga nada mientras no haya límite de gasto).`,
    })
    if (r.usage_limit?.hard) push({ key: "hard-limit", group: "cost", title: "Límite de gasto configurado en Railway", service: null, used: r.current_usd ?? r.estimated_usd, limit: r.usage_limit.hard, unit: "USD", advice: "Al llegar al límite de gasto Railway APAGA los servicios. Súbalo en Railway → Workspace → Usage." })
    for (const sv of r.services) {
      if (sv.memory.limit_gb && sv.memory.current_gb !== null) push({ key: `mem:${sv.id}`, group: "service", title: "Memoria RAM", service: sv.name, used: sv.memory.current_gb, limit: sv.memory.limit_gb, unit: "GB", advice: `«${sv.name}» está cerca de su límite de memoria (${gb(sv.memory.limit_gb)}). En Hobby el máximo es 8 GB por réplica; si ya está ahí, pase al plan Pro o reduzca el consumo.` })
      if (sv.cpu.limit && sv.cpu.peak !== null) push({ key: `cpu:${sv.id}`, group: "service", title: "CPU (pico 24 h)", service: sv.name, used: sv.cpu.peak, limit: sv.cpu.limit, unit: "vCPU", advice: `«${sv.name}» usó casi toda su CPU en las últimas 24 h. En Hobby el máximo es 8 vCPU por réplica.` })
      for (const v of sv.volumes) {
        const atMax = v.size_mb >= HOBBY_MAX_VOLUME_MB
        push({ key: `vol:${v.name}`, group: "volume", title: `Disco «${v.name}»`, service: sv.name, used: v.used_mb, limit: v.size_mb, unit: "MB",
          advice: atMax ? `El volumen «${v.name}» ya tiene el máximo del plan Hobby (5 GB): libere espacio o pase al plan Pro.` : `Aumente el volumen «${v.name}» en Railway (servicio ${sv.name} → Settings → Volume → tamaño). El plan Hobby permite hasta 5 GB; solo se cobra lo que se usa.` })
      }
    }
  }
  if (!r.connected && st.local.container_limit_mb && st.local.container_used_mb !== null) {
    push({ key: "mem:local", group: "local", title: "Memoria del servidor (medusa)", service: "medusa", used: st.local.container_used_mb, limit: st.local.container_limit_mb, unit: "MB", advice: "La memoria del servidor está cerca de su límite." })
  }
  return out
}

/** Collects everything (Railway API + local) and evaluates the checks against the settings. */
export async function collectStatus(scope: Scope): Promise<MonitorStatus> {
  const settings = await (scope.resolve(MONITOR_MODULE) as MonitorModuleService).settings()
  const [railway, local] = await Promise.all([railwayStatus(), localStatus(scope)])
  const base = { checked_at: new Date().toISOString(), railway, local }
  const checks = evaluate(base, settings)
  const level = checks.reduce<Level>((l, c) => (RANK[c.level] > RANK[l] ? c.level : l), checks.length ? "ok" : "unknown")
  return { ...base, checks, level }
}

let cache: { at: number; status: MonitorStatus } | null = null
/** Status, reusing the last one for a minute (the page refreshes often). */
export async function cachedStatus(scope: Scope, fresh = false): Promise<MonitorStatus> {
  if (!fresh && cache && Date.now() - cache.at < 60_000) return cache.status
  const status = await collectStatus(scope)
  cache = { at: Date.now(), status }
  return status
}

/* ─── Alerts ─── */

const REMIND_CRITICAL_MS = 24 * 3600_000
const fmt = (c: Check) => `${c.service ? `${c.service} · ` : ""}${c.title}: ${c.unit === "USD" ? `${money(c.used)} de ${money(c.limit)}` : `${Math.round(c.used * 100) / 100} de ${Math.round(c.limit * 100) / 100} ${c.unit}`} (${c.pct}%)`

/** Sends the alerts by e-mail (Resend) and to the admin bell. Returns what was sent. */
export async function sendAlert(scope: Scope, settings: MonitorSettings, subject: string, lines: string[]): Promise<{ email: boolean; feed: boolean; error: string | null }> {
  const result = { email: false, feed: false, error: null as string | null }
  try {
    await scope.resolve(Modules.NOTIFICATION).createNotifications([{ to: "", channel: "feed", template: "admin-ui", data: { title: subject, description: lines.join("\n") } }])
    result.feed = true
  } catch (e) { result.error = `Campana del admin: ${(e as Error).message}` }
  if (settings.email_enabled && settings.recipients.length && process.env.RESEND_API_KEY) {
    try {
      const { Resend } = await import("resend")
      const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string))
      const admin = process.env.MEDUSA_BACKEND_URL || (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : "")
      const sent = await new Resend(process.env.RESEND_API_KEY).emails.send({
        from: process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev",
        to: settings.recipients,
        subject,
        html: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#1F2430">${lines.map((l) => `<p style="margin:0 0 10px">${esc(l)}</p>`).join("")}${admin ? `<p style="margin:16px 0 0"><a href="${admin}/app/servidor">Abrir el panel del servidor</a></p>` : ""}</div>`,
      })
      if ((sent as Loose).error) throw new Error((sent as Loose).error.message)
      result.email = true
    } catch (e) { result.error = [result.error, `Correo: ${(e as Error).message}`].filter(Boolean).join(" · ") }
  }
  return result
}

/**
 * Runs the checks and notifies what got worse since the last run (ok → aviso → crítico), plus a daily reminder
 * while something stays critical. Called by the scheduled job and by «Revisar ahora».
 */
export async function runMonitor(scope: Scope) {
  const service = scope.resolve(MONITOR_MODULE) as MonitorModuleService
  const settings = await service.settings()
  const status = await cachedStatus(scope, true)
  const alerts = await service.read<Record<string, { level: Level; at: string }>>("alerts", {})
  const now = Date.now()
  const raise: Check[] = []
  const next: Record<string, { level: Level; at: string }> = {}
  for (const c of status.checks) {
    const prev = alerts[c.key]
    if (c.level === "warning" || c.level === "critical") {
      const worse = !prev || RANK[c.level] > RANK[prev.level]
      const remind = c.level === "critical" && prev?.level === "critical" && now - new Date(prev.at).getTime() > REMIND_CRITICAL_MS
      if (worse || remind) { raise.push(c); next[c.key] = { level: c.level, at: new Date().toISOString() } }
      else next[c.key] = prev
    }
  }
  let sent = null
  if (raise.length) {
    const critical = raise.some((c) => c.level === "critical")
    const subject = `${critical ? "🔴 CRÍTICO" : "🟠 Aviso"}: servidor cerca del límite del plan (${raise.length})`
    const lines = raise.flatMap((c) => [`${c.level === "critical" ? "CRÍTICO" : "AVISO"} · ${fmt(c)}`, ...(c.advice ? [`→ ${c.advice}`] : [])])
    sent = await sendAlert(scope, settings, subject, lines)
  }
  await service.write("alerts", next)
  return { status, raised: raise.map((c) => c.key), sent }
}
