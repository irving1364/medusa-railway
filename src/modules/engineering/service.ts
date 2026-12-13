import { MedusaService } from "@medusajs/framework/utils"
import EngDossier from "./models/dossier"
import EngModule from "./models/eng-module"
import EngNote from "./models/note"
import EngPiece from "./models/piece"
import EngTemplate from "./models/template"
import EngBomLine from "./models/bom-line"
import EngProcess from "./models/process"
import EngTest from "./models/test"
import EngRevision from "./models/revision"
import EngEvent from "./models/event"
import EngApprover from "./models/approver"

type Loose = Record<string, any>

export const FIELD_TYPES = ["text", "long", "number", "measure", "yesno"] as const
export type FieldType = (typeof FIELD_TYPES)[number]

/** A user-defined field (dossier, section, module or piece). `print` = shown in the PDF. */
export interface EngField { id: string; name: string; type: FieldType; unit: string | null; value: string; required: boolean; print: boolean }
/** A stored file (photo optimised to WebP, or a PDF/drawing as sent). */
export interface EngFile { id: string; url: string; name: string; mime: string | null; size: number | null; width: number | null; height: number | null }

export const STATUSES = ["idea", "development", "prototype", "review", "approved", "obsolete"] as const
/** Statuses that can be chosen by hand while the dossier is being worked on; the rest come from the revision flow. */
export const MANUAL_STATUSES = ["idea", "development", "prototype"] as const
/** Statuses in which the technical content is frozen (notes can still be added). */
export const LOCKED_STATUSES = ["review", "approved", "obsolete"] as const
/** Next revision code: "00" → "01" … "99" → "100". */
export const nextRev = (rev: string | null | undefined) => String((parseInt(String(rev || "0"), 10) || 0) + 1).padStart(2, "0")

export const NOTE_TYPES = ["Idea", "Observación", "Problema", "Alternativa", "Decisión técnica", "Experimento", "Corrección", "Mejora futura", "Lección aprendida"] as const
/** Types shown in "Desarrollo" (Bitácora shows every type). */
export const DEVELOPMENT_TYPES = ["Idea", "Alternativa", "Decisión técnica", "Experimento"]
export const NOTE_STATES = ["Pendiente", "En prueba", "Resuelto"] as const

/** Module templates offered the first time (the client's prototype list); editable afterwards. */
export const DEFAULT_TEMPLATES: [string, string[]][] = [
  ["Estructura", ["Material", "Sección de tubo", "Espesor", "Refuerzos", "Sistema de apoyo"]],
  ["Gabinete", ["Dimensiones útiles", "Calibre", "Distribución", "Altura de zócalo"]],
  ["Gavetas", ["Ancho de frente", "Altura de frente", "Profundidad útil", "Riel", "Holgura"]],
  ["Puertas", ["Ancho", "Altura", "Bisagras", "Cierre", "Sentido de apertura"]],
  ["Tapicería", ["Espesor de espuma", "Densidad", "Vinil", "Fijación"]],
  ["Reclinable", ["Ángulo mínimo", "Ángulo máximo", "Bloqueo", "Eje"]],
  ["Pierneras", ["Diámetro de barra", "Longitud", "Regulación", "Bloqueo"]],
  ["Electricidad", ["Voltaje", "Corriente nominal", "Cable", "Puesta a tierra"]],
  ["Compartimientos", ["Cantidad", "Ancho útil", "Altura útil", "Profundidad útil"]],
  ["Bandejas", ["Ancho", "Profundidad", "Altura", "Espesor"]],
  ["Ruedas", ["Cantidad", "Diámetro", "Capacidad individual", "Freno"]],
  ["Tina", ["Dimensiones", "Profundidad", "Material", "Drenaje"]],
  ["Rejillas", ["Dimensiones", "Sección", "Soporte", "Carga prevista"]],
  ["Acabados", ["Tipo", "Preparación", "Secuencia", "Criterio de aceptación"]],
]

export const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
export const textField = (name: string): EngField => ({ id: newId("fld"), name, type: "text", unit: null, value: "", required: false, print: true })

class EngineeringModuleService extends MedusaService({ EngDossier, EngModule, EngPiece, EngNote, EngTemplate, EngBomLine, EngProcess, EngTest, EngRevision, EngEvent, EngApprover }) {
  /** Templates, creating the default list the first time (never again once any exists, even if all were deleted). */
  async templates(): Promise<Loose[]> {
    const all = await this.listEngTemplates({}, { order: { sort_order: "ASC", name: "ASC" }, withDeleted: true } as Loose)
    if (!all.length) {
      await this.createEngTemplates(DEFAULT_TEMPLATES.map(([name, fields], i) => ({ name, fields, sort_order: i })) as Loose[])
      return this.listEngTemplates({}, { order: { sort_order: "ASC", name: "ASC" } } as Loose)
    }
    return all.filter((t) => !t.deleted_at)
  }

  /** Marks the dossier as changed now by `actor` (any change of its modules, pieces or notes). */
  async touch(dossierId: string, actor: string | null) {
    await this.updateEngDossiers({ id: dossierId, actor_email: actor, updated_at: new Date() } as Loose)
  }
}

export default EngineeringModuleService
