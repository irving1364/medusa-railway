import React from "react"
import { montserrat, withPdfLogo } from "../../lib/pdf-assets"
import type { DeliveryLine } from "./service"

type Loose = Record<string, any>
type PdfLib = typeof import("@react-pdf/renderer", { with: { "resolution-mode": "import" } })

let libPromise: Promise<PdfLib> | null = null
const loadLib = () => (libPromise ||= import("@react-pdf/renderer").then((lib) => {
  lib.Font.register({ family: "Montserrat", fonts: [
    { src: montserrat("latin-400-normal"), fontWeight: 400 },
    { src: montserrat("latin-400-italic"), fontWeight: 400, fontStyle: "italic" },
    { src: montserrat("latin-600-normal"), fontWeight: 600 },
    { src: montserrat("latin-700-normal"), fontWeight: 700 },
  ] })
  lib.Font.registerHyphenationCallback((w) => [w])
  return lib
}))

const INK = "#1F2430", MUTED = "#5C6370", LINE = "#C9CED6", SOFT = "#F0F2F5", RULE = "#2B2F36"
const MIN_ROWS = 6

const fmtDay = (d: string | null | undefined) => (d ? d.split("-").reverse().join("/") : "")
const fmtDateTime = (d: string | Date | null | undefined) => {
  if (!d) return ""
  const t = new Date(new Date(d).getTime() - 5 * 3600000)
  const p = (n: number) => String(n).padStart(2, "0")
  return `${p(t.getUTCDate())}/${p(t.getUTCMonth() + 1)}/${t.getUTCFullYear()} ${p(t.getUTCHours())}:${p(t.getUTCMinutes())}`
}
const qty = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 1000) / 1000).replace(".", ","))

