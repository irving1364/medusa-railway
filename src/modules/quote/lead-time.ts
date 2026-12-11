/** Clause the client wants after every lead time shown to the public (PDF, email, quote link, web). */
export const LEAD_TIME_NOTE = "sujeto a confirmación de la programación de producción"

/** "Hasta 20 días hábiles" → "Hasta 20 días hábiles, sujeto a confirmación de la programación de producción". */
export const leadTimePublic = (value: unknown): string | null => {
  const text = typeof value === "string" ? value.trim() : ""
  if (!text) return null
  if (/sujeto a confirmaci[oó]n/i.test(text)) return text
  return `${text.replace(/[\s.,;]+$/, "")}, ${LEAD_TIME_NOTE}`
}
