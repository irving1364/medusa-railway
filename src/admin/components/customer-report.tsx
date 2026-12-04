import { Badge, Button, Container, Heading, Text } from "@medusajs/ui"
import { useState } from "react"
import { Link } from "react-router-dom"
import { ago, fmtD, monthLabel, shortMoney, type CustomerReport } from "../lib/customer-report"
import { STATUS, money, storeLabel, type EffectiveStatus } from "../lib/quotes"
import { STAGE_LABEL, TYPE_LABEL, downloadCsv, stageColor } from "../lib/workshop"

/* ─── Summary tiles ─────────────────────────────────────────────────────────── */

const Tile = ({ label, value, sub, tone }: { label: string; value: string; sub?: React.ReactNode; tone?: "good" | "warn" }) => (
  <div className="flex min-w-0 flex-col gap-1 rounded-lg border border-ui-border-base bg-ui-bg-base px-4 py-3">
    <Text size="xsmall" className="text-ui-fg-subtle">{label}</Text>
    <Text size="xlarge" weight="plus" className={`truncate tabular-nums ${tone === "warn" ? "text-ui-fg-error" : ""}`}>{value}</Text>
    {sub && <Text size="xsmall" className="text-ui-fg-muted">{sub}</Text>}
  </div>
)

export function ReportTiles({ r }: { r: CustomerReport }) {
  const s = r.summary
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      <Tile label="Cotizado" value={money(s.quoted_total)} sub={`${s.issued} ${s.issued === 1 ? "cotización" : "cotizaciones"}${s.drafts ? ` · ${s.drafts} en borrador` : ""}`} />
      <Tile label="Aprobado" value={money(s.approved_total)} sub={s.approved ? `${s.approved} aprobada${s.approved === 1 ? "" : "s"} · promedio ${money(s.avg_approved || 0)}` : "Sin aprobaciones"} />
      <Tile label="Tasa de aprobación" value={s.win_rate === null ? "—" : `${s.win_rate} %`} sub={s.win_rate === null ? "Aún sin respuestas" : `${s.approved} de ${s.approved + s.rejected} respondidas`} />
      <Tile label="Esperando respuesta" value={money(s.pending_total)} sub={`${s.pending} enviada${s.pending === 1 ? "" : "s"}${s.expired ? ` · ${s.expired} vencida${s.expired === 1 ? "" : "s"}` : ""}`} />
      <Tile label="Taller" value={`${s.work_open} abierta${s.work_open === 1 ? "" : "s"}`} tone={s.work_overdue ? "warn" : undefined} sub={s.work_overdue ? `${s.work_overdue} atrasada${s.work_overdue === 1 ? "" : "s"} · ${s.work_orders} en total` : `${s.work_orders} ${s.work_orders === 1 ? "orden" : "órdenes"} en total`} />
      <Tile label="Entregas a tiempo" value={s.on_time_pct === null ? "—" : `${s.on_time_pct} %`} sub={s.delivered ? `${s.on_time} de ${s.delivered} entregada${s.delivered === 1 ? "" : "s"}` : "Sin entregas todavía"} />
    </div>
  )
}

/* ─── 12-month chart: quoted (context, neutral) vs approved (accent) ───────── */

