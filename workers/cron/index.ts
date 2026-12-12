/**
 * lumio-cron: fires Lumio's scheduled jobs on Cloudflare Cron Triggers by
 * calling the app's /api/schedules/* routes over a service binding (a direct
 * Worker-to-Worker call; workers.dev URLs can't be fetched between Workers
 * on the same account).
 */
interface Env {
  APP: { fetch(input: Request | string, init?: RequestInit): Promise<Response> };
  CRON_SECRET: string;
}

const JOBS: Record<string, string> = {
  "*/30 * * * *": "/api/schedules/sync-showstart",
  "0 */2 * * *": "/api/schedules/sync-xiaohongshu",
  "15 20 * * *": "/api/schedules/archive-past",
};

const cronWorker = {
  async scheduled(controller: { cron: string; scheduledTime: number }, env: Env): Promise<void> {
    const path = JOBS[controller.cron];
    if (!path) {
      console.warn(`[lumio-cron] no job for cron "${controller.cron}"`);
      return;
    }
    const executionId = `${controller.cron.replace(/\s+/g, "_")}@${controller.scheduledTime}`;
    const res = await env.APP.fetch(`https://lumio.internal${path}`, {
      method: "POST",
      headers: { "x-lumio-cron-secret": env.CRON_SECRET, "x-lumio-execution-id": executionId },
    });
    const body = await res.text();
    console.log(`[lumio-cron] ${path} → ${res.status} ${body.slice(0, 300)}`);
    if (!res.ok) throw new Error(`${path} failed with ${res.status}`);
  },
};

export default cronWorker;
