import { Button, Container, Heading, IconButton, Input, Label, Text, Textarea } from "@medusajs/ui"
import { Plus, Trash } from "@medusajs/icons"
import { lineKey, qty, type DeliveryInput, type PendingRow } from "../lib/deliveries"

interface Props {
  value: DeliveryInput
  onChange: (next: DeliveryInput) => void
  /** What the workshop order still has pending (quantity limits and hints) */
  pending: PendingRow[]
  disabled?: boolean
  /** Order and quote numbers shown read-only */
  refs: { work_order_number: string | null; quote_number: string | null }
}

const Field = ({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) => (
  <div className="flex flex-col gap-1.5"><Label size="small" weight="plus">{label}</Label>{children}{hint && <Text size="xsmall" className="text-ui-fg-subtle">{hint}</Text>}</div>
)

/** Body of a delivery note, laid out like the paper form FM-NE-01. */
export default function DeliveryForm({ value, onChange, pending, disabled, refs }: Props) {
  const set = <K extends keyof DeliveryInput>(k: K, v: DeliveryInput[K]) => onChange({ ...value, [k]: v })
  const setLine = (key: string, patch: Partial<DeliveryInput["lines"][number]>) => set("lines", value.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)))
  const byKey = new Map(pending.map((p) => [p.source_line_id, p]))
  const units = value.lines.reduce((t, l) => t + (Number(l.quantity) || 0), 0)

  return (
    <div className="flex flex-col gap-4">
      <Container className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-4">
          <Field label="Fecha de entrega"><Input type="date" value={value.delivery_date} onChange={(e) => set("delivery_date", e.target.value)} disabled={disabled} /></Field>
          <Field label="Orden de taller"><Input value={refs.work_order_number || "—"} disabled /></Field>
          <Field label="Cotización N.º"><Input value={refs.quote_number || "—"} disabled /></Field>
          <Field label="Orden de compra del cliente" hint="Si el cliente la entregó."><Input value={value.customer_po} onChange={(e) => set("customer_po", e.target.value)} placeholder={disabled ? "" : "OC-2026-114"} disabled={disabled} /></Field>
        </div>
        <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
          <Field label="Cliente / Institución"><Input value={value.client_name} onChange={(e) => set("client_name", e.target.value)} disabled={disabled} /></Field>
          <Field label="RUC / Cédula"><Input value={value.client_ruc} onChange={(e) => set("client_ruc", e.target.value)} placeholder={disabled ? "" : "Si corresponde"} disabled={disabled} /></Field>
        </div>
        <Field label="Lugar de entrega / Área"><Input value={value.place} onChange={(e) => set("place", e.target.value)} placeholder={disabled ? "" : "Hospital Santo Tomás, Sala de Urgencias, 2.º piso"} disabled={disabled} /></Field>
      </Container>

      <Container className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <Heading level="h2">Detalle de entrega</Heading>
          <Text size="small" className="text-ui-fg-subtle">Total de unidades: <span className="font-medium text-ui-fg-base tabular-nums">{qty(units)}</span></Text>
        </div>
        <div className="overflow-x-auto rounded-lg border border-ui-border-base">
          <table className="w-full text-sm">
            <thead className="border-b border-ui-border-base bg-ui-bg-subtle text-left text-xs text-ui-fg-subtle">
              <tr><th className="w-40 px-3 py-2 font-medium">Código / Ref.</th><th className="px-3 py-2 font-medium">Descripción del producto</th><th className="w-32 px-3 py-2 text-right font-medium">Cant.</th>{!disabled && <th className="w-10" />}</tr>
            </thead>
            <tbody className="divide-y divide-ui-border-base">
              {value.lines.map((l) => {
                const p = l.source_line_id ? byKey.get(l.source_line_id) : null
                const over = p && !disabled ? Number(l.quantity) > p.pending : false
                return (
                  <tr key={l.key} className="align-top">
                    <td className="px-3 py-2"><Input size="small" value={l.ref || ""} onChange={(e) => setLine(l.key, { ref: e.target.value })} placeholder={disabled ? "" : "KM-CAM-01"} disabled={disabled} /></td>
                    <td className="px-3 py-2">
                      <Input size="small" value={l.description} onChange={(e) => setLine(l.key, { description: e.target.value })} disabled={disabled} />
                      {p && (disabled ? <Text size="xsmall" className="mt-1 text-ui-fg-subtle">Pedido en la orden: {qty(p.ordered)}</Text> : <Text size="xsmall" className={`mt-1 ${over ? "text-ui-fg-error" : "text-ui-fg-subtle"}`}>Pedido {qty(p.ordered)}{p.delivered ? ` · ya entregado ${qty(p.delivered)}` : ""} · pendiente {qty(p.pending)}{over ? " · supera lo pendiente" : ""}</Text>)}
                      {!p && !disabled && <Text size="xsmall" className="mt-1 text-ui-fg-muted">Línea adicional (accesorio, repuesto…)</Text>}
                    </td>
                    <td className="px-3 py-2"><Input size="small" type="number" min={0} step="any" className={`text-right ${over ? "border-ui-border-error" : ""}`} value={String(l.quantity)} onChange={(e) => setLine(l.key, { quantity: Number(e.target.value) })} aria-label={`Cantidad de ${l.description}`} disabled={disabled} /></td>
                    {!disabled && <td className="px-1 py-2"><IconButton size="small" variant="transparent" type="button" onClick={() => set("lines", value.lines.filter((x) => x.key !== l.key))} aria-label="Quitar línea"><Trash /></IconButton></td>}
                  </tr>
                )
              })}
              {value.lines.length === 0 && <tr><td colSpan={4} className="px-3 py-6 text-center"><Text size="small" className="text-ui-fg-subtle">Sin líneas. {pending.some((p) => p.pending > 0) ? "Agregue lo que se entrega." : "La orden ya no tiene nada pendiente por entregar."}</Text></td></tr>}
            </tbody>
          </table>
        </div>
        {!disabled && (
          <div className="flex flex-wrap gap-2">
            {pending.filter((p) => p.pending > 0 && !value.lines.some((l) => l.source_line_id === p.source_line_id)).map((p) => (
              <Button key={p.source_line_id} size="small" variant="secondary" type="button" onClick={() => set("lines", [...value.lines, { key: lineKey(), source_line_id: p.source_line_id, ref: p.ref, description: p.description, quantity: p.pending, ordered: p.ordered }])}><Plus /> {p.description} ({qty(p.pending)} pend.)</Button>
            ))}
            <Button size="small" variant="transparent" type="button" onClick={() => set("lines", [...value.lines, { key: lineKey(), source_line_id: null, ref: "", description: "", quantity: 1, ordered: null }])}><Plus /> Línea adicional</Button>
          </div>
        )}
      </Container>

      <Container className="grid gap-4 md:grid-cols-2">
        <Field label="Observaciones" hint="Si escribe algo, la nota sale marcada «Con observaciones».">
          <Textarea rows={3} value={value.observations} onChange={(e) => set("observations", e.target.value)} placeholder={disabled ? "" : "Ej. Se entrega sin colchoneta; se repone la próxima semana."} disabled={disabled} />
        </Field>
        <div className="grid content-start gap-4">
          <Field label="Entregado por"><Input value={value.delivered_by} onChange={(e) => set("delivered_by", e.target.value)} placeholder={disabled ? "" : "Nombre de quien entrega"} disabled={disabled} /></Field>
          <Field label="Recibido por" hint="Se puede dejar en blanco y escribirlo a mano en el papel."><Input value={value.received_by} onChange={(e) => set("received_by", e.target.value)} placeholder={disabled ? "" : "Nombre de quien recibe"} disabled={disabled} /></Field>
        </div>
      </Container>
    </div>
  )
}
