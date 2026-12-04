import { Badge, Button, Container, Drawer, Heading, Input, Label, Text, Textarea, toast, usePrompt } from "@medusajs/ui"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import DeliveryForm from "../../../components/delivery-form"
import { companyColor, companyLabel } from "../../../lib/companies"
import {
  SCOPE_LABEL, STATUS, deleteNote, deliverNote, errorMessage, fmtDateTime, fmtDay, fromLocalInput, getNote, notePdfUrl, qty, setNoteStatus, toBody, toInput, toLocalInput, updateNote,
  type DeliveryInput, type DeliveryNote, type PendingRow,
} from "../../../lib/deliveries"
import { webUpload } from "../../../lib/web-products"

/** "Registrar recepción": who received it, when, and the photo of the signed paper. */
function ReceiveDrawer({ note, open, onOpenChange, onDone }: { note: DeliveryNote; open: boolean; onOpenChange: (o: boolean) => void; onDone: (n: DeliveryNote, msg: string) => void }) {
  const [receivedBy, setReceivedBy] = useState(note.received_by || "")
  const [deliveredBy, setDeliveredBy] = useState(note.delivered_by || "")
  const [when, setWhen] = useState(toLocalInput(new Date()))
  const [observations, setObservations] = useState(note.observations || "")
  const [signed, setSigned] = useState<{ url: string; id: string; name: string } | null>(note.signed_url ? { url: note.signed_url, id: note.signed_file_id || "", name: "Nota firmada" } : null)
  const [uploading, setUploading] = useState(false)
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => { if (open) { setReceivedBy(note.received_by || ""); setDeliveredBy(note.delivered_by || ""); setObservations(note.observations || ""); setWhen(toLocalInput(new Date())) } }, [open, note])

  const upload = async (files: File[]) => {
    if (!files[0]) return
    setUploading(true)
    try { const [u] = await webUpload([files[0]]); setSigned({ url: u.url, id: u.id, name: files[0].name }); toast.success("Foto de la nota firmada cargada") }
    catch (e) { toast.error(errorMessage(e, "No se pudo subir el archivo")) } finally { setUploading(false); if (file.current) file.current.value = "" }
  }
  const save = async () => {
    if (!receivedBy.trim()) { toast.error("Indique quién recibió"); return }
    setBusy(true)
    try {
      const { note: n, work_order } = await deliverNote(note.id, { received_by: receivedBy.trim(), received_at: fromLocalInput(when), delivered_by: deliveredBy.trim() || null, observations: observations.trim() || null, signed_url: signed?.url || null, signed_file_id: signed?.id || null })
      const extra = work_order?.moved ? ` La orden ${work_order.number} pasó a «Entregado».` : work_order && work_order.complete === false ? ` La orden ${work_order.number} sigue con unidades pendientes.` : work_order && work_order.stage !== "delivered" && work_order.stage !== "closed" ? ` La orden ${work_order.number} aún no está liberada por calidad; regístrela como entregada al liberarla.` : ""
      onDone(n, `Recepción registrada.${extra}`)
      onOpenChange(false)
    } catch (e) { toast.error(errorMessage(e, "No se pudo registrar")) } finally { setBusy(false) }
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content>
        <Drawer.Header><Drawer.Title>Registrar recepción · {note.number}</Drawer.Title></Drawer.Header>
        <Drawer.Body className="flex flex-col gap-4 overflow-y-auto">
          <div className="flex flex-col gap-1.5"><Label size="small" weight="plus">Recibido por *</Label><Input value={receivedBy} onChange={(e) => setReceivedBy(e.target.value)} placeholder="Nombre de quien firmó" autoFocus /></div>
          <div className="flex flex-col gap-1.5"><Label size="small" weight="plus">Fecha y hora de recepción</Label><Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></div>
          <div className="flex flex-col gap-1.5"><Label size="small" weight="plus">Entregado por</Label><Input value={deliveredBy} onChange={(e) => setDeliveredBy(e.target.value)} placeholder="Nombre de quien entregó" /></div>
          <div className="flex flex-col gap-1.5"><Label size="small" weight="plus">Observaciones</Label><Textarea rows={3} value={observations} onChange={(e) => setObservations(e.target.value)} placeholder="Lo que el cliente anotó al recibir" /></div>
          <div className="flex flex-col gap-2 rounded-lg border border-ui-border-base p-3">
            <Label size="small" weight="plus">Nota firmada (foto o PDF)</Label>
            {signed ? (
              <div className="flex items-center justify-between gap-2">
                <a href={signed.url} target="_blank" rel="noreferrer" className="txt-small truncate text-ui-fg-interactive hover:underline">{signed.name}</a>
                <Button size="small" variant="transparent" onClick={() => setSigned(null)}>Quitar</Button>
              </div>
            ) : <Text size="xsmall" className="text-ui-fg-subtle">Opcional. Desde el celular abre la cámara.</Text>}
            <input ref={file} type="file" accept="image/*,.heic,.heif,application/pdf" className="hidden" onChange={(e) => upload(Array.from(e.target.files || []))} />
            <div><Button size="small" variant="secondary" isLoading={uploading} onClick={() => file.current?.click()}>{signed ? "Cambiar archivo" : "Subir foto de la nota firmada"}</Button></div>
          </div>
          {note.work_order_number && <Text size="xsmall" className="text-ui-fg-subtle">Si la orden {note.work_order_number} ya está liberada por calidad y con esta nota queda todo entregado, pasa sola a «Entregado».</Text>}
        </Drawer.Body>
        <Drawer.Footer><Drawer.Close asChild><Button size="small" variant="secondary">Cancelar</Button></Drawer.Close><Button size="small" onClick={save} isLoading={busy}>Registrar recepción</Button></Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  )
}

