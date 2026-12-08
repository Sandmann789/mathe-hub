function getCsrfToken() {
  const csrfCookie = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith("mathehub-csrf="));

  return csrfCookie ? decodeURIComponent(csrfCookie.split("=")[1]) : "";
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      "x-csrf-token": getCsrfToken(),
      ...(options.headers || {}),
    },
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Anfrage fehlgeschlagen.");
  }
  return data;
}

async function sendHeartbeat() {
  await api("/api/heartbeat", {
    method: "POST",
    body: JSON.stringify({
      area: "Lobby",
      currentGame: null,
      visibility: document.hidden ? "hidden" : "active",
    }),
  });
}

async function loadWallet() {
  const response = await fetch("/api/me", { credentials: "same-origin" });
  const data = await response.json();
  const box = document.getElementById("lobby-wallet");
  if (!box) {
    return;
  }

  box.textContent = "";
  const coins = document.createElement("p");
  coins.textContent = `Coins: ${data.wallet?.coins ?? 0}`;
  const gems = document.createElement("p");
  gems.textContent = `Gems: ${data.wallet?.gems ?? 0}`;
  box.append(coins, gems);
}

async function loadAlerts() {
  const box = document.getElementById("player-alerts");
  if (!box) {
    return;
  }

  const response = await fetch("/api/player/alerts", {
    credentials: "same-origin",
  });
  const data = await response.json();

  if (!data.warnings.length && !data.activeBan) {
    box.classList.add("hidden");
    box.textContent = "";
    return;
  }

  box.classList.remove("hidden");
  box.textContent = "";

  if (data.activeBan) {
    const ban = document.createElement("p");
    ban.textContent = data.activeBan.permanent
      ? `Dein Account ist gesperrt. Grund: ${data.activeBan.reason}`
      : `Dein Account ist bis ${new Date(data.activeBan.endsAt).toLocaleString("de-DE")} gesperrt. Grund: ${data.activeBan.reason}`;
    box.appendChild(ban);
  }

  for (const warning of data.warnings) {
    const item = document.createElement("p");
    item.textContent = `Verwarnung (${warning.severity}): ${warning.reason}`;
    box.appendChild(item);
  }

  if (data.warnings.length) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "button secondary";
    button.textContent = "Hinweise als gelesen markieren";
    button.addEventListener("click", async () => {
      await api("/api/player/warnings/acknowledge", { method: "POST", body: "{}" });
      await loadAlerts();
    });
    box.appendChild(button);
  }
}

const consentForm = document.getElementById("consent-form");
if (consentForm) {
  consentForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const status = document.getElementById("consent-status");
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      const result = await api("/api/consent", {
        method: "POST",
        body: JSON.stringify({
          acceptTerms: values.acceptTerms === "on",
          acceptPrivacy: values.acceptPrivacy === "on",
        }),
      });
      window.location.href = result.redirectTo || "/konto";
    } catch (error) {
      status.textContent = error.message;
    }
  });
} else {
  const heartbeatTimer = window.setInterval(() => {
    sendHeartbeat().catch(() => {});
  }, 30_000);

  document.addEventListener("visibilitychange", () => {
    sendHeartbeat().catch(() => {});
  });

  window.addEventListener("beforeunload", () => {
    const payload = new Blob([JSON.stringify({})], { type: "application/json" });
    navigator.sendBeacon("/api/presence/offline", payload);
  });

  const logoutButton = document.getElementById("logout-button");
  if (logoutButton) {
    logoutButton.addEventListener("click", async () => {
      window.clearInterval(heartbeatTimer);
      await api("/api/logout", { method: "POST", body: "{}" });
      window.location.href = "/login";
    });
  }

  const exportButton = document.getElementById("export-data-button");
  if (exportButton) {
    exportButton.addEventListener("click", async () => {
      const data = await api("/api/me/export", { method: "POST", body: "{}" });
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "mathe-hub-datenexport.json";
      link.click();
      URL.revokeObjectURL(url);
    });
  }

  const privacyForm = document.getElementById("privacy-request-form");
  if (privacyForm) {
    privacyForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const status = document.getElementById("privacy-request-status");
      const values = Object.fromEntries(new FormData(event.currentTarget).entries());
      try {
        await api("/api/me/privacy-request", {
          method: "POST",
          body: JSON.stringify(values),
        });
        status.textContent = "Anfrage gespeichert. Frist fuer den Admin: 1 Monat.";
        event.currentTarget.reset();
      } catch (error) {
        status.textContent = error.message;
      }
    });
  }

  const deleteForm = document.getElementById("delete-account-form");
  if (deleteForm) {
    deleteForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const status = document.getElementById("delete-account-status");
      const values = Object.fromEntries(new FormData(event.currentTarget).entries());
      if (!window.confirm("Account wirklich unwiderruflich loeschen?")) {
        return;
      }
      try {
        const result = await api("/api/me/delete", {
          method: "POST",
          body: JSON.stringify(values),
        });
        window.location.href = result.redirectTo || "/login";
      } catch (error) {
        status.textContent = error.message;
      }
    });
  }

  // Wallet und Hinweise zuerst; Heartbeat erst danach, damit er den ersten Aufbau nicht blockiert.
  Promise.all([loadWallet(), loadAlerts()])
    .catch(() => {})
    .finally(() => {
      window.setTimeout(() => {
        sendHeartbeat().catch(() => {});
      }, 0);
    });
}