export function MonthChart({ series }: { series: CustomerReport["series"] }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...series.map((m) => Math.max(m.quoted, m.approved)))
  const empty = series.every((m) => !m.quoted && !m.approved)
  const H = 160
  const h = (v: number) => (v > 0 ? Math.max(3, Math.round((v / max) * H)) : 0)
  const year = (i: number) => i === 0 || series[i].month.endsWith("-01")
  return (
    <Container className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><Heading level="h2">Cotizado y aprobado por mes</Heading><Text size="xsmall" className="text-ui-fg-subtle">Últimos 12 meses. Lo cotizado se cuenta en el mes en que se emitió; lo aprobado, en el mes en que se aprobó.</Text></div>
        <div className="flex items-center gap-4 text-xs text-ui-fg-subtle">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-ui-border-strong" />Cotizado</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-ui-fg-interactive" />Aprobado</span>
        </div>
      </div>
      {empty ? (
        <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-ui-border-base"><Text size="small" className="text-ui-fg-subtle">Sin cotizaciones emitidas en los últimos 12 meses.</Text></div>
      ) : (
        <div className="relative">
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between border-t border-dashed border-ui-border-base"><span className="-mt-2 bg-ui-bg-base pr-1 text-[10px] text-ui-fg-muted">{shortMoney(max)}</span></div>
          <div className="flex items-end gap-1 border-b border-ui-border-strong pt-3" style={{ height: H + 12 }}>
            {series.map((m, i) => (
              <div key={m.month} className="relative flex h-full flex-1 cursor-default items-end justify-center gap-[2px] rounded-t-sm hover:bg-ui-bg-subtle" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                <div className="w-full max-w-[18px] rounded-t-[4px] bg-ui-border-strong" style={{ height: h(m.quoted) }} />
                <div className="w-full max-w-[18px] rounded-t-[4px] bg-ui-fg-interactive" style={{ height: h(m.approved) }} />
                {hover === i && (
                  <div className={`absolute bottom-full z-10 mb-2 w-48 rounded-lg border border-ui-border-base bg-ui-bg-base p-2.5 shadow-elevation-flyout ${i > series.length - 4 ? "right-0" : i < 3 ? "left-0" : "left-1/2 -translate-x-1/2"}`}>
                    <Text size="xsmall" weight="plus">{monthLabel(m.month, true)}</Text>
                    <div className="mt-1 flex justify-between text-xs"><span className="text-ui-fg-subtle">Cotizado</span><span className="tabular-nums">{money(m.quoted)}</span></div>
                    <div className="flex justify-between text-xs"><span className="text-ui-fg-subtle">Aprobado</span><span className="tabular-nums">{money(m.approved)}</span></div>
                    <div className="flex justify-between text-xs"><span className="text-ui-fg-subtle">Cotizaciones</span><span className="tabular-nums">{m.quotes}</span></div>
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="mt-1.5 flex gap-1">
            {series.map((m, i) => <span key={m.month} className="flex-1 text-center text-[10px] text-ui-fg-muted">{monthLabel(m.month, year(i))}</span>)}
          </div>
        </div>
      )}
    </Container>
  )
}

/* ─── Shared bits ───────────────────────────────────────────────────────────── */

const Empty = ({ children }: { children: React.ReactNode }) => <div className="rounded-lg border border-dashed border-ui-border-base p-8 text-center"><Text size="small" className="text-ui-fg-subtle">{children}</Text></div>
const th = "px-3 py-2 text-left text-xs font-medium text-ui-fg-subtle"
const td = "px-3 py-2.5 align-top"
const Table = ({ head, children }: { head: React.ReactNode; children: React.ReactNode }) => (
  <div className="overflow-x-auto rounded-lg border border-ui-border-base">
    <table className="w-full text-sm"><thead className="border-b border-ui-border-base bg-ui-bg-subtle"><tr>{head}</tr></thead><tbody className="divide-y divide-ui-border-base">{children}</tbody></table>
  </div>
)
const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) => (
  <Button size="small" variant={on ? "secondary" : "transparent"} type="button" onClick={onClick}>{children}</Button>
)

/* ─── Activity ──────────────────────────────────────────────────────────────── */

const DOT: Record<string, string> = { note_received: "bg-ui-tag-green-icon", note_created: "bg-ui-tag-blue-icon", quote_approved: "bg-ui-tag-green-icon", quote_rejected: "bg-ui-tag-red-icon", work_delivered: "bg-ui-tag-green-icon", quote_changes: "bg-ui-tag-orange-icon", web_request: "bg-ui-tag-purple-icon" }
const hrefOf = (e: CustomerReport["activity"][number]) => (e.kind === "quote" ? `/cotizaciones/${e.id}` : e.kind === "work_order" ? `/taller/${e.id}` : e.kind === "delivery_note" ? `/entregas/${e.id}` : `/orders/${e.id}`)

export function ActivityList({ r, limit }: { r: CustomerReport; limit?: number }) {
  const items = limit ? r.activity.slice(0, limit) : r.activity
  if (!items.length) return <Empty>Todavía no hay movimientos con este cliente.</Empty>
  return (
    <ol className="relative flex flex-col">
      {items.map((e, i) => (
        <li key={`${e.type}-${e.id}-${i}`} className="relative flex gap-3 pb-4 last:pb-0">
          {i < items.length - 1 && <span className="absolute left-[5px] top-4 h-full w-px bg-ui-border-base" />}
          <span className={`relative mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full border-2 border-ui-bg-base ${DOT[e.type] || "bg-ui-fg-muted"}`} />
          <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
            {e.kind === "web_order" ? <a href={`/app${hrefOf(e)}`} className="txt-small min-w-0 hover:underline">{e.text}</a> : <Link to={hrefOf(e)} className="txt-small min-w-0 hover:underline">{e.text}</Link>}
            <span className="flex items-center gap-2 text-xs text-ui-fg-muted">
              {typeof e.amount === "number" && e.type !== "quote_viewed" && <span className="tabular-nums text-ui-fg-subtle">{money(e.amount)}</span>}
              <span title={fmtD(e.at, true)}>{fmtD(e.at)}</span>
            </span>
          </div>
        </li>
      ))}
    </ol>
  )
}

/* ─── Quotes ────────────────────────────────────────────────────────────────── */

export function QuotesTab({ r, name }: { r: CustomerReport; name: string }) {
  const [filter, setFilter] = useState<EffectiveStatus | "all">("all")
  const count = (s: EffectiveStatus) => r.quotes.filter((q) => q.status === s).length
  const shown = filter === "all" ? r.quotes : r.quotes.filter((q) => q.status === filter)
  const total = shown.reduce((t, q) => t + q.total, 0)
  if (!r.quotes.length) return <Empty>Este cliente no tiene cotizaciones.</Empty>
  const exportCsv = () => downloadCsv(`cotizaciones-${name}.csv`, ["Número", "Empresa", "Fecha", "Estado", "Productos", "Total"], shown.map((q) => [q.number, storeLabel(q.store), fmtD(q.issue_date), STATUS[q.status].label, q.title, q.total.toFixed(2)]))
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          <Chip on={filter === "all"} onClick={() => setFilter("all")}>Todas ({r.quotes.length})</Chip>
          {(Object.keys(STATUS) as EffectiveStatus[]).filter((s) => count(s)).map((s) => <Chip key={s} on={filter === s} onClick={() => setFilter(s)}>{STATUS[s].label} ({count(s)})</Chip>)}
        </div>
        <Button size="small" variant="secondary" type="button" onClick={exportCsv}>Exportar CSV</Button>
      </div>
      <Table head={<><th className={th}>Número</th><th className={th}>Fecha</th><th className={th}>Productos</th><th className={th}>Estado</th><th className={`${th} text-right`}>Total</th></>}>
        {shown.map((q) => (
          <tr key={q.id} className="hover:bg-ui-bg-base-hover">
            <td className={td}><Link to={`/cotizaciones/${q.id}`} className="font-medium text-ui-fg-interactive hover:underline">{q.number}</Link><div className="text-xs text-ui-fg-muted">{storeLabel(q.store)}</div></td>
            <td className={`${td} whitespace-nowrap`}>{fmtD(q.issue_date)}{q.approved_at && <div className="text-xs text-ui-fg-muted">Aprobada {fmtD(q.approved_at)}</div>}</td>
            <td className={td}><div className="max-w-md truncate">{q.title || "—"}</div><div className="text-xs text-ui-fg-muted">{q.lines} línea{q.lines === 1 ? "" : "s"}{q.work_orders ? ` · ${q.work_orders} en taller` : ""}{q.view_count ? ` · vista ${q.view_count} ${q.view_count === 1 ? "vez" : "veces"}` : ""}</div></td>
            <td className={td}><Badge size="2xsmall" color={STATUS[q.status].color}>{STATUS[q.status].label}</Badge></td>
            <td className={`${td} whitespace-nowrap text-right tabular-nums`}>{money(q.total)}</td>
          </tr>
        ))}
        <tr className="bg-ui-bg-subtle"><td className={td} colSpan={4}><Text size="xsmall" className="text-ui-fg-subtle">{shown.length} {shown.length === 1 ? "cotización" : "cotizaciones"}</Text></td><td className={`${td} text-right font-medium tabular-nums`}>{money(total)}</td></tr>
      </Table>
    </div>
  )
}

/* ─── Workshop ──────────────────────────────────────────────────────────────── */

const PUNCT: Record<string, { label: string; color: "green" | "red" | "orange" }> = { on_time: { label: "A tiempo", color: "green" }, late: { label: "Tarde", color: "orange" }, overdue: { label: "Atrasada", color: "red" } }

export function WorkTab({ r }: { r: CustomerReport }) {
  const [filter, setFilter] = useState<"all" | "open" | "done">("all")
  const isOpen = (o: CustomerReport["work_orders"][number]) => !["delivered", "closed", "cancelled"].includes(o.stage)
  const shown = r.work_orders.filter((o) => filter === "all" || (filter === "open" ? isOpen(o) : !isOpen(o)))
  if (!r.work_orders.length) return <Empty>Este cliente no tiene órdenes de taller.</Empty>
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1">
        <Chip on={filter === "all"} onClick={() => setFilter("all")}>Todas ({r.work_orders.length})</Chip>
        <Chip on={filter === "open"} onClick={() => setFilter("open")}>En curso ({r.work_orders.filter(isOpen).length})</Chip>
        <Chip on={filter === "done"} onClick={() => setFilter("done")}>Terminadas ({r.work_orders.filter((o) => !isOpen(o)).length})</Chip>
      </div>
      <Table head={<><th className={th}>Orden</th><th className={th}>Trabajo</th><th className={th}>Etapa</th><th className={th}>Entrega prometida</th><th className={th}>Entregada</th><th className={th}>Puntualidad</th></>}>
        {shown.map((o) => (
          <tr key={o.id} className="hover:bg-ui-bg-base-hover">
            <td className={td}><Link to={`/taller/${o.id}`} className="font-medium text-ui-fg-interactive hover:underline">{o.number}</Link><div className="text-xs text-ui-fg-muted">{TYPE_LABEL[o.type]}</div></td>
            <td className={td}><div className="max-w-sm truncate">{o.title}{o.quantity > 1 ? ` ×${o.quantity}` : ""}</div>{o.quote_number && <div className="text-xs text-ui-fg-muted">{o.quote_id ? <Link to={`/cotizaciones/${o.quote_id}`} className="hover:underline">Cot. {o.quote_number}</Link> : `Cot. ${o.quote_number}`}</div>}</td>
            <td className={td}><Badge size="2xsmall" color={stageColor(o.stage)}>{STAGE_LABEL[o.stage]}</Badge>{o.blocked && <div className="mt-1"><Badge size="2xsmall" color="red">Bloqueada</Badge></div>}</td>
            <td className={`${td} whitespace-nowrap`}>{fmtD(o.original_due_date || o.due_date)}{o.original_due_date && o.due_date && o.original_due_date !== o.due_date && <div className="text-xs text-ui-fg-muted">Movida al {fmtD(o.due_date)}</div>}</td>
            <td className={`${td} whitespace-nowrap`}>{o.delivered_at ? fmtD(o.delivered_at) : "—"}</td>
            <td className={td}>{o.punctuality ? <Badge size="2xsmall" color={PUNCT[o.punctuality].color}>{PUNCT[o.punctuality].label}{o.late_days ? ` · ${o.late_days} d` : ""}</Badge> : <span className="text-ui-fg-muted">—</span>}</td>
          </tr>
        ))}
      </Table>
    </div>
  )
}

/* ─── Delivery notes ────────────────────────────────────────────────────────── */

const NOTE_STATUS = { draft: { label: "Por entregar", color: "orange" as const }, delivered: { label: "Recibida", color: "green" as const }, cancelled: { label: "Anulada", color: "red" as const } }

export function NotesTab({ r, name }: { r: CustomerReport; name: string }) {
  const [filter, setFilter] = useState<"all" | "draft" | "delivered" | "cancelled">("all")
  const shown = filter === "all" ? r.delivery_notes : r.delivery_notes.filter((n) => n.status === filter)
  const count = (s: "draft" | "delivered" | "cancelled") => r.delivery_notes.filter((n) => n.status === s).length
  if (!r.delivery_notes.length) return <Empty>Este cliente no tiene notas de entrega. Se crean desde la orden del Taller.</Empty>
  const units = shown.filter((n) => n.status !== "cancelled").reduce((t, n) => t + n.units, 0)
  const exportCsv = () => downloadCsv(`notas-de-entrega-${name}.csv`, ["Nota", "Fecha", "Estado", "Alcance", "Orden de taller", "Cotización", "Productos", "Unidades", "Recibido por", "Lugar"], shown.map((n) => [n.number, fmtD(n.delivery_date), NOTE_STATUS[n.status].label, n.scope === "partial" ? "Parcial" : "Completa", n.work_order_number, n.quote_number, n.title, n.units, n.received_by, n.place]))
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          <Chip on={filter === "all"} onClick={() => setFilter("all")}>Todas ({r.delivery_notes.length})</Chip>
          {(["draft", "delivered", "cancelled"] as const).filter((s) => count(s)).map((s) => <Chip key={s} on={filter === s} onClick={() => setFilter(s)}>{NOTE_STATUS[s].label} ({count(s)})</Chip>)}
        </div>
        <Button size="small" variant="secondary" type="button" onClick={exportCsv}>Exportar CSV</Button>
      </div>
      <Table head={<><th className={th}>Nota</th><th className={th}>Fecha</th><th className={th}>Productos</th><th className={th}>Origen</th><th className={`${th} text-right`}>Unidades</th><th className={th}>Recepción</th></>}>
        {shown.map((n) => (
          <tr key={n.id} className="hover:bg-ui-bg-base-hover">
            <td className={td}><Link to={`/entregas/${n.id}`} className="font-medium text-ui-fg-interactive hover:underline">{n.number}</Link><div className="mt-0.5 flex gap-1"><Badge size="2xsmall" color={NOTE_STATUS[n.status].color}>{NOTE_STATUS[n.status].label}</Badge>{n.status !== "cancelled" && n.scope === "partial" && <Badge size="2xsmall" color="orange">Parcial</Badge>}</div></td>
            <td className={`${td} whitespace-nowrap`}>{fmtD(n.delivery_date)}</td>
            <td className={td}><div className="max-w-sm truncate">{n.title || "—"}</div>{n.place && <div className="max-w-sm truncate text-xs text-ui-fg-muted">{n.place}</div>}</td>
            <td className={`${td} text-xs`}>{n.work_order_id ? <Link to={`/taller/${n.work_order_id}`} className="hover:underline">{n.work_order_number}</Link> : "—"}{n.quote_id && <div><Link to={`/cotizaciones/${n.quote_id}`} className="text-ui-fg-muted hover:underline">Cot. {n.quote_number}</Link></div>}</td>
            <td className={`${td} text-right tabular-nums`}>{n.units}</td>
            <td className={td}>{n.status === "delivered" ? <><div>{n.received_by}</div><div className="text-xs text-ui-fg-muted">{fmtD(n.received_at, true)}{n.signed ? " · firmada" : ""}</div></> : <span className="text-ui-fg-muted">—</span>}</td>
          </tr>
        ))}
        <tr className="bg-ui-bg-subtle"><td className={td} colSpan={4}><Text size="xsmall" className="text-ui-fg-subtle">{shown.length} nota{shown.length === 1 ? "" : "s"}</Text></td><td className={`${td} text-right font-medium tabular-nums`}>{units}</td><td className={td} /></tr>
      </Table>
    </div>
  )
}

