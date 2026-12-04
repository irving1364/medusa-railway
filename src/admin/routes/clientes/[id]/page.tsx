import type { HttpTypes } from "@medusajs/framework/types"
import { Badge, Button, Container, Heading, Prompt, Tabs, Text, toast } from "@medusajs/ui"
import { useCallback, useEffect, useMemo, useState } from "react"
import { useNavigate, useParams, useSearchParams } from "react-router-dom"
import CustomerForm from "../../../components/customer-form"
import { ActivityList, MonthChart, NotesTab, ProductsTab, QuotesTab, ReportTiles, WebTab, WorkTab } from "../../../components/customer-report"
import { ago, fmtD, getCustomerReport, type CustomerReport } from "../../../lib/customer-report"
import { customerName, deleteCustomer, errorMessage, fiscalId, getCustomer, toInput, toPayload, updateCustomer, validate, type CustomerInput } from "../../../lib/customers"
import { money } from "../../../lib/quotes"

const TABS = ["resumen", "cotizaciones", "taller", "entregas", "web", "productos", "datos"] as const
type Tab = (typeof TABS)[number]

/** /clientes/:id — the customer's report (quotes, workshop, web requests, products, activity) and their data. */
const CustomerPage = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const tab: Tab = (TABS as readonly string[]).includes(params.get("tab") || "") ? (params.get("tab") as Tab) : "resumen"
  const setTab = (t: string) => setParams((p) => { const n = new URLSearchParams(p); if (t === "resumen") n.delete("tab"); else n.set("tab", t); return n }, { replace: true })

  const [customer, setCustomer] = useState<HttpTypes.AdminCustomer | null>(null)
  const [value, setValue] = useState<CustomerInput | null>(null)
  const [report, setReport] = useState<CustomerReport | null>(null)
  const [reportError, setReportError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadReport = useCallback(() => { if (id) getCustomerReport(id).then(setReport).catch((e) => setReportError(errorMessage(e, "No se pudo cargar el reporte"))) }, [id])
  useEffect(() => { if (id) getCustomer(id).then(({ customer }) => { setCustomer(customer); setValue(toInput(customer)) }).catch((e) => setError(errorMessage(e, "Cliente no encontrado"))) }, [id])
  useEffect(() => { loadReport() }, [loadReport])
  const dirty = useMemo(() => !!customer && !!value && JSON.stringify(toInput(customer)) !== JSON.stringify(value), [customer, value])

  const save = async () => {
    if (!customer || !value) return
    const problem = validate(value)
    if (problem) { toast.error(problem); return }
    setBusy(true)
    try {
      const { customer: saved } = await updateCustomer(customer.id, toPayload(value, customer))
      setCustomer(saved); setValue(toInput(saved))
      toast.success("Cliente guardado")
    } catch (e) {
      toast.error(errorMessage(e, "No se pudo guardar"))
    } finally {
      setBusy(false)
    }
  }

  if (error) return <Container><Text>{error}</Text></Container>
  if (!customer || !value) return <Container><Text size="small" className="text-ui-fg-subtle">Cargando…</Text></Container>

  const name = customerName(customer)
  const contact = [customer.email, customer.phone, fiscalId(customer) && `RUC ${fiscalId(customer)}`, value.sector, value.province].filter(Boolean)
  const s = report?.summary
  const count = (n: number | undefined) => (n ? ` (${n})` : "")

  return (
    <div className="flex flex-col gap-4">
      <Container className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Heading level="h1" className="truncate">{name}</Heading>
            <Badge size="2xsmall" color={value.type === "company" ? "blue" : "grey"}>{value.type === "company" ? "Empresa" : "Persona"}</Badge>
            {dirty && <Badge size="2xsmall" color="orange">Cambios sin guardar</Badge>}
          </div>
          {contact.length > 0 && <Text size="small" className="mt-0.5 text-ui-fg-subtle">{contact.join(" · ")}</Text>}
          <Text size="xsmall" className="mt-1 text-ui-fg-muted">
            Cliente desde {fmtD(s?.first_activity || String(customer.created_at))}{s?.last_activity ? ` · Última actividad ${ago(s.last_activity)}` : ""}
          </Text>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="small" variant="secondary" onClick={() => navigate("/cotizaciones/new")}>Nueva cotización</Button>
          {customer.email ? <Button size="small" variant="secondary" onClick={() => navigate(`/correo?q=${encodeURIComponent(customer.email)}`)}>Ver correos</Button> : null}
          <Button size="small" variant="secondary" onClick={() => navigate("/clientes")}>Volver</Button>
          {dirty && <Button size="small" isLoading={busy} onClick={save}>Guardar cliente</Button>}
        </div>
      </Container>

      {reportError ? <Container><Text size="small" className="text-ui-fg-error">{reportError}</Text></Container> : !report ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-[84px] animate-pulse rounded-lg bg-ui-bg-component" />)}</div>
      ) : <ReportTiles r={report} />}

      <Tabs value={tab} onValueChange={setTab}>
        <Tabs.List className="flex-wrap">
          <Tabs.Trigger value="resumen">Resumen</Tabs.Trigger>
          <Tabs.Trigger value="cotizaciones">Cotizaciones{count(s?.quotes)}</Tabs.Trigger>
          <Tabs.Trigger value="taller">Taller{count(s?.work_orders)}</Tabs.Trigger>
          <Tabs.Trigger value="entregas">Notas de entrega{count(report?.delivery_notes.length)}</Tabs.Trigger>
          <Tabs.Trigger value="web">Pedidos web{count(s?.web_orders)}</Tabs.Trigger>
          <Tabs.Trigger value="productos">Productos{count(report?.products.length)}</Tabs.Trigger>
          <Tabs.Trigger value="datos">Datos del cliente</Tabs.Trigger>
        </Tabs.List>

        <div className="mt-4">
          {tab === "datos" ? (
            <div className="flex flex-col gap-4">
              <Container><CustomerForm value={value} onChange={setValue} /></Container>
              <Container className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  <Button size="small" variant="secondary" asChild><a href={`/app/customers/${customer.id}`}>Ficha estándar de Medusa</a></Button>
                  <Button size="small" variant="danger" onClick={() => setConfirmDelete(true)}>Eliminar cliente</Button>
                </div>
                <Button size="small" isLoading={busy} onClick={save} disabled={!dirty}>Guardar cliente</Button>
              </Container>
            </div>
          ) : !report ? (
            <Container><Text size="small" className="text-ui-fg-subtle">Cargando reporte…</Text></Container>
          ) : tab === "resumen" ? (
            <div className="flex flex-col gap-4">
              <MonthChart series={report.series} />
              <div className="grid gap-4 lg:grid-cols-[1fr_24rem]">
                <Container className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2"><Heading level="h2">Actividad reciente</Heading>{report.activity.length > 10 && <Text size="xsmall" className="text-ui-fg-subtle">Últimos 10 de {report.activity.length}</Text>}</div>
                  <ActivityList r={report} limit={10} />
                </Container>
                <Container className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2"><Heading level="h2">Lo que más compra</Heading>{report.products.length > 5 && <Button size="small" variant="transparent" onClick={() => setTab("productos")}>Ver todos</Button>}</div>
                  {report.products.length === 0 ? <Text size="small" className="text-ui-fg-subtle">Sin productos cotizados todavía.</Text> : (
                    <ul className="flex flex-col divide-y divide-ui-border-base">
                      {report.products.slice(0, 5).map((p) => (
                        <li key={p.name} className="flex items-center justify-between gap-3 py-2">
                          <div className="min-w-0"><Text size="small" className="truncate">{p.name}</Text><Text size="xsmall" className="text-ui-fg-muted">Cotizado {p.times} {p.times === 1 ? "vez" : "veces"} · {p.approved_qty} aprobada{p.approved_qty === 1 ? "" : "s"}</Text></div>
                          <Text size="small" className="whitespace-nowrap tabular-nums">{p.approved_amount ? money(p.approved_amount) : "—"}</Text>
                        </li>
                      ))}
                    </ul>
                  )}
                </Container>
              </div>
            </div>
          ) : (
            <Container>
              {tab === "cotizaciones" && <QuotesTab r={report} name={name} />}
              {tab === "taller" && <WorkTab r={report} />}
              {tab === "entregas" && <NotesTab r={report} name={name} />}
              {tab === "web" && <WebTab r={report} />}
              {tab === "productos" && <ProductsTab r={report} />}
            </Container>
          )}
        </div>
      </Tabs>

      <Prompt open={confirmDelete} onOpenChange={setConfirmDelete}>
        <Prompt.Content>
          <Prompt.Header><Prompt.Title>Eliminar a {name}</Prompt.Title><Prompt.Description>Se borra el registro del cliente. Sus cotizaciones y pedidos anteriores conservan los datos que ya tenían.</Prompt.Description></Prompt.Header>
          <Prompt.Footer>
            <Prompt.Cancel>Cancelar</Prompt.Cancel>
            <Prompt.Action onClick={async () => { try { await deleteCustomer(customer.id); toast.success("Cliente eliminado"); navigate("/clientes") } catch (e) { toast.error(errorMessage(e, "No se pudo eliminar")) } }}>Eliminar</Prompt.Action>
          </Prompt.Footer>
        </Prompt.Content>
      </Prompt>
    </div>
  )
}

export default CustomerPage
