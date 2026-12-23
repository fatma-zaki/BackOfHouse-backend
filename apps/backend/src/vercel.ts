import type { IncomingMessage, ServerResponse } from 'node:http';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { waitUntil } from '@vercel/functions';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { AppConfig } from './config/app.config';
import { configureHttpApp } from './http-app';
import { RequestDrivenWorker } from './platform/worker-runtime/request-driven-worker';

/**
 * Third entrypoint: a Vercel function for the shared development deployment only
 * (docs/runbooks/vercel-dev-deploy.md). Vercel runs no permanent process, so the outbox
 * and the frequent jobs run after responses instead of in `worker.ts`.
 */
type Handler = (req: IncomingMessage, res: ServerResponse) => void;

async function createHandler(): Promise<Handler> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true, bodyParser: false });
  app.useLogger(app.get(Logger));
  // Vercel's edge overwrites X-Forwarded-For; without this every client shares one rate limit.
  app.set('trust proxy', 1);
  configureHttpApp(app, app.get(AppConfig));
  await app.init();

  const server = app.getHttpAdapter().getInstance() as Handler;
  const worker = app.get(RequestDrivenWorker);
  return (req, res) => {
    waitUntil(new Promise<void>((resolve) => res.once('close', resolve)).then(() => worker.run()));
    server(req, res);
  };
}

let handler: Promise<Handler> | null = null;

export default async function vercelHandler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  // A failed boot (database briefly unreachable) is retried by the next request.
  handler ??= createHandler().catch((error: unknown) => {
    handler = null;
    throw error;
  });
  (await handler)(req, res);
}
