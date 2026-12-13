import { Badge, Button, Checkbox, Drawer, Input, Select, Text, toast } from "@medusajs/ui"
import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import {
  STATUS, appliesTo, errorMessage, fmtDateTime, fmtNum, fromDossierInfo, getDossier, listDossiers, loadFromDossier, requiredFor,
  type BomLine, type DossierLite, type DossierStatus, type ProductInfo,
} from "../lib/engineering"
import type { WorkOrder } from "../lib/workshop"

type Loaded = { id: string; title: string; code: string | null; rev: string; status: DossierStatus; approvedRev: string | null; product: ProductInfo | null; bom: BomLine[] }

/**
 * "Cargar materiales del expediente": takes the BOM of the product's technical dossier, multiplies it by the units
 * of the order (plus scrap) and adds the chosen lines to the order's materials. Nothing is loaded automatically.
 */
export default function WorkFromDossier({ order, open, onOpenChange, onDone }: { order: WorkOrder; open: boolean; onOpenChange: (o: boolean) => void; onDone: (o: WorkOrder) => void }) {
  const [info, setInfo] = useState<Awaited<ReturnType<typeof fromDossierInfo>> | null>(null)
  const [dossier, setDossier] = useState<Loaded | null>(null)
  const [q, setQ] = useState("")
  const [results, setResults] = useState<DossierLite[]>([])
  const [variant, setVariant] = useState<string | null>(null)
  const [units, setUnits] = useState("1")
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)

  const pick = async (id: string, variantId: string | null) => {
    try {
      const r = await getDossier(id)
      setDossier({ id, title: r.dossier.product_title, code: r.dossier.code, rev: r.dossier.rev, status: r.dossier.status, approvedRev: r.revisions[0]?.rev || null, product: r.product, bom: r.bom })
      const variants = r.product?.variants || []
      setVariant(variants.length > 1 ? (variantId && variants.some((v) => v.id === variantId) ? variantId : variants[0].id) : null)
      setPicked(new Set(r.bom.map((l) => l.id)))
    } catch (e) { toast.error(errorMessage(e, "No se pudo abrir el expediente")) }
  }

  useEffect(() => {
    if (!open) return
    setDossier(null); setQ(""); setResults([]); setInfo(null)
    fromDossierInfo(order.id).then((r) => {
      setInfo(r); setUnits(String(r.quantity || 1))
      if (r.suggestion) pick(r.suggestion.dossier_id, r.suggestion.variant_id)
    }).catch((e) => toast.error(errorMessage(e, "No se pudo consultar el expediente")))
  }, [open, order.id])

  useEffect(() => {
    if (!open || dossier) return
    const t = setTimeout(() => listDossiers({ q: q.trim() || undefined }).then(({ dossiers }) => setResults(dossiers.slice(0, 20))).catch(() => setResults([])), 250)
    return () => clearTimeout(t)
  }, [q, open, dossier])

  const n = Math.max(0, Number(String(units).replace(",", ".")) || 0)
  const lines = useMemo(() => (dossier?.bom || []).filter((l) => appliesTo(l.variant_ids, variant)), [dossier, variant])
  const hidden = (dossier?.bom.length || 0) - lines.length
  const chosen = lines.filter((l) => picked.has(l.id))
  const previous = (info?.previous || []).filter((p) => p.dossier_id === dossier?.id)
  const existing = new Map((order.material_lines || []).filter((m) => m.item_id).map((m) => [m.item_id as string, m]))
  // Total per Compras item among the chosen lines (plus what the order already needs), to compare with stock
  const totals = new Map<string, number>()
  for (const l of chosen) if (l.item) totals.set(l.item.id, (totals.get(l.item.id) || 0) + requiredFor(l, n))
  for (const [id, m] of existing) if (totals.has(id)) totals.set(id, (totals.get(id) || 0) + (Number(m.required) || 0) - (Number(m.consumed) || 0))
  const variants = dossier?.product?.variants || []

  const submit = async () => {
    if (!dossier || !chosen.length) { toast.error("Marque al menos un material"); return }
    if (!(n > 0)) { toast.error("Indique cuántas unidades"); return }
    setBusy(true)
    try {
      const { order: o, added } = await loadFromDossier<WorkOrder>(order.id, { dossier_id: dossier.id, variant_id: variant, quantity: n, line_ids: chosen.map((l) => l.id) })
      onDone(o); onOpenChange(false)
      toast.success(`${added} material${added === 1 ? "" : "es"} cargado${added === 1 ? "" : "s"} del expediente`)
    } catch (e) { toast.error(errorMessage(e, "No se pudieron cargar los materiales")) } finally { setBusy(false) }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content className="max-w-2xl">
        <Drawer.Header><Drawer.Title>Cargar materiales del expediente</Drawer.Title></Drawer.Header>
        <Drawer.Body className="flex flex-col gap-4 overflow-y-auto">
          {info === null ? <Text size="small" className="text-ui-fg-subtle">Buscando el expediente del producto…</Text> : !dossier ? (
            <>
              <Text size="small" className="text-ui-fg-subtle">{info.suggestion ? "Abriendo el expediente…" : "No se encontró el expediente del producto de esta orden. Elíjalo:"}</Text>
              <Input placeholder="Buscar expediente por producto o código…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
              {results.length === 0 ? <Text size="small" className="text-ui-fg-subtle">No hay expedientes{q ? " con ese nombre" : ""}. Se crean en Ingeniería.</Text> : (
                <ul className="divide-y divide-ui-border-base rounded-md border border-ui-border-base">
                  {results.map((d) => (
                    <li key={d.id}>
                      <button type="button" className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-ui-bg-subtle" onClick={() => pick(d.id, null)}>
                        {d.thumbnail ? <img src={d.thumbnail} alt="" className="h-8 w-8 rounded object-cover" /> : <span className="h-8 w-8 rounded bg-ui-bg-subtle" />}
                        <span className="min-w-0 flex-1"><Text size="small" className="truncate">{d.product_title}</Text><Text size="xsmall" className="text-ui-fg-muted">{d.code || "Sin código"} · REV {d.rev}</Text></span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ui-border-base p-3">
                <div>
                  <Text size="small" weight="plus">{dossier.title}</Text>
                  <div className="flex flex-wrap items-center gap-1.5"><Text size="xsmall" className="text-ui-fg-muted">{dossier.code || "Sin código"} · REV {dossier.rev}</Text><Badge size="2xsmall" color={STATUS[dossier.status].color}>{STATUS[dossier.status].label}</Badge></div>
                  {dossier.status !== "approved" && <Text size="xsmall" className="text-ui-tag-orange-text">{dossier.status === "obsolete" ? "Expediente obsoleto." : `Materiales de la copia de trabajo REV ${dossier.rev}, todavía no aprobada.`}{dossier.approvedRev && dossier.approvedRev !== dossier.rev ? ` Última aprobada: REV ${dossier.approvedRev}.` : ""}</Text>}
                </div>
                <div className="flex gap-1">
                  <Button size="small" variant="transparent" asChild><Link to={`/ingenieria/${dossier.id}?tab=materiales`} target="_blank">Ver expediente</Link></Button>
                  <Button size="small" variant="transparent" onClick={() => setDossier(null)}>Cambiar</Button>
                </div>
              </div>
              {previous.length > 0 && (
                <div className="rounded-md border border-ui-tag-orange-border bg-ui-tag-orange-bg px-3 py-2">
                  <Text size="xsmall" className="text-ui-tag-orange-text">Ya se cargaron materiales de este expediente en esta orden: {previous.map((p) => `${fmtDateTime(p.at)}${p.actor_email ? ` (${p.actor_email})` : ""}`).join("; ")}. Volver a cargar SUMA las cantidades.</Text>
                </div>
              )}
              <div className="flex flex-wrap items-end gap-3">
                <div className="w-32"><Text size="xsmall" weight="plus" className="mb-1">Unidades a fabricar</Text><Input type="number" min={1} value={units} onChange={(e) => setUnits(e.target.value)} /></div>
                {variants.length > 1 && (
                  <div className="min-w-[220px]">
                    <Text size="xsmall" weight="plus" className="mb-1">Variante</Text>
                    <Select value={variant || ""} onValueChange={setVariant}>
                      <Select.Trigger><Select.Value /></Select.Trigger>
                      <Select.Content>{variants.map((v) => <Select.Item key={v.id} value={v.id}>{v.title}</Select.Item>)}</Select.Content>
                    </Select>
                  </div>
                )}
              </div>
              {!dossier.bom.length ? <Text size="small" className="text-ui-fg-subtle">El expediente todavía no tiene lista de materiales.</Text> : (
                <div className="overflow-x-auto rounded-lg border border-ui-border-base">
                  <table className="w-full text-sm">
                    <thead className="border-b border-ui-border-base bg-ui-bg-subtle text-left text-xs text-ui-fg-subtle">
                      <tr>
                        <th className="w-8 px-3 py-2"><Checkbox checked={chosen.length === lines.length && lines.length > 0} onCheckedChange={(c) => setPicked(c === true ? new Set(lines.map((l) => l.id)) : new Set())} aria-label="Marcar todos" /></th>
                        <th className="px-3 py-2 font-medium">Material</th><th className="px-3 py-2 text-right font-medium">A cargar</th><th className="px-3 py-2 text-right font-medium">Stock</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ui-border-base">
                      {lines.map((l) => {
                        const need = requiredFor(l, n)
                        const inOrder = l.item_id ? existing.get(l.item_id) : null
                        return (
                          <tr key={l.id}>
                            <td className="px-3 py-2"><Checkbox checked={picked.has(l.id)} onCheckedChange={(c) => setPicked((s) => { const x = new Set(s); if (c === true) x.add(l.id); else x.delete(l.id); return x })} aria-label={l.name} /></td>
                            <td className="px-3 py-2">
                              <div>{l.name}</div>
                              <Text size="xsmall" className="text-ui-fg-muted">{fmtNum(l.quantity)} por unidad{l.waste_pct ? ` + ${fmtNum(l.waste_pct)} % merma` : ""}{!l.item_id || l.item_missing ? " · línea libre, no mueve stock" : ""}{inOrder ? ` · ya hay ${fmtNum(inOrder.required)} en la orden (se suma)` : ""}</Text>
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{fmtNum(need)} {l.unit.toLowerCase()}</td>
                            <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{l.item ? <span className={picked.has(l.id) && l.item.stock < (totals.get(l.item.id) || need) ? "text-ui-fg-error" : ""} title={picked.has(l.id) && (totals.get(l.item.id) || 0) > need ? `Total de este material en la orden: ${fmtNum(totals.get(l.item.id) || 0)}` : undefined}>{fmtNum(l.item.stock)}</span> : "—"}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              {hidden > 0 && <Text size="xsmall" className="text-ui-fg-subtle">{hidden} material{hidden === 1 ? "" : "es"} del expediente no aplica{hidden === 1 ? "" : "n"} a esta variante.</Text>}
              <Text size="xsmall" className="text-ui-fg-subtle">Se agregan como «Necesario» en la orden. No descuenta stock: eso ocurre al registrar el consumo. Lo que falte aparece en «Comprar lo que falta».</Text>
            </>
          )}
        </Drawer.Body>
        <Drawer.Footer>
          <Drawer.Close asChild><Button size="small" variant="secondary">Cancelar</Button></Drawer.Close>
          <Button size="small" onClick={submit} isLoading={busy} disabled={!dossier || !chosen.length}>Cargar {chosen.length || ""} material{chosen.length === 1 ? "" : "es"}</Button>
        </Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  )
}
