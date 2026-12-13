import { CheckCircleSolid, ClockSolid, DocumentText, ExclamationCircleSolid } from "@medusajs/icons"
import { Badge, Button, Checkbox, Drawer, Label, Select, Text, Textarea, toast } from "@medusajs/ui"
import { useEffect, useState } from "react"
import {
  EVENT_LABEL, PDF_PRESETS, dossierFlow, dossierPdfUrl, errorMessage, fmtDateTime, getApprovers, setApprovers,
  type Approval, type Approvers, type Dossier, type EngEvent, type FlowAction, type PdfPreset, type Revision, type Variant,
} from "../lib/engineering"
import { Card, Empty } from "./eng-parts"

type FlowResult = { dossier: Dossier; revisions: Revision[]; events: EngEvent[] }

const FLOW_TEXT: Record<FlowAction, { title: string; description: string; confirm: string; label: string; required: boolean; placeholder: string }> = {
  submit: { title: "Enviar a revisión", description: "El expediente queda bloqueado (solo se pueden agregar apuntes) hasta que un aprobador lo apruebe o lo devuelva a desarrollo.", confirm: "Enviar a revisión", label: "Comentario para el aprobador (opcional)", required: false, placeholder: "Ej. Listo el despiece y la lista de materiales." },
  approve: { title: "Aprobar revisión", description: "Se guarda una copia congelada de todo el expediente como revisión aprobada. Esa copia no se puede modificar: para cambiar algo habrá que crear una nueva revisión.", confirm: "Aprobar", label: "Comentario (opcional)", required: false, placeholder: "" },
  return: { title: "Devolver a desarrollo", description: "El expediente vuelve a poder editarse. Indique qué hay que corregir.", confirm: "Devolver", label: "Qué hay que corregir", required: true, placeholder: "Ej. Falta la tolerancia de la tina y la prueba de carga." },
  revise: { title: "Nueva revisión", description: "Se abre la siguiente revisión para hacer cambios. La revisión aprobada actual queda guardada en el historial tal como está.", confirm: "Crear revisión", label: "Motivo del cambio *", required: true, placeholder: "Ej. Cambio de riel de gaveta por uno de 20″." },
  obsolete: { title: "Marcar como obsoleto", description: "Indica que este producto ya no se fabrica con este expediente. Se puede reabrir con una nueva revisión.", confirm: "Marcar obsoleto", label: "Motivo (opcional)", required: false, placeholder: "" },
}

/** Asks the comment of a flow step and runs it. */
function FlowDrawer({ dossier, action, onClose, onDone }: { dossier: Dossier; action: FlowAction | null; onClose: () => void; onDone: (r: FlowResult) => void }) {
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (action) setNote("") }, [action])
  if (!action) return null
  const t = FLOW_TEXT[action]
  const run = async () => {
    if (t.required && !note.trim()) { toast.error(action === "revise" ? "Indique el motivo de la nueva revisión" : "Indique qué hay que corregir"); return }
    setBusy(true)
    try {
      const r = await dossierFlow(dossier.id, action, note.trim() || null)
      onDone(r)
      toast.success({ submit: "Enviado a revisión", approve: `REV ${dossier.rev} aprobada`, return: "Devuelto a desarrollo", revise: `REV ${r.dossier.rev} abierta`, obsolete: "Marcado como obsoleto" }[action])
      onClose()
    } catch (e) { toast.error(errorMessage(e, "No se pudo completar")) } finally { setBusy(false) }
  }
  return (
    <Drawer open onOpenChange={(o) => { if (!o) onClose() }}>
      <Drawer.Content>
        <Drawer.Header><Drawer.Title>{t.title} · REV {action === "revise" ? `${dossier.rev} → nueva` : dossier.rev}</Drawer.Title></Drawer.Header>
        <Drawer.Body className="flex flex-col gap-4 overflow-y-auto">
          <Text size="small" className="text-ui-fg-subtle">{t.description}</Text>
          <div className="flex flex-col gap-1.5"><Label size="small">{t.label}</Label><Textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t.placeholder} autoFocus /></div>
        </Drawer.Body>
        <Drawer.Footer><Drawer.Close asChild><Button size="small" variant="secondary">Cancelar</Button></Drawer.Close><Button size="small" variant={action === "return" || action === "obsolete" ? "danger" : "primary"} onClick={run} isLoading={busy}>{t.confirm}</Button></Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  )
}

