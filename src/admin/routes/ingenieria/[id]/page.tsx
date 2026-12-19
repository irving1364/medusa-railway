import { ArrowUturnLeft, DocumentText, Plus, Trash } from "@medusajs/icons"
import { Badge, Button, Container, Heading, Input, Select, Text, Textarea, toast, usePrompt } from "@medusajs/ui"
import { useEffect, useMemo, useState } from "react"
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom"
import EngBom from "../../../components/eng-bom"
import EngDespiece from "../../../components/eng-despiece"
import { EngHistory, FlowBar, PrintDrawer } from "../../../components/eng-flow"
import EngNotes, { NoteDrawer } from "../../../components/eng-notes"
import { Card, FieldsEditor, FilesBox, Row } from "../../../components/eng-parts"
import EngProcesses from "../../../components/eng-processes"
import EngTests from "../../../components/eng-tests"
import { sdk } from "../../../lib/sdk"
import {
  LOCKED_STATUSES, MANUAL_STATUSES, STATUS, deleteDossier, errorMessage, fmtDateTime, getDossier, localId, stable, updateDossier,
  type Approval, type BomLine, type Design, type EngEvent, type Revision, type Dims, type Dossier, type EngField, type EngFile, type EngModule, type EngTest, type Note, type Piece, type Process, type ProductInfo, type Section, type Variant,
} from "../../../lib/engineering"

/** What the General, Diseño and custom sections edit; saved together with «Guardar cambios». Files save on their own. */
interface Form {
  code: string; status: Dossier["status"]; owner: string; intended_use: string; purpose: string; need: string; environment: string; requirements: string; restrictions: string
  design: Design; custom: EngField[]; sections: Section[]
}
const toForm = (d: Dossier): Form => ({
  code: d.code || "", status: d.status, owner: d.owner || "", intended_use: d.intended_use || "", purpose: d.purpose || "", need: d.need || "",
  environment: d.environment || "", requirements: d.requirements || "", restrictions: d.restrictions || "",
  design: { tolerance: d.design.tolerance || "", finish: d.design.finish || "", notes: d.design.notes || "", dims: d.design.dims || {} }, custom: d.custom, sections: d.sections,
})
const toBody = (f: Form) => {
  const t = (s: string) => s.trim() || null
  const dims = Object.fromEntries(Object.entries(f.design.dims).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([a, b]) => [a, (b || "").trim() || null]))]))
  return {
    code: t(f.code), owner: t(f.owner), intended_use: t(f.intended_use), purpose: t(f.purpose), need: t(f.need), environment: t(f.environment),
    requirements: t(f.requirements), restrictions: t(f.restrictions), ...(MANUAL_STATUSES.includes(f.status) ? { status: f.status } : {}),
    design: { tolerance: t(f.design.tolerance || ""), finish: t(f.design.finish || ""), notes: t(f.design.notes || ""), dims }, custom: f.custom, sections: f.sections,
  }
}

const DIMS: [keyof Dims, string][] = [["length", "Largo (mm)"], ["width", "Fondo (mm)"], ["height", "Alto (mm)"], ["load", "Carga prevista (kg)"], ["weight", "Peso propio (kg)"]]

