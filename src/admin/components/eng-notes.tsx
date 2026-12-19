import { PencilSquare, Plus, Trash } from "@medusajs/icons"
import { Badge, Button, Drawer, IconButton, Input, Select, Text, Textarea, toast, usePrompt } from "@medusajs/ui"
import { useEffect, useState } from "react"
import {
  DEVELOPMENT_TYPES, NOTE_STATES, NOTE_TYPES, createNote, deleteNote, errorMessage, fmtDateTime, isImage, updateNote,
  type Note, type NoteInput, type NoteState, type NoteType,
} from "../lib/engineering"
import { Card, Empty, FilesBox, Row } from "./eng-parts"

const STATE_COLOR: Record<NoteState, "red" | "orange" | "green"> = { Pendiente: "red", "En prueba": "orange", Resuelto: "green" }
/** One colour per kind of note: a dot next to its name and a stripe on the card (the label keeps the normal text colour). */
export const TYPE_COLOR: Record<NoteType, string> = {
  // Red, orange and green belong to the states (Pendiente, En prueba, Resuelto), so no kind uses them.
  Idea: "#EAB308", "Observación": "#64748B", Problema: "#C026D3", Alternativa: "#7C3AED", "Decisión técnica": "#2563EB",
  Experimento: "#06B6D4", "Corrección": "#92673A", "Mejora futura": "#818CF8", "Lección aprendida": "#F472B6",
}
const TypeDot = ({ type }: { type: NoteType }) => <span aria-hidden className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: TYPE_COLOR[type] || "#9CA3AF" }} />

/** New or existing engineering note; files can be attached once it is saved. */
export function NoteDrawer({ open, onOpenChange, dossierId, note, defaultType = "Idea", onSaved }: {
  open: boolean; onOpenChange: (o: boolean) => void; dossierId: string; note: Note | null; defaultType?: NoteType; onSaved: (n: Note, created: boolean) => void
}) {
  const [draft, setDraft] = useState<NoteInput>({ type: defaultType, state: "Pendiente", title: "", body: null, files: [] })
  const [saved, setSaved] = useState<Note | null>(note)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!open) return
    setSaved(note)
    setDraft(note ? { type: note.type, state: note.state, title: note.title, body: note.body, files: note.files } : { type: defaultType, state: "Pendiente", title: "", body: null, files: [] })
  }, [open, note])
  const save = async () => {
    if (!draft.title.trim()) { toast.error("Indique un título"); return }
    setBusy(true)
    try {
      const body = { type: draft.type, state: draft.state, title: draft.title.trim(), body: draft.body?.trim() || null }
      const { note: n } = saved ? await updateNote(saved.id, body) : await createNote(dossierId, { ...body, files: [] })
      onSaved(n, !saved)
      if (saved) { onOpenChange(false); toast.success("Apunte guardado") } else { setSaved(n); toast.success("Apunte creado. Puede adjuntar evidencia.") }
    } catch (e) { toast.error(errorMessage(e, "No se pudo guardar el apunte")) } finally { setBusy(false) }
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content>
        <Drawer.Header><Drawer.Title>Apunte de ingeniería</Drawer.Title></Drawer.Header>
        <Drawer.Body className="flex flex-col gap-4 overflow-y-auto">
          <div className="grid grid-cols-2 gap-3">
            <Row label="Tipo">
              <Select value={draft.type} onValueChange={(v) => setDraft({ ...draft, type: v as NoteType })}>
                <Select.Trigger><Select.Value /></Select.Trigger>
                <Select.Content>{NOTE_TYPES.map((t) => <Select.Item key={t} value={t}><span className="flex items-center gap-2"><TypeDot type={t} />{t}</span></Select.Item>)}</Select.Content>
              </Select>
            </Row>
            <Row label="Estado">
              <Select value={draft.state} onValueChange={(v) => setDraft({ ...draft, state: v as NoteState })}>
                <Select.Trigger><Select.Value /></Select.Trigger>
                <Select.Content>{NOTE_STATES.map((t) => <Select.Item key={t} value={t}>{t}</Select.Item>)}</Select.Content>
              </Select>
            </Row>
          </div>
          <Row label="Título *"><Input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} autoFocus={!note} /></Row>
          <Row label="Apuntes / razonamiento"><Textarea rows={8} value={draft.body || ""} onChange={(e) => setDraft({ ...draft, body: e.target.value })} /></Row>
          <div className="flex flex-col gap-2">
            <Text size="small" weight="plus">Evidencia</Text>
            {saved
              ? <FilesBox files={draft.files} onChange={async (files) => { const { note: n } = await updateNote(saved.id, { files }); setDraft((d) => ({ ...d, files: n.files })); setSaved(n); onSaved(n, false) }} label="Adjuntar" />
              : <Text size="xsmall" className="text-ui-fg-subtle">Guarde el apunte para adjuntar fotos o documentos.</Text>}
          </div>
        </Drawer.Body>
        <Drawer.Footer><Drawer.Close asChild><Button size="small" variant="secondary">{saved && !note ? "Cerrar" : "Cancelar"}</Button></Drawer.Close><Button size="small" onClick={save} isLoading={busy}>{saved ? "Guardar" : "Crear apunte"}</Button></Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  )
}

