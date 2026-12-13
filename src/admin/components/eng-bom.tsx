import { PencilSquare, Plus, Trash } from "@medusajs/icons"
import { Badge, Button, Checkbox, Drawer, IconButton, Input, Select, Text, toast, usePrompt } from "@medusajs/ui"
import { useEffect, useMemo, useState } from "react"
import { UNITS, type PurchaseItem } from "../lib/purchases"
import {
  appliesTo, createBomLine, deleteBomLine, errorMessage, fmtNum, requiredFor, updateBomLine, variantsLabel,
  type BomLine, type Variant,
} from "../lib/engineering"
import { Card, Empty, Row } from "./eng-parts"
import { ItemSearch } from "./work-materials"

interface Draft { text: string; item: { id: string; name: string; unit: string } | null; unit: string; quantity: string; waste: string; use: string; variant_ids: string[] | null }
const emptyDraft = (): Draft => ({ text: "", item: null, unit: "Unidades", quantity: "1", waste: "", use: "", variant_ids: null })

/** Add or edit one material: a Compras item (stock, purchases) or a free line, quantity per finished unit. */
function BomDrawer({ open, onOpenChange, dossierId, line, variants, onSaved }: {
  open: boolean; onOpenChange: (o: boolean) => void; dossierId: string; line: BomLine | null; variants: Variant[]; onSaved: (l: BomLine, created: boolean) => void
}) {
  const [d, setD] = useState<Draft>(emptyDraft())
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!open) return
    setD(line ? {
      text: line.name, item: line.item ? { id: line.item.id, name: line.item.name, unit: line.item.unit } : null, unit: line.unit,
      quantity: String(line.quantity), waste: line.waste_pct === null ? "" : String(line.waste_pct), use: line.use || "", variant_ids: line.variant_ids,
    } : emptyDraft())
  }, [open, line])
  const multi = variants.length > 1
  const toggle = (id: string, on: boolean) => {
    const current = d.variant_ids || variants.map((v) => v.id)
    const next = on ? [...new Set([...current, id])] : current.filter((x) => x !== id)
    setD({ ...d, variant_ids: next.length === variants.length ? null : next })
  }
  const save = async () => {
    const quantity = Number(String(d.quantity).replace(",", "."))
    const waste = d.waste.trim() === "" ? null : Number(d.waste.replace(",", "."))
    if (!d.item && !d.text.trim()) { toast.error("Elija un material de Compras o escriba su nombre"); return }
    if (!(quantity > 0)) { toast.error("La cantidad debe ser mayor que cero"); return }
    if (waste !== null && !(waste >= 0)) { toast.error("La merma debe ser un porcentaje"); return }
    if (multi && d.variant_ids && !d.variant_ids.length) { toast.error("Marque al menos una variante"); return }
    setBusy(true)
    try {
      const body = { ...(d.item ? { item_id: d.item.id } : { item_id: null, name: d.text.trim(), unit: d.unit }), quantity, waste_pct: waste, use: d.use.trim() || null, variant_ids: d.variant_ids }
      const { line: saved } = line ? await updateBomLine(line.id, body) : await createBomLine(dossierId, body)
      onSaved(saved, !line); onOpenChange(false)
      toast.success(line ? "Material actualizado" : "Material agregado")
    } catch (e) { toast.error(errorMessage(e, "No se pudo guardar")) } finally { setBusy(false) }
  }
  const unit = d.item ? d.item.unit : d.unit
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content>
        <Drawer.Header><Drawer.Title>{line ? "Editar material" : "Agregar material"}</Drawer.Title></Drawer.Header>
        <Drawer.Body className="flex flex-col gap-4 overflow-y-auto">
          <Row label="Material *" hint={d.item ? "Del catálogo de Compras: lleva stock y entra en «Comprar lo que falta»." : "Busque en Compras → Materiales. Si no está, escriba el nombre: quedará como línea libre (no mueve stock)."}>
            <ItemSearch value={d.item ? d.item.name : d.text} onText={(text) => setD({ ...d, text, item: null })} onPick={(it: PurchaseItem) => setD({ ...d, item: { id: it.id, name: it.name, unit: it.unit }, text: it.name })} />
          </Row>
          {d.item && <div><Badge size="2xsmall" color="green">Vinculado a Compras</Badge> <Button size="small" variant="transparent" onClick={() => setD({ ...d, item: null })}>Desvincular</Button></div>}
          <div className="grid grid-cols-2 gap-3">
            <Row label={`Cantidad por unidad (${unit.toLowerCase()})`}><Input inputMode="decimal" value={d.quantity} onChange={(e) => setD({ ...d, quantity: e.target.value })} /></Row>
            {d.item ? <Row label="Unidad"><Input value={d.item.unit} disabled /></Row> : (
              <Row label="Unidad">
                <Select value={d.unit} onValueChange={(u) => setD({ ...d, unit: u })}>
                  <Select.Trigger><Select.Value /></Select.Trigger>
                  <Select.Content>{UNITS.map((u) => <Select.Item key={u} value={u}>{u}</Select.Item>)}</Select.Content>
                </Select>
              </Row>
            )}
            <Row label="Merma (%)" hint="Opcional. Se suma al cargar en una orden."><Input inputMode="decimal" value={d.waste} placeholder="0" onChange={(e) => setD({ ...d, waste: e.target.value })} /></Row>
          </div>
          <Row label="Aplicación" hint="Dónde se usa. Ej. Marco superior, patas."><Input value={d.use} onChange={(e) => setD({ ...d, use: e.target.value })} /></Row>
          {multi && (
            <div className="flex flex-col gap-2 rounded-lg border border-ui-border-base p-3">
              <Text size="small" weight="plus">Variantes que lo usan</Text>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {variants.map((v) => <label key={v.id} className="flex items-center gap-2"><Checkbox checked={!d.variant_ids || d.variant_ids.includes(v.id)} onCheckedChange={(c) => toggle(v.id, c === true)} /><Text size="small">{v.title}</Text></label>)}
              </div>
              <Text size="xsmall" className="text-ui-fg-subtle">Si la cantidad cambia según la variante, cree una línea por variante.</Text>
            </div>
          )}
        </Drawer.Body>
        <Drawer.Footer><Drawer.Close asChild><Button size="small" variant="secondary">Cancelar</Button></Drawer.Close><Button size="small" onClick={save} isLoading={busy}>{line ? "Guardar" : "Agregar"}</Button></Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  )
}

