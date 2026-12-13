import { sdk } from "./sdk"
import { webUpload } from "./web-products"

/* ─── Domain ───────────────────────────────────────────────────────────────── */

export type DossierStatus = "idea" | "development" | "prototype" | "review" | "approved" | "obsolete"
export const STATUS: Record<DossierStatus, { label: string; color: "grey" | "blue" | "orange" | "purple" | "green" | "red" }> = {
  idea: { label: "Idea", color: "grey" },
  development: { label: "En desarrollo", color: "blue" },
  prototype: { label: "Prototipo", color: "orange" },
  review: { label: "En revisión", color: "purple" },
  approved: { label: "Aprobado", color: "green" },
  obsolete: { label: "Obsoleto", color: "red" },
}
/** Chosen by hand while the dossier is worked on; "En revisión", "Aprobado" and "Obsoleto" come from the revision flow. */
export const MANUAL_STATUSES: DossierStatus[] = ["idea", "development", "prototype"]
/** The technical content is frozen (notes can still be added). */
export const LOCKED_STATUSES: DossierStatus[] = ["review", "approved", "obsolete"]

export type FieldType = "text" | "long" | "number" | "measure" | "yesno"
export const FIELD_TYPES: { value: FieldType; label: string }[] = [
  { value: "text", label: "Texto" },
  { value: "long", label: "Texto largo" },
  { value: "number", label: "Número" },
  { value: "measure", label: "Medida" },
  { value: "yesno", label: "Sí / No" },
]
export interface EngField { id: string; name: string; type: FieldType; unit: string | null; value: string; required: boolean; print: boolean }
export interface EngFile { id: string; url: string; name: string; mime: string | null; size: number | null; width: number | null; height: number | null }
export interface Section { id: string; name: string; fields: EngField[] }
export interface Dims { length?: string | null; width?: string | null; height?: string | null; load?: string | null; weight?: string | null }
export interface Design { tolerance: string | null; finish: string | null; notes: string | null; dims: Record<string, Dims> }

export interface DossierLite {
  id: string; product_id: string; product_title: string; product_handle: string | null; thumbnail: string | null; line: string | null
  code: string | null; status: DossierStatus; rev: string; owner: string | null; actor_email: string | null; created_at: string; updated_at: string
}
export interface Dossier extends DossierLite {
  intended_use: string | null; purpose: string | null; need: string | null; environment: string | null; requirements: string | null; restrictions: string | null
  design: Design; design_files: EngFile[]; custom: EngField[]; sections: Section[]; files: EngFile[]
  metadata: { review?: { by: string | null; at: string; note: string | null; from?: string }; revision_reason?: string } | null
}
/** An approved revision (frozen copy; the snapshot itself is only used for its PDF). */
export interface Revision { id: string; dossier_id: string; rev: string; reason: string | null; submitted_by: string | null; submitted_at: string | null; approved_by: string | null; approved_at: string; note: string | null }
export type FlowAction = "submit" | "approve" | "return" | "revise" | "obsolete"
export interface EngEvent { id: string; dossier_id: string; action: FlowAction | string; rev: string | null; note: string | null; actor_email: string | null; created_at: string }
export const EVENT_LABEL: Record<string, string> = { submit: "Enviado a revisión", approve: "Aprobado", return: "Devuelto a desarrollo", revise: "Nueva revisión", obsolete: "Marcado como obsoleto" }
export interface Approval { can_approve: boolean; approvers: string[] }
export interface Approvers { approvers: { user_id: string; email: string | null }[]; users: { id: string; email: string; name: string | null }[]; can_edit: boolean; me: string | null }
export interface Variant { id: string; title: string; sku: string | null }
export interface ProductInfo { id: string; title: string; handle: string | null; thumbnail: string | null; status: string | null; line: string | null; variants: Variant[] }
export interface EngModule { id: string; dossier_id: string; name: string; template: string | null; fields: EngField[]; notes: string | null; files: EngFile[]; sort_order: number }
export interface Piece {
  id: string; dossier_id: string; module_id: string; name: string; code: string | null; location: string | null; material: string | null; quantity: number
  variant_ids: string[] | null; cut: string | null; finished: string | null; bends: string | null; holes: string | null; join_method: string | null
  tolerance: string | null; notes: string | null; fields: EngField[]; files: EngFile[]; sort_order: number
}
export type PieceInput = Omit<Piece, "id" | "dossier_id" | "module_id" | "sort_order">

