import { Button, Container, Heading, Text, toast } from "@medusajs/ui"
import { useEffect, useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import DeliveryForm from "../../../components/delivery-form"
import { createNote, errorMessage, getDraft, qty, toBody, toInput, type DeliveryInput, type DeliveryNote, type PendingRow } from "../../../lib/deliveries"

/** /entregas/new?taller=<work order id> — a delivery note filled from the workshop order with what is pending. */
const NewDeliveryNotePage = () => {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const workOrderId = params.get("taller") || ""
  const [draft, setDraft] = useState<DeliveryNote | null>(null)
  const [value, setValue] = useState<DeliveryInput | null>(null)
  const [pending, setPending] = useState<PendingRow[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!workOrderId) { setError("La nota de entrega se crea desde una orden del Taller: abra la orden y use «Crear nota de entrega»."); return }
    getDraft(workOrderId).then(({ draft, pending }) => { setDraft(draft); setValue(toInput(draft)); setPending(pending) }).catch((e) => setError(errorMessage(e, "No se pudo preparar la nota")))
  }, [workOrderId])

  const save = async () => {
    if (!value || !draft) return
    if (!value.client_name.trim()) { toast.error("Indique el cliente"); return }
    const body = toBody(value)
    if (!body.lines.length) { toast.error("Agregue al menos una línea con cantidad"); return }
    setBusy(true)
    try { const { note } = await createNote({ ...body, work_order_id: workOrderId }); toast.success(`Nota ${note.number} creada`); navigate(`/entregas/${note.id}`, { replace: true }) }
    catch (e) { toast.error(errorMessage(e, "No se pudo crear la nota")) } finally { setBusy(false) }
  }

  if (error) return <Container className="flex flex-col gap-3"><Text>{error}</Text><div><Button size="small" variant="secondary" asChild><Link to="/taller?tab=ordenes">Ir al Taller</Link></Button></div></Container>
  if (!value || !draft) return <Container><Text size="small" className="text-ui-fg-subtle">Preparando la nota…</Text></Container>
  const nothing = pending.every((p) => p.pending <= 0)

  return (
    <div className="flex flex-col gap-4">
      <Container className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Heading level="h1">Nueva nota de entrega</Heading>
          <Text size="small" className="text-ui-fg-subtle">Orden <Link className="text-ui-fg-interactive hover:underline" to={`/taller/${workOrderId}`}>{draft.work_order_number}</Link>{draft.quote_number ? ` · Cotización ${draft.quote_number}` : ""}. El número se asigna al guardar.</Text>
          {nothing && <Text size="small" className="mt-1 text-ui-fg-error">Esta orden ya tiene todo entregado ({pending.map((p) => `${qty(p.delivered)} de ${qty(p.ordered)}`).join(", ")}). Solo puede agregar líneas adicionales.</Text>}
        </div>
        <div className="flex gap-2"><Button size="small" variant="secondary" onClick={() => navigate(-1)}>Cancelar</Button><Button size="small" onClick={save} isLoading={busy}>Crear nota</Button></div>
      </Container>
      <DeliveryForm value={value} onChange={setValue} pending={pending} refs={{ work_order_number: draft.work_order_number, quote_number: draft.quote_number }} />
    </div>
  )
}

export default NewDeliveryNotePage
