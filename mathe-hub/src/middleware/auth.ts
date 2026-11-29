import type { NextFunction, Request, Response } from "express";
import { SessionType, UserRole, UserStatus, type Session, type User } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import { env } from "../config/env.js";
import { hashValue } from "../security/crypto.js";
import { getSessionCookieName } from "../security/cookies.js";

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
    }
  }
}

export function attachClientIp(request: Request, _response: Response, next: NextFunction) {
  request.clientIp = request.ip || request.socket.remoteAddress || "0.0.0.0";
  next();
}

export async function loadSession(request: Request, response: Response, next: NextFunction) {
  const sessionToken = request.cookies[getSessionCookieName()];
  if (!sessionToken) {
    next();
    return;
  }

  const sessionHash = hashValue(sessionToken);
  const now = new Date();

  const session = await prisma.session.findUnique({
    where: { sessionHash },
    include: {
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
    },
  });

  if (
    !session ||
    session.revokedAt ||
    session.expiresAt <= now ||
    session.absoluteExpiresAt <= now ||
    session.user.status !== UserStatus.active
  ) {
    response.clearCookie(getSessionCookieName());
    next();
    return;
  }

  const idleMs =
    session.type === SessionType.admin
      ? env.ADMIN_IDLE_MINUTES * 60_000
      : env.USER_IDLE_DAYS * 24 * 60 * 60_000;
  const refreshedSession = await prisma.session.update({
    where: { id: session.id },
    data: {
      lastSeenAt: now,
      expiresAt: new Date(now.getTime() + idleMs),
    },
    include: {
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
    },
  });

  request.authSession = refreshedSession;
  request.authUser = refreshedSession.user;
  next();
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
