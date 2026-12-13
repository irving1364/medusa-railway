import { ArrowDownMini, ArrowUpMini, PencilSquare, Plus, Trash } from "@medusajs/icons"
import { Button, Drawer, IconButton, Input, Text, Textarea, toast, usePrompt } from "@medusajs/ui"
import { useEffect, useState } from "react"
import { createProcess, deleteProcess, errorMessage, fmtNum, isImage, reorderProcesses, updateProcess, type Process, type ProcessInput } from "../lib/engineering"
import { Card, Empty, FilesBox, Row } from "./eng-parts"

const empty = (): ProcessInput => ({ name: "", body: null, hours: null, tools: null })

function ProcessDrawer({ open, onOpenChange, dossierId, process, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; dossierId: string; process: Process | null; onSaved: (p: Process, created: boolean) => void }) {
  const [d, setD] = useState<ProcessInput & { hoursText: string }>({ ...empty(), hoursText: "" })
  const [saved, setSaved] = useState<Process | null>(process)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!open) return
    setSaved(process)
    setD(process ? { name: process.name, body: process.body, hours: process.hours, tools: process.tools, files: process.files, hoursText: process.hours === null ? "" : String(process.hours) } : { ...empty(), files: [], hoursText: "" })
  }, [open, process])
  const save = async () => {
    if (!d.name.trim()) { toast.error("Indique la operación"); return }
    const hours = d.hoursText.trim() === "" ? null : Number(d.hoursText.replace(",", "."))
    if (hours !== null && !(hours >= 0)) { toast.error("El tiempo debe ser un número de horas"); return }
    setBusy(true)
    try {
      const body = { name: d.name.trim(), body: d.body?.trim() || null, hours, tools: d.tools?.trim() || null }
      const { process: p } = saved ? await updateProcess(saved.id, body) : await createProcess(dossierId, body)
      onSaved(p, !saved)
      if (saved) { onOpenChange(false); toast.success("Operación guardada") } else { setSaved(p); toast.success("Operación agregada. Puede adjuntar fotos o instructivos.") }
    } catch (e) { toast.error(errorMessage(e, "No se pudo guardar")) } finally { setBusy(false) }
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content>
        <Drawer.Header><Drawer.Title>Operación de fabricación</Drawer.Title></Drawer.Header>
        <Drawer.Body className="flex flex-col gap-4 overflow-y-auto">
          <Row label="Operación *"><Input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="Ej. Corte y marcado" autoFocus={!process} /></Row>
          <Row label="Instrucciones"><Textarea rows={7} value={d.body || ""} onChange={(e) => setD({ ...d, body: e.target.value })} /></Row>
          <div className="grid grid-cols-2 gap-3">
            <Row label="Tiempo previsto (h por unidad)" hint="Ej. 1.5 = hora y media."><Input inputMode="decimal" value={d.hoursText} onChange={(e) => setD({ ...d, hoursText: e.target.value })} /></Row>
          </div>
          <Row label="Herramientas / consumibles"><Textarea rows={3} value={d.tools || ""} onChange={(e) => setD({ ...d, tools: e.target.value })} /></Row>
          <div className="flex flex-col gap-2">
            <Text size="small" weight="plus">Fotos e instructivos</Text>
            {saved
              ? <FilesBox files={d.files || []} onChange={async (files) => { const { process: p } = await updateProcess(saved.id, { files }); setD((x) => ({ ...x, files: p.files })); setSaved(p); onSaved(p, false) }} label="Adjuntar" />
              : <Text size="xsmall" className="text-ui-fg-subtle">Guarde la operación para adjuntar archivos.</Text>}
          </div>
        </Drawer.Body>
        <Drawer.Footer><Drawer.Close asChild><Button size="small" variant="secondary">{saved && !process ? "Cerrar" : "Cancelar"}</Button></Drawer.Close><Button size="small" onClick={save} isLoading={busy}>{saved ? "Guardar" : "Agregar"}</Button></Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  )
}

