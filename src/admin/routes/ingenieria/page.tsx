import { defineRouteConfig } from "@medusajs/admin-sdk"
import { Component, Plus, Trash } from "@medusajs/icons"
import { Badge, Button, Container, Drawer, Heading, IconButton, Input, Text, Textarea, toast, usePrompt } from "@medusajs/ui"
import { useEffect, useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { ApproversDrawer } from "../../components/eng-flow"
import { sdk } from "../../lib/sdk"
import {
  LINES, STATUS, createDossier, createTemplate, deleteTemplate, errorMessage, fmtDateTime, listDossiers, listTemplates, updateTemplate,
  type DossierLite, type DossierStatus, type Template,
} from "../../lib/engineering"

type Lite = { id: string; title: string; thumbnail?: string | null; handle?: string; variants?: { id: string }[] }

/** Picks the catalogue product a new dossier belongs to (one dossier per product). */
function NewDossierDrawer({ open, onOpenChange, taken }: { open: boolean; onOpenChange: (o: boolean) => void; taken: Record<string, string> }) {
  const [q, setQ] = useState("")
  const [results, setResults] = useState<Lite[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const navigate = useNavigate()
  useEffect(() => { if (open) setQ("") }, [open])
  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => {
      sdk.admin.product.list({ q: q.trim() || undefined, limit: 20, fields: "id,title,thumbnail,handle,variants.id", order: "title" } as never)
        .then(({ products }) => setResults(products as unknown as Lite[])).catch(() => setResults([]))
    }, 250)
    return () => clearTimeout(t)
  }, [q, open])
  const create = async (p: Lite) => {
    setBusy(p.id)
    try {
      const { dossier } = await createDossier(p.id)
      toast.success(`Expediente de «${p.title}» creado`)
      onOpenChange(false)
      navigate(`/ingenieria/${dossier.id}`)
    } catch (e) { toast.error(errorMessage(e, "No se pudo crear el expediente")) } finally { setBusy(null) }
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content>
        <Drawer.Header><Drawer.Title>Nuevo expediente técnico</Drawer.Title></Drawer.Header>
        <Drawer.Body className="flex flex-col gap-3 overflow-y-auto">
          <Text size="small" className="text-ui-fg-subtle">Elija el producto de Productos web. Cada producto tiene un solo expediente; sus variantes (medidas o modelos) se trabajan dentro de él.</Text>
          <Input placeholder="Buscar producto…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
          {results === null ? <Text size="small" className="text-ui-fg-subtle">Cargando…</Text> : results.length === 0 ? <Text size="small" className="text-ui-fg-subtle">No hay productos con ese nombre.</Text> : (
            <ul className="divide-y divide-ui-border-base rounded-md border border-ui-border-base">
              {results.map((p) => {
                const existing = taken[p.id]
                const variants = p.variants?.length || 0
                return (
                  <li key={p.id} className="flex items-center gap-3 px-3 py-2">
                    {p.thumbnail ? <img src={p.thumbnail} alt="" className="h-10 w-10 rounded object-cover" /> : <span className="h-10 w-10 rounded bg-ui-bg-subtle" />}
                    <div className="min-w-0 flex-1">
                      <Text size="small" className="truncate">{p.title}</Text>
                      <Text size="xsmall" className="text-ui-fg-muted">{variants > 1 ? `${variants} variantes` : "Sin variantes"}</Text>
                    </div>
                    {existing
                      ? <Button size="small" variant="transparent" asChild><Link to={`/ingenieria/${existing}`} onClick={() => onOpenChange(false)}>Ya tiene · Abrir</Link></Button>
                      : <Button size="small" variant="secondary" isLoading={busy === p.id} disabled={!!busy} onClick={() => create(p)}>Crear</Button>}
                  </li>
                )
              })}
            </ul>
          )}
        </Drawer.Body>
      </Drawer.Content>
    </Drawer>
  )
}

