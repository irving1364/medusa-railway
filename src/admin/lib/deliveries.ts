import { sdk } from "./sdk"

export type DeliveryStatus = "draft" | "delivered" | "cancelled"
export type DeliveryCompany = "fabmetal" | "karven"

export interface DeliveryLine { id?: string; source_line_id: string | null; ref: string | null; description: string; quantity: number; ordered: number | null }
export interface DeliveryNote {
  id: string; number: string; company: DeliveryCompany; status: DeliveryStatus; scope: "complete" | "partial"
  delivery_date: string; customer_id: string | null; client_name: string; client_ruc: string | null; place: string | null
  quote_id: string | null; quote_number: string | null; work_order_id: string | null; work_order_number: string | null; customer_po: string | null
  lines: DeliveryLine[]; units: number; observations: string | null; delivered_by: string | null; received_by: string | null; received_at: string | null
  signed_url: string | null; signed_file_id: string | null; actor_email: string | null; created_at: string; updated_at: string
}
export interface PendingRow { source_line_id: string; ref: string | null; description: string; ordered: number; delivered: number; pending: number }
export interface DeliveryProfile { id: string; company: DeliveryCompany; number_prefix: string; next_number: number; form_code: string; form_rev: string }

/** What the form edits (the draft from the workshop order, or a saved note). */
export interface DeliveryInput {
  work_order_id: string; delivery_date: string; client_name: string; client_ruc: string; place: string; customer_po: string
  observations: string; delivered_by: string; received_by: string; lines: (DeliveryLine & { key: string })[]
}

export const STATUS: Record<DeliveryStatus, { label: string; color: "grey" | "green" | "red" | "orange" }> = {
  draft: { label: "Por entregar", color: "orange" },
  delivered: { label: "Recibida", color: "green" },
  cancelled: { label: "Anulada", color: "red" },
}
export const SCOPE_LABEL = { complete: "Entrega completa", partial: "Entrega parcial" }

let seq = 0
export const lineKey = () => `k${Date.now().toString(36)}${(seq++).toString(36)}`

export const toInput = (n: Pick<DeliveryNote, "work_order_id" | "delivery_date" | "client_name" | "client_ruc" | "place" | "customer_po" | "observations" | "delivered_by" | "received_by" | "lines">): DeliveryInput => ({
  work_order_id: n.work_order_id || "", delivery_date: n.delivery_date || "", client_name: n.client_name || "", client_ruc: n.client_ruc || "", place: n.place || "",
  customer_po: n.customer_po || "", observations: n.observations || "", delivered_by: n.delivered_by || "", received_by: n.received_by || "",
  lines: (n.lines || []).map((l) => ({ ...l, key: l.id || lineKey(), quantity: Number(l.quantity) || 0 })),
})

export const toBody = (f: DeliveryInput) => ({
  delivery_date: f.delivery_date || undefined, client_name: f.client_name.trim(), client_ruc: f.client_ruc.trim() || null, place: f.place.trim() || null,
  customer_po: f.customer_po.trim() || null, observations: f.observations.trim() || null, delivered_by: f.delivered_by.trim() || null, received_by: f.received_by.trim() || null,
  lines: f.lines.filter((l) => l.description.trim() && Number(l.quantity) > 0).map(({ key: _k, ordered: _o, ...l }) => ({ ...l, ref: l.ref?.trim() || null, description: l.description.trim(), quantity: Number(l.quantity) || 0 })),
})

const api = <T,>(path: string, init: { method?: string; body?: unknown; query?: Record<string, string | number | undefined> } = {}) =>
  sdk.client.fetch<T>(path, { method: init.method || "GET", body: init.body, query: init.query })

export const listNotes = (query: Record<string, string | number | undefined>) => api<{ notes: DeliveryNote[]; count: number }>("/admin/delivery-notes", { query })
export const getDraft = (work_order_id: string) => api<{ draft: DeliveryNote; pending: PendingRow[]; notes: DeliveryNote[] }>("/admin/delivery-notes/draft", { query: { work_order_id } })
export const getNote = (id: string) => api<{ note: DeliveryNote; pending: PendingRow[]; siblings: DeliveryNote[] }>(`/admin/delivery-notes/${id}`)
export const createNote = (body: ReturnType<typeof toBody> & { work_order_id: string }) => api<{ note: DeliveryNote }>("/admin/delivery-notes", { method: "POST", body })
export const updateNote = (id: string, body: Partial<ReturnType<typeof toBody>>) => api<{ note: DeliveryNote }>(`/admin/delivery-notes/${id}`, { method: "POST", body })
export const deleteNote = (id: string) => api<{ id: string }>(`/admin/delivery-notes/${id}`, { method: "DELETE" })
export const deliverNote = (id: string, body: { received_by: string; received_at?: string; delivered_by?: string | null; observations?: string | null; signed_url?: string | null; signed_file_id?: string | null }) =>
  api<{ note: DeliveryNote; work_order: { id: string; number: string; moved: boolean; stage?: string; complete?: boolean } | null }>(`/admin/delivery-notes/${id}/deliver`, { method: "POST", body })
export const setNoteStatus = (id: string, status: "draft" | "cancelled") => api<{ note: DeliveryNote }>(`/admin/delivery-notes/${id}/status`, { method: "POST", body: { status } })
export const notePdfUrl = (id: string, download = false) => `/admin/delivery-notes/${id}/pdf${download ? "?download=1" : ""}`
export const listProfiles = () => api<{ profiles: DeliveryProfile[] }>("/admin/delivery-profiles")
export const updateProfile = (company: DeliveryCompany, body: Partial<Pick<DeliveryProfile, "number_prefix" | "next_number" | "form_code" | "form_rev">>) => api<{ profile: DeliveryProfile }>(`/admin/delivery-profiles/${company}`, { method: "POST", body })

export const qty = (n: number) => new Intl.NumberFormat("es-PA", { maximumFractionDigits: 3 }).format(n || 0)
export const fmtDay = (d: string | null | undefined) => (d ? new Intl.DateTimeFormat("es-PA", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Panama" }).format(new Date(`${d}T12:00:00-05:00`)).replace(/\./g, "") : "—")
export const fmtDateTime = (d: string | null | undefined) => (d ? new Intl.DateTimeFormat("es-PA", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Panama" }).format(new Date(d)).replace(/\./g, "") : "—")
/** Value for <input type="datetime-local"> in Panama time, and back to ISO. */
export const toLocalInput = (d: Date) => new Date(d.getTime() - 5 * 3600000).toISOString().slice(0, 16)
export const fromLocalInput = (v: string) => new Date(`${v}:00-05:00`).toISOString()

export const errorMessage = (e: unknown, fallback: string) => (e && typeof e === "object" && "message" in e && typeof (e as { message: unknown }).message === "string" ? (e as { message: string }).message : fallback)
