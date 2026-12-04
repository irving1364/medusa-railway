import { MedusaService } from "@medusajs/framework/utils"
import DeliveryNote from "./models/delivery-note"
import DeliveryProfile from "./models/delivery-profile"

type Loose = Record<string, any>
export type DeliveryCompany = "fabmetal" | "karven"

export interface DeliveryLine {
  id: string
  /** Quote line it delivers (null for free lines) */
  source_line_id: string | null
  ref: string | null
  description: string
  quantity: number
  /** Quantity ordered on the source line, printed for reference */
  ordered: number | null
}

export const DEFAULT_PROFILES: Record<DeliveryCompany, Loose> = {
  fabmetal: { company: "fabmetal", number_prefix: "NE-", next_number: 1, form_code: "FM-NE-01", form_rev: "01" },
  karven: { company: "karven", number_prefix: "NEK-", next_number: 1, form_code: "KM-NE-01", form_rev: "01" },
}

export const roundQty = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000

class DeliveryModuleService extends MedusaService({ DeliveryNote, DeliveryProfile }) {
  async profileFor(company: DeliveryCompany): Promise<Loose> {
    const [existing] = await this.listDeliveryProfiles({ company }, { take: 1 })
    if (existing) return existing
    return this.createDeliveryProfiles(DEFAULT_PROFILES[company] as Loose)
  }

  /** Reserves the next number ("NE-00001") and advances the counter; numbers of deleted notes are not reused. */
  async nextNumber(company: DeliveryCompany): Promise<string> {
    const profile = await this.profileFor(company)
    const prefix = String(profile.number_prefix || "")
    let seq = Number(profile.next_number) || 1
    const existing = await this.listDeliveryNotes({}, { select: ["number"], withDeleted: true } as Loose)
    const taken = new Set(existing.map((o) => o.number))
    let number = `${prefix}${String(seq).padStart(5, "0")}`
    while (taken.has(number)) { seq += 1; number = `${prefix}${String(seq).padStart(5, "0")}` }
    await this.updateDeliveryProfiles({ id: profile.id, next_number: seq + 1 } as Loose)
    return number
  }

  /**
   * Quantities already delivered per quote line (and in total for a workshop order), from the notes that are
   * not cancelled. `except` leaves one note out (the one being edited).
   */
  async delivered(filter: { quote_id?: string; work_order_id?: string }, except?: string): Promise<{ byLine: Map<string, number>; total: number; notes: Loose[] }> {
    const notes = (await this.listDeliveryNotes(filter as Loose, { order: { created_at: "ASC" } } as Loose)).filter((n) => n.status !== "cancelled" && n.id !== except)
    const byLine = new Map<string, number>()
    let total = 0
    for (const n of notes) {
      for (const l of (n.lines || []) as unknown as DeliveryLine[]) {
        const q = Number(l.quantity) || 0
        total += q
        if (l.source_line_id) byLine.set(l.source_line_id, roundQty((byLine.get(l.source_line_id) || 0) + q))
      }
    }
    return { byLine, total: roundQty(total), notes }
  }
}

export default DeliveryModuleService
