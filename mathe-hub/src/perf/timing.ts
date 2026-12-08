import { AsyncLocalStorage } from "node:async_hooks";
import { performance } from "node:perf_hooks";
import type { NextFunction, Request, Response } from "express";

/**
 * Zeitmessung pro Anfrage (Server-Timing-Header + eine Log-Zeile).
 * Standardmäßig aus; einschalten mit PERF_TIMING=true (Log-Zeile zusätzlich
 * abschaltbar mit PERF_LOG=false). Es werden nur Dauern, Zähler,
 * HTTP-Status und ein normalisierter Pfad erfasst – keine Nutzerdaten,
 * keine Query-Parameter, keine Tokens, keine SQL-Parameter.
 */
export const perfEnabled = process.env.PERF_TIMING === "true";

type SpanStat = { ms: number; count: number };

export type PerfRecord = {
  method: string;
  path: string;
  status: number;
  totalMs: number;
  cold: boolean;
  bootMs?: number;
  db: { count: number; ms: number; roundtrips: number; maxParallel: number };
  /** Tatsächliche SQL-Anweisungen (inkl. BEGIN/COMMIT, Relationen-Nachladen). */
  sql: { count: number; engineMs: number };
  dbOps: string[];
  spans: Record<string, SpanStat>;
  bytes: number;
};

type PerfContext = {
  start: number;
  cold: boolean;
  spans: Map<string, SpanStat>;
  db: { count: number; ms: number; active: number; roundtrips: number; maxParallel: number };
  sql: { count: number; engineMs: number };
  dbOps: string[];
  bytes: number;
};

const storage = new AsyncLocalStorage<PerfContext>();
const activeContexts = new Set<PerfContext>();

/**
 * Prisma-Query-Events laufen nicht zuverlässig im Async-Kontext der Anfrage.
 * Läuft genau eine Anfrage, wird die Anweisung ihr zugeordnet.
 */
export function recordSqlStatement(durationMs: number) {
  const ctx =
    storage.getStore() ??
    (activeContexts.size === 1 ? activeContexts.values().next().value : undefined);
  if (!ctx) return;
  ctx.sql.count += 1;
  ctx.sql.engineMs += durationMs;
}
let appReadyAt: number | null = null;
let firstRequest = true;

/** Für das lokale Messskript: erhält jeden fertigen Datensatz. */
export const perfListeners = new Set<(record: PerfRecord) => void>();

/** Wird am Ende von createApp aufgerufen: Zeit seit Prozessstart = Init/Kaltstart. */
export function markAppReady() {
  appReadyAt ??= performance.now();
}

function addSpan(ctx: PerfContext, name: string, ms: number) {
  const current = ctx.spans.get(name) ?? { ms: 0, count: 0 };
  current.ms += ms;
  current.count += 1;
  ctx.spans.set(name, current);
}

/** Misst einen benannten Abschnitt innerhalb der aktuellen Anfrage. */
export async function span<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const ctx = perfEnabled ? storage.getStore() : undefined;
  if (!ctx) {
    return fn();
  }
  const start = performance.now();
  try {
    return await fn();
  } finally {
    addSpan(ctx, name, performance.now() - start);
  }
}

/**
 * Zählt eine Datenbankanfrage. Startet sie, während keine andere läuft,
 * beginnt ein neuer sequentieller Roundtrip – parallele Anfragen
 * (Promise.all) teilen sich einen Roundtrip.
 */
export async function trackDbQuery<T>(label: string, run: () => Promise<T>): Promise<T> {
  const ctx = storage.getStore();
  if (!ctx) {
    return run();
  }
  if (ctx.db.active === 0) {
    ctx.db.roundtrips += 1;
  }
  ctx.db.active += 1;
  ctx.db.maxParallel = Math.max(ctx.db.maxParallel, ctx.db.active);
  ctx.db.count += 1;
  ctx.dbOps.push(label);
  const start = performance.now();
  try {
    return await run();
  } finally {
    ctx.db.ms += performance.now() - start;
    ctx.db.active -= 1;
  }
}

