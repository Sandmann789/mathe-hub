function getCsrfToken() {
  const csrfCookie = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith("mathehub-csrf="));
  return csrfCookie ? decodeURIComponent(csrfCookie.split("=")[1]) : "";
}

const CONNECT_HINT_DELAY_MS = 700;
const MAX_ATTEMPTS = 5;

function showConnectHint() {
  let hint = document.querySelector(".connect-hint");
  if (!hint) {
    hint = document.createElement("p");
    hint.className = "connect-hint";
    hint.setAttribute("role", "status");
    hint.textContent = "Verbinde …";
    document.body.appendChild(hint);
  }
  return hint;
}

/**
 * Lädt Sitzung + Wallet. Dauert es länger (Kaltstart, Datenbank wacht auf),
 * erscheint "Verbinde …"; bei 503 wird automatisch erneut versucht.
 */
export async function fetchSession() {
  const hintTimer = window.setTimeout(showConnectHint, CONNECT_HINT_DELAY_MS);
  try {
    for (let attempt = 1; ; attempt += 1) {
      const response = await fetch("/api/me", { credentials: "same-origin" });
      const data = await response.json().catch(() => ({}));
      if (response.status === 503 && attempt < MAX_ATTEMPTS) {
        showConnectHint();
        await new Promise((resolve) => window.setTimeout(resolve, 1500));
        continue;
      }
      if (!response.ok) {
        throw new Error(data.error || "Sitzung konnte nicht geladen werden.");
      }
      return data;
    }
  } finally {
    window.clearTimeout(hintTimer);
    document.querySelector(".connect-hint")?.remove();
  }
}

export async function logoutSession() {
  const response = await fetch("/api/logout", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      "x-csrf-token": getCsrfToken(),
    },
    body: "{}",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Abmelden fehlgeschlagen.");
  }
  return data;
}