/** Ruta de fabricación: operations in order, with expected time per unit. */
export default function EngProcesses({ dossierId, processes, onProcesses, locked }: { dossierId: string; processes: Process[]; onProcesses: (p: Process[]) => void; locked?: boolean }) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Process | null>(null)
  const [moving, setMoving] = useState(false)
  const prompt = usePrompt()
  const total = processes.reduce((t, p) => t + (p.hours || 0), 0)
  const missing = processes.filter((p) => p.hours === null).length
  const saved = (p: Process, created: boolean) => onProcesses(created ? [...processes, p] : processes.map((x) => (x.id === p.id ? p : x)))
  const move = async (i: number, dir: -1 | 1) => {
    const j = i + dir
    if (j < 0 || j >= processes.length) return
    const next = [...processes];[next[i], next[j]] = [next[j], next[i]]
    onProcesses(next); setMoving(true)
    try { const { processes: list } = await reorderProcesses(dossierId, next.map((p) => p.id)); onProcesses(list) }
    catch (e) { toast.error(errorMessage(e, "No se pudo reordenar")); onProcesses(processes) } finally { setMoving(false) }
  }
  const remove = async (p: Process) => {
    if (!(await prompt({ title: "Eliminar operación", description: `Se eliminará «${p.name}».`, confirmText: "Eliminar", cancelText: "Cancelar" }))) return
    try { await deleteProcess(p.id); onProcesses(processes.filter((x) => x.id !== p.id)) } catch (e) { toast.error(errorMessage(e, "No se pudo eliminar")) }
  }
  return (
    <Card
      title="Ruta de fabricación"
      subtitle={processes.length ? `${processes.length} operaci${processes.length === 1 ? "ón" : "ones"} · ${fmtNum(total)} h por unidad${missing ? ` (${missing} sin tiempo)` : ""}` : "Operaciones en el orden en que se hacen."}
      action={locked ? undefined : <Button size="small" onClick={() => { setEditing(null); setOpen(true) }}><Plus /> Operación</Button>}
    >
      {!processes.length ? <Empty>Sin operaciones registradas.</Empty> : (
        <ol className="flex flex-col gap-3">
          {processes.map((p, i) => (
            <li key={p.id} className="flex gap-3 rounded-lg border border-ui-border-base p-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ui-bg-subtle txt-compact-small-plus">{i + 1}</span>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="txt-compact-medium-plus">{p.name}</h3>
                  <div className="flex gap-1">
                    {!locked && <>
                    <IconButton size="small" variant="transparent" disabled={i === 0 || moving} onClick={() => move(i, -1)} aria-label="Subir"><ArrowUpMini /></IconButton>
                    <IconButton size="small" variant="transparent" disabled={i === processes.length - 1 || moving} onClick={() => move(i, 1)} aria-label="Bajar"><ArrowDownMini /></IconButton>
                    <IconButton size="small" variant="transparent" onClick={() => { setEditing(p); setOpen(true) }} aria-label="Editar"><PencilSquare /></IconButton>
                    <IconButton size="small" variant="transparent" onClick={() => remove(p)} aria-label="Eliminar"><Trash /></IconButton>
                    </>}
                  </div>
                </div>
                {p.body && <Text size="small" className="whitespace-pre-wrap break-words text-ui-fg-subtle">{p.body}</Text>}
                <Text size="xsmall" className="text-ui-fg-muted">Tiempo previsto: {p.hours === null ? "sin definir" : `${fmtNum(p.hours)} h por unidad`} · Herramientas / consumibles: {p.tools || "sin definir"}</Text>
                {p.files.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {p.files.map((f) => <a key={f.id} href={f.url} target="_blank" rel="noreferrer" className="overflow-hidden rounded border border-ui-border-base">{isImage(f) ? <img src={f.url} alt={f.name} className="h-16 w-24 object-cover" loading="lazy" /> : <span className="flex h-16 w-24 items-center justify-center p-1 text-center text-xs text-ui-fg-interactive">{f.name}</span>}</a>)}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      <ProcessDrawer open={open} onOpenChange={setOpen} dossierId={dossierId} process={editing} onSaved={saved} />
    </Card>
  )
}
