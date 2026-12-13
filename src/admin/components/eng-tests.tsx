import { PencilSquare, Plus, Trash } from "@medusajs/icons"
import { Badge, Button, Drawer, IconButton, Input, Select, Text, Textarea, toast, usePrompt } from "@medusajs/ui"
import { useEffect, useState } from "react"
import { TEST_STATE, createTest, deleteTest, errorMessage, fmtDate, isImage, updateTest, type EngTest, type TestInput, type TestState } from "../lib/engineering"
import { Card, Empty, FilesBox, Row } from "./eng-parts"

const empty = (): TestInput => ({ name: "", method: null, criterion: null, result: null, state: "pending", owner: null, tested_on: null, files: [] })

function TestDrawer({ open, onOpenChange, dossierId, test, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; dossierId: string; test: EngTest | null; onSaved: (t: EngTest, created: boolean) => void }) {
  const [d, setD] = useState<TestInput>(empty())
  const [saved, setSaved] = useState<EngTest | null>(test)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!open) return
    setSaved(test)
    setD(test ? { name: test.name, method: test.method, criterion: test.criterion, result: test.result, state: test.state, owner: test.owner, tested_on: test.tested_on, files: test.files } : empty())
  }, [open, test])
  const t = (s: string | null | undefined) => s?.trim() || null
  const save = async () => {
    if (!d.name.trim()) { toast.error("Indique el requisito o la prueba"); return }
    if ((d.state === "pass" || d.state === "fail") && !t(d.result)) { toast.error("Anote el resultado obtenido antes de marcarla como conforme o no conforme"); return }
    setBusy(true)
    try {
      const body = { name: d.name.trim(), method: t(d.method), criterion: t(d.criterion), result: t(d.result), state: d.state, owner: t(d.owner), tested_on: d.tested_on || null }
      const { test: saved2 } = saved ? await updateTest(saved.id, body) : await createTest(dossierId, body)
      onSaved(saved2, !saved)
      if (saved) { onOpenChange(false); toast.success("Prueba guardada") } else { setSaved(saved2); toast.success("Prueba agregada. Puede adjuntar la evidencia.") }
    } catch (e) { toast.error(errorMessage(e, "No se pudo guardar")) } finally { setBusy(false) }
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content>
        <Drawer.Header><Drawer.Title>Prueba técnica</Drawer.Title></Drawer.Header>
        <Drawer.Body className="flex flex-col gap-4 overflow-y-auto">
          <Row label="Requisito / prueba *"><Input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="Ej. Estanqueidad de la tina" autoFocus={!test} /></Row>
          <Row label="Método"><Textarea rows={3} value={d.method || ""} onChange={(e) => setD({ ...d, method: e.target.value })} placeholder="Cómo se prueba" /></Row>
          <Row label="Criterio de aceptación"><Textarea rows={3} value={d.criterion || ""} onChange={(e) => setD({ ...d, criterion: e.target.value })} placeholder="Qué resultado se acepta" /></Row>
          <Row label="Resultado obtenido"><Textarea rows={3} value={d.result || ""} onChange={(e) => setD({ ...d, result: e.target.value })} /></Row>
          <div className="grid grid-cols-2 gap-3">
            <Row label="Estado">
              <Select value={d.state} onValueChange={(v) => setD({ ...d, state: v as TestState })}>
                <Select.Trigger><Select.Value /></Select.Trigger>
                <Select.Content>{(Object.keys(TEST_STATE) as TestState[]).map((s) => <Select.Item key={s} value={s}>{TEST_STATE[s].label}</Select.Item>)}</Select.Content>
              </Select>
            </Row>
            <Row label="Fecha de la prueba"><Input type="date" value={d.tested_on || ""} onChange={(e) => setD({ ...d, tested_on: e.target.value || null })} /></Row>
          </div>
          <Row label="Responsable"><Input value={d.owner || ""} onChange={(e) => setD({ ...d, owner: e.target.value })} /></Row>
          <div className="flex flex-col gap-2">
            <Text size="small" weight="plus">Evidencia</Text>
            {saved
              ? <FilesBox files={d.files || []} onChange={async (files) => { const { test: x } = await updateTest(saved.id, { files }); setD((v) => ({ ...v, files: x.files })); setSaved(x); onSaved(x, false) }} label="Adjuntar" />
              : <Text size="xsmall" className="text-ui-fg-subtle">Guarde la prueba para adjuntar fotos o informes.</Text>}
          </div>
        </Drawer.Body>
        <Drawer.Footer><Drawer.Close asChild><Button size="small" variant="secondary">{saved && !test ? "Cerrar" : "Cancelar"}</Button></Drawer.Close><Button size="small" onClick={save} isLoading={busy}>{saved ? "Guardar" : "Agregar"}</Button></Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  )
}

