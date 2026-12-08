import { PrismaClient } from "@prisma/client";
import { perfEnabled, recordSqlStatement, trackDbQuery } from "../perf/timing.js";

declare global {
  // Eine Prisma-Instanz pro Prozess bzw. Funktionsinstanz wiederverwenden.
  var __prisma__: PrismaClient | undefined;
}

/**
 * Neon (Free) schläft nach 5 Minuten Inaktivität; das Aufwachen dauert meist
 * unter einer Sekunde, selten mehrere. Prismas Standard (5 s) ist knapp –
 * daher connect_timeout=15. connection_limit=1 hält die Serverless-Instanz
 * auf einer Verbindung (Pooler bleibt sinnvoll, wenn die URL ihn nutzt).
 */
function runtimeDatabaseUrl(): string | undefined {
  const url = process.env.DATABASE_URL;
  if (!url || !/^postgres(ql)?:\/\//.test(url)) {
    return undefined;
  }
  const params: string[] = [];
  if (!/[?&]connect_timeout=/.test(url)) params.push("connect_timeout=15");
  if (!/[?&]connection_limit=/.test(url)) params.push("connection_limit=1");
  if (params.length === 0) return undefined;
  return `${url}${url.includes("?") ? "&" : "?"}${params.join("&")}`;
}

function createClient(): PrismaClient {
  const log = (process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"]) as (
    | "warn"
    | "error"
  )[];
  const datasourceUrl = runtimeDatabaseUrl();

  if (!perfEnabled) {
    return new PrismaClient({ log, ...(datasourceUrl ? { datasourceUrl } : {}) });
  }

  // Nur mit PERF_TIMING=true: Dauer und Anzahl der Anfragen für Server-Timing.
  const client = new PrismaClient({
    ...(datasourceUrl ? { datasourceUrl } : {}),
    // SQL-Text und Parameter werden nie geloggt, nur die Dauer ausgewertet.
    log: [...log, { emit: "event", level: "query" }],
  });
  client.$on("query" as never, (event: { duration: number }) => {
    recordSqlStatement(event.duration);
  });

  return client.$extends({
    query: {
      async $allOperations({ model, operation, args, query }) {
        return trackDbQuery(`${model ?? "raw"}.${operation}`, () => query(args));
      },
    },
  }) as unknown as PrismaClient;
}

export const prisma = globalThis.__prisma__ ?? createClient();
globalThis.__prisma__ = prisma;

/** Fehlercodes, bei denen die Datenbank (noch) nicht erreichbar ist – z. B. beim Aufwachen. */
const UNREACHABLE_CODES = new Set(["P1001", "P1002", "P1008", "P1017", "P2024"]);

export function isDatabaseUnavailable(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = "errorCode" in error ? (error as { errorCode?: string }).errorCode : undefined;
  const knownCode = "code" in error ? (error as { code?: string }).code : undefined;
  const name = (error as { name?: string }).name;
  return (
    name === "PrismaClientInitializationError" ||
    (code !== undefined && UNREACHABLE_CODES.has(code)) ||
    (knownCode !== undefined && UNREACHABLE_CODES.has(knownCode))
  );
}
