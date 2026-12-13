import { EllipsisHorizontal, PencilSquare, Plus, Trash } from "@medusajs/icons"
import { Button, Checkbox, Drawer, DropdownMenu, IconButton, Input, Label, Select, Text, Textarea, toast, usePrompt } from "@medusajs/ui"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { FIELD_TYPES, errorMessage, fileSize, isImage, newField, uploadEngFiles, type EngField, type EngFile, type FieldType } from "../lib/engineering"

/** Labelled form row used across the module. */
export function Row({ label, hint, children, wide }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={`flex flex-col gap-1.5 ${wide ? "md:col-span-2" : ""}`}>
      <Label size="small" weight="plus">{label}</Label>
      {children}
      {hint && <Text size="xsmall" className="text-ui-fg-subtle">{hint}</Text>}
    </div>
  )
}

/** Card with a title, an optional action on the right and its body. */
export function Card({ title, action, children, subtitle }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-ui-border-base bg-ui-bg-base p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><h2 className="txt-compact-medium-plus text-ui-fg-base">{title}</h2>{subtitle && <Text size="xsmall" className="mt-0.5 text-ui-fg-subtle">{subtitle}</Text>}</div>
        {action}
      </div>
      {children}
    </section>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-lg border border-dashed border-ui-border-base p-6 text-center"><Text size="small" className="text-ui-fg-subtle">{children}</Text></div>
}

/* ─── Custom fields ────────────────────────────────────────────────────────── */

/** Defines a field: name, type, unit, required for review, printed. */
export function FieldDrawer({ open, onOpenChange, field, onSave }: { open: boolean; onOpenChange: (o: boolean) => void; field: EngField | null; onSave: (f: EngField) => void }) {
  const [draft, setDraft] = useState<EngField>(newField(""))
  useEffect(() => { if (open) setDraft(field ? { ...field } : newField("")) }, [open, field])
  const save = () => {
    if (!draft.name.trim()) { toast.error("Indique el nombre del campo"); return }
    onSave({ ...draft, name: draft.name.trim(), unit: draft.type === "measure" || draft.type === "number" ? draft.unit?.trim() || null : null, value: draft.type === "yesno" && !["Sí", "No", ""].includes(draft.value) ? "" : draft.value })
    onOpenChange(false)
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content>
        <Drawer.Header><Drawer.Title>{field ? "Editar campo" : "Agregar campo"}</Drawer.Title></Drawer.Header>
        <Drawer.Body className="flex flex-col gap-4 overflow-y-auto">
          <Row label="Nombre del campo *"><Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Ej. Espesor de lámina" autoFocus /></Row>
          <Row label="Tipo">
            <Select value={draft.type} onValueChange={(v) => setDraft({ ...draft, type: v as FieldType })}>
              <Select.Trigger><Select.Value /></Select.Trigger>
              <Select.Content>{FIELD_TYPES.map((t) => <Select.Item key={t.value} value={t.value}>{t.label}</Select.Item>)}</Select.Content>
            </Select>
          </Row>
          {(draft.type === "measure" || draft.type === "number") && <Row label="Unidad" hint="Opcional. Ej. mm, kg, cal."><Input value={draft.unit || ""} onChange={(e) => setDraft({ ...draft, unit: e.target.value })} /></Row>}
          <label className="flex items-center gap-2"><Checkbox checked={draft.required} onCheckedChange={(c) => setDraft({ ...draft, required: c === true })} /><Text size="small">Obligatorio para revisión</Text></label>
          <label className="flex items-center gap-2"><Checkbox checked={draft.print} onCheckedChange={(c) => setDraft({ ...draft, print: c === true })} /><Text size="small">Visible en impresión</Text></label>
        </Drawer.Body>
        <Drawer.Footer><Drawer.Close asChild><Button size="small" variant="secondary">Cancelar</Button></Drawer.Close><Button size="small" onClick={save}>{field ? "Guardar" : "Agregar"}</Button></Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  )
}

function FieldInput({ field, onChange }: { field: EngField; onChange: (value: string) => void }) {
  if (field.type === "long") return <Textarea rows={3} value={field.value} onChange={(e) => onChange(e.target.value)} />
  if (field.type === "yesno") {
    return (
      <Select value={field.value || "__none"} onValueChange={(v) => onChange(v === "__none" ? "" : v)}>
        <Select.Trigger><Select.Value /></Select.Trigger>
        <Select.Content><Select.Item value="__none">—</Select.Item><Select.Item value="Sí">Sí</Select.Item><Select.Item value="No">No</Select.Item></Select.Content>
      </Select>
    )
  }
  const numeric = field.type === "number" || field.type === "measure"
  return <Input value={field.value} inputMode={numeric ? "decimal" : undefined} onChange={(e) => onChange(e.target.value)} />
}

