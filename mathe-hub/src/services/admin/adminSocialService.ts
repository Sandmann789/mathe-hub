import { AuditAction, FriendshipStatus, UserReportStatus, UserStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db/prisma.js";
import { env } from "../../config/env.js";
import { hashIp } from "../../security/crypto.js";
import { HttpError, parseInput } from "../../utils/httpError.js";
import { writeAuditLog } from "../system/auditService.js";
import { createBan, createWarning } from "./moderationService.js";
import { DAY } from "../system/rateLimitService.js";
import { friendRequestExpiryCutoff } from "../freunde/socialCommon.js";

/*
 * Admin-Sicht auf Freunde und Meldungen. Admins sehen auch Beziehungen zu gesperrten
 * oder gelöschten Konten – Spieler sehen diese nie.
 */

const reasonSchema = z.string().trim().min(3).max(240);
const idSchema = z.string().min(1).max(40);

const REPORT_REASON_LABELS: Record<string, string> = {
  spam: "Spam",
  beleidigung: "Beleidigung",
  belaestigung: "Belästigung",
  betrug: "Betrug",
  unangemessener_name: "Unangemessener Name",
  sonstiges: "Sonstiges",
};

type UserRef = { id: string; username: string; status: UserStatus };
const userRef = { select: { id: true, username: true, status: true } } as const;

export async function getPlayerSocial(userId: string) {
  const id = parseInput(idSchema, userId);
  const cutoff = friendRequestExpiryCutoff();

  const [friendships, blocks, reportsReceived, reportsFiled] = await Promise.all([
    prisma.friendship.findMany({
      where: {
        OR: [{ userLowId: id }, { userHighId: id }],
        status: { in: [FriendshipStatus.accepted, FriendshipStatus.pending] },
      },
      orderBy: { updatedAt: "desc" },
      take: 300,
      select: {
        id: true,
        status: true,
        requesterId: true,
        requestedAt: true,
        acceptedAt: true,
        userLow: userRef,
        userHigh: userRef,
      },
    }),
    prisma.userBlock.findMany({
      where: { OR: [{ blockerId: id }, { blockedId: id }] },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { id: true, createdAt: true, blocker: userRef, blocked: userRef },
    }),
    prisma.userReport.findMany({
      where: { reportedId: id },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, reason: true, message: true, status: true, createdAt: true, reporter: userRef },
    }),
    prisma.userReport.findMany({
      where: { reporterId: id },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, reason: true, status: true, createdAt: true, reported: userRef },
    }),
  ]);

  const other = (row: { userLow: UserRef; userHigh: UserRef }) => (row.userLow.id === id ? row.userHigh : row.userLow);

  return {
    friends: friendships
      .filter((row) => row.status === FriendshipStatus.accepted)
      .map((row) => ({
        friendshipId: row.id,
        user: other(row),
        since: row.acceptedAt?.toISOString() ?? null,
      })),
    requests: friendships
      .filter((row) => row.status === FriendshipStatus.pending)
      .map((row) => ({
        friendshipId: row.id,
        user: other(row),
        direction: row.requesterId === id ? ("ausgehend" as const) : ("eingehend" as const),
        requestedAt: row.requestedAt.toISOString(),
        expired: row.requestedAt <= cutoff,
      })),
    blocked: blocks.filter((row) => row.blocker.id === id).map((row) => ({ user: row.blocked, at: row.createdAt.toISOString() })),
    blockedBy: blocks.filter((row) => row.blocked.id === id).map((row) => ({ user: row.blocker, at: row.createdAt.toISOString() })),
    reportsReceived: reportsReceived.map((row) => ({
      id: row.id,
      reason: REPORT_REASON_LABELS[row.reason] ?? row.reason,
      message: row.message,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      reporter: row.reporter,
    })),
    reportsFiled: reportsFiled.map((row) => ({
      id: row.id,
      reason: REPORT_REASON_LABELS[row.reason] ?? row.reason,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      reported: row.reported,
    })),
  };
}

const friendshipActionSchema = z.object({ friendshipId: idSchema, reason: reasonSchema }).strict();

