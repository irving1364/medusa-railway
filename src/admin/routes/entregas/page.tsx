import { defineRouteConfig } from "@medusajs/admin-sdk"
import { TruckFast } from "@medusajs/icons"
import { Badge, Button, Container, Drawer, Heading, Input, Label, Text, toast } from "@medusajs/ui"
import { useEffect, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { companyColor, companyLabel } from "../../lib/companies"
import { STATUS, errorMessage, fmtDay, listNotes, listProfiles, qty, updateProfile, type DeliveryNote, type DeliveryProfile, type DeliveryStatus } from "../../lib/deliveries"

/** Numbering and form code per company (to continue a paper sequence). */
function SettingsDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [profiles, setProfiles] = useState<DeliveryProfile[]>([])
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (open) listProfiles().then(({ profiles }) => setProfiles(profiles)).catch(() => {}) }, [open])
  const set = (i: number, patch: Partial<DeliveryProfile>) => setProfiles(profiles.map((p, k) => (k === i ? { ...p, ...patch } : p)))
  const save = async () => {
    setBusy(true)
    try {
      await Promise.all(profiles.map((p) => updateProfile(p.company, { number_prefix: p.number_prefix, next_number: Number(p.next_number) || 1, form_code: p.form_code, form_rev: p.form_rev })))
      toast.success("Configuración guardada"); onOpenChange(false)
    } catch (e) { toast.error(errorMessage(e, "No se pudo guardar")) } finally { setBusy(false) }
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content>
        <Drawer.Header><Drawer.Title>Numeración de notas de entrega</Drawer.Title></Drawer.Header>
        <Drawer.Body className="flex flex-col gap-6 overflow-y-auto">
          {profiles.map((p, i) => (
            <div key={p.company} className="flex flex-col gap-3">
              <Heading level="h3">{companyLabel(p.company)}</Heading>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1"><Label size="xsmall">Prefijo</Label><Input size="small" value={p.number_prefix} onChange={(e) => set(i, { number_prefix: e.target.value })} /></div>
                <div className="flex flex-col gap-1"><Label size="xsmall">Siguiente número</Label><Input size="small" type="number" min={1} value={String(p.next_number)} onChange={(e) => set(i, { next_number: Number(e.target.value) || 1 })} /></div>
                <div className="flex flex-col gap-1"><Label size="xsmall">Código del formato</Label><Input size="small" value={p.form_code} onChange={(e) => set(i, { form_code: e.target.value })} /></div>
                <div className="flex flex-col gap-1"><Label size="xsmall">Revisión</Label><Input size="small" value={p.form_rev} onChange={(e) => set(i, { form_rev: e.target.value })} /></div>
              </div>
              <Text size="xsmall" className="text-ui-fg-subtle">La próxima nota será la {p.number_prefix}{String(p.next_number).padStart(5, "0")}. El código y la revisión salen al pie del PDF.</Text>
            </div>
          ))}
        </Drawer.Body>
        <Drawer.Footer><Drawer.Close asChild><Button size="small" variant="secondary">Cancelar</Button></Drawer.Close><Button size="small" onClick={save} isLoading={busy}>Guardar</Button></Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  )
}

