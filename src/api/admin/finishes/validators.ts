import { z } from "zod"

export const CreateFinishSchema = z.object({
  group: z.enum(["structure", "upholstery"]),
  name: z.string().trim().min(1).max(60),
  code: z.string().trim().max(40).nullable().optional(),
  hex: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "Color inválido (use #rrggbb)").transform((s) => s.toLowerCase()),
  metallic: z.boolean().optional(),
  description: z.string().trim().max(120).nullable().optional(),
  extra_cost: z.boolean().optional(),
  companies: z.array(z.enum(["karven", "fabmetal"])).min(1, "Elija al menos una empresa").optional(),
  active: z.boolean().optional(),
  sort_order: z.number().int().min(0).max(100000).optional(),
})

export const UpdateFinishSchema = CreateFinishSchema.partial()

export type FinishInput = z.infer<typeof CreateFinishSchema>
