import { defineRouteConfig } from "@medusajs/admin-sdk"
import { ArrowPath, BellAlert, CheckCircleSolid, ExclamationCircleSolid, ServerStack, XCircleSolid } from "@medusajs/icons"
import { Badge, Button, Container, Drawer, Heading, Input, Label, Switch, Text, Textarea, toast } from "@medusajs/ui"
import { useCallback, useEffect, useState } from "react"
import {
  LEVEL, checkServer, errorMessage, fmtDate, fmtDateTime, gbSize, getServer, saveServerSettings, size, testServerAlert, uptime, usd, vcpu,
  type Check, type Level, type MonitorSettings, type ServerOverview, type ServiceStat,
} from "../../lib/server"

const levelOfPct = (pct: number, s: MonitorSettings): Level => (pct >= s.crit_pct ? "critical" : pct >= s.warn_pct ? "warning" : "ok")

function LevelIcon({ level }: { level: Level }) {
  if (level === "critical") return <XCircleSolid className="text-ui-tag-red-icon" />
  if (level === "warning") return <ExclamationCircleSolid className="text-ui-tag-orange-icon" />
  if (level === "ok") return <CheckCircleSolid className="text-ui-tag-green-icon" />
  return <ExclamationCircleSolid className="text-ui-fg-muted" />
}

