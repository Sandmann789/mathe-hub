import { env } from "../config/env.js";

export function getSessionCookieName(): string {
  // Das __Host- Prefix funktioniert nur mit Secure-Cookies auf HTTPS.
  // Lokal auf http://localhost darf der Browser solche Cookies sonst verwerfen.
  if (!env.COOKIE_SECURE && env.SESSION_COOKIE_NAME.startsWith("__Host-")) {
    return env.SESSION_COOKIE_NAME.replace("__Host-", "");
  }

  return env.SESSION_COOKIE_NAME;
}
