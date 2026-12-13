import { loadEnv, defineConfig } from "@medusajs/framework/utils"

loadEnv(process.env.NODE_ENV || "production", process.cwd())

// Public origin of this backend, used to build file URLs (/static/...) that browsers can reach.
const PUBLIC_URL =
  process.env.BACKEND_PUBLIC_URL ||
  (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : "http://localhost:9000")

module.exports = defineConfig({
  projectConfig: {
    databaseUrl: process.env.DATABASE_URL,
    redisUrl: process.env.REDIS_URL,
    workerMode: (process.env.MEDUSA_WORKER_MODE as
      | "shared"
      | "worker"
      | "server") || "shared",
    http: {
      storeCors: process.env.STORE_CORS || "",
      adminCors: process.env.ADMIN_CORS || "",
      authCors: process.env.AUTH_CORS || "",
      jwtSecret: process.env.JWT_SECRET || "supersecret",
      cookieSecret: process.env.COOKIE_SECRET || "supersecret",
    },
  },
  admin: {
    // Leave empty so the admin Vite bundle uses same-origin relative URLs.
    // Setting an absolute fallback (e.g. http://localhost:9000) gets baked into
    // the bundle at `medusa build` time and breaks production logins with
    // "Failed to fetch" (mixed-content / cross-origin).
    backendUrl: process.env.BACKEND_URL || "",
    // Dashboard upload limit (default 1 MB): photos straight from a phone are 3-6 MB.
    maxUploadFileSize: 15 * 1024 * 1024,
    disable: process.env.DISABLE_MEDUSA_ADMIN === "true",
  },
  modules: [
    { key: "api_key", resolve: "@medusajs/medusa/api-key" },
    // Portfolio projects ("Proyectos" on the storefront) with editorial workflow and history
    { resolve: "./src/modules/project" },
    { resolve: "./src/modules/catalog" },
    { resolve: "./src/modules/quote" },
    { resolve: "./src/modules/company" },
    { resolve: "./src/modules/purchase" },
    // Correo: company mailboxes over IMAP/SMTP (messages stay on the mail server)
    { resolve: "./src/modules/mail" },
    // Taller: work orders, activities planned per day and person, quality release
    { resolve: "./src/modules/workshop" },
    { resolve: "./src/modules/delivery" },
    // Ingeniería de producto: technical dossier per catalogue product
    { resolve: "./src/modules/engineering" },
    // Servidor: Railway usage vs. the Hobby plan, alerts by e-mail and to the admin bell
    { resolve: "./src/modules/monitor" },
    {
      // Local file storage. Files land in <cwd>/static (mount a Railway volume there) and are
      // served at <PUBLIC_URL>/static/<name>. Used for product datasheet PDFs uploaded from the admin.
      resolve: "@medusajs/medusa/file",
      options: {
        providers: [
          {
            resolve: "@medusajs/medusa/file-local",
            id: "local",
            options: {
              upload_dir: "static",
              backend_url: `${PUBLIC_URL}/static`,
            },
          },
        ],
      },
    },
  ],
})