/** /entregas/:id — a delivery note: edit while it is pending, print it, record who received it. */
const DeliveryNotePage = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const prompt = usePrompt()
  const [note, setNote] = useState<DeliveryNote | null>(null)
  const [value, setValue] = useState<DeliveryInput | null>(null)
  const [pending, setPending] = useState<PendingRow[]>([])
  const [siblings, setSiblings] = useState<DeliveryNote[]>([])
  const [busy, setBusy] = useState(false)
  const [receive, setReceive] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    if (!id) return
    getNote(id).then(({ note, pending, siblings }) => { setNote(note); setValue(toInput(note)); setPending(pending); setSiblings(siblings) }).catch((e) => setError(errorMessage(e, "Nota no encontrada")))
  }, [id])
  useEffect(() => { load() }, [load])
  const dirty = useMemo(() => !!note && !!value && JSON.stringify(toBody(toInput(note))) !== JSON.stringify(toBody(value)), [note, value])
  // Pending shown in the form = what the order has pending plus what this note already takes
  const formPending = useMemo(() => pending.map((p) => { const mine = (note?.status === "draft" ? note.lines : []).filter((l) => l.source_line_id === p.source_line_id).reduce((t, l) => t + l.quantity, 0); return { ...p, delivered: Math.max(0, p.delivered - mine), pending: p.pending + mine } }), [pending, note])

  const run = async (fn: () => Promise<unknown>, ok: string) => { setBusy(true); try { await fn(); toast.success(ok); load() } catch (e) { toast.error(errorMessage(e, "No se pudo guardar")) } finally { setBusy(false) } }
  const save = () => value && note && run(() => updateNote(note.id, toBody(value)), "Nota guardada")
  const annul = async () => { if (note && (await prompt({ title: `Anular ${note.number}`, description: "La nota queda registrada como anulada y sus cantidades vuelven a estar pendientes en la orden.", confirmText: "Anular", cancelText: "Volver" }))) run(() => setNoteStatus(note.id, "cancelled"), "Nota anulada") }
  const reopen = async () => { if (note && (await prompt({ title: `Reabrir ${note.number}`, description: note.status === "delivered" ? "Vuelve a «Por entregar» para corregirla. La recepción registrada se borra." : "Vuelve a «Por entregar» si sus cantidades siguen pendientes.", confirmText: "Reabrir", cancelText: "Volver" }))) run(() => setNoteStatus(note.id, "draft"), "Nota reabierta") }
  const remove = async () => { if (note && (await prompt({ title: `Eliminar ${note.number}`, description: "Se borra la nota (su número no se reutiliza).", confirmText: "Eliminar", cancelText: "Volver" }))) { try { await deleteNote(note.id); toast.success("Nota eliminada"); navigate(note.work_order_id ? `/taller/${note.work_order_id}` : "/entregas") } catch (e) { toast.error(errorMessage(e, "No se pudo eliminar")) } } }

  if (error) return <Container><Text>{error}</Text></Container>
  if (!note || !value) return <Container><Text size="small" className="text-ui-fg-subtle">Cargando…</Text></Container>
  const st = STATUS[note.status]
  const editable = note.status === "draft"

  return (
    <div className="flex flex-col gap-4">
      <Container className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Heading level="h1">Nota de entrega {note.number}</Heading>
            <Badge size="2xsmall" color={st.color}>{st.label}</Badge>
            {note.status !== "cancelled" && <Badge size="2xsmall" color={note.scope === "partial" ? "orange" : "grey"}>{SCOPE_LABEL[note.scope]}</Badge>}
            <Badge size="2xsmall" color={companyColor(note.company)}>{companyLabel(note.company)}</Badge>
          </div>
          <Text size="small" className="text-ui-fg-subtle">
            {note.client_name} · {fmtDay(note.delivery_date)} · {qty(note.units)} unidad{note.units === 1 ? "" : "es"}
            {note.work_order_id && <> · Orden <Link className="text-ui-fg-interactive hover:underline" to={`/taller/${note.work_order_id}`}>{note.work_order_number}</Link></>}
            {note.quote_id && <> · Cot. <Link className="text-ui-fg-interactive hover:underline" to={`/cotizaciones/${note.quote_id}`}>{note.quote_number}</Link></>}
          </Text>
          {note.status === "delivered" && <Text size="small" className="mt-1">Recibida por <span className="font-medium">{note.received_by}</span> el {fmtDateTime(note.received_at)}{note.signed_url && <> · <a href={note.signed_url} target="_blank" rel="noreferrer" className="text-ui-fg-interactive hover:underline">ver nota firmada</a></>}</Text>}
          {dirty && <Text size="small" className="mt-1 text-ui-fg-subtle">Cambios sin guardar</Text>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="small" variant="secondary" asChild><a href={notePdfUrl(note.id)} target="_blank" rel="noreferrer">Imprimir (PDF)</a></Button>
          {editable && <Button size="small" variant="secondary" onClick={save} isLoading={busy} disabled={!dirty}>Guardar</Button>}
          {note.status !== "cancelled" && <Button size="small" onClick={() => (dirty ? toast.error("Guarde los cambios antes de registrar la recepción") : setReceive(true))}>{note.status === "delivered" ? "Editar recepción" : "Registrar recepción"}</Button>}
        </div>
      </Container>

      <div className="grid gap-4 xl:grid-cols-[1fr_20rem]">
        <DeliveryForm value={value} onChange={setValue} pending={formPending} disabled={!editable} refs={{ work_order_number: note.work_order_number, quote_number: note.quote_number }} />
        <div className="flex flex-col gap-4">
          {pending.length > 0 && (
            <Container className="flex flex-col gap-2">
              <Heading level="h2">Orden {note.work_order_number}</Heading>
              {pending.map((p) => (
                <div key={p.source_line_id} className="flex flex-col gap-1">
                  <Text size="small" className="truncate">{p.description}</Text>
                  <div className="h-1.5 overflow-hidden rounded-full bg-ui-bg-subtle"><div className="h-full rounded-full bg-ui-fg-interactive" style={{ width: `${Math.min(100, (p.delivered / Math.max(p.ordered, 1)) * 100)}%` }} /></div>
                  <Text size="xsmall" className="text-ui-fg-subtle">Entregado {qty(p.delivered)} de {qty(p.ordered)}{p.pending > 0 ? ` · faltan ${qty(p.pending)}` : " · completo"}</Text>
                </div>
              ))}
            </Container>
          )}
          {siblings.length > 0 && (
            <Container className="flex flex-col gap-2">
              <Heading level="h2">Otras notas de esta orden</Heading>
              {siblings.map((s) => (
                <Link key={s.id} to={`/entregas/${s.id}`} className="flex items-center justify-between gap-2 rounded-md border border-ui-border-base px-3 py-2 hover:bg-ui-bg-base-hover">
                  <div><Text size="small" weight="plus">{s.number}</Text><Text size="xsmall" className="text-ui-fg-subtle">{fmtDay(s.delivery_date)} · {qty(s.units)} u.</Text></div>
                  <Badge size="2xsmall" color={STATUS[s.status].color}>{STATUS[s.status].label}</Badge>
                </Link>
              ))}
            </Container>
          )}
          <Container className="flex flex-col gap-2">
            <Heading level="h2">Acciones</Heading>
            {note.status === "cancelled" ? <Button size="small" variant="secondary" onClick={reopen}>Reabrir nota</Button> : <Button size="small" variant="secondary" onClick={annul}>Anular nota</Button>}
            {note.status === "delivered" && <Button size="small" variant="transparent" onClick={reopen}>Volver a «Por entregar»</Button>}
            {note.status !== "delivered" && <Button size="small" variant="danger" onClick={remove}>Eliminar</Button>}
            <Text size="xsmall" className="text-ui-fg-muted">Creada {fmtDateTime(note.created_at)}{note.actor_email ? ` por ${note.actor_email}` : ""}</Text>
          </Container>
        </div>
      </div>
      <ReceiveDrawer note={note} open={receive} onOpenChange={setReceive} onDone={(_n, msg) => { toast.success(msg); load() }} />
    </div>
  )
}

export default DeliveryNotePage
