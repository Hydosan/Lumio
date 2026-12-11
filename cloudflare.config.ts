import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "lumio",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-11",
    // Neon's serverless driver, drizzle and the ingestion code use Node APIs;
    // nodejs_compat also exposes Worker secrets on process.env.
    compatibilityFlags: ["nodejs_compat"],
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      // Values are set in the Cloudflare dashboard (Worker → Settings →
      // Variables and Secrets), never in this file.
      DATABASE_URL: bindings.secret(),
      NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN: bindings.secret(),
      AMAP_WEB_SERVICE_KEY: bindings.secret(),
      ADMIN_USERNAME: bindings.secret(),
      ADMIN_PASSWORD: bindings.secret(),
      ADMIN_SESSION_SECRET: bindings.secret(),
      EVERYINFRA_API_KEY: bindings.secret(),
      // Shared with the lumio-cron Worker, which calls /api/schedules/*.
      CRON_SECRET: bindings.secret(),
    },
  }),
});
