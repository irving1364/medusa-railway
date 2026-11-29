import { Select, Text } from "@medusajs/ui"
import { FINISH_GROUPS, finishLabel, offered, swatchStyle, type Finish, type FinishGroup, type ProductFinishes } from "../lib/web-products"

const NONE = "__none"
const PREFIX = "Acabado: "
const WORD: Record<FinishGroup, string> = { structure: "Estructura", upholstery: "Tapiz" }

/** "Acabado: Estructura Antracita (RAL 7016) · Tapiz Azul Navy" — the line written into the quote line's description. */
export const finishLine = (picked: Partial<Record<FinishGroup, Finish>>) =>
  FINISH_GROUPS.filter((g) => picked[g.value]).map((g) => `${WORD[g.value]} ${finishLabel(picked[g.value]!)}`).join(" · ")

/** Reads back which colours the description's "Acabado:" line names. */
export const parseFinishLine = (description: string | null, options: Record<FinishGroup, Finish[]>) => {
  const line = (description || "").split("\n").find((l) => l.startsWith(PREFIX))
  const picked: Partial<Record<FinishGroup, Finish>> = {}
  if (!line) return picked
  for (const part of line.slice(PREFIX.length).split(" · ")) {
    for (const g of FINISH_GROUPS) {
      if (!part.startsWith(`${WORD[g.value]} `)) continue
      const label = part.slice(WORD[g.value].length + 1).trim()
      const match = options[g.value].find((f) => finishLabel(f) === label) || options[g.value].find((f) => f.name === label)
      if (match) picked[g.value] = match
    }
  }
  return picked
}

/** Replaces (or adds at the end) the "Acabado:" line of a description. */
export const withFinishLine = (description: string | null, line: string) => {
  const rows = (description || "").split("\n")
  const i = rows.findIndex((l) => l.startsWith(PREFIX))
  if (!line) { if (i >= 0) rows.splice(i, 1); return rows.join("\n").replace(/\n{3,}/g, "\n\n").trim() || null }
  if (i >= 0) rows[i] = PREFIX + line
  else return [(description || "").trim(), PREFIX + line].filter(Boolean).join("\n\n")
  return rows.join("\n")
}

interface Props {
  config: ProductFinishes
  palette: Finish[]
  description: string | null
  onDescription: (next: string | null) => void
  disabled?: boolean
}

/** Colour pickers under a quote line whose catalogue product offers colours. The choice lives in the description, so it reaches the PDF and the workshop order. */
export default function QuoteLineFinishes({ config, palette, description, onDescription, disabled }: Props) {
  const options = { structure: offered(config.structure, palette, "structure"), upholstery: offered(config.upholstery, palette, "upholstery") }
  const groups = FINISH_GROUPS.filter((g) => options[g.value].length)
  if (!groups.length) return null
  const picked = parseFinishLine(description, options)
  const pick = (group: FinishGroup, id: string) => {
    const next = { ...picked }
    if (id === NONE) delete next[group]
    else next[group] = options[group].find((f) => f.id === id)
    onDescription(withFinishLine(description, finishLine(next)))
  }
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <Text size="xsmall" className="text-ui-fg-subtle">Acabado</Text>
      {groups.map((g) => {
        const current = picked[g.value]
        return (
          <div key={g.value} className="w-72 max-w-full">
            <Select size="small" value={current?.id || NONE} onValueChange={(v) => pick(g.value, v)} disabled={disabled}>
              <Select.Trigger aria-label={g.label}>
                <span className="flex min-w-0 items-center gap-1.5">
                  {current && <span className="h-3 w-3 shrink-0 rounded-full border border-ui-border-base" style={swatchStyle(current)} />}
                  <span className="truncate">{current ? `${g.short}: ${finishLabel(current)}` : `${g.short}: por definir`}</span>
                </span>
              </Select.Trigger>
              <Select.Content>
                <Select.Item value={NONE}>{g.short}: por definir</Select.Item>
                {options[g.value].map((f) => <Select.Item key={f.id} value={f.id}>{finishLabel(f)}{f.extra_cost ? " · costo adicional" : ""}</Select.Item>)}
              </Select.Content>
            </Select>
          </div>
        )
      })}
    </div>
  )
}