/** Desarrollo (ideas, alternatives, decisions, experiments) or Bitácora (every note, newest first). */
export default function EngNotes({ mode, dossierId, notes, onNotes }: { mode: "development" | "log"; dossierId: string; notes: Note[]; onNotes: (n: Note[]) => void }) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Note | null>(null)
  const prompt = usePrompt()
  const list = mode === "log" ? notes : notes.filter((n) => DEVELOPMENT_TYPES.includes(n.type))
  const saved = (n: Note, created: boolean) => onNotes(created ? [n, ...notes] : notes.map((x) => (x.id === n.id ? n : x)))
  const remove = async (n: Note) => {
    if (!(await prompt({ title: "Eliminar apunte", description: `Se eliminará «${n.title}».`, confirmText: "Eliminar", cancelText: "Cancelar" }))) return
    try { await deleteNote(n.id); onNotes(notes.filter((x) => x.id !== n.id)) } catch (e) { toast.error(errorMessage(e, "No se pudo eliminar")) }
  }
  return (
    <Card
      title={mode === "log" ? "Bitácora cronológica" : "Ideas y decisiones"}
      subtitle={mode === "log" ? "Todos los apuntes del expediente, del más reciente al más antiguo." : "Ideas, alternativas, decisiones técnicas y experimentos."}
      action={<Button size="small" onClick={() => { setEditing(null); setOpen(true) }}><Plus /> Nuevo apunte</Button>}
    >
      {!list.length ? <Empty>Todavía no hay apuntes.</Empty> : (
        <div className="flex flex-col gap-3">
          {list.map((n) => (
            <article key={n.id} className="flex flex-col gap-2 rounded-lg border border-l-4 border-ui-border-base p-4" style={{ borderLeftColor: TYPE_COLOR[n.type] || undefined }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5"><span className="inline-flex items-center gap-1.5 rounded-md border border-ui-border-base px-1.5 py-px txt-compact-xsmall-plus"><TypeDot type={n.type} />{n.type}</span><Badge size="2xsmall" color={STATE_COLOR[n.state] || "grey"}>{n.state}</Badge></div>
                <div className="flex gap-1">
                  <IconButton size="small" variant="transparent" onClick={() => { setEditing(n); setOpen(true) }} aria-label="Editar"><PencilSquare /></IconButton>
                  <IconButton size="small" variant="transparent" onClick={() => remove(n)} aria-label="Eliminar"><Trash /></IconButton>
                </div>
              </div>
              <h3 className="txt-compact-medium-plus">{n.title}</h3>
              {n.body && <Text size="small" className="whitespace-pre-wrap break-words text-ui-fg-subtle">{n.body}</Text>}
              {n.files.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {n.files.map((f) => (
                    <a key={f.id} href={f.url} target="_blank" rel="noreferrer" className="overflow-hidden rounded border border-ui-border-base">
                      {isImage(f) ? <img src={f.url} alt={f.name} className="h-20 w-28 object-cover" loading="lazy" /> : <span className="flex h-20 w-28 items-center justify-center p-1 text-center text-xs text-ui-fg-interactive">{f.name}</span>}
                    </a>
                  ))}
                </div>
              )}
              <Text size="xsmall" className="text-ui-fg-muted">{fmtDateTime(n.created_at)} · {n.actor_email || "—"}{new Date(n.updated_at).getTime() - new Date(n.created_at).getTime() > 60000 ? ` · editado ${fmtDateTime(n.updated_at)}` : ""}</Text>
            </article>
          ))}
        </div>
      )}
      <NoteDrawer open={open} onOpenChange={setOpen} dossierId={dossierId} note={editing} defaultType={mode === "log" ? "Observación" : "Idea"} onSaved={saved} />
    </Card>
  )
}
