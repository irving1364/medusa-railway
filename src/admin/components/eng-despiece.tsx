import { Plus, Trash } from "@medusajs/icons"
import { Badge, Button, Checkbox, Drawer, Input, Select, Text, Textarea, toast, usePrompt } from "@medusajs/ui"
import { useEffect, useMemo, useState } from "react"
import {
  createModule, createPiece, deleteModule, deletePiece, errorMessage, listTemplates, stable, updateModule, updatePiece, variantsLabel,
  type EngModule, type Piece, type PieceInput, type Template, type Variant,
} from "../lib/engineering"
import { Card, Empty, FieldsEditor, FilesBox, Row } from "./eng-parts"

const emptyPiece = (): PieceInput => ({ name: "", code: null, location: null, material: null, quantity: 1, variant_ids: null, cut: null, finished: null, bends: null, holes: null, join_method: null, tolerance: null, notes: null, fields: [], files: [] })

const TEXT_FIELDS: [keyof PieceInput, string, string?][] = [
  ["code", "Código"], ["location", "Ubicación"], ["material", "Material / espesor", "Ej. Inoxidable AISI 304, cal. 16"],
  ["cut", "Medidas de corte"], ["finished", "Medidas terminadas"], ["bends", "Dobleces / ángulos"], ["holes", "Perforaciones"],
  ["join_method", "Método de unión"], ["tolerance", "Tolerancias"],
]

/** Every specification of one piece, the variants that use it, extra fields and evidence. */
function PieceDrawer({ open, onOpenChange, module, piece, variants, onSaved, locked }: {
  open: boolean; onOpenChange: (o: boolean) => void; module: EngModule; piece: Piece | null; variants: Variant[]; onSaved: (p: Piece, created: boolean) => void; locked?: boolean
}) {
  const [draft, setDraft] = useState<PieceInput>(emptyPiece())
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!open) return
    if (piece) { const { id: _i, dossier_id: _d, module_id: _m, sort_order: _s, ...rest } = piece; setDraft(rest) } else setDraft(emptyPiece())
  }, [open, piece])
  const set = (patch: Partial<PieceInput>) => setDraft((d) => ({ ...d, ...patch }))
  const multi = variants.length > 1
  const toggleVariant = (id: string, on: boolean) => {
    const current = draft.variant_ids || variants.map((v) => v.id)
    const next = on ? [...new Set([...current, id])] : current.filter((x) => x !== id)
    set({ variant_ids: next.length === variants.length ? null : next })
  }
  const save = async () => {
    if (!draft.name.trim()) { toast.error("Indique el nombre de la pieza"); return }
    if (multi && draft.variant_ids && !draft.variant_ids.length) { toast.error("Marque al menos una variante"); return }
    setBusy(true)
    try {
      const { files: _f, ...body } = draft
      const clean = { ...body, name: draft.name.trim(), quantity: Math.max(0, Math.round(Number(draft.quantity) || 0)) }
      const res = piece ? await updatePiece(piece.id, clean) : await createPiece(module.id, { ...clean, files: [] })
      onSaved(res.piece, !piece)
      toast.success(piece ? "Pieza guardada" : "Pieza agregada")
      if (piece) onOpenChange(false)
    } catch (e) { toast.error(errorMessage(e, "No se pudo guardar la pieza")) } finally { setBusy(false) }
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content className="max-w-2xl">
        <Drawer.Header><Drawer.Title>{piece ? piece.name : "Nueva pieza"} <span className="txt-small font-normal text-ui-fg-subtle">· {module.name}</span></Drawer.Title></Drawer.Header>
        <Drawer.Body className="flex flex-col gap-5 overflow-y-auto">
          <fieldset disabled={locked} className="contents">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Row label="Nombre *"><Input value={draft.name} onChange={(e) => set({ name: e.target.value })} autoFocus={!piece} /></Row>
            <Row label="Cantidad por unidad"><Input type="number" min={0} step={1} value={String(draft.quantity)} onChange={(e) => set({ quantity: Number(e.target.value) })} /></Row>
            {TEXT_FIELDS.map(([k, label, ph]) => <Row key={k} label={label}><Input value={(draft[k] as string) || ""} placeholder={ph} onChange={(e) => set({ [k]: e.target.value || null } as Partial<PieceInput>)} /></Row>)}
            <Row label="Instrucciones" wide><Textarea rows={4} value={draft.notes || ""} onChange={(e) => set({ notes: e.target.value || null })} /></Row>
          </div>
          {multi && (
            <div className="flex flex-col gap-2 rounded-lg border border-ui-border-base p-3">
              <Text size="small" weight="plus">Variantes que usan esta pieza</Text>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {variants.map((v) => (
                  <label key={v.id} className="flex items-center gap-2"><Checkbox checked={!draft.variant_ids || draft.variant_ids.includes(v.id)} onCheckedChange={(c) => toggleVariant(v.id, c === true)} /><Text size="small">{v.title}</Text></label>
                ))}
              </div>
              <Text size="xsmall" className="text-ui-fg-subtle">Si la cantidad cambia según la medida, cree una pieza por variante con su cantidad.</Text>
            </div>
          )}
          <div className="flex flex-col gap-2"><Text size="small" weight="plus">Campos adicionales</Text><FieldsEditor fields={draft.fields} onChange={(fields) => set({ fields })} emptyText="Sin campos adicionales." /></div>
          </fieldset>
          <div className="flex flex-col gap-2">
            <Text size="small" weight="plus">Evidencias y planos de la pieza</Text>
            {piece
              ? <FilesBox files={draft.files} disabled={locked} onChange={async (files) => { const { piece: p } = await updatePiece(piece.id, { files }); set({ files: p.files }); onSaved(p, false) }} label="Adjuntar" />
              : <Text size="xsmall" className="text-ui-fg-subtle">Guarde la pieza para adjuntar fotos o planos.</Text>}
          </div>
        </Drawer.Body>
        <Drawer.Footer><Drawer.Close asChild><Button size="small" variant="secondary">{locked ? "Cerrar" : piece ? "Cancelar" : "Cerrar"}</Button></Drawer.Close>{!locked && <Button size="small" onClick={save} isLoading={busy}>{piece ? "Guardar pieza" : "Agregar pieza"}</Button>}</Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  )
}

