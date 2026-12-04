import { z } from "zod"

const optText = (max: number) => z.string().max(max).nullable().optional()
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida")

export const DeliveryLineSchema = z.object({
  id: z.string().max(60).optional(),
  source_line_id: z.string().max(80).nullable().optional(),
  ref: optText(80),
  description: z.string().max(500),
  quantity: z.coerce.number().min(0).max(1000000),
})

export const CreateDeliverySchema = z.object({
  work_order_id: z.string().min(1, "Indique la orden de taller").max(60),
  delivery_date: day.optional(),
  client_name: z.string().trim().max(200).optional(),
  client_ruc: optText(80),
  place: optText(300),
  customer_po: optText(80),
  observations: optText(3000),
  delivered_by: optText(120),
  received_by: optText(120),
  lines: z.array(DeliveryLineSchema).max(200),
})

export const UpdateDeliverySchema = CreateDeliverySchema.omit({ work_order_id: true }).partial()

export const DeliverSchema = z.object({
  received_by: z.string().trim().min(1, "Indique quién recibió").max(120),
  received_at: z.string().datetime({ offset: true }).optional(),
  delivered_by: optText(120),
  observations: optText(3000),
  signed_url: z.string().url().nullable().optional(),
  signed_file_id: optText(200),
})

export const DeliveryStatusSchema = z.object({ status: z.enum(["draft", "cancelled"]) })

export const DeliveryProfileSchema = z.object({
  number_prefix: z.string().trim().max(10).optional(),
  next_number: z.coerce.number().int().min(1).max(10000000).optional(),
  form_code: z.string().trim().max(30).optional(),
  form_rev: z.string().trim().max(10).optional(),
})