/** Module templates: name and the reference fields a new module starts with. */
function TemplatesDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [rows, setRows] = useState<(Template & { text: string; dirty?: boolean })[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const prompt = usePrompt()
  const load = () => listTemplates().then(({ templates }) => setRows(templates.map((t) => ({ ...t, text: t.fields.join("\n") })))).catch((e) => toast.error(errorMessage(e, "No se pudieron cargar las plantillas")))
  useEffect(() => { if (open) load() }, [open])
  const set = (id: string, patch: Partial<Template & { text: string }>) => setRows((r) => r && r.map((t) => (t.id === id ? { ...t, ...patch, dirty: true } : t)))
  const fieldsOf = (text: string) => text.split("\n").map((s) => s.trim()).filter(Boolean)
  const save = async (t: Template & { text: string }) => {
    setBusy(t.id)
    try {
      if (t.id.startsWith("new")) await createTemplate({ name: t.name, fields: fieldsOf(t.text) })
      else await updateTemplate(t.id, { name: t.name, fields: fieldsOf(t.text) })
      toast.success(`Plantilla «${t.name}» guardada`); await load()
    } catch (e) { toast.error(errorMessage(e, "No se pudo guardar")) } finally { setBusy(null) }
  }
  const remove = async (t: Template) => {
    if (t.id.startsWith("new")) { setRows((r) => r && r.filter((x) => x.id !== t.id)); return }
    if (!(await prompt({ title: "Eliminar plantilla", description: `Se eliminará «${t.name}». Los módulos ya creados con ella no cambian.`, confirmText: "Eliminar", cancelText: "Cancelar" }))) return
    setBusy(t.id)
    try { await deleteTemplate(t.id); await load() } catch (e) { toast.error(errorMessage(e, "No se pudo eliminar")) } finally { setBusy(null) }
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content>
        <Drawer.Header><Drawer.Title>Plantillas de módulos</Drawer.Title></Drawer.Header>
        <Drawer.Body className="flex flex-col gap-4 overflow-y-auto">
          <Text size="small" className="text-ui-fg-subtle">Al agregar un módulo a un expediente se puede partir de una plantilla: el módulo nace con estos campos de referencia. Cambiar una plantilla no modifica los módulos ya creados.</Text>
          {rows === null ? <Text size="small">Cargando…</Text> : rows.map((t) => (
            <div key={t.id} className="flex flex-col gap-2 rounded-lg border border-ui-border-base p-3">
              <div className="flex items-center gap-2">
                <Input size="small" value={t.name} placeholder="Nombre de la plantilla" onChange={(e) => set(t.id, { name: e.target.value })} />
                <IconButton size="small" variant="transparent" onClick={() => remove(t)} disabled={busy === t.id} aria-label={`Eliminar ${t.name}`}><Trash /></IconButton>
              </div>
              <Textarea rows={Math.min(8, Math.max(3, t.text.split("\n").length))} value={t.text} placeholder="Un campo por línea" onChange={(e) => set(t.id, { text: e.target.value })} />
              {t.dirty && <div><Button size="small" onClick={() => save(t)} isLoading={busy === t.id} disabled={!t.name.trim()}>Guardar</Button></div>}
            </div>
          ))}
          <div><Button size="small" variant="secondary" onClick={() => setRows((r) => [...(r || []), { id: `new${Date.now()}`, name: "", fields: [], sort_order: 0, text: "", dirty: true }])}><Plus /> Nueva plantilla</Button></div>
        </Drawer.Body>
      </Drawer.Content>
    </Drawer>
  )
}

