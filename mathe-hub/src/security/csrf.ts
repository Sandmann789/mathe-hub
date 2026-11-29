import type { Request, Response, NextFunction } from "express";
import { randomBytes } from "node:crypto";
import { env } from "../config/env.js";

const CSRF_COOKIE_NAME = "mathehub-csrf";

export function ensureCsrfCookie(request: Request, response: Response, next: NextFunction) {
  const value = request.authSession?.csrfToken ?? randomBytes(24).toString("base64url");
  response.cookie(CSRF_COOKIE_NAME, value, {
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