function normalizePath(path: string): string {
  // IDs (cuid) aus Pfaden entfernen, damit keine Kennungen im Log landen.
  return path.replace(/\/c[a-z0-9]{20,}/g, "/:id").slice(0, 120);
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

function serverTimingHeader(ctx: PerfContext, bootMs: number | undefined): string {
  const parts = [`total;dur=${round(performance.now() - ctx.start)}`];
  parts.push(
    `db;dur=${round(ctx.db.ms)};desc="${ctx.db.count} q/${ctx.db.roundtrips} seq/${ctx.sql.count} sql"`,
  );
  for (const [name, stat] of ctx.spans) {
    parts.push(`${name};dur=${round(stat.ms)}`);
  }
  if (bootMs !== undefined) {
    parts.push(`boot;dur=${round(bootMs)};desc="cold"`);
  }
  return parts.join(", ");
}

export function perfMiddleware(request: Request, response: Response, next: NextFunction) {
  if (!perfEnabled) {
    next();
    return;
  }

  const cold = firstRequest;
  firstRequest = false;
  const bootMs = cold && appReadyAt !== null ? appReadyAt : undefined;
  const ctx: PerfContext = {
    start: performance.now(),
    cold,
    spans: new Map(),
    db: { count: 0, ms: 0, active: 0, roundtrips: 0, maxParallel: 0 },
    sql: { count: 0, engineMs: 0 },
    dbOps: [],
    bytes: 0,
  };
  activeContexts.add(ctx);
  response.on("close", () => activeContexts.delete(ctx));

  // Server-Timing kurz vor dem Senden der Header setzen.
  const originalWriteHead = response.writeHead;
  response.writeHead = function patchedWriteHead(this: Response, ...args: unknown[]) {
    if (!this.headersSent) {
      this.setHeader("Server-Timing", serverTimingHeader(ctx, bootMs));
    }
    return (originalWriteHead as (...a: unknown[]) => Response).apply(this, args);
  } as typeof response.writeHead;

  // Antwortgröße zählen (unkomprimiert).
  const originalWrite = response.write;
  const originalEnd = response.end;
  const count = (chunk: unknown) => {
    if (typeof chunk === "string") ctx.bytes += Buffer.byteLength(chunk);
    else if (chunk instanceof Uint8Array) ctx.bytes += chunk.byteLength;
  };
  response.write = function patchedWrite(this: Response, chunk: unknown, ...rest: unknown[]) {
    count(chunk);
    return (originalWrite as (...a: unknown[]) => boolean).call(this, chunk, ...rest);
  } as typeof response.write;
  response.end = function patchedEnd(this: Response, chunk?: unknown, ...rest: unknown[]) {
    if (typeof chunk !== "function") count(chunk);
    return (originalEnd as (...a: unknown[]) => Response).call(this, chunk, ...rest);
  } as typeof response.end;

  response.on("finish", () => {
    activeContexts.delete(ctx);
    const record: PerfRecord = {
      method: request.method,
      path: normalizePath(request.path),
      status: response.statusCode,
      totalMs: round(performance.now() - ctx.start),
      cold: ctx.cold,
      bootMs: bootMs !== undefined ? round(bootMs) : undefined,
      db: {
        count: ctx.db.count,
        ms: round(ctx.db.ms),
        roundtrips: ctx.db.roundtrips,
        maxParallel: ctx.db.maxParallel,
      },
      sql: { count: ctx.sql.count, engineMs: round(ctx.sql.engineMs) },
      dbOps: ctx.dbOps,
      spans: Object.fromEntries(
        [...ctx.spans].map(([name, stat]) => [name, { ms: round(stat.ms), count: stat.count }]),
      ),
      bytes: ctx.bytes,
    };
    for (const listener of perfListeners) listener(record);
    if (process.env.PERF_LOG !== "false") {
      const { dbOps: _ops, ...compact } = record;
      console.log(`[perf] ${JSON.stringify(compact)}`);
    }
  });

  storage.run(ctx, () => next());
}
