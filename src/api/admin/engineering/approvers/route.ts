import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules } from "@medusajs/framework/utils"
import { engService, fail, isApprover, listApprovers, notAllowed, type Loose } from "../helpers"

const adminUsers = async (req: { scope: any }) => {
  const users = (await req.scope.resolve(Modules.USER).listUsers({}, { select: ["id", "email", "first_name", "last_name"], take: 500 })) as Loose[]
  return users.map((u) => ({ id: u.id, email: u.email, name: [u.first_name, u.last_name].filter(Boolean).join(" ") || null }))
}

/** GET /admin/engineering/approvers — who can approve revisions, the admin users to choose from and whether I may change the list. */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const [approvers, users, mine] = await Promise.all([listApprovers(req), adminUsers(req), isApprover(req)])
  res.json({ approvers: approvers.map((a) => ({ user_id: a.user_id, email: a.email })), users, can_edit: mine || approvers.length === 0, me: req.auth_context?.actor_id || null })
}

/**
 * POST /admin/engineering/approvers { user_ids } — replaces the list. Only an approver can change it; while the
 * list is empty anyone can set the first one(s). At least one approver must remain.
 */
export async function POST(req: AuthenticatedMedusaRequest<{ user_ids: string[] }>, res: MedusaResponse) {
  const service = engService(req)
  const current = await listApprovers(req)
  if (current.length && !(await isApprover(req))) throw notAllowed("Solo un aprobador puede cambiar la lista de aprobadores")
  const users = await adminUsers(req)
  const byId = new Map(users.map((u) => [u.id, u]))
  const wanted = [...new Set(req.validatedBody.user_ids)]
  if (!wanted.length) throw fail("Debe quedar al menos un aprobador")
  if (wanted.some((id) => !byId.has(id))) throw fail("Uno de los usuarios ya no existe")
  const gone = current.filter((a) => !wanted.includes(a.user_id))
  const added = wanted.filter((id) => !current.some((a) => a.user_id === id))
  if (gone.length) await service.deleteEngApprovers(gone.map((a) => a.id))
  if (added.length) await service.createEngApprovers(added.map((id) => ({ user_id: id, email: byId.get(id)?.email || null })) as Loose[])
  const approvers = await listApprovers(req)
  res.json({ approvers: approvers.map((a) => ({ user_id: a.user_id, email: a.email })), users, can_edit: approvers.some((a) => a.user_id === req.auth_context?.actor_id), me: req.auth_context?.actor_id || null })
}