export const NOTE_TYPES = ["Idea", "Observación", "Problema", "Alternativa", "Decisión técnica", "Experimento", "Corrección", "Mejora futura", "Lección aprendida"] as const
export type NoteType = (typeof NOTE_TYPES)[number]
export const DEVELOPMENT_TYPES: NoteType[] = ["Idea", "Alternativa", "Decisión técnica", "Experimento"]
export const NOTE_STATES = ["Pendiente", "En prueba", "Resuelto"] as const
export type NoteState = (typeof NOTE_STATES)[number]
export interface Note { id: string; dossier_id: string; type: NoteType; state: NoteState; title: string; body: string | null; files: EngFile[]; actor_email: string | null; created_at: string; updated_at: string }
export interface Template { id: string; name: string; fields: string[]; sort_order: number }

export const LINES = ["MED", "VET", "TEC"]

/* ─── API ──────────────────────────────────────────────────────────────────── */

const api = <T,>(path: string, init: { method?: string; body?: unknown; query?: Record<string, string | number | undefined> } = {}) =>
  sdk.client.fetch<T>(path, { method: init.method || "GET", body: init.body, query: init.query })
const E = "/admin/engineering"

export const listDossiers = (query: { q?: string; status?: string; line?: string }) =>
  api<{ dossiers: DossierLite[]; stats: { total: number; development: number; review: number; approved: number }; products: Record<string, string> }>(`${E}/dossiers`, { query })
export const createDossier = (product_id: string) => api<{ dossier: Dossier }>(`${E}/dossiers`, { method: "POST", body: { product_id } })
export const getDossier = (id: string) => api<{ dossier: Dossier; product: ProductInfo | null; modules: EngModule[]; pieces: Piece[]; notes: Note[]; bom: BomLine[]; processes: Process[]; tests: EngTest[]; revisions: Revision[]; events: EngEvent[]; approval: Approval }>(`${E}/dossiers/${id}`)
export const dossierFlow = (id: string, action: FlowAction, note?: string | null) => api<{ dossier: Dossier; revisions: Revision[]; events: EngEvent[] }>(`${E}/dossiers/${id}/flow`, { method: "POST", body: { action, note: note || null } })
export const getApprovers = () => api<Approvers>(`${E}/approvers`)
export const setApprovers = (user_ids: string[]) => api<Approvers>(`${E}/approvers`, { method: "POST", body: { user_ids } })
export type PdfPreset = "full" | "workshop" | "cut"
export const PDF_PRESETS: { value: PdfPreset; label: string; hint: string; sections: string[] | "all" }[] = [
  { value: "full", label: "Expediente completo", hint: "Todas las pestañas, con bitácora e historial.", sections: "all" },
  { value: "workshop", label: "Manual de taller", hint: "General, diseño, despiece, materiales, procesos y validación.", sections: ["general", "diseno", "despiece", "materiales", "procesos", "validacion"] },
  { value: "cut", label: "Despiece y materiales", hint: "Piezas con sus medidas y la lista de materiales.", sections: ["despiece", "materiales"] },
]
/** PDF of the dossier: a preset, or an explicit list of sections; optionally one variant and/or an approved revision. */
export const dossierPdfUrl = (id: string, opts: { preset?: PdfPreset; sections?: string[]; variant?: string | null; revision?: string | null; download?: boolean } = {}) => {
  const q = new URLSearchParams()
  if (opts.preset) q.set("preset", opts.preset)
  if (opts.sections) q.set("sections", opts.sections.join(","))
  if (opts.variant) q.set("variant", opts.variant)
  if (opts.revision) q.set("revision", opts.revision)
  if (opts.download) q.set("download", "1")
  const s = q.toString()
  return `${E}/dossiers/${id}/pdf${s ? `?${s}` : ""}`
}
export const updateDossier = (id: string, body: Partial<Omit<Dossier, keyof DossierLite>> & { code?: string | null; status?: DossierStatus; owner?: string | null }) =>
  api<{ dossier: Dossier }>(`${E}/dossiers/${id}`, { method: "POST", body })
export const deleteDossier = (id: string) => api<{ id: string }>(`${E}/dossiers/${id}`, { method: "DELETE" })

export const createModule = (dossierId: string, body: { name?: string; template_id?: string | null }) => api<{ module: EngModule }>(`${E}/dossiers/${dossierId}/modules`, { method: "POST", body })
export const updateModule = (id: string, body: Partial<Pick<EngModule, "name" | "fields" | "notes" | "files" | "sort_order">>) => api<{ module: EngModule }>(`${E}/modules/${id}`, { method: "POST", body })
export const deleteModule = (id: string) => api<{ id: string }>(`${E}/modules/${id}`, { method: "DELETE" })