/* ─── Web requests ──────────────────────────────────────────────────────────── */

export function WebTab({ r }: { r: CustomerReport }) {
  if (!r.web_orders.length) return <Empty>Este cliente no ha enviado solicitudes desde la web.</Empty>
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {r.web_orders.map((o) => (
        <a key={o.id} href={`/app/orders/${o.id}`} className="flex flex-col gap-2 rounded-lg border border-ui-border-base p-3 hover:bg-ui-bg-base-hover">
          <div className="flex items-center justify-between gap-2"><Text size="small" weight="plus">Solicitud #{o.display_id}</Text><Text size="xsmall" className="text-ui-fg-muted">{fmtD(o.created_at)}</Text></div>
          <ul className="flex flex-col gap-1">
            {o.items.map((i, k) => (
              <li key={k} className="text-sm"><span className="tabular-nums text-ui-fg-subtle">{i.quantity} ×</span> {i.title}{i.variant ? ` · ${i.variant}` : ""}{i.finishes && <div className="pl-6 text-xs text-ui-fg-muted">{i.finishes}</div>}</li>
            ))}
          </ul>
          {o.message && <Text size="xsmall" className="line-clamp-2 text-ui-fg-subtle">“{o.message}”</Text>}
        </a>
      ))}
    </div>
  )
}

