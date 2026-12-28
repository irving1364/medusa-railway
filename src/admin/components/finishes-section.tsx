import { Badge, Button, Label, Select, Switch, Text } from "@medusajs/ui"
import { useEffect, useMemo, useState } from "react"
import { FINISH_GROUPS, finishLabel, forCompanies, listFinishes, offered, swatchStyle, type Finish, type FinishGroup, type ProductFinishes, type ImageItem } from "../lib/web-products"
import FinishesDialog from "./finishes-dialog"

interface Props {
  value: ProductFinishes
  onChange: (next: ProductFinishes) => void
  images: ImageItem[]
  /** Company codes whose web shows the product: only their colours are offered. Empty = every colour. */
  companies?: string[]
}

const NONE = "__none"

/** "Colores y acabados" block of the product form: which colours the web offers and which photo shows each one. */
export default function FinishesSection({ value, onChange, images, companies = [] }: Props) {
  const [allFinishes, setPalette] = useState<Finish[]>([])
  const palette = useMemo(() => allFinishes.filter((f) => forCompanies(f.companies, companies)), [allFinishes, companies.join(",")])
  const [loaded, setLoaded] = useState(false)
  const [manage, setManage] = useState(false)

  useEffect(() => { listFinishes().then(({ finishes }) => setPalette(finishes)).catch(() => {}).finally(() => setLoaded(true)) }, [])

  const setGroup = (group: FinishGroup, choice: ProductFinishes[FinishGroup]) => onChange({ ...value, [group]: choice })
  /** Toggling one colour turns "all" into an explicit list; selecting every colour again goes back to "all". */
  const toggleColour = (group: FinishGroup, id: string) => {
    const active = palette.filter((f) => f.group === group && f.active).map((f) => f.id)
    const current = value[group] === "all" ? active : (value[group] as string[] | null) || []
    const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id]
    setGroup(group, next.length === active.length && active.every((x) => next.includes(x)) ? "all" : next)
  }
  const tag = (url: string, group: FinishGroup, id: string) => {
    const current = { ...(value.images[url] || {}) }
    if (id === NONE) delete current[group]
    else current[group] = id
    onChange({ ...value, images: { ...value.images, [url]: current } })
  }

  const enabledGroups = FINISH_GROUPS.filter((g) => value[g.value])

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-3">
        <Text size="small" className="text-ui-fg-subtle">Para productos pintados o tapizados. En la web aparecen como muestras de color y el color elegido viaja con la solicitud de cotización.</Text>
        <Button size="small" variant="transparent" type="button" onClick={() => setManage(true)}>Gestionar colores</Button>
      </div>

      {FINISH_GROUPS.map((g) => {
        const choice = value[g.value]
        const list = palette.filter((f) => f.group === g.value && f.active)
        const shown = offered(choice, palette, g.value)
        return (
          <div key={g.value} className="flex flex-col gap-3 border-t border-ui-border-base pt-5 first-of-type:border-t-0 first-of-type:pt-0">
            <label className="flex items-center gap-2">
              <Switch size="small" checked={!!choice} onCheckedChange={(v) => setGroup(g.value, v ? "all" : null)} />
              <Text size="small" weight="plus">{g.label}</Text>
              {choice && <Badge size="2xsmall" color="grey">{choice === "all" ? "Todos" : `${shown.length} de ${list.length}`}</Badge>}
            </label>
            {choice && (
              <>
                <div className="flex flex-wrap gap-2">
                  {list.map((f) => {
                    const on = choice === "all" || choice.includes(f.id)
                    return (
                      <button key={f.id} type="button" onClick={() => toggleColour(g.value, f.id)} aria-pressed={on} title={on ? "Quitar de este producto" : "Ofrecer en este producto"}
                        className={`flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-xs transition-colors ${on ? "border-ui-border-interactive bg-ui-bg-base text-ui-fg-base" : "border-ui-border-base text-ui-fg-muted opacity-60 hover:opacity-100"}`}>
                        <span className="h-5 w-5 rounded-full border border-ui-border-base" style={swatchStyle(f)} />
                        {finishLabel(f)}
                      </button>
                    )
                  })}
                  {loaded && !list.length && <Text size="xsmall" className="text-ui-fg-subtle">No hay colores activos en este grupo. Agréguelos en «Gestionar colores».</Text>}
                </div>
                <Text size="xsmall" className="text-ui-fg-subtle">
                  {choice === "all" ? "Se ofrecen todos los colores del grupo, también los que se agreguen después. Toque un color para quitarlo de este producto." : shown.length ? "Solo se ofrecen los colores marcados. Los colores nuevos de la paleta no se agregan a este producto." : "Marque al menos un color o desactive el grupo."}
                </Text>
              </>
            )}
          </div>
        )
      })}

      {enabledGroups.length > 0 && (
        <div className="flex flex-col gap-3 border-t border-ui-border-base pt-5">
          <Label size="small" weight="plus">Foto de cada color (opcional)</Label>
          <Text size="xsmall" className="text-ui-fg-subtle">Si tiene fotos del producto en un color, indíquelo: al elegir ese color en la web se muestra esa foto. Las fotos se suben en el bloque «Fotografías y documentación».</Text>
          {images.length === 0 ? (
            <Text size="xsmall" className="text-ui-fg-muted">El producto todavía no tiene fotos.</Text>
          ) : (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
              {images.map((img, i) => (
                <div key={img.url} className="flex flex-col gap-2 rounded-lg border border-ui-border-base p-2">
                  <div className="relative aspect-[4/3] overflow-hidden rounded bg-white">
                    <img src={img.url} alt={img.alt} className="h-full w-full object-contain" />
                    {i === 0 && <span className="absolute left-1 top-1"><Badge size="2xsmall" color="blue">Principal</Badge></span>}
                  </div>
                  {enabledGroups.map((g) => {
                    const options = offered(value[g.value], palette, g.value)
                    const current = value.images[img.url]?.[g.value]
                    const selected = options.find((f) => f.id === current)
                    return (
                      <Select key={g.value} size="small" value={selected ? selected.id : NONE} onValueChange={(v) => tag(img.url, g.value, v)}>
                        <Select.Trigger aria-label={`${g.short} de la foto ${i + 1}`}>
                          <span className="flex min-w-0 items-center gap-1.5">
                            {selected && <span className="h-3 w-3 shrink-0 rounded-full border border-ui-border-base" style={swatchStyle(selected)} />}
                            <span className="truncate">{selected ? `${g.short}: ${selected.name}` : `${g.short}: sin indicar`}</span>
                          </span>
                        </Select.Trigger>
                        <Select.Content>
                          <Select.Item value={NONE}>{g.short}: sin indicar</Select.Item>
                          {options.map((f) => <Select.Item key={f.id} value={f.id}>{finishLabel(f)}</Select.Item>)}
                        </Select.Content>
                      </Select>
                    )
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <FinishesDialog open={manage} onOpenChange={setManage} finishes={allFinishes} onChanged={setPalette} />
    </div>
  )
}
