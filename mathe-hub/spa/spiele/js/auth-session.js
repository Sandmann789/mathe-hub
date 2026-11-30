function getCsrfToken() {
  const csrfCookie = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith("mathehub-csrf="));
  return csrfCookie ? decodeURIComponent(csrfCookie.split("=")[1]) : "";
}

export async function fetchSession() {
  const response = await fetch("/api/me", { credentials: "same-origin" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Sitzung konnte nicht geladen werden.");
  }
  return data;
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