/**
 * Banner with the revision state and the buttons of the flow (enviar, aprobar, devolver, nueva revisión, obsoleto).
 * Approvers see «Aprobar»; the person who submitted can withdraw it.
 */
export function FlowBar({ dossier, revisions, approval, me, dirty, onDone }: { dossier: Dossier; revisions: Revision[]; approval: Approval; me: string | null; dirty?: boolean; onDone: (r: FlowResult) => void }) {
  const [action, setAction] = useState<FlowAction | null>(null)
  const review = dossier.metadata?.review
  const current = revisions.find((r) => r.rev === dossier.rev)
  const lastApproved = revisions[0]
  const submitter = !!me && review?.by === me
  const btn = (a: FlowAction, label: string, variant: "primary" | "secondary" | "danger" | "transparent" = "secondary") => <Button key={a} size="small" variant={variant} onClick={() => { if (a === "submit" && dirty) { toast.error("Guarde o descarte los cambios antes de enviar a revisión"); return } setAction(a) }}>{label}</Button>

  let tone = "border-ui-border-base bg-ui-bg-subtle", icon = <ClockSolid className="text-ui-fg-muted" />, text: React.ReactNode, buttons: React.ReactNode[] = []
  if (dossier.status === "review") {
    tone = "border-ui-tag-purple-border bg-ui-tag-purple-bg"; icon = <ClockSolid className="text-ui-tag-purple-icon" />
    text = <><b>REV {dossier.rev} en revisión</b>{review ? ` · enviada ${fmtDateTime(review.at)}${review.by ? ` por ${review.by}` : ""}` : ""}. El contenido está bloqueado hasta que se apruebe o se devuelva.{review?.note ? <span className="block italic">«{review.note}»</span> : null}{!approval.can_approve && <span className="block">Puede aprobarla: {approval.approvers.join(", ") || "nadie todavía"}.</span>}</>
    if (approval.can_approve) buttons = [btn("return", "Devolver a desarrollo"), btn("approve", "Aprobar", "primary")]
    else if (submitter) buttons = [btn("return", "Retirar de revisión")]
  } else if (dossier.status === "approved") {
    tone = "border-ui-tag-green-border bg-ui-tag-green-bg"; icon = <CheckCircleSolid className="text-ui-tag-green-icon" />
    text = <><b>REV {dossier.rev} aprobada</b>{current ? ` el ${fmtDateTime(current.approved_at)} por ${current.approved_by || "—"}` : ""}. Para modificar el expediente cree una nueva revisión; la aprobada queda en el historial.</>
    buttons = [...(approval.can_approve ? [btn("obsolete", "Marcar obsoleto", "transparent")] : []), btn("revise", "Nueva revisión")]
  } else if (dossier.status === "obsolete") {
    tone = "border-ui-tag-red-border bg-ui-tag-red-bg"; icon = <ExclamationCircleSolid className="text-ui-tag-red-icon" />
    text = <><b>Expediente obsoleto</b> (REV {dossier.rev}). Ya no se fabrica con esta revisión.</>
    buttons = [btn("revise", "Nueva revisión")]
  } else {
    text = <>Copia de trabajo <b>REV {dossier.rev}</b>{lastApproved ? <> · última aprobada: REV {lastApproved.rev} ({fmtDateTime(lastApproved.approved_at)})</> : " · todavía sin revisión aprobada"}.{dossier.metadata?.revision_reason ? <span className="block">Motivo de esta revisión: {dossier.metadata.revision_reason}</span> : null}</>
    buttons = [btn("submit", "Enviar a revisión", "primary")]
  }
  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 ${tone}`}>
      <div className="flex min-w-0 items-start gap-2"><span className="mt-0.5 shrink-0">{icon}</span><Text size="small" className="min-w-0">{text}</Text></div>
      <div className="flex flex-wrap gap-2">{buttons}</div>
      <FlowDrawer dossier={dossier} action={action} onClose={() => setAction(null)} onDone={onDone} />
    </div>
  )
}

/** «Imprimir / PDF»: one of the three documents or a free choice of sections, optionally for one variant or an approved revision. */
export function PrintDrawer({ open, onOpenChange, dossier, variants, revisions }: { open: boolean; onOpenChange: (o: boolean) => void; dossier: Dossier; variants: Variant[]; revisions: Revision[] }) {
  const all: [string, string][] = [["general", "General"], ["desarrollo", "Desarrollo"], ["diseno", "Diseño"], ["despiece", "Despiece"], ["materiales", "Materiales"], ["procesos", "Procesos"], ["bitacora", "Bitácora"], ["validacion", "Validación"], ["historial", "Historial"], ...dossier.sections.map((s) => [`sec-${s.id}`, s.name] as [string, string])]
  const [preset, setPreset] = useState<PdfPreset | "custom">("workshop")
  const [picked, setPicked] = useState<string[]>([])
  const [variant, setVariant] = useState("__all")
  const [revision, setRevision] = useState("__current")
  const sectionsOf = (p: PdfPreset) => { const s = PDF_PRESETS.find((x) => x.value === p)!.sections; return s === "all" ? all.map(([k]) => k) : s }
  useEffect(() => { if (open) { setPreset("workshop"); setPicked(sectionsOf("workshop")); setVariant("__all"); setRevision(dossier.status === "approved" ? "__current" : revisions[0]?.id || "__current") } }, [open])
  const choose = (p: PdfPreset) => { setPreset(p); setPicked(sectionsOf(p)) }
  const toggle = (k: string, on: boolean) => { setPreset("custom"); setPicked((l) => (on ? [...l, k] : l.filter((x) => x !== k))) }
  const working = revision === "__current" && dossier.status !== "approved" && dossier.status !== "obsolete"
  const url = dossierPdfUrl(dossier.id, { ...(preset === "custom" ? { sections: picked } : { preset }), variant: variant === "__all" ? null : variant, revision: revision === "__current" ? null : revision })
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content>
        <Drawer.Header><Drawer.Title>Imprimir / PDF</Drawer.Title></Drawer.Header>
        <Drawer.Body className="flex flex-col gap-5 overflow-y-auto">
          <div className="flex flex-col gap-2">
            <Label size="small">Documento</Label>
            {PDF_PRESETS.map((p) => (
              <button key={p.value} type="button" onClick={() => choose(p.value)} className={`rounded-lg border px-3 py-2 text-left ${preset === p.value ? "border-ui-fg-interactive bg-ui-bg-highlight" : "border-ui-border-base hover:bg-ui-bg-base-hover"}`}>
                <Text size="small" weight="plus">{p.label}</Text><Text size="xsmall" className="text-ui-fg-subtle">{p.hint}</Text>
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-2">
            <Label size="small">Secciones {preset === "custom" && <span className="font-normal text-ui-fg-muted">(selección propia)</span>}</Label>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2">
              {all.map(([k, l]) => <label key={k} className="flex items-center gap-2"><Checkbox checked={picked.includes(k)} onCheckedChange={(c) => toggle(k, c === true)} /><Text size="small">{l}</Text></label>)}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label size="small">Revisión</Label>
            <Select value={revision} onValueChange={setRevision}>
              <Select.Trigger><Select.Value /></Select.Trigger>
              <Select.Content>
                <Select.Item value="__current">REV {dossier.rev} · {dossier.status === "approved" ? "vigente (aprobada)" : dossier.status === "obsolete" ? "obsoleta" : "copia de trabajo (no aprobada)"}</Select.Item>
                {revisions.filter((r) => !(r.rev === dossier.rev && (dossier.status === "approved" || dossier.status === "obsolete"))).map((r) => <Select.Item key={r.id} value={r.id}>REV {r.rev} · aprobada {fmtDateTime(r.approved_at)}</Select.Item>)}
              </Select.Content>
            </Select>
            {working && <Text size="xsmall" className="text-ui-fg-error">Saldrá marcado como «copia de trabajo no aprobada».</Text>}
          </div>
          {variants.length > 1 && (
            <div className="flex flex-col gap-1.5">
              <Label size="small">Variante</Label>
              <Select value={variant} onValueChange={setVariant}>
                <Select.Trigger><Select.Value /></Select.Trigger>
                <Select.Content><Select.Item value="__all">Todas las variantes</Select.Item>{variants.map((v) => <Select.Item key={v.id} value={v.id}>{v.title}</Select.Item>)}</Select.Content>
              </Select>
              <Text size="xsmall" className="text-ui-fg-subtle">Con una variante, el despiece y los materiales muestran solo lo que lleva esa medida.</Text>
            </div>
          )}
        </Drawer.Body>
        <Drawer.Footer>
          <Drawer.Close asChild><Button size="small" variant="secondary">Cerrar</Button></Drawer.Close>
          <Button size="small" disabled={!picked.length} asChild={!!picked.length}>{picked.length ? <a href={url} target="_blank" rel="noreferrer"><DocumentText /> Abrir PDF</a> : <span>Abrir PDF</span>}</Button>
        </Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  )
}

/** Historial: approved revisions (each with its PDFs) and the timeline of the flow. */
export function EngHistory({ dossier, revisions, events }: { dossier: Dossier; revisions: Revision[]; events: EngEvent[] }) {
  return (
    <>
      <Card title="Revisiones aprobadas" subtitle="Cada revisión es una copia congelada del expediente en el momento de aprobarla.">
        {!revisions.length ? <Empty>Todavía no hay revisiones aprobadas. Envíe el expediente a revisión cuando esté listo.</Empty> : (
          <div className="flex flex-col gap-3">
            {revisions.map((r) => (
              <article key={r.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-ui-border-base p-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><h3 className="txt-compact-medium-plus">REV {r.rev}</h3>{r.rev === dossier.rev && dossier.status === "approved" && <Badge size="2xsmall" color="green">Vigente</Badge>}{r.rev === dossier.rev && dossier.status === "obsolete" && <Badge size="2xsmall" color="red">Obsoleta</Badge>}</div>
                  {r.reason && <Text size="small" className="mt-1">{r.reason}</Text>}
                  <Text size="xsmall" className="mt-1 text-ui-fg-muted">Aprobada {fmtDateTime(r.approved_at)} por {r.approved_by || "—"}{r.submitted_by ? ` · enviada por ${r.submitted_by}` : ""}</Text>
                  {r.note && <Text size="xsmall" className="italic text-ui-fg-subtle">«{r.note}»</Text>}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="small" variant="secondary" asChild><a href={dossierPdfUrl(dossier.id, { preset: "workshop", revision: r.id })} target="_blank" rel="noreferrer">Manual de taller</a></Button>
                  <Button size="small" variant="secondary" asChild><a href={dossierPdfUrl(dossier.id, { preset: "full", revision: r.id })} target="_blank" rel="noreferrer">Expediente completo</a></Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </Card>
      <Card title="Movimientos" subtitle="Envíos a revisión, aprobaciones, devoluciones y nuevas revisiones.">
        {!events.length ? <Empty>Sin movimientos todavía.</Empty> : (
          <ol className="flex flex-col gap-3">
            {events.map((e) => (
              <li key={e.id} className="flex flex-col border-l-2 border-ui-border-strong pl-3">
                <Text size="small" weight="plus">{EVENT_LABEL[e.action] || e.action}{e.rev ? ` · REV ${e.rev}` : ""}</Text>
                {e.note && <Text size="small" className="whitespace-pre-wrap text-ui-fg-subtle">{e.note}</Text>}
                <Text size="xsmall" className="text-ui-fg-muted">{fmtDateTime(e.created_at)}{e.actor_email ? ` · ${e.actor_email}` : ""}</Text>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </>
  )
}

/** Who can approve revisions. Only an approver changes the list; while it is empty anyone sets the first. */
export function ApproversDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [data, setData] = useState<Approvers | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!open) return
    setData(null)
    getApprovers().then((r) => { setData(r); setPicked(r.approvers.map((a) => a.user_id)) }).catch((e) => toast.error(errorMessage(e, "No se pudo cargar la lista")))
  }, [open])
  const save = async () => {
    if (!picked.length) { toast.error("Debe quedar al menos un aprobador"); return }
    setBusy(true)
    try { const r = await setApprovers(picked); setData(r); setPicked(r.approvers.map((a) => a.user_id)); toast.success("Aprobadores guardados"); onOpenChange(false) }
    catch (e) { toast.error(errorMessage(e, "No se pudo guardar")) } finally { setBusy(false) }
  }
  const empty = data && !data.approvers.length
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content>
        <Drawer.Header><Drawer.Title>Aprobadores de revisiones</Drawer.Title></Drawer.Header>
        <Drawer.Body className="flex flex-col gap-4 overflow-y-auto">
          <Text size="small" className="text-ui-fg-subtle">Solo estas personas pueden aprobar un expediente (o devolverlo a desarrollo, o marcarlo obsoleto). Solo un aprobador puede cambiar esta lista.</Text>
          {!data ? <Text size="small" className="text-ui-fg-subtle">Cargando…</Text> : (
            <>
              {empty && <div className="rounded-md border border-ui-tag-orange-border bg-ui-tag-orange-bg px-3 py-2"><Text size="xsmall" className="text-ui-tag-orange-text">Todavía no hay aprobadores: elija el primero (o los primeros). Después solo ellos podrán cambiar la lista.</Text></div>}
              {!data.can_edit && <div className="rounded-md border border-ui-border-base bg-ui-bg-subtle px-3 py-2"><Text size="xsmall">Usted no es aprobador: puede ver la lista pero no cambiarla.</Text></div>}
              <div className="flex flex-col divide-y divide-ui-border-base rounded-lg border border-ui-border-base">
                {data.users.map((u) => (
                  <label key={u.id} className={`flex items-center gap-3 px-3 py-2.5 ${data.can_edit ? "cursor-pointer hover:bg-ui-bg-base-hover" : ""}`}>
                    <Checkbox disabled={!data.can_edit} checked={picked.includes(u.id)} onCheckedChange={(c) => setPicked((l) => (c === true ? [...l, u.id] : l.filter((x) => x !== u.id)))} />
                    <span className="min-w-0 flex-1"><Text size="small" className="truncate">{u.name || u.email}</Text>{u.name && <Text size="xsmall" className="truncate text-ui-fg-muted">{u.email}</Text>}</span>
                    {u.id === data.me && <Badge size="2xsmall" color="grey">Usted</Badge>}
                  </label>
                ))}
              </div>
            </>
          )}
        </Drawer.Body>
        <Drawer.Footer><Drawer.Close asChild><Button size="small" variant="secondary">Cerrar</Button></Drawer.Close>{data?.can_edit && <Button size="small" onClick={save} isLoading={busy}>Guardar</Button>}</Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  )
}