/** The client's form FM-NE-01 "Nota de entrega", filled in. Blank fields keep their line for handwriting. */
const build = (lib: PdfLib) => {
  const { Document, Page, Text, View, Image, StyleSheet } = lib
  const s = StyleSheet.create({
    page: { paddingTop: 36, paddingBottom: 56, paddingHorizontal: 40, fontFamily: "Montserrat", fontSize: 9, color: INK },
    head: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
    brand: { fontSize: 24, fontWeight: 700, letterSpacing: 0.5 },
    logo: { width: 150, height: 46, objectFit: "contain", objectPosition: "left", marginBottom: 4 },
    small: { fontSize: 7.5, color: MUTED, marginTop: 1.5 },
    title: { fontSize: 17, fontWeight: 700, textAlign: "right" },
    label: { fontSize: 7, fontWeight: 600, color: MUTED, textTransform: "uppercase" },
    value: { fontSize: 10, fontWeight: 600, minHeight: 14 },
    rule: { borderBottomWidth: 1.6, borderBottomColor: RULE, marginTop: 10, marginBottom: 12 },
    fillLine: { borderBottomWidth: 0.7, borderBottomColor: LINE, paddingBottom: 2, minHeight: 15, justifyContent: "flex-end" },
    box: { flexDirection: "row", backgroundColor: SOFT, borderWidth: 0.7, borderColor: LINE, borderRadius: 4, padding: 10 },
    section: { fontSize: 8.5, fontWeight: 700, marginTop: 13, marginBottom: 5, textTransform: "uppercase" },
    th: { flexDirection: "row", backgroundColor: SOFT, borderWidth: 0.7, borderColor: LINE },
    tr: { flexDirection: "row", borderLeftWidth: 0.7, borderRightWidth: 0.7, borderBottomWidth: 0.7, borderColor: LINE, minHeight: 21 },
    cell: { paddingHorizontal: 6, paddingVertical: 4, justifyContent: "center" },
    check: { width: 9, height: 9, borderWidth: 0.9, borderColor: INK, marginRight: 6, alignItems: "center", justifyContent: "center" },
    checkOn: { width: 5, height: 5, backgroundColor: INK },
    obs: { borderWidth: 0.7, borderColor: LINE, borderRadius: 4, padding: 8, minHeight: 46 },
    footer: { position: "absolute", bottom: 24, left: 40, right: 40, flexDirection: "row", justifyContent: "space-between", borderTopWidth: 0.7, borderTopColor: LINE, paddingTop: 5, fontSize: 7, color: MUTED },
  })
  const Field = ({ label, value, style }: { label: string; value?: string | null; style?: Loose }) => (
    <View style={style}><Text style={s.label}>{label}</Text><View style={s.fillLine}><Text style={{ fontSize: 9.5 }}>{value || " "}</Text></View></View>
  )
  const Check = ({ on, label }: { on: boolean; label: string }) => (
    <View style={{ flexDirection: "row", alignItems: "center", width: 170, marginBottom: 5 }}><View style={s.check}>{on ? <View style={s.checkOn} /> : null}</View><Text style={{ fontSize: 9 }}>{label}</Text></View>
  )
  const W = { ref: "24%", desc: "64%", qty: "12%" }

  return function DeliveryDocument({ note, identity, profile }: { note: Loose; identity: Loose; profile: Loose }) {
    const lines = (note.lines || []) as DeliveryLine[]
    const rows: (DeliveryLine | null)[] = [...lines, ...Array.from({ length: Math.max(0, MIN_ROWS - lines.length) }, () => null)]
    const units = lines.reduce((t, l) => t + (Number(l.quantity) || 0), 0)
    const hasObs = !!String(note.observations || "").trim()
    return (
      <Document title={`Nota de entrega ${note.number}`} author={identity.legal_name || identity.name}>
        <Page size="A4" style={s.page}>
          <View style={s.head}>
            <View style={{ width: "55%" }}>
              {identity.logo_url ? <Image src={identity.logo_url} style={s.logo} /> : <Text style={s.brand}>{identity.brand_line || identity.name}</Text>}
              {identity.ruc ? <Text style={s.small}>RUC: {identity.ruc}</Text> : null}
              {identity.email ? <Text style={s.small}>{identity.email}</Text> : null}
              <Text style={s.small}>{identity.address || "Panamá, República de Panamá"}</Text>
            </View>
            <View style={{ width: "40%" }}>
              <Text style={s.title}>NOTA DE ENTREGA</Text>
              <Text style={[s.label, { textAlign: "right", marginTop: 4 }]}>N.º de nota</Text>
              <View style={[s.fillLine, { alignItems: "flex-end" }]}><Text style={{ fontSize: 12, fontWeight: 700 }}>{note.number}</Text></View>
              <View style={{ flexDirection: "row", alignItems: "flex-end", marginTop: 6 }}>
                <Text style={[s.small, { fontWeight: 600, color: INK, marginRight: 6 }]}>Fecha de entrega:</Text>
                <View style={[s.fillLine, { flex: 1, alignItems: "flex-end" }]}><Text style={{ fontSize: 9.5 }}>{fmtDay(note.delivery_date)}</Text></View>
              </View>
            </View>
          </View>
          <View style={s.rule} />

          <View style={s.box}>
            <View style={{ flex: 1.3, paddingRight: 12, borderRightWidth: 0.7, borderRightColor: LINE }}>
              <Text style={[s.label, { color: INK }]}>Cotización N.º</Text>
              <View style={s.fillLine}><Text style={{ fontSize: 10, fontWeight: 600 }}>{note.quote_number || " "}</Text></View>
              {note.work_order_number ? <Text style={[s.small, { marginTop: 3 }]}>Orden de taller: {note.work_order_number}</Text> : null}
            </View>
            <View style={{ flex: 1, paddingLeft: 12 }}>
              <Text style={s.label}>Orden de compra (si aplica)</Text>
              <View style={s.fillLine}><Text style={{ fontSize: 10, fontWeight: 600 }}>{note.customer_po || " "}</Text></View>
            </View>
          </View>

          <Text style={s.section}>Datos del cliente</Text>
          <View style={{ flexDirection: "row" }}>
            <Field label="Cliente / Institución" value={note.client_name} style={{ flex: 1.9, marginRight: 18 }} />
            <Field label="RUC / Cédula (si corresponde)" value={note.client_ruc} style={{ flex: 1 }} />
          </View>
          <Field label="Lugar de entrega / Área" value={note.place} style={{ marginTop: 8 }} />

          <Text style={s.section}>Detalle de entrega</Text>
          <View style={s.th} fixed>
            <View style={[s.cell, { width: W.ref, borderRightWidth: 0.7, borderRightColor: LINE }]}><Text style={{ fontWeight: 600, fontSize: 8 }}>Código / Ref.</Text></View>
            <View style={[s.cell, { width: W.desc, borderRightWidth: 0.7, borderRightColor: LINE }]}><Text style={{ fontWeight: 600, fontSize: 8 }}>Descripción del producto</Text></View>
            <View style={[s.cell, { width: W.qty, alignItems: "center" }]}><Text style={{ fontWeight: 600, fontSize: 8 }}>Cant.</Text></View>
          </View>
          {rows.map((l, i) => (
            <View key={i} style={s.tr} wrap={false}>
              <View style={[s.cell, { width: W.ref, borderRightWidth: 0.7, borderRightColor: LINE }]}><Text style={{ fontSize: 8.5 }}>{l?.ref || ""}</Text></View>
              <View style={[s.cell, { width: W.desc, borderRightWidth: 0.7, borderRightColor: LINE }]}><Text style={{ fontSize: 8.5 }}>{l?.description || ""}</Text>{l && l.ordered && l.ordered !== l.quantity ? <Text style={[s.small, { fontSize: 7 }]}>Pedido: {qty(l.ordered)}</Text> : null}</View>
              <View style={[s.cell, { width: W.qty, alignItems: "center" }]}><Text style={{ fontSize: 9, fontWeight: 600 }}>{l ? qty(Number(l.quantity) || 0) : ""}</Text></View>
            </View>
          ))}
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: 7 }}>
            <Text style={{ fontWeight: 600 }}>Total de unidades entregadas</Text>
            <View style={[s.fillLine, { width: 90, alignItems: "center" }]}><Text style={{ fontSize: 10, fontWeight: 700 }}>{qty(units)}</Text></View>
          </View>

          <View wrap={false}>
            <Text style={s.section}>Estado de entrega</Text>
            <View style={{ flexDirection: "row" }}><Check on={note.scope === "complete"} label="Entrega completa" /><Check on={note.scope === "partial"} label="Entrega parcial" /></View>
            <View style={{ flexDirection: "row" }}><Check on={!hasObs} label="Sin observaciones" /><Check on={hasObs} label="Con observaciones" /></View>
          </View>

          <View wrap={false}>
            <Text style={s.section}>Observaciones</Text>
            <View style={s.obs}><Text style={{ fontSize: 9, lineHeight: 1.4 }}>{note.observations || " "}</Text></View>
          </View>

          <View wrap={false}>
            <Text style={s.section}>Constancia de recepción</Text>
            <Text style={{ fontSize: 8.5, color: INK, lineHeight: 1.4, width: "82%" }}>Se deja constancia de la recepción de los productos y cantidades descritos en este documento, según las observaciones registradas.</Text>
            <View style={{ flexDirection: "row", marginTop: 10 }}>
              <View style={{ flex: 1, marginRight: 24 }}>
                <Text style={s.label}>Entregado por</Text>
                <View style={{ flexDirection: "row", alignItems: "flex-end", marginTop: 4 }}><Text style={[s.small, { marginRight: 6, color: INK }]}>Nombre:</Text><View style={[s.fillLine, { flex: 1 }]}><Text style={{ fontSize: 9 }}>{note.delivered_by || " "}</Text></View></View>
                <View style={{ flexDirection: "row", alignItems: "flex-end", marginTop: 12 }}><Text style={[s.small, { marginRight: 6, color: INK }]}>Firma:</Text><View style={[s.fillLine, { flex: 1 }]} /></View>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.label}>Recibido por</Text>
                <View style={{ flexDirection: "row", alignItems: "flex-end", marginTop: 4 }}><Text style={[s.small, { marginRight: 6, color: INK }]}>Nombre:</Text><View style={[s.fillLine, { flex: 1 }]}><Text style={{ fontSize: 9 }}>{note.received_by || " "}</Text></View></View>
                <View style={{ flexDirection: "row", alignItems: "flex-end", marginTop: 12 }}><Text style={[s.small, { marginRight: 6, color: INK }]}>Firma / sello:</Text><View style={[s.fillLine, { flex: 1 }]} /></View>
              </View>
            </View>
            <View style={{ flexDirection: "row", alignItems: "flex-end", marginTop: 12, width: "52%" }}><Text style={[s.small, { marginRight: 6, color: INK }]}>Fecha y hora de recepción:</Text><View style={[s.fillLine, { flex: 1 }]}><Text style={{ fontSize: 9 }}>{fmtDateTime(note.received_at) || " "}</Text></View></View>
          </View>

          <View style={s.footer} fixed>
            <Text>{profile.form_code || "FM-NE-01"}  |  Rev. {profile.form_rev || "01"}</Text>
            <Text>Documento de entrega y recepción</Text>
            <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
          </View>
        </Page>
      </Document>
    )
  }
}

export const renderDeliveryPdf = async (note: Loose, identity: Loose, profile: Loose): Promise<Buffer> => {
  const lib = await loadLib()
  const DeliveryDocument = build(lib)
  return lib.renderToBuffer(<DeliveryDocument note={note} identity={await withPdfLogo(identity)} profile={profile} />)
}
