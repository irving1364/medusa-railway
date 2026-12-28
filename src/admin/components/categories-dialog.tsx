import { Badge, Button, FocusModal, Heading, IconButton, Input, Label, Prompt, Select, Switch, Text, Textarea, Tooltip, toast } from "@medusajs/ui"
import { ArrowDownMini, ArrowUpMini, PencilSquare, Plus, Trash } from "@medusajs/icons"
import { useEffect, useMemo, useRef, useState } from "react"
import {
  STOREFRONT_URL, createCategory, deleteCategory, webUpload, errorMessage, listManagedCategories, slugify, updateCategory, type CategoryInput, type ManagedCategory,
} from "../lib/web-products"
import { COMPANY_LABEL, companyColor, defaultCompanyCode, useCompanies, useCompany, type CompanyCode } from "../lib/companies"
import CompanySwitcher from "./company-switcher"

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Called after any change so the caller can reload its category selects. */
  onChanged?: () => void
}

type Draft = { id: string | null; name: string; handle: string; handleCustom: boolean; parent: string | null; description: string; items: string; visible: boolean; photo: string; companies: string[] }
const NO_PARENT = "__line__"

const str = (v: unknown) => (typeof v === "string" ? v : "")
const pad = (n: number) => String(n).padStart(2, "0")
/** Photo the website shows when none was uploaded: the line's environment photo, or the subcategory's seeded image. */
const LINE_PHOTO: Record<string, string> = { MED: "mobiliario-medico", VET: "mobiliario-veterinario", TEC: "mobiliario-tecnico" }
const linePhoto = (code: string) => `${STOREFRONT_URL}/images/lineas/${LINE_PHOTO[code.split("-")[0].toUpperCase()] || LINE_PHOTO.MED}.webp`
const numberOf = (c: ManagedCategory) => parseInt(str(c.metadata.number) || str(c.metadata.code).split("-")[1] || "0", 10) || 0

/**
 * Manage the website's categories without leaving "Productos web": lines (parents) and their
 * subcategories (children). Codes like "MED-09" are filled in automatically so the storefront keeps its numbering.
 * Each line belongs to one or more companies (metadata.companies); its subcategories follow it. The header
 * switcher filters the list the same way as the rest of the admin.
 */