/** /ingenieria — technical dossiers (expedientes técnicos) of the catalogue products. */
const EngineeringPage = () => {
  const [params, setParams] = useSearchParams()
  const status = (params.get("estado") || "") as DossierStatus | ""
  const line = params.get("linea") || ""
  const [q, setQ] = useState(params.get("q") || "")
  const [data, setData] = useState<Awaited<ReturnType<typeof listDossiers>> | null>(null)
  const [creating, setCreating] = useState(false)
  const [templates, setTemplates] = useState(false)
  const [approvers, setApprovers] = useState(false)
  const setParam = (k: string, v: string) => setParams((p) => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); return n }, { replace: true })

  useEffect(() => {
    const t = setTimeout(() => {
      listDossiers({ q: q.trim() || undefined, status: status || undefined, line: line || undefined })
        .then(setData).catch((e) => { toast.error(errorMessage(e, "No se pudieron cargar los expedientes")); setData({ dossiers: [], stats: { total: 0, development: 0, review: 0, approved: 0 }, products: {} }) })
    }, 200)
    return () => clearTimeout(t)
  }, [q, status, line])

  const dossiers: DossierLite[] = data?.dossiers || []
  return (
    <div className="flex flex-col gap-4">
      <Container className="flex flex-wrap items-center justify-between gap-3">
        <div><Heading level="h1">Ingeniería de producto</Heading><Text size="small" className="text-ui-fg-subtle">Expedientes técnicos: diseño, despiece y memoria de fabricación de cada producto.</Text></div>
        <div className="flex flex-wrap gap-2"><Button size="small" variant="secondary" onClick={() => setApprovers(true)}>Aprobadores</Button><Button size="small" variant="secondary" onClick={() => setTemplates(true)}>Plantillas de módulos</Button><Button size="small" onClick={() => setCreating(true)}><Plus /> Nuevo expediente</Button></div>
      </Container>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {([["Expedientes", data?.stats.total], ["En desarrollo", data?.stats.development], ["En revisión", data?.stats.review], ["Aprobados", data?.stats.approved]] as const).map(([l, v]) => (
          <Container key={l} className="flex flex-col gap-1 px-5 py-4"><Text size="small" className="text-ui-fg-subtle">{l}</Text><span className="text-2xl font-semibold tabular-nums">{v ?? "—"}</span></Container>
        ))}
      </div>
      <Container className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Input size="small" className="max-w-xs" placeholder="Buscar producto o código…" value={q} onChange={(e) => { setQ(e.target.value); setParam("q", e.target.value) }} />
          <div className="flex flex-wrap gap-1">
            {([["", "Todos"], ...Object.entries(STATUS).map(([k, v]) => [k, v.label])] as [string, string][]).map(([v, l]) => <Button key={v} size="small" variant={status === v ? "secondary" : "transparent"} onClick={() => setParam("estado", v)}>{l}</Button>)}
          </div>
          <div className="flex flex-wrap gap-1">
            {[["", "Todas las líneas"], ...LINES.map((l) => [l, l])].map(([v, l]) => <Button key={v} size="small" variant={line === v ? "secondary" : "transparent"} onClick={() => setParam("linea", v)}>{l}</Button>)}
          </div>
        </div>
        {data === null ? <Text size="small" className="text-ui-fg-subtle">Cargando…</Text> : dossiers.length === 0 ? (
          <div className="rounded-lg border border-dashed border-ui-border-base p-8 text-center"><Text size="small" className="text-ui-fg-subtle">{q || status || line ? "No hay expedientes con esos filtros." : "Todavía no hay expedientes. Cree el primero con «Nuevo expediente»."}</Text></div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-ui-border-base">
            <table className="w-full text-sm">
              <thead className="border-b border-ui-border-base bg-ui-bg-subtle text-left text-xs text-ui-fg-subtle"><tr><th className="px-3 py-2 font-medium">Producto</th><th className="px-3 py-2 font-medium">Línea</th><th className="px-3 py-2 font-medium">Revisión</th><th className="px-3 py-2 font-medium">Estado</th><th className="px-3 py-2 font-medium">Responsable</th><th className="px-3 py-2 font-medium">Último cambio</th></tr></thead>
              <tbody className="divide-y divide-ui-border-base">
                {dossiers.map((d) => (
                  <tr key={d.id} className="hover:bg-ui-bg-base-hover">
                    <td className="px-3 py-2.5">
                      <Link to={`/ingenieria/${d.id}`} className="flex items-center gap-3">
                        {d.thumbnail ? <img src={d.thumbnail} alt="" className="h-9 w-9 rounded object-cover" /> : <span className="h-9 w-9 rounded bg-ui-bg-subtle" />}
                        <span><span className="font-medium text-ui-fg-interactive hover:underline">{d.product_title}</span>{d.code && <span className="block text-xs text-ui-fg-muted">{d.code}</span>}</span>
                      </Link>
                    </td>
                    <td className="px-3 py-2.5">{d.line || "—"}</td>
                    <td className="px-3 py-2.5 tabular-nums">REV {d.rev}</td>
                    <td className="px-3 py-2.5"><Badge size="2xsmall" color={STATUS[d.status].color}>{STATUS[d.status].label}</Badge></td>
                    <td className="px-3 py-2.5">{d.owner || "—"}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-xs">{fmtDateTime(d.updated_at)}{d.actor_email && <div className="text-ui-fg-muted">{d.actor_email}</div>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Container>
      <NewDossierDrawer open={creating} onOpenChange={setCreating} taken={data?.products || {}} />
      <TemplatesDrawer open={templates} onOpenChange={setTemplates} />
      <ApproversDrawer open={approvers} onOpenChange={setApprovers} />
    </div>
  )
}

export const config = defineRouteConfig({ label: "Ingeniería", icon: Component })

export default EngineeringPage
