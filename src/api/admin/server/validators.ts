import { z } from "zod"

export const MonitorSettingsSchema = z.object({
  recipients: z.array(z.string().trim().email()).max(10).optional(),
  email_enabled: z.boolean().optional(),
  warn_pct: z.number().int().min(10).max(99).optional(),
  crit_pct: z.number().int().min(11).max(100).optional(),
  included_usd: z.number().min(0).max(1000).optional(),
})