/** Horizontal meter: used vs. limit, coloured by how close it is to the limit; the tick marks the warning level. */
function Meter({ pct, level, warn }: { pct: number; level: Level; warn?: number }) {
  return (
    <div className="relative h-2 w-full overflow-hidden rounded-full bg-ui-bg-component-hover" role="meter" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full ${LEVEL[level].bar}`} style={{ width: `${Math.min(100, Math.max(pct > 0 ? 1.5 : 0, pct))}%` }} />
      {warn ? <div className="absolute top-0 h-full w-px bg-ui-fg-muted opacity-60" style={{ left: `${warn}%` }} /> : null}
    </div>
  )
}

function MeterRow({ title, used, limit, pct, level, warn, hint }: { title: string; used: string; limit: string; pct: number; level: Level; warn: number; hint?: string }) {
  return (
    <div className="flex flex-col gap-y-1.5">
      <div className="flex items-baseline justify-between gap-x-3">
        <Text size="small" weight="plus">{title}</Text>
        <Text size="small" className="tabular-nums text-ui-fg-subtle">
          {used} <span className="text-ui-fg-muted">de {limit}</span> · <span className="text-ui-fg-base">{pct.toFixed(pct < 10 ? 1 : 0)}%</span>
        </Text>
      </div>
      <Meter pct={pct} level={level} warn={warn} />
      {hint ? <Text size="xsmall" className="text-ui-fg-muted">{hint}</Text> : null}
    </div>
  )
}

/** The headline: how much this billing period will cost against what the plan includes. */
function CostCard({ data }: { data: ServerOverview }) {
  const r = data.status.railway
  const s = data.settings
  const est = r.estimated_usd ?? 0
  const pct = s.included_usd > 0 ? (est / s.included_usd) * 100 : 0
  const level = levelOfPct(pct, s)
  const extra = Math.max(0, est - s.included_usd)
  const total = r.breakdown.reduce((t, b) => t + b.usd, 0) || 1
  return (
    <Container className="flex flex-col gap-y-4 px-6 py-5">
      <div className="flex items-start justify-between gap-x-4">
        <div>
          <Text size="small" className="text-ui-fg-subtle">Costo estimado al cierre del periodo</Text>
          <div className="mt-1 flex items-baseline gap-x-2">
            <span className="text-3xl font-semibold tabular-nums text-ui-fg-base">{usd(r.estimated_usd)}</span>
            <Text className="text-ui-fg-muted">de {usd(s.included_usd)} incluidos</Text>
          </div>
          <Text size="small" className="mt-1 text-ui-fg-subtle">
            Gastado hasta hoy: <span className="tabular-nums text-ui-fg-base">{usd(r.current_usd)}</span>
            {r.period ? <> · periodo {fmtDate(r.period.start)} – {fmtDate(r.period.end)}</> : null}
          </Text>
        </div>
        <Badge color={LEVEL[level].color} className="shrink-0"><LevelIcon level={level} /> {extra > 0 ? `+${usd(extra)} extra` : LEVEL[level].label}</Badge>
      </div>
      <Meter pct={pct} level={level} warn={s.warn_pct} />
      {r.breakdown.length ? (
        <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 md:grid-cols-5">
          {r.breakdown.map((b) => (
            <div key={b.label} className="flex flex-col">
              <Text size="xsmall" className="text-ui-fg-muted">{b.label}</Text>
              <Text size="small" className="tabular-nums">{usd(b.usd)} <span className="text-ui-fg-muted">· {Math.round((b.usd / total) * 100)}%</span></Text>
            </div>
          ))}
        </div>
      ) : null}
      {r.usage_limit?.hard ? (
        <Text size="small" className="text-ui-fg-subtle">Límite de gasto en Railway: {usd(r.usage_limit.hard)} (al llegar, Railway apaga los servicios).</Text>
      ) : null}
    </Container>
  )
}

/** What needs attention, worst first, with what to do about it. */
function ActionList({ checks }: { checks: Check[] }) {
  const bad = checks.filter((c) => c.level === "warning" || c.level === "critical").sort((a, b) => b.pct - a.pct)
  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4"><Heading level="h2">Qué hay que aumentar</Heading></div>
      {bad.length ? bad.map((c) => (
        <div key={c.key} className="flex gap-x-3 px-6 py-4">
          <div className="pt-0.5"><LevelIcon level={c.level} /></div>
          <div className="flex flex-col gap-y-1">
            <Text size="small" weight="plus">
              {c.service ? `${c.service} · ` : ""}{c.title} — {c.pct.toFixed(0)}% <Badge size="2xsmall" color={LEVEL[c.level].color}>{LEVEL[c.level].label}</Badge>
            </Text>
            {c.advice ? <Text size="small" className="text-ui-fg-subtle">{c.advice}</Text> : null}
          </div>
        </div>
      )) : (
        <div className="flex items-center gap-x-3 px-6 py-4">
          <CheckCircleSolid className="text-ui-tag-green-icon" />
          <Text size="small" className="text-ui-fg-subtle">Nada por ahora: todo está por debajo del nivel de aviso.</Text>
        </div>
      )}
    </Container>
  )
}

function ServiceCard({ sv, s }: { sv: ServiceStat; s: MonitorSettings }) {
  const memPct = sv.memory.limit_gb && sv.memory.current_gb !== null ? (sv.memory.current_gb / sv.memory.limit_gb) * 100 : 0
  const cpuPct = sv.cpu.limit && sv.cpu.peak !== null ? (sv.cpu.peak / sv.cpu.limit) * 100 : 0
  return (
    <Container className="flex flex-col gap-y-4 px-6 py-5">
      <div className="flex items-center justify-between">
        <Heading level="h3">{sv.name}</Heading>
        <Text size="xsmall" className="text-ui-fg-muted">Pico 24 h: {gbSize(sv.memory.peak_gb)} RAM</Text>
      </div>
      <MeterRow title="Memoria RAM (ahora)" used={gbSize(sv.memory.current_gb)} limit={gbSize(sv.memory.limit_gb)} pct={memPct} level={levelOfPct(memPct, s)} warn={s.warn_pct} />
      <MeterRow title="CPU (pico 24 h)" used={`${vcpu(sv.cpu.peak)} vCPU`} limit={`${vcpu(sv.cpu.limit)} vCPU`} pct={cpuPct} level={levelOfPct(cpuPct, s)} warn={s.warn_pct} />
      {sv.volumes.map((v) => {
        const pct = v.size_mb ? (v.used_mb / v.size_mb) * 100 : 0
        return <MeterRow key={v.name} title={`Disco · ${v.name}`} used={size(v.used_mb)} limit={size(v.size_mb)} pct={pct} level={levelOfPct(pct, s)} warn={s.warn_pct} hint={v.mount ? `Montado en ${v.mount}` : undefined} />
      })}
    </Container>
  )
}

function LocalCard({ data }: { data: ServerOverview }) {
  const l = data.status.local
  const items: [string, string][] = [
    ["Base de datos", size(l.database_mb)],
    ["Archivos subidos", size(l.uploads_mb)],
    ["Memoria del proceso", size(l.rss_mb)],
    ...(l.container_limit_mb ? [["Memoria del contenedor", `${size(l.container_used_mb)} de ${size(l.container_limit_mb)}`] as [string, string]] : []),
    ["Encendido desde hace", uptime(l.uptime_s)],
    ["Node.js", l.node],
  ]
  return (
    <Container className="px-6 py-5">
      <Heading level="h3" className="mb-3">Medido por el propio servidor</Heading>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 md:grid-cols-6">
        {items.map(([k, v]) => (
          <div key={k}>
            <dt><Text size="xsmall" className="text-ui-fg-muted">{k}</Text></dt>
            <dd><Text size="small" className="tabular-nums">{v}</Text></dd>
          </div>
        ))}
      </dl>
    </Container>
  )
}

function SettingsDrawer({ open, onOpenChange, data, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; data: ServerOverview; onSaved: () => void }) {
  const [form, setForm] = useState(data.settings)
  const [recipients, setRecipients] = useState(data.settings.recipients.join(", "))
  const [busy, setBusy] = useState<"save" | "test" | null>(null)
  useEffect(() => { if (open) { setForm(data.settings); setRecipients(data.settings.recipients.join(", ")) } }, [open, data.settings])
  const parsed = recipients.split(/[\s,;]+/).map((r) => r.trim()).filter(Boolean)
  const save = async () => {
    setBusy("save")
    try {
      await saveServerSettings({ ...form, recipients: parsed })
      toast.success("Alertas guardadas")
      onSaved()
      onOpenChange(false)
    } catch (e) { toast.error(errorMessage(e, "No se pudieron guardar las alertas")) } finally { setBusy(null) }
  }
  const test = async () => {
    setBusy("test")
    try {
      await saveServerSettings({ ...form, recipients: parsed })
      const { sent, recipients: to } = await testServerAlert()
      if (sent.email) toast.success(`Correo de prueba enviado a ${to.join(", ")}`)
      else if (sent.feed) toast.info(`Aviso enviado a la campana del admin${sent.error ? ` (${sent.error})` : to.length ? "" : "; agregue correos para recibirlo también por e-mail"}`)
      else toast.error(sent.error || "No se pudo enviar la prueba")
      onSaved()
    } catch (e) { toast.error(errorMessage(e, "No se pudo enviar la prueba")) } finally { setBusy(null) }
  }
  const num = (k: keyof MonitorSettings) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: Number(e.target.value) })
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content>
        <Drawer.Header><Drawer.Title>Alertas del servidor</Drawer.Title></Drawer.Header>
        <Drawer.Body className="flex flex-col gap-y-5 overflow-y-auto">
          <Text size="small" className="text-ui-fg-subtle">
            Cada hora el servidor compara su consumo con el plan de Railway. Cuando algo pasa el nivel de aviso o el crítico, se avisa en la campana del admin y por correo.
            Si algo sigue en crítico, se recuerda una vez al día.
          </Text>
          <div className="flex flex-col gap-y-2">
            <Label size="small" weight="plus">Correos que reciben las alertas</Label>
            <Textarea rows={2} value={recipients} onChange={(e) => setRecipients(e.target.value)} placeholder="nombre@empresa.com, otro@empresa.com" />
            <div className="flex items-center gap-x-2">
              <Switch id="email-enabled" checked={form.email_enabled} onCheckedChange={(v) => setForm({ ...form, email_enabled: v })} />
              <Label htmlFor="email-enabled" size="small">Enviar por correo</Label>
            </div>
            {!data.email_configured ? <Text size="xsmall" className="text-ui-fg-error">El servidor no tiene configurado el envío de correo (Resend); solo se avisará en la campana.</Text> : null}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-y-2">
              <Label size="small" weight="plus">Aviso desde (%)</Label>
              <Input type="number" min={10} max={99} value={form.warn_pct} onChange={num("warn_pct")} />
            </div>
            <div className="flex flex-col gap-y-2">
              <Label size="small" weight="plus">Crítico desde (%)</Label>
              <Input type="number" min={11} max={100} value={form.crit_pct} onChange={num("crit_pct")} />
            </div>
          </div>
          <div className="flex flex-col gap-y-2">
            <Label size="small" weight="plus">Consumo incluido en el plan (USD al mes)</Label>
            <Input type="number" min={0} step="0.01" value={form.included_usd} onChange={num("included_usd")} />
            <Text size="xsmall" className="text-ui-fg-muted">El plan Hobby incluye 5 USD de consumo; lo que pase de ahí se cobra aparte.</Text>
          </div>
        </Drawer.Body>
        <Drawer.Footer>
          <Button variant="secondary" size="small" onClick={test} isLoading={busy === "test"} disabled={!!busy}>Enviar prueba</Button>
          <Button size="small" onClick={save} isLoading={busy === "save"} disabled={!!busy}>Guardar</Button>
        </Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  )
}

function NotConnected({ data }: { data: ServerOverview }) {
  return (
    <Container className="flex flex-col gap-y-2 px-6 py-5">
      <div className="flex items-center gap-x-2"><ExclamationCircleSolid className="text-ui-tag-orange-icon" /><Heading level="h2">Falta conectar con Railway</Heading></div>
      <Text size="small" className="text-ui-fg-subtle">
        {data.token_configured ? `Railway respondió: ${data.status.railway.error}` : "Para ver el consumo del plan, el servidor necesita un token de Railway."}
      </Text>
      {!data.token_configured ? (
        <ol className="ml-5 list-decimal text-ui-fg-subtle txt-small">
          <li>En Railway (con la cuenta dueña del proyecto): Account Settings → Tokens → crear un token; en «Workspace» elegir «No workspace» (token de cuenta).</li>
          <li>En el servicio <b>medusa</b> → Variables, agregar <code>RAILWAY_API_TOKEN</code> con ese token.</li>
          <li>Railway reinicia el servidor y este panel se llena solo.</li>
        </ol>
      ) : null}
    </Container>
  )
}

const ServerPage = () => {
  const [data, setData] = useState<ServerOverview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const load = useCallback(async (fresh = false) => {
    try { setData(await getServer(fresh)); setError(null) } catch (e) { setError(errorMessage(e, "No se pudo leer el estado del servidor")) }
  }, [])
  useEffect(() => {
    load()
    const t = setInterval(() => load(), 5 * 60_000)
    return () => clearInterval(t)
  }, [load])
  const check = async () => {
    setBusy(true)
    try {
      const r = await checkServer()
      if (r.raised.length) toast.warning(`Se enviaron ${r.raised.length} aviso(s)${r.sent?.email ? " por correo" : ""}`)
      else toast.success("Revisado: no hay avisos nuevos")
      await load()
    } catch (e) { toast.error(errorMessage(e, "No se pudo revisar")) } finally { setBusy(false) }
  }

  if (error) return <Container className="px-6 py-5"><Text className="text-ui-fg-error">{error}</Text></Container>
  if (!data) return <Container className="px-6 py-5"><Text className="text-ui-fg-subtle">Leyendo el estado del servidor…</Text></Container>
  const { status } = data
  const r = status.railway
  return (
    <div className="flex flex-col gap-y-3">
      <Container className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div>
          <div className="flex items-center gap-x-2">
            <Heading>Servidor</Heading>
            {r.plan ? <Badge size="2xsmall" color="blue">Plan {r.plan === "HOBBY" ? "Hobby" : r.plan}</Badge> : null}
            {r.connected ? <Badge size="2xsmall" color={LEVEL[status.level].color}><LevelIcon level={status.level} /> {LEVEL[status.level].label}</Badge> : <Badge size="2xsmall" color="grey">Sin datos de Railway</Badge>}
          </div>
          <Text size="small" className="mt-1 text-ui-fg-subtle">
            Consumo en Railway frente a lo que incluye el plan. Datos de {fmtDateTime(status.checked_at)}
            {data.last_run ? ` · última revisión automática ${fmtDateTime(data.last_run)}` : ""}
            {data.settings.recipients.length ? ` · avisa a ${data.settings.recipients.length} correo(s)` : " · sin correos de aviso"}
          </Text>
        </div>
        <div className="flex gap-x-2">
          <Button variant="secondary" size="small" onClick={() => setSettingsOpen(true)}><BellAlert /> Alertas</Button>
          <Button variant="secondary" size="small" onClick={check} isLoading={busy}><ArrowPath /> Revisar ahora</Button>
        </div>
      </Container>

      {r.connected ? (
        <>
          {r.estimated_usd !== null ? <CostCard data={data} /> : (
            <Container className="px-6 py-4">
              <Text size="small" className="text-ui-fg-subtle">El token de Railway no tiene permiso para leer el costo del mes. Use un token de cuenta (Account Settings → Tokens, sin elegir workspace) para ver la proyección.</Text>
            </Container>
          )}
          <ActionList checks={status.checks} />
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            {r.services.map((sv) => <ServiceCard key={sv.id} sv={sv} s={data.settings} />)}
          </div>
        </>
      ) : <NotConnected data={data} />}
      <LocalCard data={data} />
      <SettingsDrawer open={settingsOpen} onOpenChange={setSettingsOpen} data={data} onSaved={() => load()} />
    </div>
  )
}

export const config = defineRouteConfig({ label: "Servidor", icon: ServerStack })

export default ServerPage