export default function CategoriesDialog({ open, onOpenChange, onChanged }: Props) {
  const [cats, setCats] = useState<ManagedCategory[]>([])
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [toDelete, setToDelete] = useState<ManagedCategory | null>(null)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const [company] = useCompany()
  const companyList = useCompanies()
  const companyCodes = (companyList.length ? companyList.map((c) => c.code) : ["fabmetal", "karven"]) as CompanyCode[]

  /** What the website shows for a category right now (uploaded photo, else its default). */
  const shownPhoto = (c: { metadata: Record<string, unknown>; parent_category_id: string | null }) => {
    const parent = c.parent_category_id ? cats.find((x) => x.id === c.parent_category_id) : null
    const code = str((parent || c).metadata.code)
    return str(c.metadata.photo) || (c.parent_category_id ? str(c.metadata.image) : "") || linePhoto(code)
  }
  const upload = async (file: File | undefined) => {
    if (!file || !draft) return
    setUploading(true)
    try { const [f] = await webUpload([file]); setDraft((d) => (d ? { ...d, photo: f.url } : d)) } catch (e) { toast.error(errorMessage(e, "No se pudo subir la foto")) } finally { setUploading(false); if (fileRef.current) fileRef.current.value = "" }
  }

  const load = () => {
    setLoading(true)
    return listManagedCategories().then(setCats).catch((e) => toast.error(errorMessage(e, "No se pudieron cargar las categorías"))).finally(() => setLoading(false))
  }
  useEffect(() => { if (open) { load(); setDraft(null) } }, [open])

  const allLines = useMemo(() => cats.filter((c) => !c.parent_category_id), [cats])
  /** Lines of the company chosen in the switcher ("Todas" shows every line). */
  const lines = useMemo(() => allLines.filter((l) => company === "all" || l.companies.includes(company)), [allLines, company])
  const childrenOf = (id: string) => cats.filter((c) => c.parent_category_id === id)

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true)
    try { await fn(); toast.success(ok); await load(); onChanged?.(); return true } catch (e) { toast.error(errorMessage(e, "No se pudo guardar")); return false } finally { setBusy(false) }
  }

  /** Next code for a new category: "MED-09" under a line, or a 3-letter code for a new line. */
  const codeFor = (name: string, parent: string | null, selfId: string | null) => {
    if (parent) {
      const line = cats.find((c) => c.id === parent)
      const prefix = str(line?.metadata.code) || (line?.handle || "CAT").slice(0, 3).toUpperCase()
      const n = Math.max(0, ...childrenOf(parent).filter((c) => c.id !== selfId).map(numberOf)) + 1
      return { code: `${prefix}-${pad(n)}`, number: pad(n) }
    }
    const used = new Set(allLines.filter((l) => l.id !== selfId).map((l) => str(l.metadata.code)))
    const base = slugify(name).replace(/-/g, "").toUpperCase().slice(0, 3) || "LIN"
    let code = base
    for (let i = 2; used.has(code); i++) code = `${base.slice(0, 2)}${i}`
    const n = Math.max(0, ...allLines.filter((l) => l.id !== selfId).map(numberOf)) + 1
    return { code, number: pad(n) }
  }

  const startNew = (parent: string | null) => setDraft({ id: null, name: "", handle: "", handleCustom: false, parent, description: "", items: "", visible: true, photo: "", companies: [defaultCompanyCode(company)] })
  const startEdit = (c: ManagedCategory) => setDraft({ id: c.id, name: c.name, handle: c.handle, handleCustom: true, parent: c.parent_category_id, description: c.description, items: str(c.metadata.items), visible: c.is_active && !c.is_internal, photo: str(c.metadata.photo), companies: c.companies })
  const toggleCompany = (code: string, on: boolean) => draft && setDraft({ ...draft, companies: on ? [...draft.companies.filter((x) => x !== code), code] : draft.companies.filter((x) => x !== code) })

  const save = async () => {
    if (!draft || !draft.name.trim() || (!draft.parent && !draft.companies.length)) return
    const current = draft.id ? cats.find((c) => c.id === draft.id) : null
    const parentChanged = !current || (current.parent_category_id || null) !== (draft.parent || null)
    const meta: Record<string, unknown> = { ...(current?.metadata || {}), items: draft.parent ? draft.items.trim() || null : null, photo: draft.photo || null }
    if (parentChanged) Object.assign(meta, codeFor(draft.name, draft.parent, draft.id))
    // Lines keep the companies whose web shows them; subcategories follow their line
    if (draft.parent) delete meta.companies
    else meta.companies = companyCodes.filter((c) => draft.companies.includes(c))
    const body: CategoryInput = {
      name: draft.name.trim(),
      handle: (draft.handle.trim() ? slugify(draft.handle) : slugify(draft.name)) || undefined,
      description: draft.description.trim(),
      is_active: draft.visible,
      is_internal: false,
      metadata: meta,
    }
    if (!current || parentChanged) body.parent_category_id = draft.parent
    const ok = await run(() => (current ? updateCategory(current.id, body) : createCategory(body)), current ? "Categoría actualizada" : draft.parent ? "Subcategoría creada" : "Línea creada")
    if (ok) setDraft(null)
  }

  /** Takes the place of the neighbour shown above/below. Uses the neighbour's rank, so it also works when the list is filtered by company. */
  const move = (c: ManagedCategory, siblings: ManagedCategory[], dir: -1 | 1) => {
    const i = siblings.findIndex((s) => s.id === c.id)
    const other = siblings[i + dir]
    if (!other) return
    run(() => updateCategory(c.id, { rank: other.rank }), "Orden actualizado")
  }

  const toggleVisible = (c: ManagedCategory) => run(() => updateCategory(c.id, { is_active: !(c.is_active && !c.is_internal), is_internal: false }), c.is_active && !c.is_internal ? "Categoría oculta en la web" : "Categoría visible en la web")

  const remove = async () => {
    if (!toDelete) return
    const c = toDelete
    setToDelete(null)
    await run(() => deleteCategory(c.id), "Categoría eliminada")
  }

  const renderRow = (c: ManagedCategory, siblings: ManagedCategory[], child = false) => {
    const i = siblings.findIndex((s) => s.id === c.id)
    const kids = child ? [] : childrenOf(c.id)
    const visible = c.is_active && !c.is_internal
    const blocked = kids.length > 0 ? "Tiene subcategorías: elimínelas o muévalas primero" : c.product_count > 0 ? `Tiene ${c.product_count} producto${c.product_count === 1 ? "" : "s"}: cámbielos de categoría primero` : null
    return (
      <div key={c.id} className={`flex items-center gap-2 px-3 py-2 ${child ? "pl-9" : "bg-ui-bg-subtle"}`}>
        <img src={shownPhoto(c)} alt="" className={`shrink-0 rounded object-cover ${child ? "h-8 w-11" : "h-10 w-14"}`} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Text size="small" weight={child ? "regular" : "plus"} className={visible ? "" : "text-ui-fg-muted"}>{c.name}</Text>
            {str(c.metadata.code) && <Badge size="2xsmall" color="grey">{str(c.metadata.code)}</Badge>}
            {!child && c.companies.map((code) => <Badge key={code} size="2xsmall" color={companyColor(code)}>{COMPANY_LABEL[code as CompanyCode] || code}</Badge>)}
            {!visible && <Badge size="2xsmall" color="orange">Oculta</Badge>}
          </div>
          <Text size="xsmall" className="text-ui-fg-subtle">
            {child ? `${c.product_count} producto${c.product_count === 1 ? "" : "s"}` : `${kids.length} subcategoría${kids.length === 1 ? "" : "s"}`} · /{c.handle}
          </Text>
        </div>
        {!child && <Tooltip content="Agregar subcategoría"><IconButton size="small" variant="transparent" type="button" onClick={() => startNew(c.id)} disabled={busy}><Plus /></IconButton></Tooltip>}
        <Tooltip content={visible ? "Visible en la web (clic para ocultar)" : "Oculta (clic para mostrar)"}><span><Switch size="small" checked={visible} onCheckedChange={() => toggleVisible(c)} disabled={busy} /></span></Tooltip>
        <Tooltip content="Editar"><IconButton size="small" variant="transparent" type="button" onClick={() => startEdit(c)} disabled={busy}><PencilSquare /></IconButton></Tooltip>
        <Tooltip content="Subir"><IconButton size="small" variant="transparent" type="button" onClick={() => move(c, siblings, -1)} disabled={i === 0 || busy}><ArrowUpMini /></IconButton></Tooltip>
        <Tooltip content="Bajar"><IconButton size="small" variant="transparent" type="button" onClick={() => move(c, siblings, 1)} disabled={i === siblings.length - 1 || busy}><ArrowDownMini /></IconButton></Tooltip>
        <Tooltip content={blocked || "Eliminar"}><span><IconButton size="small" variant="transparent" type="button" onClick={() => setToDelete(c)} disabled={!!blocked || busy}><Trash /></IconButton></span></Tooltip>
      </div>
    )
  }

  const editing = draft?.id ? cats.find((c) => c.id === draft.id) : null
  const isLine = draft ? !draft.parent : false

  return (
    <FocusModal open={open} onOpenChange={onOpenChange}>
      <FocusModal.Content className="max-w-3xl">
        <FocusModal.Header>
          <div className="flex w-full items-center justify-end gap-2 pr-2">
            <div className="mr-auto"><CompanySwitcher compact /></div>
            <Button size="small" variant="secondary" type="button" onClick={() => startNew(null)} disabled={busy}>Nueva línea principal</Button>
            <Button size="small" type="button" onClick={() => startNew(lines[0]?.id || null)} disabled={busy || !lines.length}>Nueva subcategoría</Button>
          </div>
        </FocusModal.Header>
        <FocusModal.Body className="flex flex-col gap-4 overflow-y-auto p-6">
          <div>
            <Heading level="h2">Categorías de la web</Heading>
            <Text size="small" className="text-ui-fg-subtle">Las <b>líneas principales</b> (categoría madre) agrupan <b>subcategorías</b> (categoría hija). Los productos se asignan a una subcategoría. Cada línea se muestra solo en la web de las empresas marcadas, y sus subcategorías la siguen. Los cambios se ven en la web en unos minutos.</Text>
          </div>

          {draft && (
            <div className="flex shrink-0 flex-col gap-3 rounded-lg border border-ui-border-interactive bg-ui-bg-subtle p-4">
              <Text size="small" weight="plus">{editing ? `Editar "${editing.name}"` : isLine ? "Nueva línea principal" : "Nueva subcategoría"}</Text>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <Label size="small">Nombre *</Label>
                  <Input size="small" autoFocus value={draft.name} placeholder={isLine ? "Ej. Mobiliario de laboratorio" : "Ej. Vitrinas clínicas"}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value, handle: draft.handleCustom ? draft.handle : slugify(e.target.value) })} />
                </div>
                <div className="flex flex-col gap-1">
                  <Label size="small">Pertenece a</Label>
                  <Select value={draft.parent || NO_PARENT} onValueChange={(v) => setDraft({ ...draft, parent: v === NO_PARENT ? null : v })}
                    disabled={!!editing && !editing.parent_category_id && childrenOf(editing.id).length > 0}>
                    <Select.Trigger><Select.Value /></Select.Trigger>
                    <Select.Content>
                      <Select.Item value={NO_PARENT}>— Es una línea principal —</Select.Item>
                      {allLines.filter((l) => l.id !== draft.id && (l.id === draft.parent || lines.includes(l))).map((l) => <Select.Item key={l.id} value={l.id}>{l.name}</Select.Item>)}
                    </Select.Content>
                  </Select>
                </div>
                <div className="flex flex-col gap-1">
                  <Label size="small">Dirección en la web</Label>
                  <Input size="small" value={draft.handle} placeholder="se genera del nombre" onChange={(e) => setDraft({ ...draft, handle: e.target.value, handleCustom: true })} />
                  {editing && draft.handle !== editing.handle && <Text size="xsmall" className="text-ui-fg-error">Cambiar la dirección rompe los enlaces que ya se hayan compartido.</Text>}
                </div>
                <div className="flex flex-col gap-1 md:col-span-2">
                  <Label size="small">Se muestra en la web de</Label>
                  {isLine ? (
                    <div className="flex flex-wrap items-center gap-4">
                      {companyCodes.map((code) => (
                        <label key={code} className="flex items-center gap-2">
                          <Switch size="small" checked={draft.companies.includes(code)} onCheckedChange={(v) => toggleCompany(code, v)} />
                          <Text size="small">{COMPANY_LABEL[code] || code}</Text>
                        </label>
                      ))}
                      {!draft.companies.length && <Text size="xsmall" className="text-ui-fg-error">Elija al menos una empresa.</Text>}
                    </div>
                  ) : (
                    <Text size="xsmall" className="text-ui-fg-subtle">
                      {(() => { const p = allLines.find((l) => l.id === draft.parent); return p ? `${p.companies.map((code) => COMPANY_LABEL[code as CompanyCode] || code).join(" y ")} (igual que su línea «${p.name}»).` : "—" })()}
                    </Text>
                  )}
                </div>
                <div className="flex items-center gap-2 pt-5">
                  <Switch id="cat-visible" checked={draft.visible} onCheckedChange={(v) => setDraft({ ...draft, visible: v })} />
                  <Label size="small" htmlFor="cat-visible">Visible en la web</Label>
                </div>
                <div className="flex flex-col gap-1 md:col-span-2">
                  <Label size="small">Descripción</Label>
                  <Textarea rows={2} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} placeholder="Texto corto que se muestra en la web" />
                </div>
                <div className="flex flex-col gap-1 md:col-span-2">
                  <Label size="small">Foto</Label>
                  <div className="flex items-center gap-3">
                    <img src={draft.photo || shownPhoto({ metadata: { ...(editing?.metadata || {}), photo: "" }, parent_category_id: draft.parent })} alt="" className="h-20 w-28 shrink-0 rounded-md border border-ui-border-base object-cover" />
                    <div className="flex flex-col gap-1">
                      <div className="flex gap-2">
                        <Button size="small" variant="secondary" type="button" isLoading={uploading} onClick={() => fileRef.current?.click()}>{draft.photo ? "Cambiar foto" : "Subir foto"}</Button>
                        {draft.photo && <Button size="small" variant="transparent" type="button" onClick={() => setDraft({ ...draft, photo: "" })}>Quitar</Button>}
                      </div>
                      <Text size="xsmall" className="text-ui-fg-subtle">{draft.photo ? "Foto propia. Se ve en la web al guardar." : "Foto por defecto de la web. Suba una para cambiarla."} Horizontal, idealmente 1600 × 1200 px.</Text>
                    </div>
                    <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
                  </div>
                </div>
                {!isLine && (
                  <div className="flex flex-col gap-1 md:col-span-2">
                    <Label size="small">Productos incluidos</Label>
                    <Input size="small" value={draft.items} onChange={(e) => setDraft({ ...draft, items: e.target.value })} placeholder="Ej. Vitrinas de medicamentos, vitrinas de instrumental y vitrinas murales" />
                  </div>
                )}
              </div>
              {isLine && !editing && <Text size="xsmall" className="text-ui-fg-subtle">Una línea nueva aparece en el menú de la web. Después agréguele subcategorías con el botón +.</Text>}
              <div className="flex justify-end gap-2">
                <Button size="small" variant="secondary" type="button" onClick={() => setDraft(null)} disabled={busy}>Cancelar</Button>
                <Button size="small" type="button" onClick={save} isLoading={busy} disabled={!draft.name.trim() || uploading || (isLine && !draft.companies.length)}>Guardar</Button>
              </div>
            </div>
          )}

          <div className="shrink-0 divide-y divide-ui-border-base overflow-hidden rounded-lg border border-ui-border-base">
            {lines.map((l) => (
              <div key={l.id} className="divide-y divide-ui-border-base">
                {renderRow(l, lines)}
                {childrenOf(l.id).map((c, _i, sib) => renderRow(c, sib, true))}
                {childrenOf(l.id).length === 0 && <div className="py-2 pl-9"><Text size="xsmall" className="text-ui-fg-muted">Sin subcategorías.</Text></div>}
              </div>
            ))}
            {!loading && lines.length === 0 && <div className="px-3 py-4"><Text size="small" className="text-ui-fg-subtle">{allLines.length ? `${COMPANY_LABEL[company]} todavía no tiene líneas. Cree la primera línea principal, o marque esta empresa en una línea existente (cambie a «Todas» para verlas).` : "Todavía no hay categorías. Cree la primera línea principal."}</Text></div>}
            {loading && !cats.length && <div className="px-3 py-4"><Text size="small" className="text-ui-fg-subtle">Cargando…</Text></div>}
          </div>
        </FocusModal.Body>
      </FocusModal.Content>

      <Prompt open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <Prompt.Content>
          <Prompt.Header>
            <Prompt.Title>Eliminar "{toDelete?.name}"</Prompt.Title>
            <Prompt.Description>La categoría desaparece de la web. Esta acción no se puede deshacer.</Prompt.Description>
          </Prompt.Header>
          <Prompt.Footer>
            <Prompt.Cancel>Cancelar</Prompt.Cancel>
            <Prompt.Action onClick={remove}>Eliminar</Prompt.Action>
          </Prompt.Footer>
        </Prompt.Content>
      </Prompt>
    </FocusModal>
  )
}
