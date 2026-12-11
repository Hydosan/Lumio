import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "lumio",
    // Wraps vinext's handler with a per-request database scope.
    entrypoint: "./worker/index.ts",
    compatibilityDate: "2026-12-11",
    // postgres.js, drizzle and the ingestion code use Node APIs;
    // nodejs_compat also exposes Worker secrets on process.env.
    compatibilityFlags: ["nodejs_compat"],
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      // Pooled connection to Supabase Postgres (config: lumio-supabase).
      HYPERDRIVE: bindings.hyperdrive({ id: "bee78448c5974c07a6399c07920fc9d2" }),
      // DATABASE_URL is the fallback when HYPERDRIVE is absent (Supabase
      // transaction pooler, port 6543).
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
