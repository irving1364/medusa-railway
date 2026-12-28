import { Badge, Button, FocusModal, Heading, IconButton, Input, Label, Switch, Text, Tooltip, toast, usePrompt } from "@medusajs/ui"
import { ArrowDownMini, ArrowUpMini, PencilSquare, Plus, Trash } from "@medusajs/icons"
import { useState } from "react"
import { FINISH_GROUPS, companiesOf, createFinish, deleteFinish, errorMessage, swatchStyle, updateFinish, type Finish, type FinishGroup, type FinishInput } from "../lib/web-products"
import { COMPANY_LABEL, companyColor, defaultCompanyCode, useCompanies, useCompany, type CompanyCode } from "../lib/companies"
import CompanySwitcher from "./company-switcher"

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  finishes: Finish[]
  onChanged: (next: Finish[]) => void
}

type Draft = FinishInput & { id?: string }
const blank = (group: FinishGroup, company: string): Draft => ({ group, name: "", code: "", hex: "#808080", metallic: false, description: "", extra_cost: false, companies: [company] })

/** One colour: create or edit. */
function FinishEditor({ value, onChange, onSave, onCancel, busy, companyCodes }: { value: Draft; onChange: (d: Draft) => void; onSave: () => void; onCancel: () => void; busy: boolean; companyCodes: CompanyCode[] }) {
  const validHex = /^#[0-9a-fA-F]{6}$/.test(value.hex)
  const chosen = companiesOf(value.companies)
  const setCompany = (code: string, on: boolean) => onChange({ ...value, companies: on ? [...chosen.filter((c) => c !== code), code] : chosen.filter((c) => c !== code) })
  const none = Array.isArray(value.companies) && value.companies.length === 0
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-ui-border-interactive bg-ui-bg-subtle p-3">
      <div className="grid gap-3 sm:grid-cols-[auto_1fr_8rem]">
        <div className="flex flex-col gap-1">
          <Label size="xsmall">Muestra</Label>
          <div className="flex items-center gap-2">
            <input type="color" aria-label="Elegir color" value={validHex ? value.hex : "#808080"} onChange={(e) => onChange({ ...value, hex: e.target.value })} className="h-8 w-10 cursor-pointer rounded border border-ui-border-base bg-transparent p-0.5" />
            <Input size="small" className="w-24 font-mono" value={value.hex} onChange={(e) => onChange({ ...value, hex: e.target.value.trim() })} placeholder="#1b2c3e" aria-label="Código hexadecimal" />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <Label size="xsmall">Nombre</Label>
          <Input size="small" autoFocus value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} placeholder={value.group === "structure" ? "Antracita" : "Azul Navy"} />
        </div>
        <div className="flex flex-col gap-1">
          <Label size="xsmall">Código (opcional)</Label>
          <Input size="small" value={value.code || ""} onChange={(e) => onChange({ ...value, code: e.target.value })} placeholder={value.group === "structure" ? "RAL 7016" : "Ref. proveedor"} />
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <Label size="xsmall">Descripción corta (opcional)</Label>
        <Input size="small" value={value.description || ""} onChange={(e) => onChange({ ...value, description: e.target.value })} placeholder="Institucional y atemporal." />
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Text size="xsmall" className="text-ui-fg-subtle">Se ofrece en la web de</Text>
        {companyCodes.map((code) => (
          <label key={code} className="flex items-center gap-2"><Switch size="small" checked={!none && chosen.includes(code)} onCheckedChange={(v) => setCompany(code, v)} /><Text size="small">{COMPANY_LABEL[code] || code}</Text></label>
        ))}
        {none && <Text size="xsmall" className="text-ui-fg-error">Elija al menos una empresa.</Text>}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <label className="flex items-center gap-2"><Switch size="small" checked={value.extra_cost} onCheckedChange={(v) => onChange({ ...value, extra_cost: v })} /><Text size="small">Tiene costo adicional</Text></label>
        {value.group === "structure" && <label className="flex items-center gap-2"><Switch size="small" checked={value.metallic} onCheckedChange={(v) => onChange({ ...value, metallic: v })} /><Text size="small">Metal sin pintar (muestra metálica)</Text></label>}
        <div className="ml-auto flex gap-2">
          <Button size="small" variant="secondary" type="button" onClick={onCancel}>Cancelar</Button>
          <Button size="small" type="button" onClick={onSave} isLoading={busy} disabled={!value.name.trim() || !validHex || none}>{value.id ? "Guardar" : "Crear color"}</Button>
        </div>
      </div>
    </div>
  )
}

