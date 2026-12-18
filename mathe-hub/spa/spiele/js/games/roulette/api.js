/** Roulette-API: CSRF und Idempotency wie im restlichen SPA. */

function getCsrfToken() {
  const csrfCookie = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith("mathehub-csrf="));
  return csrfCookie ? decodeURIComponent(csrfCookie.split("=")[1]) : "";
}

async function parseJson(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || "Roulette-Anfrage fehlgeschlagen.");
    error.code = data.code;
    error.status = response.status;
    throw error;
  }
  return data;
}

/** Öffentliche Tisch-/Chip-/Limits-Config. */
export async function fetchRouletteConfig() {
  const response = await fetch("/api/casino/roulette/config", {
    credentials: "same-origin",
  });
  return parseJson(response);
}

/** Letzte Runde des Spielers (oder null). */
export async function fetchLastRound() {
  const response = await fetch("/api/casino/roulette/last", {
    credentials: "same-origin",
  });
  return parseJson(response);
}

/**
 * Spielt eine Runde. Ergebnis kommt ausschließlich vom Server.
 * @param {{ bets: Array<{ type: string, numbers: number[], amount: number }>, idempotencyKey: string }} body
 */
export async function playRoulette(body) {
  const response = await fetch("/api/casino/roulette/play", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      "x-csrf-token": getCsrfToken(),
    },
    body: JSON.stringify(body),
  });
  return parseJson(response);
}

/** Kurzer, ausreichend langer Idempotency-Key (8–120 Zeichen). */
export function createIdempotencyKey() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `rou-${crypto.randomUUID()}`;
  }
  return `rou-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
