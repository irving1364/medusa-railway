import { defineMiddlewares, validateAndTransformBody } from "@medusajs/framework/http"
import multer from "multer"
import { CreateProjectSchema, UpdateProjectSchema, ProjectStatusSchema } from "./admin/projects/validators"
import { CreateMaterialSchema, UpdateMaterialSchema, CreateRedirectSchema } from "./admin/materials/validators"
import { CreateFinishSchema, UpdateFinishSchema } from "./admin/finishes/validators"
import { CreateDeliverySchema, UpdateDeliverySchema, DeliverSchema, DeliveryStatusSchema, DeliveryProfileSchema } from "./admin/delivery-notes/validators"
import { CreateQuoteSchema, UpdateQuoteSchema, QuoteStatusSchema, SendQuoteSchema, ProfileSchema } from "./admin/quotes/validators"
import { UpdateCompanySchema } from "./admin/companies/validators"
import { z } from "zod"
import { MonitorSettingsSchema } from "./admin/server/validators"
import {
  CreateDossierSchema, UpdateDossierSchema, CreateModuleSchema, UpdateModuleSchema, PieceSchema, UpdatePieceSchema, NoteSchema, UpdateNoteSchema, TemplateSchema, UpdateTemplateSchema,
  CreateBomLineSchema, UpdateBomLineSchema, ProcessSchema, UpdateProcessSchema, OrderSchema, TestSchema, UpdateTestSchema, FromDossierSchema,
  FlowSchema, ApproversSchema,
} from "./admin/engineering/validators"

const QuoteResponseSchema = z.object({ action: z.enum(["accept", "changes", "reject"]), name: z.string().trim().min(2).max(120), comment: z.string().max(2000).nullable().optional() })
import { CreateMailAccountSchema, UpdateMailAccountSchema, TestMailAccountSchema, OutgoingSchema, FlagsSchema, MoveSchema } from "./admin/mail/validators"
import { CreateWorkOrderSchema, UpdateWorkOrderSchema, WorkStageSchema, CreateActivitySchema, UpdateActivitySchema, ResourceSchema, UpdateResourceSchema, CreateMaterialLineSchema, UpdateMaterialLineSchema, ConsumeSchema, AddPhotosSchema, UpdatePhotoSchema } from "./admin/workshop/validators"
import { SupplierSchema, UpdateSupplierSchema, ItemSchema, UpdateItemSchema, CreatePurchaseOrderSchema, UpdatePurchaseOrderSchema, PurchaseStatusSchema, SendPurchaseSchema, ReceiptSchema, PaymentSchema, PurchaseProfileSchema, StockAdjustSchema, RenumberSchema } from "./admin/purchases/validators"

// Files stay in memory (same approach as the core /admin/uploads route) and are handed to the file module as base64.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024, files: 30 } })

