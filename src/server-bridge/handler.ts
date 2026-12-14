import http from 'node:http';
import { mkdirSync } from 'node:fs';
import { PassThrough } from 'node:stream';
import path from 'node:path';
import type { Express } from 'express';
import type { NextRequest } from 'next/server';
import { loadEnv } from '../../server/src/config/env.js';
import { createLogger } from '../../server/src/lib/logger.js';
import { createPrisma, type Db } from '../../server/src/lib/prisma.js';
import { createApp } from '../../server/src/app.js';
import { createEmailSender } from '../../server/src/services/email/index.js';
import { SupabaseStorage } from '../../server/src/services/storage/supabase.js';
import { LocalDiskStorage } from '../../server/src/services/storage/local.js';
import { DuitkuGateway } from '../../server/src/services/payments/duitku.js';

const globalForServer = globalThis as unknown as {
  __bombaApp?: Express;
  __bombaDb?: Db;
};

function getExpressApp(): Express {
  if (globalForServer.__bombaApp) return globalForServer.__bombaApp;

  const vercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  const fallbackUrl = vercelUrl ? `https://${vercelUrl}` : 'http://localhost:3000';
  const envSource: NodeJS.ProcessEnv = {
    ...process.env,
    APP_URL: process.env.APP_URL || fallbackUrl,
    API_PUBLIC_URL: process.env.API_PUBLIC_URL || process.env.APP_URL || fallbackUrl,
    CORS_ORIGINS: process.env.CORS_ORIGINS || process.env.APP_URL || fallbackUrl,
  };

  const env = loadEnv(envSource);
  const log = createLogger(env);
  const db = globalForServer.__bombaDb ?? createPrisma(env.DATABASE_URL, 5);
  globalForServer.__bombaDb = db;

  const storage =
    env.STORAGE_DRIVER === 'supabase'
      ? new SupabaseStorage(env.SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!, env.SUPABASE_BUCKET)
      : (() => {
          const dir = path.resolve(env.LOCAL_STORAGE_DIR);
          mkdirSync(dir, { recursive: true });
          return new LocalDiskStorage(dir, '', env.SESSION_SECRET);
        })();

  const payments = env.paymentsConfigured
    ? new DuitkuGateway(env.DUITKU_MERCHANT_CODE!, env.DUITKU_API_KEY!, env.DUITKU_ENV)
    : null;

  const app = createApp({
    env,
    db,
    log,
    email: createEmailSender(env, log),
    storage,
    payments,
  });

  globalForServer.__bombaApp = app;
  return app;
}

export async function handleApiRequest(req: NextRequest): Promise<Response> {
  const app = getExpressApp();
  const bodyBuf =
    req.method === 'GET' || req.method === 'HEAD'
      ? Buffer.alloc(0)
      : Buffer.from(await req.arrayBuffer());

  const url = req.nextUrl.pathname + req.nextUrl.search;
  const headers: Record<string, string> = {};
  req.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });

  const remoteIp = headers['x-forwarded-for']?.split(',')[0]?.trim() || '127.0.0.1';
  const socket = new PassThrough() as PassThrough & { remoteAddress?: string };
  socket.remoteAddress = remoteIp;

  const nodeReq = new http.IncomingMessage(socket as never);
  nodeReq.method = req.method;
  nodeReq.url = url;
  nodeReq.headers = headers;
  if (bodyBuf.length > 0) nodeReq.push(bodyBuf);
  nodeReq.push(null);

  return await new Promise<Response>((resolve, reject) => {
    const res = new http.ServerResponse(nodeReq);
    const chunks: Buffer[] = [];
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      const outHeaders = new Headers();
      for (const [k, v] of Object.entries(res.getHeaders())) {
        if (v === undefined) continue;
        if (Array.isArray(v)) {
          for (const item of v) outHeaders.append(k, String(item));
        } else {
          outHeaders.set(k, String(v));
        }
      }
      const body = req.method === 'HEAD' ? null : Buffer.concat(chunks);
      resolve(new Response(body, { status: res.statusCode, headers: outHeaders }));
    };

    res.write = ((chunk: Buffer | string, encoding?: BufferEncoding | (() => void), cb?: () => void) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, typeof encoding === 'string' ? encoding : undefined));
      }
      if (typeof encoding === 'function') encoding();
      else if (typeof cb === 'function') cb();
      return true;
    }) as typeof res.write;

    res.end = ((chunk?: Buffer | string | (() => void), encoding?: BufferEncoding | (() => void), cb?: () => void) => {
      if (chunk && typeof chunk !== 'function') {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, typeof encoding === 'string' ? encoding : undefined));
      }
      if (typeof chunk === 'function') chunk();
      else if (typeof encoding === 'function') encoding();
      else if (typeof cb === 'function') cb();
      res.emit('finish');
      finish();
      return res;
    }) as typeof res.end;

    res.on('error', reject);
    (app as unknown as (req: unknown, res: unknown, next: (err?: unknown) => void) => void)(
      nodeReq,
      res,
      (err?: unknown) => {
        if (err) reject(err);
      }
    );
  });
}
