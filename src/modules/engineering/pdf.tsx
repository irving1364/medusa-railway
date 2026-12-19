import React from "react"
import { montserrat, withPdfLogo } from "../../lib/pdf-assets"

type Loose = Record<string, any>
type PdfLib = typeof import("@react-pdf/renderer", { with: { "resolution-mode": "import" } })

let libPromise: Promise<PdfLib> | null = null
const loadLib = () => (libPromise ||= import("@react-pdf/renderer").then((lib) => { registerFonts(lib); return lib }))
const registerFonts = ({ Font }: PdfLib) => {
  Font.register({ family: "Montserrat", fonts: [
    { src: montserrat("latin-400-normal"), fontWeight: 400 },
    { src: montserrat("latin-400-italic"), fontWeight: 400, fontStyle: "italic" },
    { src: montserrat("latin-600-normal"), fontWeight: 600 },
  ] })
  Font.registerHyphenationCallback((word) => [word])
}

/** Sections of the dossier that can be printed, in document order (custom sections go last as `sec-<id>`). */
export const PDF_SECTIONS: [string, string][] = [
  ["general", "General"], ["desarrollo", "Desarrollo"], ["diseno", "Diseño"], ["despiece", "Despiece"], ["materiales", "Materiales"],
  ["procesos", "Procesos"], ["bitacora", "Bitácora"], ["validacion", "Validación"], ["historial", "Historial"],
]
/** The three documents of the client's prototype. */
export const PDF_PRESETS: Record<string, { title: string; sections: string[] | "all" }> = {
  full: { title: "EXPEDIENTE TÉCNICO", sections: "all" },
  workshop: { title: "MANUAL DE TALLER", sections: ["general", "diseno", "despiece", "materiales", "procesos", "validacion"] },
  cut: { title: "DESPIECE Y MATERIALES", sections: ["despiece", "materiales"] },
}

const DEFAULT_ACCENT = "#0E6B78", INK = "#1F2430", MUTED = "#5C6370", LINE = "#C9D0DA", SOFT = "#F3F5F7", RED = "#AD4B40", GREEN = "#2F7D4F"
const STATUS: Loose = { idea: "Idea", development: "En desarrollo", prototype: "Prototipo", review: "En revisión", approved: "Aprobado", obsolete: "Obsoleto" }
const TEST_STATE: Loose = { pending: "Pendiente", pass: "Conforme", fail: "No conforme", na: "No aplica" }
const DEVELOPMENT_TYPES = ["Idea", "Alternativa", "Decisión técnica", "Experimento"]
const DIMS: [string, string][] = [["length", "Largo (mm)"], ["width", "Fondo (mm)"], ["height", "Alto (mm)"], ["load", "Carga (kg)"], ["weight", "Peso (kg)"]]
const PIECE: [string, string][] = [["location", "Ubicación"], ["material", "Material / espesor"], ["cut", "Medidas de corte"], ["finished", "Medidas terminadas"], ["bends", "Dobleces / ángulos"], ["holes", "Perforaciones"], ["join_method", "Método de unión"], ["tolerance", "Tolerancias"]]