export default defineMiddlewares({
  routes: [
    { matcher: "/admin/projects", method: "POST", middlewares: [validateAndTransformBody(CreateProjectSchema)] },
    { matcher: "/admin/projects/:id", method: "POST", middlewares: [validateAndTransformBody(UpdateProjectSchema)] },
    { matcher: "/admin/projects/:id/status", method: "POST", middlewares: [validateAndTransformBody(ProjectStatusSchema)] },
    { matcher: "/admin/materials", method: "POST", middlewares: [validateAndTransformBody(CreateMaterialSchema)] },
    { matcher: "/admin/materials/:id", method: "POST", middlewares: [validateAndTransformBody(UpdateMaterialSchema)] },
    { matcher: "/admin/finishes", method: "POST", middlewares: [validateAndTransformBody(CreateFinishSchema)] },
    { matcher: "/admin/finishes/:id", method: "POST", middlewares: [validateAndTransformBody(UpdateFinishSchema)] },
    { matcher: "/admin/delivery-notes", method: "POST", middlewares: [validateAndTransformBody(CreateDeliverySchema)] },
    { matcher: "/admin/delivery-notes/:id", method: "POST", middlewares: [validateAndTransformBody(UpdateDeliverySchema)] },
    { matcher: "/admin/delivery-notes/:id/deliver", method: "POST", middlewares: [validateAndTransformBody(DeliverSchema)] },
    { matcher: "/admin/delivery-notes/:id/status", method: "POST", middlewares: [validateAndTransformBody(DeliveryStatusSchema)] },
    { matcher: "/admin/delivery-profiles/:company", method: "POST", middlewares: [validateAndTransformBody(DeliveryProfileSchema)] },
    { matcher: "/admin/product-redirects", method: "POST", middlewares: [validateAndTransformBody(CreateRedirectSchema)] },
    { matcher: "/admin/web-uploads", method: "POST", middlewares: [upload.array("files")] },
    { matcher: "/admin/quotes", method: "POST", middlewares: [validateAndTransformBody(CreateQuoteSchema)] },
    { matcher: "/admin/quotes/:id", method: "POST", middlewares: [validateAndTransformBody(UpdateQuoteSchema)] },
    { matcher: "/admin/quotes/:id/status", method: "POST", middlewares: [validateAndTransformBody(QuoteStatusSchema)] },
    { matcher: "/admin/quotes/:id/send", method: "POST", middlewares: [validateAndTransformBody(SendQuoteSchema)] },
    { matcher: "/admin/quote-profiles/:store", method: "POST", middlewares: [validateAndTransformBody(ProfileSchema)] },
    { matcher: "/store/quotes/:token/respond", method: "POST", middlewares: [validateAndTransformBody(QuoteResponseSchema)] },
    { matcher: "/admin/companies/:code", method: "POST", middlewares: [validateAndTransformBody(UpdateCompanySchema)] },
    { matcher: "/admin/suppliers", method: "POST", middlewares: [validateAndTransformBody(SupplierSchema)] },
    { matcher: "/admin/suppliers/:id", method: "POST", middlewares: [validateAndTransformBody(UpdateSupplierSchema)] },
    { matcher: "/admin/purchase-items", method: "POST", middlewares: [validateAndTransformBody(ItemSchema)] },
    { matcher: "/admin/purchase-items/:id", method: "POST", middlewares: [validateAndTransformBody(UpdateItemSchema)] },
    { matcher: "/admin/purchase-orders", method: "POST", middlewares: [validateAndTransformBody(CreatePurchaseOrderSchema)] },
    { matcher: "/admin/purchase-orders/:id", method: "POST", middlewares: [validateAndTransformBody(UpdatePurchaseOrderSchema)] },
    { matcher: "/admin/purchase-orders/:id/status", method: "POST", middlewares: [validateAndTransformBody(PurchaseStatusSchema)] },
    { matcher: "/admin/purchase-orders/:id/number", method: "POST", middlewares: [validateAndTransformBody(RenumberSchema)] },
    { matcher: "/admin/purchase-orders/:id/send", method: "POST", middlewares: [validateAndTransformBody(SendPurchaseSchema)] },
    { matcher: "/admin/purchase-orders/:id/receipts", method: "POST", middlewares: [validateAndTransformBody(ReceiptSchema)] },
    { matcher: "/admin/purchase-orders/:id/payments", method: "POST", middlewares: [validateAndTransformBody(PaymentSchema)] },
    { matcher: "/admin/purchase-profiles/:company", method: "POST", middlewares: [validateAndTransformBody(PurchaseProfileSchema)] },
    // Correo (IMAP/SMTP). Sending carries attachments as base64, hence the larger body limit.
    { matcher: "/admin/mail/accounts", method: "POST", middlewares: [validateAndTransformBody(CreateMailAccountSchema)] },
    { matcher: "/admin/mail/accounts/:id", method: "POST", middlewares: [validateAndTransformBody(UpdateMailAccountSchema)] },
    { matcher: "/admin/mail/verify", method: "POST", middlewares: [validateAndTransformBody(TestMailAccountSchema)] },
    { matcher: "/admin/mail/accounts/:id/send", method: "POST", bodyParser: { sizeLimit: "35mb" }, middlewares: [validateAndTransformBody(OutgoingSchema)] },
    { matcher: "/admin/mail/accounts/:id/drafts", method: "POST", bodyParser: { sizeLimit: "35mb" }, middlewares: [validateAndTransformBody(OutgoingSchema)] },
    { matcher: "/admin/mail/accounts/:id/messages/:uid/flags", method: "POST", middlewares: [validateAndTransformBody(FlagsSchema)] },
    { matcher: "/admin/mail/accounts/:id/messages/:uid/move", method: "POST", middlewares: [validateAndTransformBody(MoveSchema)] },
    // Taller
    { matcher: "/admin/workshop/orders", method: "POST", middlewares: [validateAndTransformBody(CreateWorkOrderSchema)] },
    { matcher: "/admin/workshop/orders/:id", method: "POST", middlewares: [validateAndTransformBody(UpdateWorkOrderSchema)] },
    { matcher: "/admin/workshop/orders/:id/stage", method: "POST", middlewares: [validateAndTransformBody(WorkStageSchema)] },
    { matcher: "/admin/workshop/orders/:id/activities", method: "POST", middlewares: [validateAndTransformBody(CreateActivitySchema)] },
    { matcher: "/admin/workshop/activities/:id", method: "POST", middlewares: [validateAndTransformBody(UpdateActivitySchema)] },
    { matcher: "/admin/workshop/resources", method: "POST", middlewares: [validateAndTransformBody(ResourceSchema)] },
    { matcher: "/admin/workshop/resources/:id", method: "POST", middlewares: [validateAndTransformBody(UpdateResourceSchema)] },
    { matcher: "/admin/workshop/orders/:id/materials", method: "POST", middlewares: [validateAndTransformBody(CreateMaterialLineSchema)] },
    { matcher: "/admin/workshop/materials/:id", method: "POST", middlewares: [validateAndTransformBody(UpdateMaterialLineSchema)] },
    { matcher: "/admin/workshop/materials/:id/consume", method: "POST", middlewares: [validateAndTransformBody(ConsumeSchema)] },
    { matcher: "/admin/workshop/orders/:id/photos", method: "POST", middlewares: [validateAndTransformBody(AddPhotosSchema)] },
    { matcher: "/admin/workshop/photos/:id", method: "POST", middlewares: [validateAndTransformBody(UpdatePhotoSchema)] },
    { matcher: "/admin/purchase-items/:id/stock", method: "POST", middlewares: [validateAndTransformBody(StockAdjustSchema)] },
    // Ingeniería de producto
    { matcher: "/admin/engineering/dossiers", method: "POST", middlewares: [validateAndTransformBody(CreateDossierSchema)] },
    { matcher: "/admin/engineering/dossiers/:id", method: "POST", bodyParser: { sizeLimit: "10mb" }, middlewares: [validateAndTransformBody(UpdateDossierSchema)] },
    { matcher: "/admin/engineering/dossiers/:id/modules", method: "POST", middlewares: [validateAndTransformBody(CreateModuleSchema)] },
    { matcher: "/admin/engineering/dossiers/:id/notes", method: "POST", bodyParser: { sizeLimit: "10mb" }, middlewares: [validateAndTransformBody(NoteSchema)] },
    { matcher: "/admin/engineering/modules/:id", method: "POST", bodyParser: { sizeLimit: "10mb" }, middlewares: [validateAndTransformBody(UpdateModuleSchema)] },
    { matcher: "/admin/engineering/modules/:id/pieces", method: "POST", bodyParser: { sizeLimit: "10mb" }, middlewares: [validateAndTransformBody(PieceSchema)] },
    { matcher: "/admin/engineering/pieces/:id", method: "POST", bodyParser: { sizeLimit: "10mb" }, middlewares: [validateAndTransformBody(UpdatePieceSchema)] },
    { matcher: "/admin/engineering/notes/:id", method: "POST", bodyParser: { sizeLimit: "10mb" }, middlewares: [validateAndTransformBody(UpdateNoteSchema)] },
    { matcher: "/admin/engineering/templates", method: "POST", middlewares: [validateAndTransformBody(TemplateSchema)] },
    { matcher: "/admin/engineering/templates/:id", method: "POST", middlewares: [validateAndTransformBody(UpdateTemplateSchema)] },
    { matcher: "/admin/engineering/dossiers/:id/bom", method: "POST", middlewares: [validateAndTransformBody(CreateBomLineSchema)] },
    { matcher: "/admin/engineering/bom/:id", method: "POST", middlewares: [validateAndTransformBody(UpdateBomLineSchema)] },
    { matcher: "/admin/engineering/dossiers/:id/processes", method: "POST", bodyParser: { sizeLimit: "10mb" }, middlewares: [validateAndTransformBody(ProcessSchema)] },
    { matcher: "/admin/engineering/dossiers/:id/processes/order", method: "POST", middlewares: [validateAndTransformBody(OrderSchema)] },
    { matcher: "/admin/engineering/processes/:id", method: "POST", bodyParser: { sizeLimit: "10mb" }, middlewares: [validateAndTransformBody(UpdateProcessSchema)] },
    { matcher: "/admin/engineering/dossiers/:id/tests", method: "POST", bodyParser: { sizeLimit: "10mb" }, middlewares: [validateAndTransformBody(TestSchema)] },
    { matcher: "/admin/engineering/tests/:id", method: "POST", bodyParser: { sizeLimit: "10mb" }, middlewares: [validateAndTransformBody(UpdateTestSchema)] },
    { matcher: "/admin/engineering/dossiers/:id/flow", method: "POST", middlewares: [validateAndTransformBody(FlowSchema)] },
    { matcher: "/admin/engineering/approvers", method: "POST", middlewares: [validateAndTransformBody(ApproversSchema)] },
    { matcher: "/admin/workshop/orders/:id/materials/from-dossier", method: "POST", middlewares: [validateAndTransformBody(FromDossierSchema)] },
    { matcher: "/admin/server/settings", method: "POST", middlewares: [validateAndTransformBody(MonitorSettingsSchema)] },
  ],
})
