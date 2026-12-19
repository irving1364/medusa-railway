import { z } from "zod"
import { FIELD_TYPES, MANUAL_STATUSES, NOTE_STATES, NOTE_TYPES } from "../../../modules/engineering/service"

const optText = (max: number) => z.string().max(max).nullable().optional()
/** Long free text (descriptions, notes, considerations): no practical limit. */
const LONG = 1_000_000

export const FieldSchema = z.object({
  id: z.string().max(60),
  name: z.string().trim().min(1, "El campo necesita un nombre").max(120),
  type: z.enum(FIELD_TYPES),
  unit: z.string().trim().max(30).nullable().optional(),
  value: z.string().max(LONG).default(""),
  required: z.boolean().default(false),
  print: z.boolean().default(true),
})
const Fields = z.array(FieldSchema).max(100)

export const FileSchema = z.object({
  id: z.string().min(1).max(300),
  url: z.string().url().max(1000),
  name: z.string().max(300),
  mime: z.string().max(120).nullable().optional(),
  size: z.number().nullable().optional(),
  width: z.number().nullable().optional(),
  height: z.number().nullable().optional(),
})
const Files = z.array(FileSchema).max(60)

const Dims = z.object({ length: optText(30), width: optText(30), height: optText(30), load: optText(30), weight: optText(30) })
export const DesignSchema = z.object({
  tolerance: optText(500),
  finish: optText(500),
  notes: optText(LONG),
  dims: z.record(z.string().max(80), Dims).optional(),
})

const SectionSchema = z.object({ id: z.string().max(60), name: z.string().trim().min(1).max(80), fields: Fields })

export const CreateDossierSchema = z.object({ product_id: z.string().min(1, "Elija el producto").max(80) })

export const UpdateDossierSchema = z.object({
  code: optText(80),
  status: z.enum(MANUAL_STATUSES).optional(),
  owner: optText(120),
  intended_use: optText(500),
  purpose: optText(LONG),
  need: optText(LONG),
  environment: optText(500),
  requirements: optText(LONG),
  restrictions: optText(LONG),
  design: DesignSchema.optional(),
  design_files: Files.optional(),
  custom: Fields.optional(),
  sections: z.array(SectionSchema).max(20).optional(),
  files: Files.optional(),
})

export const CreateModuleSchema = z.object({
  name: z.string().trim().max(120).optional(),
  template_id: z.string().max(80).nullable().optional(),
})
export const UpdateModuleSchema = z.object({
  name: z.string().trim().min(1, "Indique el nombre del módulo").max(120).optional(),
  fields: Fields.optional(),
  notes: optText(LONG),
  files: Files.optional(),
  sort_order: z.number().int().min(0).max(10000).optional(),
})

export const PieceSchema = z.object({
  name: z.string().trim().min(1, "Indique el nombre de la pieza").max(160),
  code: optText(80),
  location: optText(200),
  material: optText(200),
  quantity: z.coerce.number().int("La cantidad debe ser entera").min(0).max(100000).default(1),
  variant_ids: z.array(z.string().max(80)).max(100).nullable().optional(),
  cut: optText(300),
  finished: optText(300),
  bends: optText(500),
  holes: optText(500),
  join_method: optText(300),
  tolerance: optText(300),
  notes: optText(LONG),
  fields: Fields.optional(),
  files: Files.optional(),
  sort_order: z.number().int().min(0).max(10000).optional(),
})
export const UpdatePieceSchema = PieceSchema.partial()

export const NoteSchema = z.object({
  type: z.enum(NOTE_TYPES),
  state: z.enum(NOTE_STATES).default("Pendiente"),
  title: z.string().trim().min(1, "Indique un título").max(200),
  body: optText(LONG),
  files: Files.optional(),
})
export const UpdateNoteSchema = NoteSchema.partial()

export const TemplateSchema = z.object({
  name: z.string().trim().min(1, "Indique el nombre").max(80),
  fields: z.array(z.string().trim().min(1).max(120)).max(40),
  sort_order: z.number().int().min(0).max(10000).optional(),
})
export const UpdateTemplateSchema = TemplateSchema.partial()

/* ─── Phase 2: BOM, processes, tests ─── */

export const BomLineSchema = z.object({
  item_id: z.string().max(100).nullable().optional(),
  name: z.string().trim().max(300).optional(),
  unit: z.string().trim().max(40).optional(),
  quantity: z.coerce.number().positive("La cantidad debe ser mayor que cero").max(1000000),
  waste_pct: z.coerce.number().min(0).max(300).nullable().optional(),
  variant_ids: z.array(z.string().max(80)).max(100).nullable().optional(),
  use: optText(500),
  sort_order: z.number().int().min(0).max(10000).optional(),
})
export const CreateBomLineSchema = BomLineSchema.refine((v) => !!v.item_id || !!v.name, { message: "Elija un material de Compras o escriba su nombre" })
export const UpdateBomLineSchema = BomLineSchema.partial()

export const ProcessSchema = z.object({
  name: z.string().trim().min(1, "Indique la operación").max(200),
  body: optText(LONG),
  hours: z.coerce.number().min(0).max(10000).nullable().optional(),
  tools: optText(2000),
  files: Files.optional(),
})
export const UpdateProcessSchema = ProcessSchema.partial()
export const OrderSchema = z.object({ ids: z.array(z.string().max(80)).min(1).max(500) })

export const TEST_STATES = ["pending", "pass", "fail", "na"] as const
export const TestSchema = z.object({
  name: z.string().trim().min(1, "Indique el requisito o la prueba").max(300),
  method: optText(LONG),
  criterion: optText(LONG),
  result: optText(LONG),
  state: z.enum(TEST_STATES).default("pending"),
  owner: optText(120),
  tested_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida").nullable().optional(),
  files: Files.optional(),
})
export const UpdateTestSchema = TestSchema.partial()

/** Load the BOM of a dossier into a workshop order. */
export const FromDossierSchema = z.object({
  dossier_id: z.string().min(1).max(80),
  variant_id: z.string().max(80).nullable().optional(),
  quantity: z.coerce.number().positive("Indique cuántas unidades").max(100000),
  line_ids: z.array(z.string().max(80)).min(1, "Marque al menos un material").max(500),
})

/* ─── Phase 3 ─── */
export const FlowSchema = z.object({ action: z.enum(["submit", "approve", "return", "revise", "obsolete"]), note: z.string().max(2000).nullable().optional() })
export const ApproversSchema = z.object({ user_ids: z.array(z.string().min(1).max(80)).max(50) })
