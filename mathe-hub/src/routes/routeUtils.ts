import type { NextFunction, Request, Response } from "express";
import { UserRole } from "@prisma/client";
import { needsLegalReaccept } from "../services/auth/privacyService.js";

export function asyncRoute(
  handler: (request: Request, response: Response, next: NextFunction) => Promise<void>,
) {
  return (request: Request, response: Response, next: NextFunction) => {
    void handler(request, response, next).catch(next);
  };
}

export function getClientIp(request: Request): string {
  return request.clientIp ?? request.ip ?? "0.0.0.0";
}

/** Wie requireUser, aber mit JSON-Antwort statt Redirect (für fetch-Aufrufe der SPA). */
export function requireUserApi(request: Request, response: Response, next: NextFunction) {
  if (!request.authUser || !request.authSession) {
    response.status(401).json({ error: "Bitte melde dich an." });
    return;
  }
  if (request.authUser.role !== UserRole.user) {
    response.status(403).json({ error: "Nur für Spieler." });
    return;
  }
  if (needsLegalReaccept(request.authUser)) {
    response.status(403).json({ error: "Bitte bestätige zuerst die aktuellen Nutzungsbedingungen." });
    return;
  }
  next();
}

export function me(request: Request) {
  return { id: request.authUser!.id, username: request.authUser!.username };
}