/** Lista de materiales (BOM) of the dossier, plus what N units of a variant need against the current stock. */
export default function EngBom({ dossierId, lines, variants, onLines, locked }: { dossierId: string; lines: BomLine[]; variants: Variant[]; onLines: (l: BomLine[]) => void; locked?: boolean }) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<BomLine | null>(null)
  const [units, setUnits] = useState("1")
  const [variant, setVariant] = useState<string>(variants[0]?.id || "")
  const prompt = usePrompt()
  const multi = variants.length > 1
  const saved = (l: BomLine, created: boolean) => onLines(created ? [...lines, l] : lines.map((x) => (x.id === l.id ? l : x)))
  const remove = async (l: BomLine) => {
    if (!(await prompt({ title: "Quitar material", description: `Se quitará «${l.name}» de la lista de materiales.`, confirmText: "Quitar", cancelText: "Cancelar" }))) return
    try { await deleteBomLine(l.id); onLines(lines.filter((x) => x.id !== l.id)) } catch (e) { toast.error(errorMessage(e, "No se pudo quitar")) }
  }
  const n = Math.max(0, Number(units) || 0)
  // One row per material: the same Compras item on several lines (e.g. a variant extension) is added up before comparing with stock
  const plan = useMemo(() => {
    const rows = new Map<string, { key: string; name: string; unit: string; need: number; stock: number | null; count: number }>()
    for (const l of lines.filter((x) => appliesTo(x.variant_ids, multi ? variant : null))) {
      const key = l.item ? `i:${l.item.id}` : `f:${l.name.trim().toLowerCase()}|${l.unit}`
      const row = rows.get(key) || { key, name: l.name, unit: l.unit, need: 0, stock: l.item ? l.item.stock : null, count: 0 }
      row.need = Math.round((row.need + requiredFor(l, n)) * 1000) / 1000
      row.count += 1
      rows.set(key, row)
    }
    return [...rows.values()].map((r) => ({ ...r, short: r.stock === null ? null : Math.max(0, Math.round((r.need - r.stock) * 1000) / 1000) }))
  }, [lines, n, variant, multi])

  return (
    <>
      <Card
        title="Lista de materiales (BOM)"
        subtitle="Cantidades por UNA unidad terminada, en la unidad de compra. Los materiales de Compras se pueden cargar después en una orden del Taller."
        action={locked ? undefined : <Button size="small" onClick={() => { setEditing(null); setOpen(true) }}><Plus /> Material</Button>}
      >
        {!lines.length ? <Empty>Sin materiales registrados. Agréguelos desde el catálogo de Compras o como línea libre.</Empty> : (
          <div className="overflow-x-auto rounded-lg border border-ui-border-base">
            <table className="w-full text-sm">
              <thead className="border-b border-ui-border-base bg-ui-bg-subtle text-left text-xs text-ui-fg-subtle">
                <tr><th className="px-3 py-2 font-medium">Material</th><th className="px-3 py-2 text-right font-medium">Por unidad</th><th className="px-3 py-2 text-right font-medium">Merma</th>{multi && <th className="px-3 py-2 font-medium">Variantes</th>}<th className="px-3 py-2 font-medium">Aplicación</th><th className="px-3 py-2 text-right font-medium">Stock actual</th><th className="px-3 py-2" /></tr>
              </thead>
              <tbody className="divide-y divide-ui-border-base">
                {lines.map((l) => (
                  <tr key={l.id} className="hover:bg-ui-bg-base-hover">
                    <td className="px-3 py-2">
                      <div className="font-medium">{l.item?.ref && <span className="mr-1 font-mono text-[11px] text-ui-fg-muted">[{l.item.ref}]</span>}{l.name}</div>
                      {l.item_missing ? <Badge size="2xsmall" color="red">Ya no existe en Compras</Badge> : !l.item_id ? <Text size="xsmall" className="text-ui-fg-muted">Línea libre: no mueve stock</Text> : l.item && !l.item.active ? <Badge size="2xsmall" color="orange">Inactivo en Compras</Badge> : null}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{fmtNum(l.quantity)} {l.unit.toLowerCase()}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{l.waste_pct ? `${fmtNum(l.waste_pct)} %` : "—"}</td>
                    {multi && <td className="px-3 py-2 text-xs">{variantsLabel(l.variant_ids, variants)}</td>}
                    <td className="px-3 py-2 text-xs">{l.use || "—"}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{l.item ? <span className={l.item.stock < 0 ? "text-ui-fg-error" : ""}>{fmtNum(l.item.stock)}</span> : "—"}</td>
                    <td className="px-3 py-2 text-right">
                      <div className="flex justify-end gap-1">
                        {!locked && <IconButton size="small" variant="transparent" onClick={() => { setEditing(l); setOpen(true) }} aria-label={`Editar ${l.name}`}><PencilSquare /></IconButton>}
                        {!locked && <IconButton size="small" variant="transparent" onClick={() => remove(l)} aria-label={`Quitar ${l.name}`}><Trash /></IconButton>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {lines.length > 0 && (
        <Card title="Calcular necesidad" subtitle="Cuánto material piden N unidades, comparado con el stock actual de Compras. No reserva ni descuenta nada.">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-28"><Row label="Unidades"><Input type="number" min={1} value={units} onChange={(e) => setUnits(e.target.value)} /></Row></div>
            {multi && (
              <div className="min-w-[200px]">
                <Row label="Variante">
                  <Select value={variant} onValueChange={setVariant}>
                    <Select.Trigger><Select.Value /></Select.Trigger>
                    <Select.Content>{variants.map((v) => <Select.Item key={v.id} value={v.id}>{v.title}</Select.Item>)}</Select.Content>
                  </Select>
                </Row>
              </div>
            )}
          </div>
          <div className="overflow-x-auto rounded-lg border border-ui-border-base">
            <table className="w-full text-sm">
              <thead className="border-b border-ui-border-base bg-ui-bg-subtle text-left text-xs text-ui-fg-subtle"><tr><th className="px-3 py-2 font-medium">Material</th><th className="px-3 py-2 text-right font-medium">Necesario</th><th className="px-3 py-2 text-right font-medium">En stock</th><th className="px-3 py-2 text-right font-medium">Faltaría</th></tr></thead>
              <tbody className="divide-y divide-ui-border-base">
                {plan.map(({ key, name, unit, count, need, stock, short }) => (
                  <tr key={key}>
                    <td className="px-3 py-2">{name}{count > 1 && <span className="ml-1 text-xs text-ui-fg-muted">({count} líneas sumadas)</span>}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{fmtNum(need)} {unit.toLowerCase()}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{stock === null ? "—" : fmtNum(stock)}</td>
                    <td className="px-3 py-2 text-right">{short === null ? <span className="text-ui-fg-muted">—</span> : short > 0 ? <Badge size="2xsmall" color="red">{fmtNum(short)}</Badge> : <Badge size="2xsmall" color="green">Cubierto</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      <BomDrawer open={open} onOpenChange={setOpen} dossierId={dossierId} line={editing} variants={variants} onSaved={saved} />
    </>
  )
}