/** Values of a list of custom fields, with add / edit / remove of the fields themselves. */
export function FieldsEditor({ fields, onChange, emptyText = "Sin campos. Agregue los que necesite este producto." }: { fields: EngField[]; onChange: (f: EngField[]) => void; emptyText?: string }) {
  const [editing, setEditing] = useState<EngField | null>(null)
  const [open, setOpen] = useState(false)
  const prompt = usePrompt()
  const setValue = (id: string, value: string) => onChange(fields.map((f) => (f.id === id ? { ...f, value } : f)))
  const remove = async (f: EngField) => {
    if (f.value && !(await prompt({ title: "Quitar campo", description: `Se quitará «${f.name}» con su valor.`, confirmText: "Quitar", cancelText: "Cancelar" }))) return
    onChange(fields.filter((x) => x.id !== f.id))
  }
  return (
    <div className="flex flex-col gap-3">
      {fields.length ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {fields.map((f) => (
            <div key={f.id} className={`flex flex-col gap-1.5 ${f.type === "long" ? "md:col-span-2" : ""}`}>
              <div className="flex items-center justify-between gap-2">
                <Label size="small" weight="plus">{f.name}{f.unit ? ` (${f.unit})` : ""}{f.required ? " *" : ""}{!f.print && <span className="ml-1 font-normal text-ui-fg-muted">· no se imprime</span>}</Label>
                <DropdownMenu>
                  <DropdownMenu.Trigger asChild><IconButton size="2xsmall" variant="transparent" aria-label={`Opciones de ${f.name}`}><EllipsisHorizontal /></IconButton></DropdownMenu.Trigger>
                  <DropdownMenu.Content>
                    <DropdownMenu.Item className="gap-2" onClick={() => { setEditing(f); setOpen(true) }}><PencilSquare /> Editar campo</DropdownMenu.Item>
                    <DropdownMenu.Item className="gap-2 text-ui-fg-error" onClick={() => remove(f)}><Trash /> Quitar</DropdownMenu.Item>
                  </DropdownMenu.Content>
                </DropdownMenu>
              </div>
              <FieldInput field={f} onChange={(v) => setValue(f.id, v)} />
            </div>
          ))}
        </div>
      ) : <Text size="small" className="text-ui-fg-subtle">{emptyText}</Text>}
      <div><Button size="small" variant="secondary" type="button" onClick={() => { setEditing(null); setOpen(true) }}><Plus /> Campo</Button></div>
      <FieldDrawer open={open} onOpenChange={setOpen} field={editing} onSave={(f) => onChange(editing ? fields.map((x) => (x.id === f.id ? f : x)) : [...fields, f])} />
    </div>
  )
}

/* ─── Files ────────────────────────────────────────────────────────────────── */

/**
 * Photos, drawings and documents. Uploading and removing save at once through `onChange` (which persists),
 * so files never stay orphaned in storage; a removed file is deleted from storage by the server.
 */
export function FilesBox({ files, onChange, label = "Adjuntar fotos, planos o documentos", disabled }: { files: EngFile[]; onChange: (files: EngFile[]) => Promise<void>; label?: string; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const prompt = usePrompt()
  const upload = async (list: File[]) => {
    if (!list.length) return
    setBusy(true)
    try {
      const uploaded = await uploadEngFiles(list)
      await onChange([...files, ...uploaded])
      toast.success(uploaded.length === 1 ? "Archivo guardado" : `${uploaded.length} archivos guardados`)
    } catch (e) { toast.error(errorMessage(e, "No se pudo subir el archivo")) } finally { setBusy(false); if (input.current) input.current.value = "" }
  }
  const remove = async (f: EngFile) => {
    if (!(await prompt({ title: "Quitar archivo", description: `Se eliminará «${f.name}». No se puede recuperar.`, confirmText: "Quitar", cancelText: "Cancelar" }))) return
    setBusy(true)
    try { await onChange(files.filter((x) => x.id !== f.id)) } catch (e) { toast.error(errorMessage(e, "No se pudo quitar")) } finally { setBusy(false) }
  }
  return (
    <div className="flex flex-col gap-3">
      {disabled && !files.length && <Text size="xsmall" className="text-ui-fg-muted">Sin archivos.</Text>}
      {files.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {files.map((f) => (
            <div key={f.id} className="flex w-40 flex-col gap-1">
              <a href={f.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-md border border-ui-border-base bg-ui-bg-subtle">
                {isImage(f) ? <img src={f.url} alt={f.name} className="h-28 w-full object-contain" loading="lazy" /> : <div className="flex h-28 items-center justify-center p-2 text-center"><Text size="xsmall" className="break-all text-ui-fg-interactive">{f.name.split(".").pop()?.toUpperCase() || "Archivo"}</Text></div>}
              </a>
              <Text size="xsmall" className="truncate" title={f.name}>{f.name}</Text>
              <div className="flex items-center justify-between">
                <Text size="xsmall" className="text-ui-fg-muted">{fileSize(f.size)}</Text>
                {!disabled && <Button size="small" variant="transparent" className="text-ui-fg-error" onClick={() => remove(f)} disabled={busy}>Quitar</Button>}
              </div>
            </div>
          ))}
        </div>
      )}
      {!disabled && (
        <div className="flex flex-wrap items-center gap-2">
          <input ref={input} type="file" multiple className="hidden" onChange={(e) => upload(Array.from(e.target.files || []))} />
          <Button size="small" variant="secondary" type="button" isLoading={busy} onClick={() => input.current?.click()}><Plus /> {label}</Button>
          <Text size="xsmall" className="text-ui-fg-subtle">Las fotos se optimizan (WebP, máx. 2400 px). PDF y planos hasta 25 MB.</Text>
        </div>
      )}
    </div>
  )
}
