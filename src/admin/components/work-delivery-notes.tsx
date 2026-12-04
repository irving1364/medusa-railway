import { Badge, Button, Container, Heading, Text } from "@medusajs/ui"
import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { STATUS, fmtDay, listNotes, qty, type DeliveryNote } from "../lib/deliveries"
import type { WorkOrder } from "../lib/workshop"

/** Delivery notes of a workshop order, how much is delivered, and the button to make a new one. */
export default function WorkDeliveryNotes({ order }: { order: WorkOrder }) {
  const [notes, setNotes] = useState<DeliveryNote[] | null>(null)
  useEffect(() => { listNotes({ work_order_id: order.id, limit: 100 }).then(({ notes }) => setNotes(notes)).catch(() => setNotes([])) }, [order.id, order.stage])
  if (order.stage === "cancelled") return null
  const live = (notes || []).filter((n) => n.status !== "cancelled")
  const delivered = live.filter((n) => n.status === "delivered").reduce((t, n) => t + n.lines.filter((l) => l.source_line_id).reduce((s, l) => s + l.quantity, 0), 0)
  const prepared = live.reduce((t, n) => t + n.lines.filter((l) => l.source_line_id).reduce((s, l) => s + l.quantity, 0), 0)
  const ordered = order.quantity || 1
  const complete = prepared >= ordered

  return (
    <Container className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <Heading level="h2">Notas de entrega</Heading>
        {!complete && <Button size="small" variant="secondary" asChild><Link to={`/entregas/new?taller=${order.id}`}>Crear nota de entrega</Link></Button>}
      </div>
      {notes === null ? <Text size="xsmall" className="text-ui-fg-subtle">Cargando…</Text> : (
        <>
          <div className="flex flex-col gap-1">
            <div className="h-1.5 overflow-hidden rounded-full bg-ui-bg-subtle"><div className="h-full rounded-full bg-ui-fg-interactive" style={{ width: `${Math.min(100, (delivered / ordered) * 100)}%` }} /></div>
            <Text size="xsmall" className="text-ui-fg-subtle">Recibido {qty(delivered)} de {qty(ordered)}{prepared > delivered ? ` · ${qty(prepared - delivered)} en notas por entregar` : ""}{complete && delivered >= ordered ? " · completo" : ""}</Text>
          </div>
          {notes.length === 0 ? (
            <Text size="xsmall" className="text-ui-fg-subtle">Sin notas todavía. Prepare la nota, imprímala para la firma del cliente y registre la recepción.</Text>
          ) : notes.map((n) => (
            <Link key={n.id} to={`/entregas/${n.id}`} className="flex items-center justify-between gap-2 rounded-md border border-ui-border-base px-3 py-2 hover:bg-ui-bg-base-hover">
              <div className="min-w-0"><Text size="small" weight="plus">{n.number}</Text><Text size="xsmall" className="truncate text-ui-fg-subtle">{fmtDay(n.delivery_date)} · {qty(n.units)} u.{n.received_by ? ` · ${n.received_by}` : ""}</Text></div>
              <Badge size="2xsmall" color={STATUS[n.status].color}>{STATUS[n.status].label}</Badge>
            </Link>
          ))}
        </>
      )}
    </Container>
  )
}