/** "Agregar módulo": from a template (with its reference fields) or empty with a name. */
function NewModuleDrawer({ open, onOpenChange, dossierId, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; dossierId: string; onCreated: (m: EngModule) => void }) {
  const [templates, setTemplates] = useState<Template[]>([])
  const [templateId, setTemplateId] = useState("__none")
  const [name, setName] = useState("")
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (open) { setTemplateId("__none"); setName(""); listTemplates().then(({ templates }) => setTemplates(templates)).catch(() => setTemplates([])) } }, [open])
  const template = templates.find((t) => t.id === templateId)
  const save = async () => {
    if (!template && !name.trim()) { toast.error("Elija una plantilla o escriba el nombre"); return }
    setBusy(true)
    try { const { module } = await createModule(dossierId, { name: name.trim() || undefined, template_id: template?.id || null }); onCreated(module); onOpenChange(false) }
    catch (e) { toast.error(errorMessage(e, "No se pudo agregar el módulo")) } finally { setBusy(false) }
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content>
        <Drawer.Header><Drawer.Title>Agregar módulo técnico</Drawer.Title></Drawer.Header>
        <Drawer.Body className="flex flex-col gap-4 overflow-y-auto">
          <Row label="Plantilla" hint={template ? `Campos: ${template.fields.join(" · ") || "ninguno"}` : "Sin plantilla: el módulo empieza vacío."}>
            <Select value={templateId} onValueChange={setTemplateId}>
              <Select.Trigger><Select.Value /></Select.Trigger>
              <Select.Content><Select.Item value="__none">Personalizado (sin plantilla)</Select.Item>{templates.map((t) => <Select.Item key={t.id} value={t.id}>{t.name}</Select.Item>)}</Select.Content>
            </Select>
          </Row>
          <Row label={template ? "Nombre específico (opcional)" : "Nombre del módulo *"} hint={template ? `Si lo deja vacío se llamará «${template.name}».` : undefined}><Input value={name} onChange={(e) => setName(e.target.value)} placeholder={template ? template.name : "Ej. Soporte de suero"} /></Row>
        </Drawer.Body>
        <Drawer.Footer><Drawer.Close asChild><Button size="small" variant="secondary">Cancelar</Button></Drawer.Close><Button size="small" onClick={save} isLoading={busy}>Agregar</Button></Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  )
}

