import { sdk } from "./sdk"
import type { EffectiveStatus } from "./quotes"
import type { WorkStage, WorkType } from "./workshop"

export interface CustomerReport {
  customer: { id: string; created_at: string }
  summary: {
    quotes: number; drafts: number; issued: number; approved: number; rejected: number; pending: number; expired: number
    quoted_total: number; approved_total: number; pending_total: number; win_rate: number | null; avg_approved: number | null
    work_orders: number; work_open: number; work_overdue: number; delivered: number; on_time: number; on_time_pct: number | null
    web_orders: number; delivery_notes: number; notes_received: number; notes_pending: number; units_delivered: number
    first_activity: string | null; last_activity: string | null
  }
  series: { month: string; quoted: number; approved: number; quotes: number }[]
  quotes: { id: string; number: string; store: string; status: EffectiveStatus; issue_date: string; valid_until: string | null; approved_at: string | null; total: number; lines: number; title: string; work_orders: number; view_count: number }[]
  work_orders: { id: string; number: string; title: string; type: WorkType; stage: WorkStage; company: string; quantity: number; quote_id: string | null; quote_number: string | null; due_date: string | null; original_due_date: string | null; delivered_at: string | null; created_at: string; blocked: boolean; punctuality: "on_time" | "late" | "overdue" | null; late_days: number | null }[]
  web_orders: { id: string; display_id: number; status: string; created_at: string; message: string | null; items: { title: string; variant: string | null; quantity: number; finishes: string | null }[] }[]
  delivery_notes: { id: string; number: string; company: string; status: "draft" | "delivered" | "cancelled"; scope: "complete" | "partial"; delivery_date: string; received_at: string | null; received_by: string | null; place: string | null; units: number; lines: number; title: string; quote_id: string | null; quote_number: string | null; work_order_id: string | null; work_order_number: string | null; signed: boolean }[]
  products: { name: string; ref: string | null; times: number; quoted_qty: number; approved_qty: number; approved_amount: number; last_price: number | null }[]
  activity: { kind: "quote" | "work_order" | "web_order" | "delivery_note"; id: string; number: string; at: string; type: string; text: string; amount?: number }[]
}

export const getCustomerReport = (id: string) => sdk.client.fetch<CustomerReport>(`/admin/customers/${id}/report`)

const DATE = new Intl.DateTimeFormat("es-PA", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Panama" })
const DATE_TIME = new Intl.DateTimeFormat("es-PA", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Panama" })
/** One unambiguous format for timestamps and plain days: "4 dic 2026" ("YYYY-MM-DD" days are read as Panama days). */
export const fmtD = (v: string | null | undefined, withTime = false) => {
  if (!v) return "—"
  const d = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T12:00:00-05:00`) : new Date(v)
  return Number.isNaN(d.getTime()) ? "—" : (withTime ? DATE_TIME : DATE).format(d).replace(/\./g, "")
}

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]
/** "2026-03" → "mar" (with the year when `withYear`) */
export const monthLabel = (m: string, withYear = false) => { const [y, mm] = m.split("-"); return `${MONTHS[Number(mm) - 1]}${withYear ? ` ${y}` : ""}` }

/** "hace 3 días", "hoy", "hace 2 meses" */
export const ago = (iso: string | null | undefined) => {
  if (!iso) return "—"
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)
  if (days <= 0) return "hoy"
  if (days === 1) return "ayer"
  if (days < 30) return `hace ${days} días`
  const months = Math.floor(days / 30.4)
  if (months < 12) return `hace ${months} ${months === 1 ? "mes" : "meses"}`
  const years = Math.floor(months / 12)
  return `hace ${years} ${years === 1 ? "año" : "años"}`
}

/** Compact amount for axis and tiles: "$ 12,5 mil" */
export const shortMoney = (n: number) => (Math.abs(n) >= 1000 ? `$ ${new Intl.NumberFormat("es-PA", { maximumFractionDigits: 1 }).format(n / 1000)} mil` : `$ ${new Intl.NumberFormat("es-PA", { maximumFractionDigits: 0 }).format(n)}`)