function DesignTab({ form, set, variants, dossier, onFiles, locked }: { form: Form; set: (f: Form) => void; variants: Variant[]; dossier: Dossier; onFiles: (files: EngFile[]) => Promise<void>; locked: boolean }) {
  const setDims = (vid: string, k: keyof Dims, v: string) => set({ ...form, design: { ...form.design, dims: { ...form.design.dims, [vid]: { ...(form.design.dims[vid] || {}), [k]: v } } } })
  const setD = (patch: Partial<Design>) => set({ ...form, design: { ...form.design, ...patch } })
  const multi = variants.length > 1
  return (
    <fieldset disabled={locked} className="contents">
      <Card title="Especificaciones dimensionales" subtitle={multi ? "Una fila por variante del producto." : undefined}>
        <div className="rounded-md border border-ui-tag-orange-border bg-ui-tag-orange-bg px-3 py-2"><Text size="xsmall" className="text-ui-tag-orange-text">Valores de diseño internos. No sustituyen las medidas comerciales publicadas en la web.</Text></div>
        {multi ? (
          <div className="overflow-x-auto rounded-lg border border-ui-border-base">
            <table className="w-full text-sm">
              <thead className="border-b border-ui-border-base bg-ui-bg-subtle text-left text-xs text-ui-fg-subtle"><tr><th className="px-3 py-2 font-medium">Variante</th>{DIMS.map(([, l]) => <th key={l} className="px-2 py-2 font-medium">{l}</th>)}</tr></thead>
              <tbody className="divide-y divide-ui-border-base">
                {variants.map((v) => (
                  <tr key={v.id}>
                    <td className="px-3 py-2"><div className="font-medium">{v.title}</div>{v.sku && <div className="text-xs text-ui-fg-muted">{v.sku}</div>}</td>
                    {DIMS.map(([k]) => <td key={k} className="px-2 py-2"><Input size="small" className="min-w-[90px]" inputMode="decimal" value={form.design.dims[v.id]?.[k] || ""} onChange={(e) => setDims(v.id, k, e.target.value)} /></td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {DIMS.map(([k, l]) => <Row key={k} label={l}><Input inputMode="decimal" value={(variants[0] && form.design.dims[variants[0].id]?.[k]) || ""} onChange={(e) => variants[0] && setDims(variants[0].id, k, e.target.value)} /></Row>)}
          </div>
        )}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Row label="Tolerancias"><Input value={form.design.tolerance || ""} onChange={(e) => setD({ tolerance: e.target.value })} placeholder="Ej. ±1 mm en cortes, ±2 mm en conjunto" /></Row>
          <Row label="Acabado"><Input value={form.design.finish || ""} onChange={(e) => setD({ finish: e.target.value })} placeholder="Ej. Pintura electrostática, pulido satinado" /></Row>
          <Row label="Consideraciones técnicas" wide><Textarea rows={4} value={form.design.notes || ""} onChange={(e) => setD({ notes: e.target.value })} /></Row>
        </div>
      </Card>
      <Card title="Planos y archivos de diseño" subtitle="Planos, renders y archivos CAD.">
        <FilesBox files={dossier.design_files} onChange={onFiles} label="Adjuntar planos" disabled={locked} />
      </Card>
    </fieldset>
  )
}

/** /ingenieria/:id — the technical dossier of one product. */
const DossierPage = () => {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const prompt = usePrompt()
  const [params, setParams] = useSearchParams()
  const [dossier, setDossier] = useState<Dossier | null>(null)
  const [product, setProduct] = useState<ProductInfo | null>(null)
  const [modules, setModules] = useState<EngModule[]>([])
  const [pieces, setPieces] = useState<Piece[]>([])
  const [notes, setNotes] = useState<Note[]>([])
  const [bom, setBom] = useState<BomLine[]>([])
  const [processes, setProcesses] = useState<Process[]>([])
  const [tests, setTests] = useState<EngTest[]>([])
  const [revisions, setRevisions] = useState<Revision[]>([])
  const [events, setEvents] = useState<EngEvent[]>([])
  const [approval, setApproval] = useState<Approval>({ can_approve: false, approvers: [] })
  const [me, setMe] = useState<string | null>(null)
  const [printing, setPrinting] = useState(false)
  const [form, setForm] = useState<Form | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [moduleDirty, setModuleDirty] = useState(false)
  const [newSection, setNewSection] = useState("")
  const [quickNote, setQuickNote] = useState(false)
  const tab = params.get("tab") || "general"

  useEffect(() => {
    getDossier(id).then((r) => { setDossier(r.dossier); setForm(toForm(r.dossier)); setProduct(r.product); setModules(r.modules); setPieces(r.pieces); setNotes(r.notes); setBom(r.bom); setProcesses(r.processes); setTests(r.tests); setRevisions(r.revisions); setEvents(r.events); setApproval(r.approval) })
      .catch((e) => setError(errorMessage(e, "No se pudo cargar el expediente")))
  }, [id])
  useEffect(() => { sdk.admin.user.me().then(({ user }) => setMe(user.email)).catch(() => setMe(null)) }, [])

  const dirty = useMemo(() => !!(dossier && form && stable(toBody(form)) !== stable(toBody(toForm(dossier)))), [dossier, form])
  useEffect(() => {
    if (!dirty && !moduleDirty) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty, moduleDirty])

  if (error) return <Container className="flex flex-col gap-3"><Text>{error}</Text><div><Button size="small" variant="secondary" asChild><Link to="/ingenieria">Volver</Link></Button></div></Container>
  if (!dossier || !form) return <Container><Text size="small" className="text-ui-fg-subtle">Cargando…</Text></Container>

  // Variants of the product; if it was deleted, the ones the design still mentions
  const variants: Variant[] = product?.variants.length ? product.variants : Object.keys(dossier.design.dims).map((k, i) => ({ id: k, title: `Variante ${i + 1}`, sku: null }))
  const tabs: [string, string][] = [["general", "General"], ["desarrollo", "Desarrollo"], ["diseno", "Diseño"], ["despiece", "Despiece"], ["materiales", "Materiales"], ["procesos", "Procesos"], ["bitacora", "Bitácora"], ["validacion", "Validación"], ["historial", "Historial"], ...form.sections.map((s) => [`sec-${s.id}`, s.name] as [string, string])]
  const goTab = async (t: string) => {
    if (t === tab) return
    if (tab === "despiece" && moduleDirty && !(await prompt({ title: "Cambios sin guardar", description: "El módulo abierto tiene cambios sin guardar. ¿Descartarlos?", confirmText: "Descartar", cancelText: "Seguir editando" }))) return
    setModuleDirty(false)
    setParams((p) => { const n = new URLSearchParams(p); if (t === "general") n.delete("tab"); else n.set("tab", t); return n }, { replace: true })
  }
  const set = (patch: Partial<Form>) => setForm({ ...form, ...patch })
  const save = async () => {
    if (form.sections.some((s) => !s.name.trim())) { toast.error("Cada sección necesita un nombre"); return }
    setBusy(true)
    try { const { dossier: d } = await updateDossier(dossier.id, toBody(form)); setDossier(d); setForm(toForm(d)); toast.success("Expediente guardado") }
    catch (e) { toast.error(errorMessage(e, "No se pudo guardar")) } finally { setBusy(false) }
  }
  /** Files save at once and only touch their own list (the rest of the form keeps its unsaved edits). */
  const saveFiles = (key: "files" | "design_files") => async (files: EngFile[]) => {
    const { dossier: d } = await updateDossier(dossier.id, { [key]: files })
    setDossier((prev) => (prev ? { ...prev, [key]: d[key], updated_at: d.updated_at, actor_email: d.actor_email } : d))
  }
  const addSection = () => {
    const name = newSection.trim()
    if (!name) return
    if (tabs.some(([, l]) => l.toLowerCase() === name.toLowerCase())) { toast.error("Ya existe una pestaña con ese nombre"); return }
    const s: Section = { id: localId("sec"), name, fields: [] }
    setForm({ ...form, sections: [...form.sections, s] }); setNewSection("")
    toast.info("Sección agregada. Guarde los cambios para conservarla.")
  }
  const removeDossier = async () => {
    if (!(await prompt({ title: "Eliminar expediente", description: `Se eliminará el expediente de «${dossier.product_title}» con sus módulos, piezas y apuntes. El producto web no se toca.`, confirmText: "Eliminar", cancelText: "Cancelar" }))) return
    try { await deleteDossier(dossier.id); toast.success("Expediente eliminado"); navigate("/ingenieria") } catch (e) { toast.error(errorMessage(e, "No se pudo eliminar")) }
  }
  const section = tab.startsWith("sec-") ? form.sections.find((s) => `sec-${s.id}` === tab) : null
  const setSection = (s: Section) => set({ sections: form.sections.map((x) => (x.id === s.id ? s : x)) })
  const fixedStatus = !MANUAL_STATUSES.includes(form.status)
  const locked = LOCKED_STATUSES.includes(dossier.status)
  const flowDone = (r: { dossier: Dossier; revisions: Revision[]; events: EngEvent[] }) => { setDossier(r.dossier); setForm(toForm(r.dossier)); setRevisions(r.revisions); setEvents(r.events) }

  return (
    <div className="flex flex-col gap-4">
      <Container className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-4">
            {dossier.thumbnail ? <img src={dossier.thumbnail} alt="" className="h-16 w-16 rounded-md border border-ui-border-base object-cover" /> : <span className="h-16 w-16 rounded-md bg-ui-bg-subtle" />}
            <div className="min-w-0">
              <Link to="/ingenieria" className="txt-compact-small inline-flex items-center gap-1 text-ui-fg-subtle hover:text-ui-fg-base"><ArrowUturnLeft /> Expedientes</Link>
              <Heading level="h1" className="mt-1">{dossier.product_title}</Heading>
              <div className="mt-1 flex flex-wrap items-center gap-2 txt-compact-small text-ui-fg-subtle">
                {dossier.code && <span>{dossier.code}</span>}{dossier.line && <span>· {dossier.line}</span>}<span>· REV {dossier.rev}</span>
                <Badge size="2xsmall" color={STATUS[dossier.status].color}>{STATUS[dossier.status].label}</Badge>
                {variants.length > 1 && <span>· {variants.length} variantes</span>}
              </div>
              {!product && <Text size="xsmall" className="mt-1 text-ui-fg-error">El producto web de este expediente ya no existe.</Text>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {product && <Button size="small" variant="secondary" asChild><Link to={`/productos-web/${product.id}`}>Producto web</Link></Button>}
            <Button size="small" variant="secondary" onClick={() => setQuickNote(true)}><Plus /> Apunte rápido</Button>
            <Button size="small" onClick={() => setPrinting(true)}><DocumentText /> Imprimir / PDF</Button>
          </div>
        </div>
        <div className="-mb-4 flex gap-1 overflow-x-auto border-t border-ui-border-base pt-2">
          {tabs.map(([k, l]) => (
            <button key={k} type="button" onClick={() => goTab(k)} className={`whitespace-nowrap border-b-2 px-3 py-2.5 txt-compact-small ${tab === k ? "border-ui-fg-interactive font-medium text-ui-fg-interactive" : "border-transparent text-ui-fg-subtle hover:text-ui-fg-base"}`}>{l}</button>
          ))}
        </div>
      </Container>

      <FlowBar dossier={dossier} revisions={revisions} approval={approval} me={me} dirty={dirty || moduleDirty} onDone={flowDone} />

      {dirty && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ui-border-strong bg-ui-bg-base px-4 py-2.5 shadow-elevation-card-rest">
          <Text size="small">Hay cambios sin guardar en el expediente.</Text>
          <div className="flex gap-2"><Button size="small" variant="transparent" onClick={() => setForm(toForm(dossier))}>Descartar</Button><Button size="small" onClick={save} isLoading={busy}>Guardar cambios</Button></div>
        </div>
      )}

      {tab === "general" && (
        <>
          <fieldset disabled={locked} className="contents">
          <Card title="Identificación y propósito">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Row label="Producto" hint="El nombre se cambia en Productos web."><Input value={dossier.product_title} disabled /></Row>
              <Row label="Código técnico"><Input value={form.code} onChange={(e) => set({ code: e.target.value })} placeholder="Ej. KM-VET-JA05" /></Row>
              <Row label="Responsable técnico"><Input value={form.owner} onChange={(e) => set({ owner: e.target.value })} /></Row>
              <Row label="Estado de desarrollo" hint={fixedStatus ? "Lo fija el flujo de revisión y aprobación." : "«En revisión», «Aprobado» y «Obsoleto» los pone el flujo de revisión."}>
                {fixedStatus ? <Input value={STATUS[form.status].label} disabled /> : (
                  <Select value={form.status} onValueChange={(v) => set({ status: v as Form["status"] })}>
                    <Select.Trigger><Select.Value /></Select.Trigger>
                    <Select.Content>{MANUAL_STATUSES.map((s) => <Select.Item key={s} value={s}>{STATUS[s].label}</Select.Item>)}</Select.Content>
                  </Select>
                )}
              </Row>
              <Row label="Uso previsto"><Input value={form.intended_use} onChange={(e) => set({ intended_use: e.target.value })} /></Row>
              <Row label="Ambiente de utilización"><Input value={form.environment} onChange={(e) => set({ environment: e.target.value })} placeholder="Ej. Consultorio, quirófano, clínica veterinaria" /></Row>
              <Row label="Propósito" wide><Textarea rows={3} value={form.purpose} onChange={(e) => set({ purpose: e.target.value })} /></Row>
              <Row label="Necesidad / problema que resuelve" wide><Textarea rows={3} value={form.need} onChange={(e) => set({ need: e.target.value })} /></Row>
              <Row label="Requisitos funcionales" wide><Textarea rows={4} placeholder="Un requisito por línea (al imprimir sale con viñetas)" value={form.requirements} onChange={(e) => set({ requirements: e.target.value })} /></Row>
              <Row label="Restricciones de diseño" wide><Textarea rows={3} placeholder="Una restricción por línea (al imprimir sale con viñetas)" value={form.restrictions} onChange={(e) => set({ restrictions: e.target.value })} /></Row>
            </div>
          </Card>
          <Card title="Especificaciones adicionales" subtitle="Campos propios de este producto.">
            <FieldsEditor fields={form.custom} onChange={(custom) => set({ custom })} />
          </Card>
          <Card title="Archivos generales" subtitle="Fotos, documentos y referencias del producto.">
            <FilesBox files={dossier.files} onChange={saveFiles("files")} disabled={locked} />
          </Card>
          </fieldset>
          {!locked && <Card title="Personalización del expediente" subtitle="Agregue una pestaña propia para este producto, sin afectar a los demás.">
            <div className="flex flex-wrap items-center gap-2">
              <Input size="small" className="max-w-xs" placeholder="Nombre de la sección" value={newSection} onChange={(e) => setNewSection(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") addSection() }} />
              <Button size="small" variant="secondary" onClick={addSection} disabled={!newSection.trim()}><Plus /> Sección</Button>
            </div>
          </Card>}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <Text size="xsmall" className="text-ui-fg-muted">Creado {fmtDateTime(dossier.created_at)} · Último cambio {fmtDateTime(dossier.updated_at)}{dossier.actor_email ? ` por ${dossier.actor_email}` : ""}</Text>
            <Button size="small" variant="transparent" className="text-ui-fg-error" onClick={removeDossier}><Trash /> Eliminar expediente</Button>
          </div>
        </>
      )}

      {tab === "desarrollo" && <EngNotes mode="development" dossierId={dossier.id} notes={notes} onNotes={setNotes} />}
      {tab === "bitacora" && <EngNotes mode="log" dossierId={dossier.id} notes={notes} onNotes={setNotes} />}
      {tab === "diseno" && <DesignTab form={form} set={setForm} variants={variants} dossier={dossier} onFiles={saveFiles("design_files")} locked={locked} />}
      {tab === "materiales" && <EngBom dossierId={dossier.id} lines={bom} variants={variants} onLines={setBom} locked={locked} />}
      {tab === "procesos" && <EngProcesses dossierId={dossier.id} processes={processes} onProcesses={setProcesses} locked={locked} />}
      {tab === "validacion" && <EngTests dossierId={dossier.id} tests={tests} onTests={setTests} locked={locked} />}
      {tab === "historial" && <EngHistory dossier={dossier} revisions={revisions} events={events} />}
      {tab === "despiece" && <EngDespiece dossierId={dossier.id} modules={modules} pieces={pieces} variants={variants} onModules={setModules} onPieces={setPieces} onDirty={setModuleDirty} locked={locked} />}
      {section && (
        <Card
          title={section.name}
          action={locked ? undefined : <Button size="small" variant="transparent" className="text-ui-fg-error" onClick={async () => {
            if (!(await prompt({ title: "Quitar sección", description: `Se quitará la pestaña «${section.name}» con sus campos al guardar.`, confirmText: "Quitar", cancelText: "Cancelar" }))) return
            set({ sections: form.sections.filter((s) => s.id !== section.id) }); goTab("general")
          }}><Trash /> Quitar sección</Button>}
        >
          <fieldset disabled={locked} className="contents">
          <Row label="Nombre de la pestaña"><Input value={section.name} onChange={(e) => setSection({ ...section, name: e.target.value })} /></Row>
          <FieldsEditor fields={section.fields} onChange={(fields) => setSection({ ...section, fields })} emptyText="Sin campos. Agregue los que necesite esta sección." />
          </fieldset>
        </Card>
      )}
      {tab.startsWith("sec-") && !section && <Container><Text size="small" className="text-ui-fg-subtle">Esta sección ya no existe.</Text></Container>}

      <PrintDrawer open={printing} onOpenChange={setPrinting} dossier={dossier} variants={variants} revisions={revisions} />
      <NoteDrawer open={quickNote} onOpenChange={setQuickNote} dossierId={dossier.id} note={null} onSaved={(n, created) => setNotes((list) => (created ? [n, ...list] : list.map((x) => (x.id === n.id ? n : x))))} />
    </div>
  )
}

export default DossierPage