const pad = (n: number) => String(n).padStart(2, "0")
/** Date in Panama (UTC-5). */
const panama = (v: string | Date | null | undefined, withTime = false) => {
  if (!v) return "—"
  const d = new Date(new Date(v).getTime() - 5 * 3600000)
  if (Number.isNaN(d.getTime())) return "—"
  const date = `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`
  return withTime ? `${date} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}` : date
}
const day = (s: string | null | undefined) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split("-").reverse().join("/") : s || "—")
const num = (n: unknown) => { const v = Math.round((Number(n) || 0) * 1000) / 1000; return v.toLocaleString("es-PA", { maximumFractionDigits: 3 }) }
const lines = (t: string | null | undefined) => (t || "").split(/\r?\n/).map((l) => l.trimEnd()).filter((l) => l.trim())
const fieldValue = (f: Loose) => { const v = String(f.value ?? "").trim(); return v ? `${v}${f.unit ? ` ${f.unit}` : ""}` : "" }
const printable = (fields: Loose[] | null | undefined) => (fields || []).filter((f) => f.print !== false && fieldValue(f))
const appliesTo = (ids: unknown, variantId: string | null) => !variantId || !Array.isArray(ids) || !ids.length || ids.includes(variantId)
const isImage = (f: Loose) => String(f.mime || "").startsWith("image/") || /\.(webp|jpe?g|png|gif)$/i.test(String(f.url || ""))
const accentOf = (identity: Loose) => (/^#[0-9a-f]{6}$/i.test(String(identity.color || "")) ? String(identity.color) : DEFAULT_ACCENT)

/* ─── Photos: WebP/PNG/JPG from storage → small JPEG data URIs (react-pdf cannot draw WebP) ─── */
const PHOTO_TIMEOUT_MS = 8000
const MAX_PHOTOS = 80
async function toJpeg(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(PHOTO_TIMEOUT_MS) })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const sharp = (await import("sharp")).default
    const jpg = await sharp(Buffer.from(await res.arrayBuffer())).rotate().flatten({ background: "#ffffff" }).resize({ width: 1000, height: 1000, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 72, mozjpeg: true }).toBuffer()
    return `data:image/jpeg;base64,${jpg.toString("base64")}`
  } catch (e) {
    console.warn(`[pdf] photo not available (${url}): ${(e as Error).message}`)
    return null
  }
}
/** Converts up to MAX_PHOTOS pictures, four at a time. */
async function loadPhotos(urls: string[]): Promise<Map<string, string>> {
  const wanted = [...new Set(urls)].slice(0, MAX_PHOTOS)
  const out = new Map<string, string>()
  let next = 0
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < wanted.length) {
      const url = wanted[next++]
      const data = await toJpeg(url)
      if (data) out.set(url, data)
    }
  }))
  return out
}

const makeStyles = ({ StyleSheet }: PdfLib, A: string) => StyleSheet.create({
  page: { paddingTop: 28, paddingBottom: 52, paddingHorizontal: 34, fontFamily: "Montserrat", fontSize: 8.5, color: INK },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", borderBottomWidth: 2, borderBottomColor: A, paddingBottom: 9, marginBottom: 12 },
  brand: { fontSize: 11, fontWeight: 600, color: A },
  small: { fontSize: 7.5, color: MUTED },
  logo: { width: 96, height: 34, objectFit: "contain", objectPosition: "left" },
  docTitle: { fontSize: 8.5, color: MUTED, textAlign: "right", letterSpacing: 0.6 },
  number: { fontSize: 15, fontWeight: 600, color: A, textAlign: "right" },
  h1: { fontSize: 16, fontWeight: 600, marginBottom: 3 },
  stamp: { borderWidth: 1, borderRadius: 4, paddingVertical: 6, paddingHorizontal: 8, marginVertical: 8 },
  grid: { flexDirection: "row", flexWrap: "wrap", borderWidth: 1, borderColor: LINE, borderRadius: 4, marginBottom: 8 },
  cell: { width: "33.33%", paddingVertical: 5, paddingHorizontal: 7, borderRightWidth: 1, borderBottomWidth: 1, borderColor: LINE },
  label: { fontSize: 6.8, color: MUTED, marginBottom: 1, textTransform: "uppercase", letterSpacing: 0.3 },
  value: { fontSize: 8.5 },
  h2: { fontSize: 11, fontWeight: 600, color: A, marginTop: 14, marginBottom: 6, paddingBottom: 3, borderBottomWidth: 1, borderBottomColor: A, textTransform: "uppercase", letterSpacing: 0.5 },
  h3: { fontSize: 9.5, fontWeight: 600, marginTop: 8, marginBottom: 4 },
  p: { fontSize: 8.5, lineHeight: 1.4 },
  pairs: { borderWidth: 1, borderColor: LINE, borderRadius: 4, marginBottom: 6 },
  pair: { flexDirection: "row", borderTopWidth: 1, borderTopColor: LINE },
  pairK: { width: "30%", padding: 5, backgroundColor: SOFT, fontSize: 7.8, color: MUTED },
  pairV: { width: "70%", padding: 5, fontSize: 8.5, lineHeight: 1.35 },
  table: { borderWidth: 1, borderColor: LINE, borderRadius: 4, marginBottom: 6 },
  thead: { flexDirection: "row", backgroundColor: A, color: "#FFFFFF", fontSize: 7.3, fontWeight: 600 },
  th: { paddingVertical: 4, paddingHorizontal: 5 },
  row: { flexDirection: "row", borderTopWidth: 1, borderTopColor: LINE },
  td: { paddingVertical: 4, paddingHorizontal: 5, fontSize: 8 },
  block: { borderWidth: 1, borderColor: LINE, borderRadius: 4, padding: 7, marginBottom: 6 },
  photos: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4, marginBottom: 4 },
  photo: { width: 168, height: 118, objectFit: "contain", borderWidth: 1, borderColor: LINE, borderRadius: 3 },
  caption: { fontSize: 6.5, color: MUTED, marginTop: 1, width: 168 },
  footer: { position: "absolute", left: 34, right: 34, bottom: 20, borderTopWidth: 1, borderTopColor: LINE, paddingTop: 5, flexDirection: "row", justifyContent: "space-between", fontSize: 6.8, color: MUTED },
  empty: { fontSize: 8, color: MUTED, fontStyle: "italic" },
})