/** Despiece: tree of modules (subconjuntos) with their fields, instructions, files and pieces. */
export default function EngDespiece({ dossierId, modules, pieces, variants, onModules, onPieces, onDirty, locked }: {
  dossierId: string; modules: EngModule[]; pieces: Piece[]; variants: Variant[]; locked?: boolean
  onModules: (m: EngModule[]) => void; onPieces: (p: Piece[]) => void; onDirty: (dirty: boolean) => void
}) {
  const [selected, setSelected] = useState<string | null>(modules[0]?.id || null)
  const current = modules.find((m) => m.id === selected) || modules[0] || null
  const [draft, setDraft] = useState<EngModule | null>(current)
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const [pieceOpen, setPieceOpen] = useState(false)
  const [piece, setPiece] = useState<Piece | null>(null)
  const prompt = usePrompt()
  useEffect(() => { setDraft(current ? { ...current } : null) }, [current?.id])
  const dirty = !!(draft && current && (draft.name !== current.name || (draft.notes || "") !== (current.notes || "") || stable(draft.fields) !== stable(current.fields)))
  useEffect(() => { onDirty(dirty) }, [dirty])
  const modulePieces = useMemo(() => pieces.filter((p) => p.module_id === current?.id), [pieces, current?.id])

  const pick = async (id: string) => {
    if (id === current?.id) return
    if (dirty && !(await prompt({ title: "Cambios sin guardar", description: `El módulo «${current?.name}» tiene cambios sin guardar. ¿Descartarlos?`, confirmText: "Descartar", cancelText: "Seguir editando" }))) return
    setSelected(id)
  }
  const replace = (m: EngModule) => onModules(modules.map((x) => (x.id === m.id ? m : x)))
  const save = async () => {
    if (!draft || !current) return
    if (!draft.name.trim()) { toast.error("Indique el nombre del módulo"); return }
    setBusy(true)
    try { const { module } = await updateModule(current.id, { name: draft.name.trim(), notes: draft.notes || null, fields: draft.fields }); replace(module); setDraft({ ...module }); toast.success("Módulo guardado") }
    catch (e) { toast.error(errorMessage(e, "No se pudo guardar el módulo")) } finally { setBusy(false) }
  }
  const remove = async () => {
    if (!current) return
    const n = modulePieces.length
    if (!(await prompt({ title: "Eliminar módulo", description: `Se eliminará «${current.name}»${n ? ` con sus ${n} pieza${n === 1 ? "" : "s"}` : ""}.`, confirmText: "Eliminar", cancelText: "Cancelar" }))) return
    try {
      await deleteModule(current.id)
      const rest = modules.filter((m) => m.id !== current.id)
      onModules(rest); onPieces(pieces.filter((p) => p.module_id !== current.id)); setSelected(rest[0]?.id || null)
    } catch (e) { toast.error(errorMessage(e, "No se pudo eliminar")) }
  }
  const removePiece = async (p: Piece) => {
    if (!(await prompt({ title: "Eliminar pieza", description: `Se eliminará «${p.name}».`, confirmText: "Eliminar", cancelText: "Cancelar" }))) return
    try { await deletePiece(p.id); onPieces(pieces.filter((x) => x.id !== p.id)) } catch (e) { toast.error(errorMessage(e, "No se pudo eliminar")) }
  }
  const pieceSaved = (p: Piece, created: boolean) => {
    onPieces(created ? [...pieces, p] : pieces.map((x) => (x.id === p.id ? p : x)))
    if (created) setPiece(p) // stays open so files can be attached right away
  }

  return (
    <Card title="Árbol de ingeniería" subtitle="Módulos (subconjuntos) del producto y sus piezas." action={locked ? undefined : <Button size="small" onClick={() => setAdding(true)}><Plus /> Módulo</Button>}>
      {!modules.length ? <Empty>Agregue un módulo para comenzar (Estructura, Gavetas, Tapicería…).</Empty> : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
          <nav className="flex flex-col gap-1">
            {modules.map((m) => {
              const n = pieces.filter((p) => p.module_id === m.id).length
              return (
                <button key={m.id} type="button" onClick={() => pick(m.id)} className={`flex items-center justify-between gap-2 rounded-md px-3 py-2 text-left txt-compact-small ${m.id === current?.id ? "bg-ui-bg-base-pressed font-medium text-ui-fg-base" : "text-ui-fg-subtle hover:bg-ui-bg-base-hover"}`}>
                  <span className="truncate">{m.name}</span><span className="text-xs text-ui-fg-muted">{n}</span>
                </button>
              )
            })}
          </nav>
          {current && draft && (
            <div className="flex min-w-0 flex-col gap-5">
              <fieldset disabled={locked} className="contents">
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-0 flex-1"><Row label="Nombre del módulo"><Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Row></div>
                {current.template && current.template !== draft.name && <Badge size="2xsmall" color="grey">Plantilla: {current.template}</Badge>}
                {!locked && <Button size="small" variant="transparent" className="text-ui-fg-error" onClick={remove}><Trash /> Eliminar módulo</Button>}
              </div>
              <FieldsEditor fields={draft.fields} onChange={(fields) => setDraft({ ...draft, fields })} emptyText="Sin campos en este módulo." />
              <Row label="Instrucciones del subconjunto"><Textarea rows={3} value={draft.notes || ""} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} /></Row>
              </fieldset>
              {dirty && !locked && <div className="flex items-center gap-2"><Button size="small" onClick={save} isLoading={busy}>Guardar módulo</Button><Button size="small" variant="transparent" onClick={() => setDraft({ ...current })}>Descartar</Button></div>}
              <div className="flex flex-col gap-2">
                <Text size="small" weight="plus">Archivos del módulo</Text>
                <FilesBox files={current.files} disabled={locked} onChange={async (files) => { const { module } = await updateModule(current.id, { files }); replace(module) }} label="Adjuntar" />
              </div>
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between"><Text size="small" weight="plus">Piezas ({modulePieces.length})</Text>{!locked && <Button size="small" variant="secondary" onClick={() => { setPiece(null); setPieceOpen(true) }}><Plus /> Pieza</Button>}</div>
                {!modulePieces.length ? <Empty>Agregue las piezas de este subconjunto.</Empty> : (
                  <div className="overflow-x-auto rounded-lg border border-ui-border-base">
                    <table className="w-full text-sm">
                      <thead className="border-b border-ui-border-base bg-ui-bg-subtle text-left text-xs text-ui-fg-subtle"><tr><th className="px-3 py-2 font-medium">Pieza</th><th className="px-3 py-2 font-medium">Material</th><th className="px-3 py-2 text-right font-medium">Cant.</th>{variants.length > 1 && <th className="px-3 py-2 font-medium">Variantes</th>}<th className="px-3 py-2 font-medium">Corte</th><th className="px-3 py-2" /></tr></thead>
                      <tbody className="divide-y divide-ui-border-base">
                        {modulePieces.map((p) => (
                          <tr key={p.id} className="hover:bg-ui-bg-base-hover">
                            <td className="px-3 py-2"><button type="button" className="text-left font-medium text-ui-fg-interactive hover:underline" onClick={() => { setPiece(p); setPieceOpen(true) }}>{p.name}</button>{p.code && <div className="text-xs text-ui-fg-muted">{p.code}</div>}</td>
                            <td className="px-3 py-2">{p.material || "—"}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{p.quantity}</td>
                            {variants.length > 1 && <td className="px-3 py-2 text-xs">{variantsLabel(p.variant_ids, variants)}</td>}
                            <td className="px-3 py-2 text-xs">{p.cut || "—"}</td>
                            <td className="px-3 py-2 text-right">{!locked && <Button size="small" variant="transparent" onClick={() => removePiece(p)} aria-label={`Eliminar ${p.name}`}><Trash /></Button>}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
      <NewModuleDrawer open={adding} onOpenChange={setAdding} dossierId={dossierId} onCreated={(m) => { onModules([...modules, m]); setSelected(m.id) }} />
      {current && <PieceDrawer open={pieceOpen} onOpenChange={setPieceOpen} module={current} piece={piece} variants={variants} onSaved={pieceSaved} locked={locked} />}
    </Card>
  )
}