export async function adminRemoveFriendship(raw: unknown, adminId: string, ip: string) {
  const input = parseInput(friendshipActionSchema, raw, "Bitte einen Grund (3–240 Zeichen) angeben.");
  const result = await prisma.friendship.updateMany({
    where: { id: input.friendshipId, status: FriendshipStatus.accepted },
    data: { status: FriendshipStatus.removed, respondedAt: new Date() },
  });
  if (!result.count) throw new HttpError(404, "Diese Freundschaft besteht nicht mehr.");
  await writeAuditLog({
    actorId: adminId,
    action: AuditAction.friendship_removed_by_admin,
    targetType: "friendship",
    targetId: input.friendshipId,
    detail: input.reason,
    ipHash: hashIp(ip),
  });
  return { ok: true };
}

export async function adminDeleteFriendRequest(raw: unknown, adminId: string, ip: string) {
  const input = parseInput(friendshipActionSchema, raw, "Bitte einen Grund (3–240 Zeichen) angeben.");
  const result = await prisma.friendship.deleteMany({
    where: { id: input.friendshipId, status: FriendshipStatus.pending },
  });
  if (!result.count) throw new HttpError(404, "Diese Anfrage ist nicht mehr offen.");
  await writeAuditLog({
    actorId: adminId,
    action: AuditAction.friend_request_deleted_by_admin,
    targetType: "friendship",
    targetId: input.friendshipId,
    detail: input.reason,
    ipHash: hashIp(ip),
  });
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Meldungen                                                            */
/* ------------------------------------------------------------------ */

const listSchema = z.object({
  status: z.enum(["offen", "in_bearbeitung", "erledigt", "alle"]).default("offen"),
  page: z.coerce.number().int().min(1).max(500).default(1),
});

const PAGE_SIZE = 25;

export async function listReports(raw: unknown) {
  const input = parseInput(listSchema, raw);
  const where = input.status === "alle" ? {} : { status: input.status as UserReportStatus };

  const [total, rows, counts] = await Promise.all([
    prisma.userReport.count({ where }),
    prisma.userReport.findMany({
      where,
      orderBy: { createdAt: input.status === "erledigt" ? "desc" : "asc" },
      skip: (input.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        reason: true,
        message: true,
        status: true,
        adminNote: true,
        createdAt: true,
        resolvedAt: true,
        reporter: userRef,
        reported: userRef,
        resolvedBy: { select: { username: true } },
      },
    }),
    prisma.userReport.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);

  return {
    page: input.page,
    pageSize: PAGE_SIZE,
    total,
    counts: Object.fromEntries(counts.map((row) => [row.status, row._count._all])),
    items: rows.map((row) => ({
      id: row.id,
      reason: REPORT_REASON_LABELS[row.reason] ?? row.reason,
      message: row.message,
      status: row.status,
      adminNote: row.adminNote,
      createdAt: row.createdAt.toISOString(),
      resolvedAt: row.resolvedAt?.toISOString() ?? null,
      resolvedBy: row.resolvedBy?.username ?? null,
      reporter: row.reporter,
      reported: row.reported,
    })),
  };
}

const reportActionSchema = z
  .object({
    reportId: idSchema,
    action: z.enum(["in_bearbeitung", "close", "warn", "ban"]),
    reason: reasonSchema,
    durationHours: z.number().int().min(1).max(24 * 90).optional(),
  })
  .strict();

/**
 * Schnellaktionen: Verwarnen und Sperren laufen über die bestehenden Moderations-Funktionen
 * (inkl. deren Audit-Einträgen). Dauerhafte Sperren gehen weiterhin nur im Spielerprofil
 * mit erneuter Passwort-Bestätigung.
 */
export async function actOnReport(raw: unknown, adminId: string, ip: string) {
  const input = parseInput(reportActionSchema, raw, "Aktion und Grund (3–240 Zeichen) sind Pflicht.");
  const report = await prisma.userReport.findUnique({
    where: { id: input.reportId },
    select: { id: true, reportedId: true, status: true },
  });
  if (!report) throw new HttpError(404, "Meldung nicht gefunden.");

  if (input.action === "warn") {
    await createWarning({ userId: report.reportedId, adminId, reason: input.reason, severity: "mittel", ip });
  }
  if (input.action === "ban") {
    await createBan({
      userId: report.reportedId,
      adminId,
      category: "Meldung",
      reason: input.reason,
      durationHours: input.durationHours ?? 24,
      permanent: false,
      ip,
    });
  }

  const nextStatus = input.action === "in_bearbeitung" ? UserReportStatus.in_bearbeitung : UserReportStatus.erledigt;
  const done = nextStatus === UserReportStatus.erledigt;
  await prisma.userReport.update({
    where: { id: report.id },
    data: {
      status: nextStatus,
      adminNote: input.reason,
      resolvedById: done ? adminId : null,
      resolvedAt: done ? new Date() : null,
    },
  });
  await writeAuditLog({
    actorId: adminId,
    action: AuditAction.user_report_updated,
    targetType: "user_report",
    targetId: report.id,
    detail: `${input.action}: ${input.reason}`,
    ipHash: hashIp(ip),
  });
  return { status: nextStatus };
}

/**
 * Kennzahlen für Spam-Verdacht. Liest nur aus Meldungen und den Rate-Limit-Zählern
 * des aktuellen Tages – keine zusätzlichen Protokolle.
 */
export async function getReportMetrics() {
  const now = Date.now();
  const since24h = new Date(now - DAY);
  const since7d = new Date(now - 7 * DAY);
  const dayIndex = Math.floor(now / DAY);

  const [openCount, last24h, heavyReporters, oftenReported, requestBuckets, searchBuckets] = await Promise.all([
    prisma.userReport.count({ where: { status: { not: UserReportStatus.erledigt } } }),
    prisma.userReport.count({ where: { createdAt: { gte: since24h } } }),
    prisma.userReport.groupBy({
      by: ["reporterId"],
      where: { createdAt: { gte: since24h }, reporterId: { not: null } },
      _count: { _all: true },
      having: { reporterId: { _count: { gte: 5 } } },
    }),
    prisma.userReport.groupBy({
      by: ["reportedId"],
      where: { createdAt: { gte: since7d } },
      _count: { _all: true },
      having: { reportedId: { _count: { gte: 3 } } },
    }),
    prisma.rateLimitBucket.findMany({
      where: { key: { startsWith: "freq:d:", endsWith: `:${dayIndex}` }, count: { gte: Math.ceil(env.FRIEND_MAX_REQUESTS_PER_DAY * 0.8) } },
      orderBy: { count: "desc" },
      take: 20,
    }),
    prisma.rateLimitBucket.findMany({
      where: { key: { startsWith: "fsearch:d:", endsWith: `:${dayIndex}` }, count: { gte: Math.ceil(env.FRIEND_SEARCH_PER_DAY * 0.8) } },
      orderBy: { count: "desc" },
      take: 20,
    }),
  ]);

  const subjectOf = (key: string) => key.split(":")[2] ?? "";
  const ids = [
    ...heavyReporters.map((row) => row.reporterId!),
    ...oftenReported.map((row) => row.reportedId),
    ...requestBuckets.map((row) => subjectOf(row.key)),
    ...searchBuckets.map((row) => subjectOf(row.key)),
  ];
  const users = ids.length
    ? await prisma.user.findMany({ where: { id: { in: [...new Set(ids)] } }, select: { id: true, username: true, status: true } })
    : [];
  const byId = new Map(users.map((user) => [user.id, user]));
  const ref = (id: string) => byId.get(id) ?? { id, username: "(unbekannt)", status: UserStatus.deleted };

  return {
    open: openCount,
    last24h,
    heavyReporters: heavyReporters.map((row) => ({ user: ref(row.reporterId!), count: row._count._all })),
    oftenReported: oftenReported.map((row) => ({ user: ref(row.reportedId), count: row._count._all })),
    manyFriendRequestsToday: requestBuckets.map((row) => ({ user: ref(subjectOf(row.key)), count: row.count })),
    manySearchesToday: searchBuckets.map((row) => ({ user: ref(subjectOf(row.key)), count: row.count })),
  };
}

/** Erledigte Meldungen nach Frist löschen; offene bleiben, bis sie bearbeitet sind. */
export async function cleanupReports() {
  const cutoff = new Date(Date.now() - env.REPORT_RETENTION_DAYS * DAY);
  await prisma.userReport.deleteMany({
    where: { status: UserReportStatus.erledigt, resolvedAt: { lt: cutoff } },
  });
}
