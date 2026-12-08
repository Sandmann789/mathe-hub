import { AuditAction } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { span } from "../../perf/timing.js";
import { runInBackground } from "./backgroundTasks.js";

type AuditInput = {
  actorId?: string | null;
  action: AuditAction;
  targetType?: string | null;
  targetId?: string | null;
  detail?: string | null;
  ipHash?: string | null;
};

export async function writeAuditLog(input: AuditInput) {
  await span("audit", () =>
    prisma.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        action: input.action,
        targetType: input.targetType ?? null,
        targetId: input.targetId ?? null,
        detail: input.detail ?? null,
        ipHash: input.ipHash ?? null,
      },
    }),
  );
}

/**
 * Schreibt den Audit-Eintrag nach der Antwort (mit Wiederholung).
 * Der Zeitstempel wird jetzt festgehalten, damit die Reihenfolge stimmt.
 */
export function writeAuditLogInBackground(input: AuditInput) {
  const createdAt = new Date();
  runInBackground(
    `audit:${input.action}`,
    () =>
      prisma.auditLog.create({
        data: {
          actorId: input.actorId ?? null,
          action: input.action,
          targetType: input.targetType ?? null,
          targetId: input.targetId ?? null,
          detail: input.detail ?? null,
          ipHash: input.ipHash ?? null,
          createdAt,
        },
      }),
    {
      fallbackLog: {
        action: input.action,
        actorId: input.actorId,
        targetType: input.targetType,
        targetId: input.targetId,
        at: createdAt.toISOString(),
      },
    },
  );
}