/** Validación: tests and acceptance criteria with result, owner and evidence. */
export default function EngTests({ dossierId, tests, onTests, locked }: { dossierId: string; tests: EngTest[]; onTests: (t: EngTest[]) => void; locked?: boolean }) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<EngTest | null>(null)
  const prompt = usePrompt()
  const count = (s: TestState) => tests.filter((t) => t.state === s).length
  const saved = (t: EngTest, created: boolean) => onTests(created ? [...tests, t] : tests.map((x) => (x.id === t.id ? t : x)))
  const remove = async (t: EngTest) => {
    if (!(await prompt({ title: "Eliminar prueba", description: `Se eliminará «${t.name}».`, confirmText: "Eliminar", cancelText: "Cancelar" }))) return
    try { await deleteTest(t.id); onTests(tests.filter((x) => x.id !== t.id)) } catch (e) { toast.error(errorMessage(e, "No se pudo eliminar")) }
  }
  return (
    <Card
      title="Pruebas y criterios de aceptación"
      subtitle={tests.length ? `${count("pass")} conforme${count("pass") === 1 ? "" : "s"} · ${count("fail")} no conforme${count("fail") === 1 ? "" : "s"} · ${count("pending")} pendiente${count("pending") === 1 ? "" : "s"}` : "Cada resultado debe tener método, criterio, evidencia y responsable."}
      action={locked ? undefined : <Button size="small" onClick={() => { setEditing(null); setOpen(true) }}><Plus /> Prueba</Button>}
    >
      {!tests.length ? <Empty>Sin pruebas registradas.</Empty> : (
        <div className="flex flex-col gap-3">
          {tests.map((t) => (
            <article key={t.id} className="flex flex-col gap-2 rounded-lg border border-ui-border-base p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2"><h3 className="txt-compact-medium-plus">{t.name}</h3><Badge size="2xsmall" color={TEST_STATE[t.state].color}>{TEST_STATE[t.state].label}</Badge></div>
                <div className="flex gap-1">
                  {!locked && <IconButton size="small" variant="transparent" onClick={() => { setEditing(t); setOpen(true) }} aria-label="Editar"><PencilSquare /></IconButton>}
                  {!locked && <IconButton size="small" variant="transparent" onClick={() => remove(t)} aria-label="Eliminar"><Trash /></IconButton>}
                </div>
              </div>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-1 txt-small md:grid-cols-[140px_1fr]">
                <dt className="text-ui-fg-muted">Método</dt><dd className="whitespace-pre-wrap">{t.method || "Por definir"}</dd>
                <dt className="text-ui-fg-muted">Criterio</dt><dd className="whitespace-pre-wrap">{t.criterion || "Por definir"}</dd>
                <dt className="text-ui-fg-muted">Resultado</dt><dd className="whitespace-pre-wrap">{t.result || "Pendiente"}</dd>
              </dl>
              {t.files.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {t.files.map((f) => <a key={f.id} href={f.url} target="_blank" rel="noreferrer" className="overflow-hidden rounded border border-ui-border-base">{isImage(f) ? <img src={f.url} alt={f.name} className="h-16 w-24 object-cover" loading="lazy" /> : <span className="flex h-16 w-24 items-center justify-center p-1 text-center text-xs text-ui-fg-interactive">{f.name}</span>}</a>)}
                </div>
              )}
              <Text size="xsmall" className="text-ui-fg-muted">Responsable: {t.owner || "sin asignar"}{t.tested_on ? ` · Probado el ${fmtDate(`${t.tested_on}T12:00:00-05:00`)}` : ""}</Text>
            </article>
          ))}
        </div>
      )}
      <TestDrawer open={open} onOpenChange={setOpen} dossierId={dossierId} test={editing} onSaved={saved} />
    </Card>
  )
}
