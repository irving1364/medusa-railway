import { existsSync } from "node:fs"
import path from "node:path"

/**
 * Fonts and logos for the PDFs (quotes, purchase orders, workshop, datasheets) without depending on the network
 * on every render: the Montserrat files ship with the app (pdf-fonts/, copied to /app/pdf-fonts in the Docker
 * image) and logos are downloaded once, reduced and kept in memory.
 */

const CDN = "https://cdn.jsdelivr.net/fontsource/fonts/montserrat@latest"

const fontDir = (() => {
  const candidates = [process.env.PDF_FONTS_DIR, "/app/pdf-fonts", path.resolve(process.cwd(), "pdf-fonts"), path.resolve(process.cwd(), "../../pdf-fonts")]
  return candidates.find((d) => d && existsSync(path.join(d, "montserrat-latin-400-normal.ttf"))) || null
})()

/** Local file for a Montserrat face ("latin-600-normal"), or the CDN as a last resort. */
export const montserrat = (face: "latin-400-normal" | "latin-400-italic" | "latin-600-normal" | "latin-700-normal") =>
  fontDir ? path.join(fontDir, `montserrat-${face}.ttf`) : `${CDN}/${face}.ttf`

const LOGO_TIMEOUT_MS = 8000
const LOGO_FAIL_RETRY_MS = 60_000
const logos = new Map<string, { at: number; value: Promise<string | null> }>()

/**
 * Logo as a small PNG data URI (max 900 × 330 px; it prints at ~120 × 44 pt). Uploaded logos can be huge
 * (e.g. 4500 × 4500 JPG) and were embedded at full size on every PDF. A logo that cannot be read within
 * 8 s is left out instead of holding the PDF; the failure is retried after a minute.
 */
export function pdfLogo(url: string | null | undefined): Promise<string | null> {
  if (!url) return Promise.resolve(null)
  if (url.startsWith("data:")) return Promise.resolve(url)
  const hit = logos.get(url)
  if (hit) return hit.value
  const value = (async () => {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(LOGO_TIMEOUT_MS) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const input = Buffer.from(await res.arrayBuffer())
      const sharp = (await import("sharp")).default
      const png = await sharp(input).rotate().resize({ width: 900, height: 330, fit: "inside", withoutEnlargement: true }).png({ compressionLevel: 9 }).toBuffer()
      return `data:image/png;base64,${png.toString("base64")}`
    } catch (e) {
      console.warn(`[pdf] logo not available (${url}): ${(e as Error).message}`)
      setTimeout(() => logos.delete(url), LOGO_FAIL_RETRY_MS).unref?.()
      return null
    }
  })()
  logos.set(url, { at: Date.now(), value })
  return value
}

/** Copy of an identity/profile object whose `logo_url` is ready to embed. */
export async function withPdfLogo<T extends { logo_url?: string | null }>(identity: T): Promise<T> {
  if (!identity?.logo_url) return identity
  return { ...identity, logo_url: await pdfLogo(identity.logo_url) }
}
