import type { Request, Response, NextFunction } from "express";
import { randomBytes } from "node:crypto";
import { env } from "../config/env.js";

const CSRF_COOKIE_NAME = "mathehub-csrf";

/** Dateien hinter /app, bei denen kein neues CSRF-Cookie nötig ist. */
function isCacheableAppAsset(path: string): boolean {
  return (
    path.startsWith("/app/dist/") ||
    path.startsWith("/app/assets/") ||
    path.startsWith("/app/css/") ||
    path.startsWith("/app/js/")
  );
}

export function ensureCsrfCookie(request: Request, response: Response, next: NextFunction) {
  const existing =
    typeof request.cookies?.[CSRF_COOKIE_NAME] === "string"
      ? request.cookies[CSRF_COOKIE_NAME]
      : null;
  const desired = request.authSession?.csrfToken ?? existing ?? randomBytes(24).toString("base64url");

  // Gehashte App-Dateien: Cookie nur setzen, wenn es fehlt – sonst verhindert
  // Set-Cookie das Browser-Caching (private, immutable).
  if (isCacheableAppAsset(request.path) && existing === desired) {
    next();
    return;
  }

  response.cookie(CSRF_COOKIE_NAME, desired, {
    httpOnly: false,
    sameSite: "strict",
    secure: env.COOKIE_SECURE,
    path: "/",
  });

  next();
}

export function requireCsrf(request: Request, response: Response, next: NextFunction) {
  const token = request.get("x-csrf-token");
  const cookieToken = request.cookies[CSRF_COOKIE_NAME];

  if (!token || !cookieToken || token !== cookieToken) {
    response.status(403).json({ error: "Ungueltiges CSRF-Token." });
    return;
  }

  const session = request.authSession;
  if (session && token !== session.csrfToken) {
    response.status(403).json({ error: "Ungueltiges CSRF-Token." });
    return;
  }

  next();
}
