import type { NextFunction, Request, Response } from "express";
import { SessionType, UserRole, UserStatus, type Session, type User } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import { env } from "../config/env.js";
import { hashValue } from "../security/crypto.js";
import { getSessionCookieName } from "../security/cookies.js";
import { span } from "../perf/timing.js";
import { runInBackground } from "../services/system/backgroundTasks.js";
import {
  getCachedSession,
  invalidateCachedSession,
  setCachedSession,
} from "./sessionCache.js";

type AuthUser = Pick<
  User,
  "id" | "username" | "role" | "status" | "termsVersion" | "privacyVersion"
>;
type LoadedSession = Pick<
  Session,
  | "id"
  | "userId"
  | "type"
  | "persistent"
  | "csrfToken"
  | "expiresAt"
  | "absoluteExpiresAt"
  | "lastSeenAt"
> & { user: AuthUser };

declare global {
  namespace Express {
    interface Request {
      authSession?: LoadedSession;
      authUser?: AuthUser;
      clientIp?: string;
      /** Nur bei /api/internal/* gesetzt (für die HMAC-Prüfung) */
      rawBody?: string;
    }
  }
}

export function attachClientIp(request: Request, _response: Response, next: NextFunction) {
  request.clientIp = request.ip || request.socket.remoteAddress || "0.0.0.0";
  next();
}

/** lastSeenAt/expiresAt höchstens einmal pro Minute schreiben (statt bei jeder Anfrage). */
const SESSION_TOUCH_INTERVAL_MS = 60_000;

const sessionSelect = {
  id: true,
  userId: true,
  type: true,
  persistent: true,
  csrfToken: true,
  expiresAt: true,
  absoluteExpiresAt: true,
  lastSeenAt: true,
  revokedAt: true,
  user: {
    select: {
      id: true,
      username: true,
      role: true,
      status: true,
      termsVersion: true,
      privacyVersion: true,
    },
  },
} as const;

export async function loadSession(request: Request, response: Response, next: NextFunction) {
  const sessionToken = request.cookies[getSessionCookieName()];
  if (!sessionToken) {
    next();
    return;
  }
  try {
    await span("session", () => resolveSession(request, response, sessionToken));
    next();
  } catch (error) {
    // Ohne diesen Pfad hinge die Anfrage bei einem DB-Fehler bis zum Function-Timeout.
    next(error);
  }
}

async function resolveSession(request: Request, response: Response, sessionToken: string) {
  const sessionHash = hashValue(sessionToken);
  const readOnly = request.method === "GET" || request.method === "HEAD";

  if (readOnly) {
    const cached = getCachedSession<LoadedSession>(sessionHash);
    if (cached) {
      request.authSession = cached;
      request.authUser = cached.user;
      return;
    }
  }

  const now = new Date();
  const row = await prisma.session.findUnique({
    where: { sessionHash },
    select: sessionSelect,
  });

  if (
    !row ||
    row.revokedAt ||
    row.expiresAt <= now ||
    row.absoluteExpiresAt <= now ||
    row.user.status !== UserStatus.active
  ) {
    invalidateCachedSession(sessionHash);
    response.clearCookie(getSessionCookieName());
    return;
  }

  const { revokedAt: _revokedAt, ...session } = row;
  const loaded: LoadedSession = { ...session };

  if (now.getTime() - session.lastSeenAt.getTime() >= SESSION_TOUCH_INTERVAL_MS) {
    const idleMs =
      session.type === SessionType.admin
        ? env.ADMIN_IDLE_MINUTES * 60_000
        : env.USER_IDLE_DAYS * 24 * 60 * 60_000;
    const expiresAt = new Date(
      Math.min(now.getTime() + idleMs, session.absoluteExpiresAt.getTime()),
    );
    loaded.lastSeenAt = now;
    loaded.expiresAt = expiresAt;
    // Nur Verlängerung der Leerlaufzeit; revokedAt: null verhindert, dass ein
    // inzwischen widerrufener Eintrag angefasst wird.
    runInBackground("session:touch", () =>
      prisma.session.updateMany({
        where: { id: session.id, revokedAt: null },
        data: { lastSeenAt: now, expiresAt },
      }),
    );
  }

  if (session.type !== SessionType.admin) {
    setCachedSession(sessionHash, loaded);
  }

  request.authSession = loaded;
  request.authUser = loaded.user;
}

export function requireAuth(request: Request, response: Response, next: NextFunction) {
  if (!request.authUser || !request.authSession) {
    response.redirect("/login");
    return;
  }

  next();
}

export function requireAdmin(request: Request, response: Response, next: NextFunction) {
  if (!request.authUser || !request.authSession) {
    response.status(404).send("Nicht gefunden");
    return;
  }

  if (
    request.authUser.role !== UserRole.admin ||
    request.authSession.type !== SessionType.admin
  ) {
    response.status(403).send("Zugriff verweigert");
    return;
  }

  next();
}

export function requireUser(request: Request, response: Response, next: NextFunction) {
  if (!request.authUser || !request.authSession) {
    response.redirect("/login");
    return;
  }

  if (request.authUser.role !== UserRole.user) {
    response.redirect("/admin");
    return;
  }

  next();
}