export const createPiece = (moduleId: string, body: PieceInput) => api<{ piece: Piece }>(`${E}/modules/${moduleId}/pieces`, { method: "POST", body })
export const updatePiece = (id: string, body: Partial<PieceInput> & { sort_order?: number }) => api<{ piece: Piece }>(`${E}/pieces/${id}`, { method: "POST", body })
export const deletePiece = (id: string) => api<{ id: string }>(`${E}/pieces/${id}`, { method: "DELETE" })

export type NoteInput = Pick<Note, "type" | "state" | "title" | "body" | "files">
export const createNote = (dossierId: string, body: NoteInput) => api<{ note: Note }>(`${E}/dossiers/${dossierId}/notes`, { method: "POST", body })
export const updateNote = (id: string, body: Partial<NoteInput>) => api<{ note: Note }>(`${E}/notes/${id}`, { method: "POST", body })
export const deleteNote = (id: string) => api<{ id: string }>(`${E}/notes/${id}`, { method: "DELETE" })

export const listTemplates = () => api<{ templates: Template[] }>(`${E}/templates`)
export const createTemplate = (body: { name: string; fields: string[] }) => api<{ template: Template }>(`${E}/templates`, { method: "POST", body })
export const updateTemplate = (id: string, body: Partial<{ name: string; fields: string[]; sort_order: number }>) => api<{ template: Template }>(`${E}/templates/${id}`, { method: "POST", body })
export const deleteTemplate = (id: string) => api<{ id: string }>(`${E}/templates/${id}`, { method: "DELETE" })

/** Photos are rotated, fitted to 2400 px and saved as WebP (details stay legible); PDFs and drawings are stored as sent. */
export async function uploadEngFiles(files: File[]): Promise<EngFile[]> {
  const out: EngFile[] = []
  // One by one so a big batch from a phone does not exceed the request limit
  for (const f of files) {
    const [u] = await webUploadTech(f)
    out.push({ id: u.id, url: u.url, name: u.name || f.name, mime: u.optimized ? "image/webp" : f.type || null, size: u.size ?? f.size ?? null, width: u.width ?? null, height: u.height ?? null })
  }
  return out
}
async function webUploadTech(file: File) {
  const form = new FormData()
  form.append("files", file)
  const res = await fetch("/admin/web-uploads?edge=2400", { method: "POST", body: form, credentials: "include" })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body?.message || `Error ${res.status} al subir ${file.name}`)
  return body.files as Awaited<ReturnType<typeof webUpload>>
}

/* ─── Helpers ──────────────────────────────────────────────────────────────── */

let seq = 0
export const localId = (prefix = "fld") => `${prefix}_${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`
export const newField = (name: string, type: FieldType = "text", unit: string | null = null): EngField => ({ id: localId(), name, type, unit, value: "", required: false, print: true })

