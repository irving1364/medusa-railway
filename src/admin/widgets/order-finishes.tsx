import { defineWidgetConfig } from "@medusajs/admin-sdk"
import type { AdminOrder, DetailWidgetProps } from "@medusajs/framework/types"
import { Container, Heading, Text } from "@medusajs/ui"

type Picked = { name: string; code?: string | null; hex: string; metallic?: boolean }
const GROUPS = [["structure", "Estructura"], ["upholstery", "Tapiz"]] as const

const swatch = (f: Picked) => (f.metallic ? { background: `linear-gradient(135deg, #eef0f1 0%, ${f.hex} 38%, #9aa0a4 52%, ${f.hex} 66%, #f4f5f6 100%)` } : { background: f.hex })

/** Colours the customer chose on the web for each line of a quote request (line item metadata.finishes). */
const OrderFinishesWidget = ({ data: order }: DetailWidgetProps<AdminOrder>) => {
  const rows = (order.items || [])
    .map((item) => ({ item, finishes: ((item.metadata || {}) as Record<string, unknown>).finishes as Partial<Record<"structure" | "upholstery", Picked>> | undefined }))
    .filter((r) => r.finishes && (r.finishes.structure || r.finishes.upholstery))
  if (!rows.length) return null
  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4">
        <Heading level="h2">Colores elegidos en la web</Heading>
        <Text size="small" className="text-ui-fg-subtle">Al preparar la cotización, elija los mismos colores en la línea del producto («Acabado»).</Text>
      </div>
      {rows.map(({ item, finishes }) => (
        <div key={item.id} className="flex flex-col gap-2 px-6 py-3">
          <Text size="small" weight="plus">{item.product_title || item.title}{item.variant_title && !/^(est[aá]ndar|default)/i.test(item.variant_title) ? ` · ${item.variant_title}` : ""} <span className="font-normal text-ui-fg-subtle">× {item.quantity}</span></Text>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {GROUPS.filter(([g]) => finishes?.[g]).map(([g, label]) => {
              const f = finishes![g]!
              return (
                <span key={g} className="flex items-center gap-2">
                  <span className="h-5 w-5 rounded border border-ui-border-base" style={swatch(f)} />
                  <Text size="small"><span className="text-ui-fg-subtle">{label}:</span> {f.name}{f.code ? ` (${f.code})` : ""}</Text>
                </span>
              )
            })}
          </div>
        </div>
      ))}
    </Container>
  )
}

export const config = defineWidgetConfig({ zone: "order.details.after" })

export default OrderFinishesWidget
