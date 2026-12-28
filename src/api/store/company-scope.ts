import type { MedusaRequest } from "@medusajs/framework/http"
import { COMPANY_MODULE } from "../../modules/company"
import type CompanyModuleService from "../../modules/company/service"

/**
 * Company whose web is asking: `?company=` when given, otherwise the company whose sales channel
 * the request's publishable key belongs to. null = could not tell (no filter).
 */
export async function storeCompany(req: MedusaRequest): Promise<string | null> {
  const service = req.scope.resolve(COMPANY_MODULE) as CompanyModuleService
  const companies = await service.listCompanies({}, { select: ["code", "sales_channel_id"] })
  const asked = String(req.query.company || "").trim().toLowerCase()
  if (asked) return companies.some((c) => c.code === asked) ? asked : null
  const channels = ((req as unknown as { publishable_key_context?: { sales_channel_ids?: string[] } }).publishable_key_context?.sales_channel_ids) || []
  const match = companies.filter((c) => c.sales_channel_id && channels.includes(c.sales_channel_id))
  return match.length === 1 ? match[0].code : null
}

/** Stored list of company codes; empty or missing means KARVEN (the only web before companies were split). */
export const companiesOf = (v: unknown): string[] => (Array.isArray(v) && v.length ? v.map(String) : ["karven"])