export const isImage = (f: EngFile) => (f.mime || "").startsWith("image/") || /\.(webp|jpe?g|png|gif|avif)$/i.test(f.url)
export const fileSize = (n: number | null) => (!n ? "" : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)
export const fmtDate = (d: string | null | undefined) => (d ? new Intl.DateTimeFormat("es-PA", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Panama" }).format(new Date(d)).replace(/\./g, "") : "—")
export const fmtDateTime = (d: string | null | undefined) => (d ? new Intl.DateTimeFormat("es-PA", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Panama" }).format(new Date(d)).replace(/\./g, "") : "—")
export const errorMessage = (e: unknown, fallback: string) => (e && typeof e === "object" && "message" in e && typeof (e as { message: unknown }).message === "string" ? (e as { message: string }).message : fallback)
/** "Todas las variantes" or the names of the variants a piece applies to. */
export const variantsLabel = (ids: string[] | null, variants: Variant[]) =>
  !ids || !ids.length || variants.length <= 1 ? "Todas" : ids.map((id) => variants.find((v) => v.id === id)?.title || "Variante eliminada").join(", ")
/** JSON with sorted keys: Postgres jsonb reorders object keys, so compare saved and edited values with this. */
export const stable = (v: unknown): string =>
  JSON.stringify(v, (_k, val) => (val && typeof val === "object" && !Array.isArray(val) ? Object.fromEntries(Object.entries(val).sort(([a], [b]) => a.localeCompare(b))) : val))

/* ─── Phase 2: BOM, processes, tests ─── */

export interface BomItem { id: string; ref: string | null; name: string; unit: string; stock: number; min_stock: number | null; active: boolean; last_price: number | null }
export interface BomLine {
  id: string; dossier_id: string; item_id: string | null; name: string; unit: string; quantity: number; waste_pct: number | null
  variant_ids: string[] | null; use: string | null; sort_order: number; item: BomItem | null; item_missing: boolean
}
export type BomInput = { item_id?: string | null; name?: string; unit?: string; quantity: number; waste_pct?: number | null; variant_ids?: string[] | null; use?: string | null }
export interface Process { id: string; dossier_id: string; name: string; body: string | null; hours: number | null; tools: string | null; files: EngFile[]; sort_order: number }
export type ProcessInput = Pick<Process, "name" | "body" | "hours" | "tools"> & { files?: EngFile[] }
export type TestState = "pending" | "pass" | "fail" | "na"
export const TEST_STATE: Record<TestState, { label: string; color: "grey" | "green" | "red" | "orange" }> = {
  pending: { label: "Pendiente", color: "orange" },
  pass: { label: "Conforme", color: "green" },
  fail: { label: "No conforme", color: "red" },
  na: { label: "No aplica", color: "grey" },
}
export interface EngTest {
  id: string; dossier_id: string; name: string; method: string | null; criterion: string | null; result: string | null; state: TestState
  owner: string | null; tested_on: string | null; files: EngFile[]; sort_order: number
}
export type TestInput = Pick<EngTest, "name" | "method" | "criterion" | "result" | "state" | "owner" | "tested_on"> & { files?: EngFile[] }

export const createBomLine = (dossierId: string, body: BomInput) => api<{ line: BomLine }>(`${E}/dossiers/${dossierId}/bom`, { method: "POST", body })
export const updateBomLine = (id: string, body: Partial<BomInput>) => api<{ line: BomLine }>(`${E}/bom/${id}`, { method: "POST", body })
export const deleteBomLine = (id: string) => api<{ id: string }>(`${E}/bom/${id}`, { method: "DELETE" })

export const createProcess = (dossierId: string, body: ProcessInput) => api<{ process: Process }>(`${E}/dossiers/${dossierId}/processes`, { method: "POST", body })
export const updateProcess = (id: string, body: Partial<ProcessInput>) => api<{ process: Process }>(`${E}/processes/${id}`, { method: "POST", body })
export const deleteProcess = (id: string) => api<{ id: string }>(`${E}/processes/${id}`, { method: "DELETE" })
export const reorderProcesses = (dossierId: string, ids: string[]) => api<{ processes: Process[] }>(`${E}/dossiers/${dossierId}/processes/order`, { method: "POST", body: { ids } })

export const createTest = (dossierId: string, body: TestInput) => api<{ test: EngTest }>(`${E}/dossiers/${dossierId}/tests`, { method: "POST", body })
export const updateTest = (id: string, body: Partial<TestInput>) => api<{ test: EngTest }>(`${E}/tests/${id}`, { method: "POST", body })
export const deleteTest = (id: string) => api<{ id: string }>(`${E}/tests/${id}`, { method: "DELETE" })

/** Workshop order ← dossier BOM */
export interface DossierSuggestion { dossier_id: string; product_title: string; code: string | null; rev: string; variant_id: string | null }
export const fromDossierInfo = (orderId: string) =>
  api<{ suggestion: DossierSuggestion | null; previous: { at: string; note: string | null; actor_email: string | null; dossier_id: string }[]; quantity: number }>(`/admin/workshop/orders/${orderId}/materials/from-dossier`)
export const loadFromDossier = <O,>(orderId: string, body: { dossier_id: string; variant_id: string | null; quantity: number; line_ids: string[] }) =>
  api<{ order: O; added: number }>(`/admin/workshop/orders/${orderId}/materials/from-dossier`, { method: "POST", body })

export const round3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000
/** Same rule as the server: per unit × units × (1 + scrap). */
export const requiredFor = (l: Pick<BomLine, "quantity" | "waste_pct">, units: number) => round3((Number(l.quantity) || 0) * units * (1 + (Number(l.waste_pct) || 0) / 100))
export const appliesTo = (ids: string[] | null, variantId: string | null) => !variantId || !ids || !ids.length || ids.includes(variantId)
export const fmtNum = (n: number | null | undefined) => (n === null || n === undefined ? "—" : (Math.round(n * 1000) / 1000).toLocaleString("es-PA", { maximumFractionDigits: 3 }))