/** /entregas — every delivery note (made from the workshop orders), with search and filters. */
const DeliveryNotesPage = () => {
  const [params, setParams] = useSearchParams()
  const status = (params.get("estado") || "") as DeliveryStatus | ""
  const company = params.get("empresa") || ""
  const [q, setQ] = useState(params.get("q") || "")
  const [notes, setNotes] = useState<DeliveryNote[] | null>(null)
  const [count, setCount] = useState(0)
  const [settings, setSettings] = useState(false)
  const setParam = (k: string, v: string) => setParams((p) => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); return n }, { replace: true })

  useEffect(() => {
    const t = setTimeout(() => {
      listNotes({ status: status || undefined, company: company || undefined, q: q.trim() || undefined, limit: 200 })
        .then(({ notes, count }) => { setNotes(notes); setCount(count) }).catch((e) => { toast.error(errorMessage(e, "No se pudieron cargar las notas")); setNotes([]) })
    }, 200)
    return () => clearTimeout(t)
  }, [status, company, q])

  return (
    <div className="flex flex-col gap-4">
      <Container className="flex flex-wrap items-center justify-between gap-3">
        <div><Heading level="h1">Notas de entrega</Heading><Text size="small" className="text-ui-fg-subtle">Se crean desde la orden del Taller («Crear nota de entrega»). Formato FM-NE-01.</Text></div>
        <div className="flex gap-2"><Button size="small" variant="secondary" onClick={() => setSettings(true)}>Numeración</Button><Button size="small" variant="secondary" asChild><Link to="/taller?tab=ordenes">Ir al Taller</Link></Button></div>
      </Container>
      <Container className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Input size="small" className="max-w-xs" placeholder="Buscar por número, cliente, orden o cotización…" value={q} onChange={(e) => { setQ(e.target.value); setParam("q", e.target.value) }} />
          <div className="flex flex-wrap gap-1">
            {([["", "Todas"], ["draft", "Por entregar"], ["delivered", "Recibidas"], ["cancelled", "Anuladas"]] as const).map(([v, l]) => <Button key={v} size="small" variant={status === v ? "secondary" : "transparent"} onClick={() => setParam("estado", v)}>{l}</Button>)}
          </div>
          <div className="flex flex-wrap gap-1">
            {([["", "Ambas empresas"], ["fabmetal", "FABMETAL"], ["karven", "KARVEN"]] as const).map(([v, l]) => <Button key={v} size="small" variant={company === v ? "secondary" : "transparent"} onClick={() => setParam("empresa", v)}>{l}</Button>)}
          </div>
        </div>
        {notes === null ? <Text size="small" className="text-ui-fg-subtle">Cargando…</Text> : notes.length === 0 ? (
          <div className="rounded-lg border border-dashed border-ui-border-base p-8 text-center"><Text size="small" className="text-ui-fg-subtle">{q || status || company ? "No hay notas con esos filtros." : "Todavía no hay notas de entrega. Créelas desde una orden del Taller."}</Text></div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-ui-border-base">
            <table className="w-full text-sm">
              <thead className="border-b border-ui-border-base bg-ui-bg-subtle text-left text-xs text-ui-fg-subtle"><tr><th className="px-3 py-2 font-medium">Nota</th><th className="px-3 py-2 font-medium">Cliente</th><th className="px-3 py-2 font-medium">Origen</th><th className="px-3 py-2 font-medium">Fecha</th><th className="px-3 py-2 text-right font-medium">Unidades</th><th className="px-3 py-2 font-medium">Estado</th></tr></thead>
              <tbody className="divide-y divide-ui-border-base">
                {notes.map((n) => (
                  <tr key={n.id} className="hover:bg-ui-bg-base-hover">
                    <td className="px-3 py-2.5"><Link to={`/entregas/${n.id}`} className="font-medium text-ui-fg-interactive hover:underline">{n.number}</Link><div className="mt-0.5"><Badge size="2xsmall" color={companyColor(n.company)}>{companyLabel(n.company)}</Badge></div></td>
                    <td className="px-3 py-2.5"><div className="max-w-xs truncate">{n.client_name}</div>{n.place && <div className="max-w-xs truncate text-xs text-ui-fg-muted">{n.place}</div>}</td>
                    <td className="px-3 py-2.5 text-xs">{n.work_order_id ? <Link to={`/taller/${n.work_order_id}`} className="hover:underline">{n.work_order_number}</Link> : "—"}{n.quote_number && <div className="text-ui-fg-muted">Cot. {n.quote_number}</div>}</td>
                    <td className="whitespace-nowrap px-3 py-2.5">{fmtDay(n.delivery_date)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{qty(n.units)}</td>
                    <td className="px-3 py-2.5"><Badge size="2xsmall" color={STATUS[n.status].color}>{STATUS[n.status].label}</Badge>{n.status !== "cancelled" && n.scope === "partial" && <div className="mt-0.5 text-xs text-ui-fg-muted">Parcial</div>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {notes && notes.length > 0 && <Text size="xsmall" className="text-ui-fg-subtle">{count} nota{count === 1 ? "" : "s"}</Text>}
      </Container>
      <SettingsDrawer open={settings} onOpenChange={setSettings} />
    </div>
  )
}

export const config = defineRouteConfig({ label: "Notas de entrega", icon: TruckFast })

export default DeliveryNotesPage
