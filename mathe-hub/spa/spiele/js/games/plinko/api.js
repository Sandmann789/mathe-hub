/** Plinko-API: CSRF und Idempotency wie im restlichen Casino. */

function getCsrfToken() {
  const csrfCookie = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith("mathehub-csrf="));
  return csrfCookie ? decodeURIComponent(csrfCookie.split("=")[1]) : "";
}

async function parseJson(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || "Plinko-Anfrage fehlgeschlagen.");
    error.code = data.code;
    error.status = response.status;
    throw error;
  }
  return data;
}

export async function fetchPlinkoConfig() {
  const response = await fetch("/api/casino/plinko/config", {
    credentials: "same-origin",
  });
  return parseJson(response);
}

export async function fetchOpenPlinkoWagers() {
  const response = await fetch("/api/casino/plinko/open", {
    credentials: "same-origin",
  });
  return parseJson(response);
}

export async function dealPlinko(body, { keepalive = false } = {}) {
  const response = await fetch("/api/casino/plinko/deal", {
    method: "POST",
    credentials: "same-origin",
    keepalive,
    headers: {
      "Content-Type": "application/json",
      "x-csrf-token": getCsrfToken(),
    },
    body: JSON.stringify(body),
  });
  return parseJson(response);
}

export async function settlePlinko(wagerIds, { keepalive = false } = {}) {
  const response = await fetch("/api/casino/plinko/settle", {
    method: "POST",
    credentials: "same-origin",
    keepalive,
    headers: {
      "Content-Type": "application/json",
      "x-csrf-token": getCsrfToken(),
    },
    body: JSON.stringify({ wagerIds }),
  });
  return parseJson(response);
}

export function createIdempotencyKey() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `plk-${crypto.randomUUID()}`;
  }
  return `plk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