/* ─── Products ──────────────────────────────────────────────────────────────── */

export function ProductsTab({ r }: { r: CustomerReport }) {
  if (!r.products.length) return <Empty>Todavía no hay productos cotizados a este cliente.</Empty>
  const max = Math.max(1, ...r.products.map((p) => p.approved_amount))
  return (
    <Table head={<><th className={th}>Producto</th><th className={`${th} text-right`}>Veces cotizado</th><th className={`${th} text-right`}>Cant. cotizada</th><th className={`${th} text-right`}>Cant. aprobada</th><th className={`${th} text-right`}>Último precio</th><th className={th}>Monto aprobado</th></>}>
      {r.products.map((p) => (
        <tr key={p.name} className="hover:bg-ui-bg-base-hover">
          <td className={td}><div className="max-w-sm truncate">{p.name}</div>{p.ref && <div className="font-mono text-[11px] text-ui-fg-muted">{p.ref}</div>}</td>
          <td className={`${td} text-right tabular-nums`}>{p.times}</td>
          <td className={`${td} text-right tabular-nums`}>{p.quoted_qty}</td>
          <td className={`${td} text-right tabular-nums`}>{p.approved_qty || "—"}</td>
          <td className={`${td} whitespace-nowrap text-right tabular-nums`}>{p.last_price !== null ? money(p.last_price) : "—"}</td>
          <td className={`${td} min-w-[12rem]`}>
            {p.approved_amount > 0 ? (
              <div className="flex items-center gap-2"><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ui-bg-subtle"><div className="h-full rounded-full bg-ui-fg-interactive" style={{ width: `${(p.approved_amount / max) * 100}%` }} /></div><span className="whitespace-nowrap text-xs tabular-nums">{money(p.approved_amount)}</span></div>
            ) : <span className="text-xs text-ui-fg-muted">Sin aprobar</span>}
          </td>
        </tr>
      ))}
    </Table>
  )
}

export { ago }
