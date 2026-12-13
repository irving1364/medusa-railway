import { model } from "@medusajs/framework/utils"

/** Admin user allowed to approve dossier revisions (one list for the whole module). */
const EngApprover = model.define("eng_approver", {
  id: model.id({ prefix: "eappr" }).primaryKey(),
  user_id: model.text().unique(),
  email: model.text().nullable(),
})

export default EngApprover
