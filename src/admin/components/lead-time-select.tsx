import { Select } from "@medusajs/ui"

/** Title used everywhere the lead time shows: web product, quote form, PDF, email and quote portal. */
export const LEAD_TIME_TITLE = "Plazo estimado de fabricación"

/** Up to 45 working days in steps of 5, then 60, 75 and 90. */
export const LEAD_DAYS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 60, 75, 90]
export const leadTimeText = (days: number) => `Hasta ${days} días hábiles`
const OPTIONS = LEAD_DAYS.map(leadTimeText)
const NONE = "__none"

/**
 * One list of lead times for products and quotes, so the text is always the same and only the days change.
 * A value saved before this list existed stays visible as "texto anterior" until another option is chosen.
 */
export default function LeadTimeSelect({ value, onChange, disabled, size = "base" }: { value: string; onChange: (v: string) => void; disabled?: boolean; size?: "small" | "base" }) {
  const current = value.trim()
  const legacy = current && !OPTIONS.includes(current) ? current : null
  return (
    <Select size={size} value={current || NONE} onValueChange={(v) => onChange(v === NONE ? "" : v)} disabled={disabled}>
      <Select.Trigger><Select.Value placeholder="Sin plazo" /></Select.Trigger>
      <Select.Content>
        <Select.Item value={NONE}>Sin plazo (no se muestra)</Select.Item>
        {legacy && <Select.Item value={legacy}>{legacy} (texto anterior)</Select.Item>}
        {OPTIONS.map((o) => <Select.Item key={o} value={o}>{o}</Select.Item>)}
      </Select.Content>
    </Select>
  )
}