/** Palette of structure and upholstery colours offered on the web. */
export default function FinishesDialog({ open, onOpenChange, finishes, onChanged }: Props) {
  const prompt = usePrompt()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)
  const [company] = useCompany()
  const companyList = useCompanies()
  const companyCodes = (companyList.length ? companyList.map((c) => c.code) : ["fabmetal", "karven"]) as CompanyCode[]

  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true)
    try { await fn(); toast.success(ok) } catch (e) { toast.error(errorMessage(e, "No se pudo guardar")) } finally { setBusy(false) }
  }

  const save = () => draft && run(async () => {
    const body: FinishInput = { group: draft.group, name: draft.name.trim(), code: draft.code?.trim() || null, hex: draft.hex.toLowerCase(), metallic: draft.group === "structure" && draft.metallic, description: draft.description?.trim() || null, extra_cost: draft.extra_cost, companies: companyCodes.filter((c) => companiesOf(draft.companies).includes(c)) }
    if (draft.id) {
      const { finish } = await updateFinish(draft.id, body)
      onChanged(finishes.map((f) => (f.id === finish.id ? finish : f)))
    } else {
      const { finish } = await createFinish(body)
      onChanged([...finishes, finish])
    }
    setDraft(null)
  }, draft.id ? "Color actualizado" : "Color creado")

  const toggle = (f: Finish) => run(async () => {
    const { finish } = await updateFinish(f.id, { active: !f.active })
    onChanged(finishes.map((x) => (x.id === finish.id ? finish : x)))
  }, f.active ? "Color oculto en la web" : "Color visible en la web")

  const remove = async (f: Finish) => {
    if (!(await prompt({ title: `Eliminar "${f.name}"`, description: "Deja de mostrarse en todos los productos. Las cotizaciones y pedidos que ya lo tienen no cambian. Si solo quiere ocultarlo por un tiempo, use el interruptor.", confirmText: "Eliminar", cancelText: "Volver" }))) return
    run(async () => { await deleteFinish(f.id); onChanged(finishes.filter((x) => x.id !== f.id)) }, "Color eliminado")
  }

  /** Swaps with the neighbour shown above/below; the whole group is renumbered so hidden (other company) colours keep their place. */
  const move = (list: Finish[], i: number, dir: -1 | 1) => {
    const a = list[i], b = list[i + dir]
    if (!a || !b) return
    const group = finishes.filter((f) => f.group === a.group)
    const ia = group.findIndex((f) => f.id === a.id), ib = group.findIndex((f) => f.id === b.id)
    const next = [...group]
    ;[next[ia], next[ib]] = [next[ib], next[ia]]
    run(async () => {
      await Promise.all(next.map((f, k) => updateFinish(f.id, { sort_order: (k + 1) * 10 })))
      const order = new Map(next.map((f, k) => [f.id, (k + 1) * 10]))
      onChanged(finishes.map((f) => (order.has(f.id) ? { ...f, sort_order: order.get(f.id)! } : f)).sort((a, b) => a.group.localeCompare(b.group) || a.sort_order - b.sort_order))
    }, "Orden actualizado")
  }

  return (
    <FocusModal open={open} onOpenChange={(o) => { if (!o) setDraft(null); onOpenChange(o) }}>
      <FocusModal.Content className="max-w-3xl">
        <FocusModal.Header><div className="flex w-full items-center justify-between gap-3 pr-2"><Heading level="h2">Colores y acabados</Heading><CompanySwitcher compact /></div></FocusModal.Header>
        <FocusModal.Body className="flex flex-col gap-6 overflow-y-auto p-6">
          <Text size="small" className="text-ui-fg-subtle">Paleta que la web ofrece en los productos que llevan color. Cada producto elige cuáles aplican. Un color oculto deja de mostrarse en la web sin borrarse. Cada color se ofrece solo en la web de las empresas marcadas.</Text>
          {FINISH_GROUPS.map((g) => {
            const list = finishes.filter((f) => f.group === g.value && (company === "all" || companiesOf(f.companies).includes(company)))
            return (
              <section key={g.value} className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div><Heading level="h3">{g.label}</Heading><Text size="xsmall" className="text-ui-fg-subtle">{g.hint}</Text></div>
                  <Button size="small" variant="secondary" type="button" onClick={() => setDraft(blank(g.value, defaultCompanyCode(company)))} disabled={!!draft}><Plus /> Agregar color</Button>
                </div>
                {draft && !draft.id && draft.group === g.value && <FinishEditor value={draft} onChange={setDraft} onSave={save} onCancel={() => setDraft(null)} busy={busy} companyCodes={companyCodes} />}
                <ul className="divide-y divide-ui-border-base rounded-lg border border-ui-border-base">
                  {list.map((f, i) => draft?.id === f.id ? (
                    <li key={f.id} className="p-2"><FinishEditor value={draft} onChange={setDraft} onSave={save} onCancel={() => setDraft(null)} busy={busy} companyCodes={companyCodes} /></li>
                  ) : (
                    <li key={f.id} className="flex items-center gap-3 px-3 py-2">
                      <span className="h-8 w-8 shrink-0 rounded-md border border-ui-border-base" style={swatchStyle(f)} />
                      <div className={`min-w-0 flex-1 ${f.active ? "" : "opacity-50"}`}>
                        <Text size="small" weight="plus" className="truncate">{f.name}{f.code ? <span className="ml-1.5 font-normal text-ui-fg-subtle">{f.code}</span> : null}</Text>
                        {f.description && <Text size="xsmall" className="truncate text-ui-fg-subtle">{f.description}</Text>}
                      </div>
                      {companiesOf(f.companies).map((code) => <Badge key={code} size="2xsmall" color={companyColor(code)}>{COMPANY_LABEL[code as CompanyCode] || code}</Badge>)}
                      {f.extra_cost && <Badge size="2xsmall" color="orange">Costo adicional</Badge>}
                      {!f.active && <Badge size="2xsmall" color="grey">Oculto</Badge>}
                      <Tooltip content={f.active ? "Ocultar en la web" : "Mostrar en la web"}><span><Switch size="small" checked={f.active} onCheckedChange={() => toggle(f)} disabled={busy} /></span></Tooltip>
                      <Tooltip content="Editar"><IconButton size="small" variant="transparent" type="button" onClick={() => setDraft({ ...f })} disabled={!!draft}><PencilSquare /></IconButton></Tooltip>
                      <Tooltip content="Subir"><IconButton size="small" variant="transparent" type="button" onClick={() => move(list, i, -1)} disabled={i === 0 || busy}><ArrowUpMini /></IconButton></Tooltip>
                      <Tooltip content="Bajar"><IconButton size="small" variant="transparent" type="button" onClick={() => move(list, i, 1)} disabled={i === list.length - 1 || busy}><ArrowDownMini /></IconButton></Tooltip>
                      <Tooltip content="Eliminar"><IconButton size="small" variant="transparent" type="button" onClick={() => remove(f)} disabled={busy}><Trash /></IconButton></Tooltip>
                    </li>
                  ))}
                  {!list.length && <li className="px-3 py-4"><Text size="small" className="text-ui-fg-subtle">{company === "all" ? "Sin colores en este grupo." : `${COMPANY_LABEL[company]} no tiene colores en este grupo.`}</Text></li>}
                </ul>
              </section>
            )
          })}
        </FocusModal.Body>
      </FocusModal.Content>
    </FocusModal>
  )
}
