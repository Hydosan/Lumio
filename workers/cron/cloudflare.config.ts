import { bindings, defineConfig, defineWorker, triggers } from "cf/config";

/**
 * Scheduler for the lumio app Worker. Cloudflare cron runs in UTC, so the
 * schedules below are the Asia/Shanghai times the app has always synced on.
 */
export default defineConfig({
  worker: defineWorker({
    name: "lumio-cron",
    entrypoint: "./index.ts",
    compatibilityDate: "2026-12-11",
    workersDev: false,
    triggers: [
      triggers.scheduled({ schedule: "*/30 * * * *" }), // sync-showstart, every 30 min
      triggers.scheduled({ schedule: "0 */2 * * *" }), // sync-xiaohongshu, every 2 h
      triggers.scheduled({ schedule: "15 20 * * *" }), // archive-past, 04:15 Shanghai
    ],
    env: {
      APP: bindings.worker({ worker: "lumio" }),
      CRON_SECRET: bindings.secret(),
    },
  }),
});
