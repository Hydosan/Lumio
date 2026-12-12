/**
 * Cloudflare Worker entry: wraps vinext's handler so every request runs inside
 * its own database scope (see src/db/index.ts), connected via Hyperdrive.
 */
import handler from 'vinext/server/fetch-handler';
import { dbScope } from '../src/db';

export * from 'vinext/server/fetch-handler';

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

interface Env {
  HYPERDRIVE?: { connectionString: string };
  [key: string]: unknown;
}

type Handler = {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Response | Promise<Response>;
};

const app = handler as unknown as Handler;

const worker = {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    return dbScope.run({ hyperdriveConnectionString: env.HYPERDRIVE?.connectionString }, () =>
      app.fetch(request, env, ctx),
    );
  },
};

export default worker;