export interface DossierPdfInput {
  /** dossier, product, modules, pieces, notes, bom, processes, tests (live data or an approved snapshot) */
  data: Loose
  revisions: Loose[]
  /** Approval of what is printed: from the snapshot or the latest revision of the same REV; null = working copy */
  approval: Loose | null
  sections: string[]
  title: string
  variantId: string | null
  identity: Loose
}

const build = (lib: PdfLib, accent: string, photos: Map<string, string>) => {
  const { Document, Image, Page, Text, View } = lib
  const s = makeStyles(lib, accent)

  /** Text typed one item per line prints as a bulleted list (leading "-", "•", "*" or "1." are dropped). */
  const lines = (v: string) => v.split(/\r?\n/).map((l) => l.replace(/^\s*(?:[-•*·▪]|\d+[.)])\s*/, "").trim()).filter(Boolean)
  const Value = ({ v }: { v: string }) => {
    const items = lines(v)
    if (items.length < 2) return <Text style={s.pairV}>{v.trim()}</Text>
    return (
      <View style={[s.pairV, { gap: 2 }]}>
        {items.map((t, i) => <View key={i} style={{ flexDirection: "row" }}><Text style={{ width: 9 }}>•</Text><Text style={{ flex: 1 }}>{t}</Text></View>)}
      </View>
    )
  }
  const Pairs = ({ rows }: { rows: [string, string | null | undefined][] }) => {
    const shown = rows.filter(([, v]) => String(v ?? "").trim())
    if (!shown.length) return null
    return <View style={s.pairs}>{shown.map(([k, v], i) => <View key={i} style={[s.pair, i === 0 ? { borderTopWidth: 0 } : {}]} wrap={lines(String(v)).length > 6}><Text style={s.pairK}>{k}</Text><Value v={String(v)} /></View>)}</View>
  }
  const Files = ({ files }: { files: Loose[] | null | undefined }) => {
    const list = files || []
    if (!list.length) return null
    const pics = list.filter((f) => isImage(f) && photos.has(f.url))
    const others = list.filter((f) => !pics.includes(f))
    return (
      <View>
        {pics.length ? <View style={s.photos}>{pics.map((f) => <View key={f.id || f.url} wrap={false}><Image src={photos.get(f.url) as string} style={s.photo} /><Text style={s.caption}>{f.name}</Text></View>)}</View> : null}
        {others.length ? <Text style={s.small}>Adjuntos en el sistema: {others.map((f) => f.name).join(" · ")}</Text> : null}
      </View>
    )
  }
  const Table = ({ cols, rows }: { cols: { label: string; width: string; right?: boolean }[]; rows: (string | null | undefined)[][] }) => (
    <View style={s.table}>
      <View style={s.thead}>{cols.map((c, i) => <Text key={i} style={[s.th, { width: c.width, textAlign: c.right ? "right" : "left" }]}>{c.label}</Text>)}</View>
      {rows.map((r, i) => <View key={i} style={s.row} wrap={false}>{r.map((v, j) => <Text key={j} style={[s.td, { width: cols[j].width, textAlign: cols[j].right ? "right" : "left" }]}>{v || "—"}</Text>)}</View>)}
    </View>
  )
  const Body = ({ text }: { text: string | null | undefined }) => <>{lines(text).map((l, i) => <Text key={i} style={s.p}>{l}</Text>)}</>
  const Empty = ({ children }: { children: React.ReactNode }) => <Text style={s.empty}>{children}</Text>

  const DossierDocument = ({ input }: { input: DossierPdfInput }) => {
    const { data, approval, identity, variantId } = input
    const d = data.dossier as Loose
    const variants = ((data.product?.variants || []) as Loose[]).length ? data.product.variants as Loose[] : Object.keys(d.design?.dims || {}).map((id, i) => ({ id, title: `Variante ${i + 1}`, sku: null }))
    const variant = variantId ? variants.find((v) => v.id === variantId) || null : null
    const shownVariants = variant ? [variant] : variants
    const variantName = (ids: unknown) => (Array.isArray(ids) && ids.length ? ids.map((id) => variants.find((v) => v.id === id)?.title || "?").join(", ") : "Todas")
    const pieces = ((data.pieces || []) as Loose[]).filter((p) => appliesTo(p.variant_ids, variantId))
    const bom = ((data.bom || []) as Loose[]).filter((l) => appliesTo(l.variant_ids, variantId))
    const multi = variants.length > 1
    const ref = `${d.code || d.product_title} · REV ${approval?.rev || d.rev}`
    const approved = !!approval

    const section = (key: string) => {
      switch (key) {
        case "general": return (
          <>
            <Pairs rows={[["Producto", d.product_title], ["Código técnico", d.code], ["Línea", d.line], ["Responsable técnico", d.owner], ["Uso previsto", d.intended_use], ["Ambiente de utilización", d.environment],
              ["Propósito", d.purpose], ["Necesidad / problema", d.need], ["Requisitos funcionales", d.requirements], ["Restricciones de diseño", d.restrictions],
              ...printable(d.custom).map((f) => [f.name, fieldValue(f)] as [string, string]),
              ["Variantes", multi ? variants.map((v) => `${v.title}${v.sku ? ` (${v.sku})` : ""}`).join(" · ") : null]]} />
            <Files files={d.files} />
          </>
        )
        case "diseno": {
          const dims = (d.design?.dims || {}) as Loose
          const hasDims = shownVariants.some((v) => DIMS.some(([k]) => String(dims[v.id]?.[k] ?? "").trim()))
          return (
            <>
              {hasDims ? <Table cols={[{ label: "Variante", width: "25%" }, ...DIMS.map(([, l]) => ({ label: l, width: "15%", right: true }))]} rows={shownVariants.map((v) => [v.title, ...DIMS.map(([k]) => dims[v.id]?.[k] || "")])} /> : <Empty>Sin medidas de diseño registradas.</Empty>}
              <Pairs rows={[["Tolerancias", d.design?.tolerance], ["Acabado", d.design?.finish], ["Consideraciones técnicas", d.design?.notes]]} />
              <Files files={d.design_files} />
            </>
          )
        }
        case "despiece": {
          const modules = (data.modules || []) as Loose[]
          if (!modules.length) return <Empty>Sin módulos registrados.</Empty>
          return (
            <>
              {modules.map((m) => {
                const mp = pieces.filter((p) => p.module_id === m.id)
                return (
                  <View key={m.id}>
                    <Text style={s.h3} minPresenceAhead={90}>{m.name}{m.template && m.template !== m.name ? `  (${m.template})` : ""}</Text>
                    <Pairs rows={printable(m.fields).map((f) => [f.name, fieldValue(f)] as [string, string])} />
                    {lines(m.notes).length ? <View style={{ marginBottom: 4 }}><Text style={s.label}>Instrucciones del subconjunto</Text><Body text={m.notes} /></View> : null}
                    <Files files={m.files} />
                    {mp.length ? (
                      <>
                        <Table cols={[{ label: "Código", width: "14%" }, { label: "Pieza", width: "30%" }, { label: "Material", width: "30%" }, { label: "Cant.", width: "8%", right: true }, { label: "Variantes", width: "18%" }]}
                          rows={mp.map((p) => [p.code, p.name, p.material, num(p.quantity), variantName(p.variant_ids)])} />
                        {mp.map((p) => {
                          const rows: [string, string | null][] = [...PIECE.map(([k, l]) => [l, p[k]] as [string, string | null]), ...printable(p.fields).map((f) => [f.name, fieldValue(f)] as [string, string])]
                          const hasDetail = rows.some(([, v]) => String(v ?? "").trim()) || lines(p.notes).length || (p.files || []).length
                          if (!hasDetail) return null
                          return (
                            <View key={p.id} style={s.block} wrap={false}>
                              <Text style={{ fontWeight: 600, marginBottom: 4 }}>{p.code ? `${p.code} · ` : ""}{p.name}  ×{num(p.quantity)}</Text>
                              <Pairs rows={rows} />
                              {lines(p.notes).length ? <><Text style={s.label}>Instrucciones</Text><Body text={p.notes} /></> : null}
                              <Files files={p.files} />
                            </View>
                          )
                        })}
                      </>
                    ) : <Empty>Sin piezas{variant ? " para esta variante" : ""}.</Empty>}
                  </View>
                )
              })}
            </>
          )
        }
        case "materiales": return bom.length ? (
          <>
            <Table cols={[{ label: "Material", width: "34%" }, { label: "Ref.", width: "12%" }, { label: "Por unidad", width: "14%", right: true }, { label: "Merma", width: "8%", right: true }, { label: "Variantes", width: "13%" }, { label: "Aplicación", width: "19%" }]}
              rows={bom.map((l) => [l.name, l.item?.ref || (l.item_id ? "" : "Libre"), `${num(l.quantity)} ${String(l.unit || "").toLowerCase()}`, l.waste_pct ? `${num(l.waste_pct)} %` : "", variantName(l.variant_ids), l.use])} />
            <Text style={s.small}>Cantidades por UNA unidad terminada, en la unidad de compra. La merma se suma al cargar los materiales en una orden del Taller.</Text>
          </>
        ) : <Empty>Sin materiales registrados.</Empty>
        case "procesos": {
          const procs = (data.processes || []) as Loose[]
          if (!procs.length) return <Empty>Sin operaciones registradas.</Empty>
          const total = procs.reduce((t, p) => t + (Number(p.hours) || 0), 0)
          return (
            <>
              {procs.map((p, i) => (
                <View key={p.id} style={s.block} wrap={false}>
                  <Text style={{ fontWeight: 600, marginBottom: 3 }}>{i + 1}. {p.name}</Text>
                  <Body text={p.body} />
                  <Text style={[s.small, { marginTop: 3 }]}>Tiempo previsto: {p.hours !== null && p.hours !== undefined ? `${num(p.hours)} h por unidad` : "sin definir"}{p.tools ? `  ·  Herramientas / consumibles: ${p.tools}` : ""}</Text>
                  <Files files={p.files} />
                </View>
              ))}
              {total > 0 ? <Text style={s.small}>Tiempo total previsto: {num(total)} h por unidad.</Text> : null}
            </>
          )
        }
        case "desarrollo":
        case "bitacora": {
          const notes = ((data.notes || []) as Loose[]).filter((n) => key === "bitacora" || DEVELOPMENT_TYPES.includes(n.type))
          if (!notes.length) return <Empty>Sin apuntes.</Empty>
          return notes.map((n) => (
            <View key={n.id} style={s.block} wrap={false}>
              <Text style={{ fontWeight: 600 }}>{n.title}</Text>
              <Text style={[s.small, { marginBottom: 3 }]}>{n.type} · {n.state} · {panama(n.created_at, true)}{n.actor_email ? ` · ${n.actor_email}` : ""}</Text>
              <Body text={n.body} />
              <Files files={n.files} />
            </View>
          ))
        }
        case "validacion": {
          const tests = (data.tests || []) as Loose[]
          if (!tests.length) return <Empty>Sin pruebas registradas.</Empty>
          return tests.map((t) => (
            <View key={t.id} style={s.block} wrap={false}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 3 }}>
                <Text style={{ fontWeight: 600 }}>{t.name}</Text>
                <Text style={{ fontWeight: 600, color: t.state === "pass" ? GREEN : t.state === "fail" ? RED : MUTED }}>{TEST_STATE[t.state] || t.state}</Text>
              </View>
              <Pairs rows={[["Método", t.method], ["Criterio de aceptación", t.criterion], ["Resultado obtenido", t.result], ["Responsable", t.owner], ["Fecha", t.tested_on ? day(t.tested_on) : null]]} />
              <Files files={t.files} />
            </View>
          ))
        }
        case "historial": return input.revisions.length ? (
          <Table cols={[{ label: "Rev.", width: "8%" }, { label: "Motivo", width: "40%" }, { label: "Enviada por", width: "18%" }, { label: "Aprobada por", width: "20%" }, { label: "Fecha", width: "14%" }]}
            rows={input.revisions.map((r) => [r.rev, r.reason || "", r.submitted_by || "", r.approved_by || "", panama(r.approved_at)])} />
        ) : <Empty>Todavía no hay revisiones aprobadas.</Empty>
        default: {
          const sec = ((d.sections || []) as Loose[]).find((x) => `sec-${x.id}` === key)
          if (!sec) return null
          const rows = printable(sec.fields).map((f) => [f.name, fieldValue(f)] as [string, string])
          return rows.length ? <Pairs rows={rows} /> : <Empty>Sin datos.</Empty>
        }
      }
    }
    const titleOf = (key: string) => PDF_SECTIONS.find(([k]) => k === key)?.[1] || ((d.sections || []) as Loose[]).find((x) => `sec-${x.id}` === key)?.name || key

    return (
      <Document title={`${input.title} · ${d.product_title} · REV ${approval?.rev || d.rev}`} author={identity.legal_name || identity.name} subject={d.code || ""}>
        <Page size="LETTER" style={s.page}>
          <View style={s.header} fixed>
            <View style={{ maxWidth: "55%" }}>
              {identity.logo_url ? <Image src={identity.logo_url} style={s.logo} /> : <Text style={s.brand}>{identity.brand_line || identity.name}</Text>}
              <Text style={[s.small, { marginTop: 3 }]}>Ingeniería de producto</Text>
            </View>
            <View>
              <Text style={s.docTitle}>{input.title}</Text>
              <Text style={s.number}>{d.code || "Sin código"}</Text>
              <Text style={[s.small, { textAlign: "right" }]}>REV {approval?.rev || d.rev}{variant ? ` · ${variant.title}` : ""}</Text>
            </View>
          </View>

          <Text style={s.h1}>{d.product_title}</Text>
          {variant ? <Text style={s.small}>Variante: {variant.title}{variant.sku ? ` (${variant.sku})` : ""}</Text> : null}
          <View style={[s.stamp, { borderColor: approved ? GREEN : RED }]} wrap={false}>
            {approved ? (
              <Text style={{ color: GREEN, fontWeight: 600 }}>REVISIÓN {approval.rev} APROBADA el {panama(approval.approved_at)} por {approval.approved_by || "—"}</Text>
            ) : (
              <>
                <Text style={{ color: RED, fontWeight: 600 }}>COPIA DE TRABAJO NO APROBADA · REV {d.rev} · {STATUS[d.status] || d.status}</Text>
                <Text style={[s.small, { color: RED }]}>Verifique la revisión vigente antes de fabricar.</Text>
              </>
            )}
          </View>
          <View style={s.grid}>
            <View style={s.cell}><Text style={s.label}>Revisión</Text><Text style={s.value}>{approval?.rev || d.rev}</Text></View>
            <View style={s.cell}><Text style={s.label}>Estado</Text><Text style={s.value}>{STATUS[d.status] || d.status}</Text></View>
            <View style={s.cell}><Text style={s.label}>Responsable técnico</Text><Text style={s.value}>{d.owner || "—"}</Text></View>
            <View style={s.cell}><Text style={s.label}>Enviada a revisión por</Text><Text style={s.value}>{approval?.submitted_by || "—"}</Text></View>
            <View style={s.cell}><Text style={s.label}>Aprobada por</Text><Text style={s.value}>{approval?.approved_by || "—"}</Text></View>
            <View style={s.cell}><Text style={s.label}>Fecha de aprobación</Text><Text style={s.value}>{approval ? panama(approval.approved_at) : "—"}</Text></View>
          </View>
          {approval?.reason ? <Text style={s.small}>Motivo de la revisión: {approval.reason}</Text> : null}

          {input.sections.map((key) => (
            <View key={key}>
              <Text style={s.h2} minPresenceAhead={140}>{titleOf(key)}</Text>
              {section(key)}
            </View>
          ))}

          <View style={s.footer} fixed>
            <Text>{identity.name || "FABMETAL"} · Uso interno · {ref}</Text>
            <Text>Impreso el {panama(new Date(), true)}</Text>
            <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} / ${totalPages}`} />
          </View>
        </Page>
      </Document>
    )
  }
  return { DossierDocument }
}

/** Every picture the chosen sections would print. */
function photoUrls(input: DossierPdfInput): string[] {
  const { data, sections, variantId } = input
  const d = data.dossier as Loose
  const pics = (files: Loose[] | null | undefined) => (files || []).filter(isImage).map((f) => f.url as string)
  const out: string[] = []
  for (const key of sections) {
    if (key === "general") out.push(...pics(d.files))
    if (key === "diseno") out.push(...pics(d.design_files))
    if (key === "despiece") {
      for (const m of (data.modules || []) as Loose[]) out.push(...pics(m.files))
      for (const p of (data.pieces || []) as Loose[]) if (appliesTo(p.variant_ids, variantId)) out.push(...pics(p.files))
    }
    if (key === "procesos") for (const p of (data.processes || []) as Loose[]) out.push(...pics(p.files))
    if (key === "validacion") for (const t of (data.tests || []) as Loose[]) out.push(...pics(t.files))
    if (key === "desarrollo" || key === "bitacora") for (const n of (data.notes || []) as Loose[]) if (key === "bitacora" || DEVELOPMENT_TYPES.includes(n.type)) out.push(...pics(n.files))
  }
  return out
}

export const renderDossierPdf = async (input: DossierPdfInput): Promise<Buffer> => {
  const lib = await loadLib()
  const [identity, photos] = await Promise.all([withPdfLogo(input.identity), loadPhotos(photoUrls(input))])
  const { DossierDocument } = build(lib, accentOf(input.identity), photos)
  return lib.renderToBuffer(<DossierDocument input={{ ...input, identity }} />)
}
