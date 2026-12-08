function getCsrfToken() {
  const csrfCookie = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith("mathehub-csrf="));

  return csrfCookie ? decodeURIComponent(csrfCookie.split("=")[1]) : "";
}

const state = {
  currentView: "overview",
  searchTimer: null,
  liveTimer: null,
  playersPage: 1,
  playerFilters: {
    query: "",
    status: "alle",
  },
  selectedPlayerId: null,
  currentProfileTab: "overview",
  reauthToken: "",
};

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

function createActionButton(label, onClick, variant = "secondary") {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `button ${variant}`;
  button.textContent = label;
  button.addEventListener("click", onClick);
  return button;
}

function setEmptyRow(tbody, columns, message) {
  const row = document.createElement("tr");
  const cell = document.createElement("td");
  cell.colSpan = columns;
  cell.textContent = message;
  row.appendChild(cell);
  tbody.appendChild(row);
}

function renderOverviewCards(cards) {
  const target = document.getElementById("overview-cards");
  target.textContent = "";

  const entries = [
    ["Spieler gesamt", cards.playersTotal],
    ["Jetzt online", cards.onlineNow],
    ["Heute neu", cards.todayNew],
    ["Aktive Sperren", cards.activeBans],
  ];

  for (const [label, value] of entries) {
    const card = document.createElement("section");
    card.className = "card stat-card";

    const title = document.createElement("p");
    title.textContent = label;
    card.appendChild(title);

    const strong = document.createElement("strong");
    strong.className = "stat-value";
    strong.textContent = String(value);
    card.appendChild(strong);

    target.appendChild(card);
  }
}

function renderRecentActions(items) {
  const tbody = document.getElementById("overview-actions-body");
  tbody.textContent = "";

  if (!items.length) {
    setEmptyRow(tbody, 4, "Noch keine Admin-Aktionen vorhanden.");
    return;
  }

  for (const item of items) {
    const row = document.createElement("tr");
    for (const value of [
      item.action,
      item.actor,
      item.detail || "-",
      new Date(item.createdAt).toLocaleString("de-DE"),
    ]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    }
    tbody.appendChild(row);
  }
}

function renderChartPlaceholder(targetId, series) {
  const target = document.getElementById(targetId);
  if (!target) {
    return;
  }

  target.textContent = "";

  const summary = document.createElement("p");
  summary.textContent = `${series.length} Datenpunkte vorbereitet`;
  target.appendChild(summary);
}

function fillKeys(keys) {
  const tbody = document.getElementById("key-table");
  tbody.textContent = "";

  if (!keys.length) {
    setEmptyRow(tbody, 5, "Keine Schlüssel gefunden.");
    return;
  }

  for (const key of keys) {
    const row = document.createElement("tr");
    const revokeCell = document.createElement("td");

    for (const value of [
      key.label,
      key.status,
      key.usedBy || "-",
      new Date(key.createdAt).toLocaleString("de-DE"),
    ]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    }

    if (key.status === "offen" || key.status === "open") {
      revokeCell.appendChild(
        createActionButton("Widerrufen", async () => {
          await api(`/api/admin/keys/${key.id}/revoke`, { method: "POST" });
          await loadKeys();
          await loadOverview();
        }, "danger"),
      );
    } else {
      revokeCell.textContent = "-";
    }

    row.appendChild(revokeCell);
    tbody.appendChild(row);
  }
}

function fillLogs(items) {
  const tbody = document.getElementById("logs-table-body");
  tbody.textContent = "";

  if (!items.length) {
    setEmptyRow(tbody, 5, "Noch keine Einträge vorhanden.");
    return;
  }

  for (const item of items) {
    const row = document.createElement("tr");
    for (const value of [
      item.action,
      item.actor,
      item.targetType || "-",
      item.detail || "-",
      new Date(item.createdAt).toLocaleString("de-DE"),
    ]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    }
    tbody.appendChild(row);
  }
}

function renderSearchResults(items) {
  const card = document.getElementById("search-results-card");
  const tbody = document.getElementById("search-results-body");
  tbody.textContent = "";

  if (!items.length) {
    card.classList.add("hidden");
    return;
  }

  card.classList.remove("hidden");

  for (const item of items) {
    const row = document.createElement("tr");
    if (item.type === "spieler") {
      row.className = "clickable-row";
      row.addEventListener("click", async () => {
        switchView("players");
        refreshLivePolling();
        await loadPlayers();
        await loadPlayerProfile(item.id);
      });
    }

    for (const value of [item.type, item.title, item.subtitle || "-"]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    }
    tbody.appendChild(row);
  }
}

function renderPresenceLive(items) {
  const tbody = document.getElementById("presence-live-body");
  tbody.textContent = "";

  if (!items.length) {
    setEmptyRow(tbody, 5, "Gerade ist niemand online.");
    return;
  }

  for (const item of items) {
    const row = document.createElement("tr");
    const activity = item.currentGame
      ? `Spiel: ${item.currentGame}`
      : item.area;

    for (const value of [
      item.username,
      item.status,
      activity,
      item.onlineSince ? new Date(item.onlineSince).toLocaleString("de-DE") : "-",
      item.deviceType,
    ]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    }

    tbody.appendChild(row);
  }
}

function renderPresenceOffline(items) {
  const tbody = document.getElementById("presence-offline-body");
  tbody.textContent = "";

  if (!items.length) {
    setEmptyRow(tbody, 4, "Keine Offline-Spieler gefunden.");
    return;
  }

  for (const item of items) {
    const row = document.createElement("tr");
    for (const value of [
      item.username,
      item.lastSeenRelative,
      item.lastSeenAbsolute
        ? new Date(item.lastSeenAbsolute).toLocaleString("de-DE")
        : "-",
      item.deviceType,
    ]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    }
    tbody.appendChild(row);
  }
}

function renderModerationOverview(data) {
  const tbody = document.getElementById("moderation-table-body");
  tbody.textContent = "";

  const rows = [
    ...data.warnings.map((item) => [
      "Verwarnung",
      item.username,
      item.reason,
      item.admin,
      new Date(item.createdAt).toLocaleString("de-DE"),
    ]),
    ...data.bans.map((item) => [
      item.permanent ? "Bann" : "Sperre",
      item.username,
      item.reason,
      item.admin,
      new Date(item.createdAt).toLocaleString("de-DE"),
    ]),
    ...(data.mutes || []).map((item) => [
      "Mute",
      item.username,
      item.reason,
      item.admin,
      new Date(item.createdAt).toLocaleString("de-DE"),
    ]),
  ];

  if (!rows.length) {
    setEmptyRow(tbody, 5, "Keine aktiven Moderationseinträge.");
    return;
  }

  for (const values of rows) {
    const row = document.createElement("tr");
    for (const value of values) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    }
    tbody.appendChild(row);
  }
}

function renderEconomyOverview(data) {
  const summary = document.getElementById("economy-summary");
  summary.textContent = "";
  summary.append(
    Object.assign(document.createElement("p"), {
      textContent: `Coins im Umlauf: ${data.totals.coins}`,
    }),
    Object.assign(document.createElement("p"), {
      textContent: `Gems im Umlauf: ${data.totals.gems}`,
    }),
  );

  const tbody = document.getElementById("economy-table-body");
  tbody.textContent = "";

  if (!data.transactions.length) {
    setEmptyRow(tbody, 5, "Noch keine Buchungen vorhanden.");
    return;
  }

  for (const item of data.transactions) {
    const row = document.createElement("tr");
    for (const value of [
      item.username,
      item.assetType,
      String(item.delta),
      String(item.balanceAfter),
      item.reason,
    ]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    }
    tbody.appendChild(row);
  }

  const itemsBody = document.getElementById("items-table-body");
  itemsBody.textContent = "";
  if (!data.items || !data.items.length) {
    setEmptyRow(itemsBody, 4, "Noch keine Items vorhanden.");
    return;
  }

  for (const item of data.items) {
    const row = document.createElement("tr");
    for (const value of [
      item.name,
      item.rarity,
      item.description,
      item.active ? "aktiv" : "deaktiviert",
    ]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    }
    itemsBody.appendChild(row);
  }
}

function renderPlayerRows(items) {
  const tbody = document.getElementById("players-table-body");
  tbody.textContent = "";

  if (!items.length) {
    setEmptyRow(tbody, 7, "Keine Spieler gefunden.");
    return;
  }

  for (const item of items) {
    const row = document.createElement("tr");
    row.className = "clickable-row";
    row.addEventListener("click", () => {
      loadPlayerProfile(item.id).catch((error) => console.error(error));
    });

    for (const value of [
      item.username,
      item.status,
      item.lastSeenAt ? new Date(item.lastSeenAt).toLocaleString("de-DE") : "-",
      item.registrationLabel || "-",
      String(item.coins),
      String(item.gems),
      String(item.warnings),
    ]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    }

    tbody.appendChild(row);
  }
}

function renderProfileStats(profile) {
  const target = document.getElementById("player-profile-stats");
  target.textContent = "";

  const entries = [
    ["Coins", profile.wallet.coins],
    ["Gems", profile.wallet.gems],
    ["Spielzeit (Min)", profile.totalPlaytimeMinutes],
    ["Logins", profile.loginCount],
    ["Verwarnungen", profile.warningsCount],
  ];

  for (const [label, value] of entries) {
    const card = document.createElement("section");
    card.className = "card stat-card";
    const title = document.createElement("p");
    title.textContent = label;
    const strong = document.createElement("strong");
    strong.className = "stat-value";
    strong.textContent = String(value);
    card.append(title, strong);
    target.appendChild(card);
  }
}

function renderKeyValueRows(targetId, rows) {
  const tbody = document.getElementById(targetId);
  tbody.textContent = "";
  for (const [label, value] of rows) {
    const row = document.createElement("tr");
    const labelCell = document.createElement("th");
    labelCell.textContent = label;
    const valueCell = document.createElement("td");
    valueCell.textContent = value;
    row.append(labelCell, valueCell);
    tbody.appendChild(row);
  }
}

function renderActivity(items) {
  const tbody = document.getElementById("player-activity-body");
  tbody.textContent = "";
  if (!items.length) {
    setEmptyRow(tbody, 3, "Noch keine Aktivität vorhanden.");
    return;
  }

  for (const item of items) {
    const row = document.createElement("tr");
    for (const value of [
      item.type,
      item.detail,
      new Date(item.createdAt).toLocaleString("de-DE"),
    ]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    }
    tbody.appendChild(row);
  }
}

function renderSimpleRows(targetId, rows, emptyMessage) {
  const tbody = document.getElementById(targetId);
  tbody.textContent = "";
  if (!rows.length) {
    const columns = targetId === "player-sessions-body" ? 3 : 5;
    setEmptyRow(tbody, columns, emptyMessage);
    return;
  }

  for (const values of rows) {
    const row = document.createElement("tr");
    for (const value of values) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    }
    tbody.appendChild(row);
  }
}

function switchProfileTab(tab) {
  state.currentProfileTab = tab;
  for (const button of document.querySelectorAll("[data-profile-tab]")) {
    button.classList.toggle("is-active", button.dataset.profileTab === tab);
  }
  for (const section of document.querySelectorAll("[data-profile-view]")) {
    section.classList.toggle("hidden", section.dataset.profileView !== tab);
  }
}

function switchView(view) {
  state.currentView = view;

  for (const button of document.querySelectorAll("[data-view-target]")) {
    button.classList.toggle("is-active", button.dataset.viewTarget === view);
  }

  for (const section of document.querySelectorAll("[data-view]")) {
    section.classList.toggle("hidden", section.dataset.view !== view);
  }
}

async function loadOverview() {
  const data = await api("/api/admin/overview");
  renderOverviewCards(data.cards);
  renderRecentActions(data.recentActions);
}

async function loadKeys() {
  const data = await api("/api/admin/keys?page=1&pageSize=20");
  fillKeys(data.items);
}

async function loadLogs() {
  const data = await api("/api/admin/logs?page=1&pageSize=20");
  fillLogs(data.items);
}

async function loadPresence() {
  const [live, offline] = await Promise.all([
    api("/api/admin/presence/live"),
    api("/api/admin/presence/offline"),
  ]);
  renderPresenceLive(live.items);
  renderPresenceOffline(offline.items);
}

function refreshLivePolling() {
  if (state.liveTimer) {
    window.clearInterval(state.liveTimer);
    state.liveTimer = null;
  }

  if (state.currentView === "live") {
    state.liveTimer = window.setInterval(() => {
      loadPresence().catch((error) => console.error(error));
    }, 10_000);
  }
}

async function loadCurrentView() {
  if (state.currentView === "overview") {
    await loadOverview();
    return;
  }

  if (state.currentView === "keys") {
    await loadKeys();
    return;
  }

  if (state.currentView === "live") {
    await loadPresence();
    return;
  }

  if (state.currentView === "players") {
    await loadPlayers();
    return;
  }

  if (state.currentView === "moderation") {
    await loadModeration();
    return;
  }

  if (state.currentView === "economy") {
    await loadEconomy();
    return;
  }

  if (state.currentView === "logs") {
    await loadLogs();
    return;
  }

  if (state.currentView === "settings") {
    await loadSettings();
    return;
  }

  if (state.currentView === "legal") {
    await loadLegal();
  }
}

async function loadLegal() {
  const data = await api("/api/admin/legal");
  const overview = data.overview;
  renderKeyValueRows("legal-meta-body", [
    ["Nutzungsbedingungen", overview.termsVersion],
    ["Datenschutz", overview.privacyVersion],
    ["Altersgrenze", overview.minAgePlaceholder],
    ["Casino-Flag", overview.casinoFeature.enabled ? "an" : "aus"],
    ["Aktivität behalten", `${overview.activityRetentionDays} Tage`],
    ["Login-Versuche behalten", `${overview.loginAttemptRetentionDays} Tage`],
    ["Audit behalten", `${overview.auditRetentionDays} Tage`],
  ]);

  const list = document.getElementById("legal-placeholders");
  list.textContent = "";
  for (const item of overview.placeholders) {
    const li = document.createElement("li");
    li.textContent = item;
    list.appendChild(li);
  }

  const tbody = document.getElementById("legal-requests-body");
  tbody.textContent = "";
  if (!data.requests.length) {
    setEmptyRow(tbody, 6, "Keine Anfragen.");
    return;
  }

  for (const row of data.requests) {
    const tr = document.createElement("tr");
    for (const value of [
      new Date(row.createdAt).toLocaleString("de-DE"),
      new Date(row.dueAt).toLocaleDateString("de-DE"),
      row.type,
      row.status,
      row.user?.username || row.usernameHint || "-",
    ]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      tr.appendChild(cell);
    }

    const action = document.createElement("td");
    if (row.status === "offen" || row.status === "in_bearbeitung") {
      action.appendChild(
        createActionButton("Erledigt", async () => {
          await api(`/api/admin/legal/requests/${row.id}`, {
            method: "POST",
            body: JSON.stringify({ status: "erledigt" }),
          });
          await loadLegal();
        }),
      );
    } else {
      action.textContent = "-";
    }
    tr.appendChild(action);
    tbody.appendChild(tr);
  }
}

async function loadSettings() {
  const data = await api("/api/admin/settings");
  renderKeyValueRows("settings-account-body", [
    ["Username", data.account.username],
    ["2FA aktiv", data.account.totpEnabled ? "ja" : "nein"],
    ["Backup-Codes übrig", String(data.account.backupCodesLeft)],
    [
      "Letzter Login",
      data.account.lastLogin
        ? new Date(data.account.lastLogin).toLocaleString("de-DE")
        : "-",
    ],
  ]);
  renderKeyValueRows("settings-system-body", [
    ["Umgebung", data.system.nodeEnv],
    ["App-URL", data.system.appOrigin],
    ["Secure-Cookies", data.system.cookieSecure ? "an" : "aus"],
    ["HSTS", data.system.hstsEnabled ? "an" : "aus"],
    ["Admin Idle", `${data.system.adminIdleMinutes} Min`],
    ["Admin absolut", `${data.system.adminAbsoluteHours} Std`],
    ["Spieler Idle", `${data.system.userIdleDays} Tage`],
    ["Spieler absolut", `${data.system.userAbsoluteDays} Tage`],
    ["Aktivität behalten", `${data.system.activityRetentionDays} Tage`],
    ["Login-Sperre ab", `${data.system.loginLockThreshold} Fehlversuchen`],
    ["Spieler gesamt", String(data.system.playersTotal)],
    ["Offene Schlüssel", String(data.system.openKeys)],
  ]);

  const tbody = document.getElementById("settings-sessions-body");
  tbody.textContent = "";
  if (!data.sessions.length) {
    setEmptyRow(tbody, 4, "Keine aktiven Sessions.");
    return;
  }

  for (const session of data.sessions) {
    const row = document.createElement("tr");
    for (const value of [
      new Date(session.createdAt).toLocaleString("de-DE"),
      new Date(session.lastSeenAt).toLocaleString("de-DE"),
      session.userAgent || "-",
    ]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    }

    const actionCell = document.createElement("td");
    actionCell.appendChild(
      createActionButton("Beenden", async () => {
        await api(`/api/admin/sessions/${session.id}/revoke`, { method: "POST" });
        await loadSettings();
      }, "danger"),
    );
    row.appendChild(actionCell);
    tbody.appendChild(row);
  }
}

async function loadPlayers() {
  const params = new URLSearchParams({
    page: String(state.playersPage),
    pageSize: "20",
    query: state.playerFilters.query,
    status: state.playerFilters.status,
  });
  const data = await api(`/api/admin/players?${params.toString()}`);
  renderPlayerRows(data.items);
}

async function loadPlayerProfile(playerId) {
  state.selectedPlayerId = playerId;
  const [profile, activity] = await Promise.all([
    api(`/api/admin/players/${playerId}`),
    api(`/api/admin/players/${playerId}/activity?page=1&pageSize=20`),
  ]);

  document.getElementById("player-profile-empty").classList.add("hidden");
  document.getElementById("player-profile-panel").classList.remove("hidden");
  document.getElementById("player-profile-name").textContent = profile.username;
  document.getElementById("player-profile-meta").textContent =
    `${profile.status} | ID ${profile.id} | registriert ${new Date(profile.createdAt).toLocaleString("de-DE")}`;

  for (const formId of ["warning-form", "note-form", "ban-form", "mute-form", "economy-form"]) {
    const field = document.querySelector(`#${formId} [name="userId"]`);
    if (field) {
      field.value = profile.id;
    }
  }

  renderProfileStats(profile);
  renderKeyValueRows("player-profile-overview", [
    ["Label", profile.registrationLabel || "-"],
    ["Letzter Login", profile.lastLogin ? new Date(profile.lastLogin).toLocaleString("de-DE") : "-"],
    ["Aktueller Bereich", profile.currentArea || "-"],
    ["Aktuelles Spiel", profile.currentGame || "-"],
  ]);
  renderActivity(activity.items);
  renderSimpleRows(
    "player-moderation-body",
    [
      ...profile.warnings.map((item) => [
        `Verwarnung (${item.severity})`,
        item.reason,
        item.admin,
        item.state,
        new Date(item.createdAt).toLocaleString("de-DE"),
      ]),
      ...profile.bans.map((item) => [
        `Sperre (${item.category})`,
        item.reason,
        item.admin,
        item.state,
        new Date(item.createdAt).toLocaleString("de-DE"),
      ]),
    ],
    "Noch keine Moderationseinträge vorhanden.",
  );
  renderSimpleRows(
    "player-economy-body",
    profile.economy.map((item) => [
      item.assetType,
      String(item.delta),
      String(item.balanceAfter),
      item.reason,
      new Date(item.createdAt).toLocaleString("de-DE"),
    ]),
    "Noch keine Economy-Einträge vorhanden.",
  );
  renderSimpleRows(
    "player-sessions-body",
    profile.sessions.map((item) => [
      new Date(item.createdAt).toLocaleString("de-DE"),
      new Date(item.lastSeenAt).toLocaleString("de-DE"),
      item.userAgent || "-",
    ]),
    "Keine aktiven Sessions vorhanden.",
  );
  switchProfileTab(state.currentProfileTab);
}

async function loadModeration() {
  renderModerationOverview(await api("/api/admin/moderation"));
}

async function loadEconomy() {
  renderEconomyOverview(await api("/api/admin/economy"));
}

document.getElementById("key-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const status = document.getElementById("key-form-status");
  const resultBox = document.getElementById("new-key-result");
  const values = Object.fromEntries(new FormData(form).entries());

  try {
    status.textContent = "Erzeuge Schlüssel...";
    const result = await api("/api/admin/keys", {
      method: "POST",
      body: JSON.stringify(values),
    });

    resultBox.classList.remove("hidden");
    resultBox.textContent = "";
    const title = document.createElement("h3");
    title.textContent = "Neuer Registrierungsschlüssel";
    resultBox.appendChild(title);

    const warning = document.createElement("p");
    warning.textContent =
      "Wichtig: Dieser Schlüssel wird nur jetzt angezeigt. Danach ist nur noch sein Hash gespeichert.";
    resultBox.appendChild(warning);

    const keyText = document.createElement("code");
    keyText.textContent = result.key;
    resultBox.appendChild(keyText);

    const copyButton = createActionButton("Kopieren", async () => {
      await navigator.clipboard.writeText(result.key);
    }, "primary");
    resultBox.appendChild(copyButton);

    status.textContent = "Schlüssel erstellt.";
    form.reset();
    await loadKeys();
    await loadOverview();
  } catch (error) {
    status.textContent = error.message;
  }
});

for (const button of document.querySelectorAll("[data-view-target]")) {
  button.addEventListener("click", async () => {
    switchView(button.dataset.viewTarget);
    refreshLivePolling();
    await loadCurrentView().catch((error) => console.error(error));
  });
}

document.getElementById("admin-global-search").addEventListener("input", () => {
  clearTimeout(state.searchTimer);
  state.searchTimer = window.setTimeout(async () => {
    const query = document.getElementById("admin-global-search").value.trim();

    if (!query) {
      renderSearchResults([]);
      return;
    }

    const data = await api(`/api/admin/search?query=${encodeURIComponent(query)}&page=1&pageSize=8`);
    renderSearchResults(data.items);
  }, 250);
});

document.getElementById("refresh-dashboard").addEventListener("click", () => {
  loadCurrentView().catch((error) => console.error(error));
});

document.getElementById("players-filter-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(event.currentTarget).entries());
  state.playersPage = 1;
  state.playerFilters.query = String(values.query || "").trim();
  state.playerFilters.status = String(values.status || "alle");
  await loadPlayers();
});

document.getElementById("reauth-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = document.getElementById("reauth-form-status");
  const values = Object.fromEntries(new FormData(event.currentTarget).entries());

  try {
    const result = await api("/api/admin/reauth", {
      method: "POST",
      body: JSON.stringify(values),
    });
    state.reauthToken = result.token;
    status.textContent = "Re-Auth gespeichert.";
  } catch (error) {
    status.textContent = error.message;
  }
});

document.getElementById("warning-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = document.getElementById("warning-form-status");
  const values = Object.fromEntries(new FormData(event.currentTarget).entries());

  try {
    await api("/api/admin/moderation/warnings", {
      method: "POST",
      body: JSON.stringify(values),
    });
    status.textContent = "Verwarnung gespeichert.";
    event.currentTarget.reset();
    await loadModeration();
  } catch (error) {
    status.textContent = error.message;
  }
});

document.getElementById("note-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = document.getElementById("note-form-status");
  const values = Object.fromEntries(new FormData(event.currentTarget).entries());

  try {
    await api("/api/admin/moderation/notes", {
      method: "POST",
      body: JSON.stringify(values),
    });
    status.textContent = "Notiz gespeichert.";
    event.currentTarget.reset();
  } catch (error) {
    status.textContent = error.message;
  }
});

document.getElementById("mute-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = document.getElementById("mute-form-status");
  const values = Object.fromEntries(new FormData(event.currentTarget).entries());

  try {
    await api("/api/admin/moderation/mutes", {
      method: "POST",
      body: JSON.stringify({
        ...values,
        durationHours: Number(values.durationHours || 1),
      }),
    });
    status.textContent = "Stummschaltung gespeichert.";
    event.currentTarget.reset();
    await loadModeration();
  } catch (error) {
    status.textContent = error.message;
  }
});

document.getElementById("ban-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = document.getElementById("ban-form-status");
  const values = Object.fromEntries(new FormData(event.currentTarget).entries());

  try {
    await api("/api/admin/moderation/bans", {
      method: "POST",
      body: JSON.stringify({
        ...values,
        permanent: Boolean(values.permanent),
        reauthToken: state.reauthToken || undefined,
      }),
    });
    status.textContent = "Sperre gespeichert.";
    event.currentTarget.reset();
    await loadModeration();
  } catch (error) {
    status.textContent = error.message;
  }
});

document.getElementById("economy-bulk-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = document.getElementById("economy-bulk-form-status");
  const values = Object.fromEntries(new FormData(event.currentTarget).entries());
  const targetUserIds = String(values.targetUserIds || "")
    .split(/\s+/)
    .map((entry) => entry.trim())
    .filter(Boolean);

  try {
    const result = await api("/api/admin/economy/bulk-adjust", {
      method: "POST",
      body: JSON.stringify({
        assetType: values.assetType,
        mode: values.mode,
        amount: Number(values.amount || 0),
        reason: values.reason,
        targetUserIds,
        idempotencyKey: crypto.randomUUID(),
      }),
    });
    status.textContent = `Massenbuchung gespeichert (${result.affected} Spieler).`;
    event.currentTarget.reset();
    await loadEconomy();
  } catch (error) {
    status.textContent = error.message;
  }
});

document.getElementById("item-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = document.getElementById("item-form-status");
  const values = Object.fromEntries(new FormData(event.currentTarget).entries());

  try {
    await api("/api/admin/items", {
      method: "POST",
      body: JSON.stringify({
        ...values,
        stackable: Boolean(values.stackable),
      }),
    });
    status.textContent = "Item angelegt.";
    event.currentTarget.reset();
    await loadEconomy();
  } catch (error) {
    status.textContent = error.message;
  }
});

document.getElementById("economy-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = document.getElementById("economy-form-status");
  const values = Object.fromEntries(new FormData(event.currentTarget).entries());

  try {
    await api("/api/admin/economy/adjust", {
      method: "POST",
      body: JSON.stringify({
        ...values,
        amount: Number(values.amount || 0),
        idempotencyKey: crypto.randomUUID(),
      }),
    });
    status.textContent = "Buchung gespeichert.";
    event.currentTarget.reset();
    await loadEconomy();
  } catch (error) {
    status.textContent = error.message;
  }
});

for (const button of document.querySelectorAll("[data-profile-tab]")) {
  button.addEventListener("click", () => {
    switchProfileTab(button.dataset.profileTab);
  });
}

document.getElementById("settings-reauth-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = document.getElementById("settings-reauth-status");
  const values = Object.fromEntries(new FormData(event.currentTarget).entries());

  try {
    const result = await api("/api/admin/reauth", {
      method: "POST",
      body: JSON.stringify(values),
    });
    state.reauthToken = result.token;
    status.textContent = "Re-Auth gespeichert.";
  } catch (error) {
    status.textContent = error.message;
  }
});

document.getElementById("settings-password-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = document.getElementById("settings-password-status");
  const values = Object.fromEntries(new FormData(event.currentTarget).entries());

  try {
    await api("/api/admin/settings/password", {
      method: "POST",
      body: JSON.stringify({
        ...values,
        reauthToken: state.reauthToken || undefined,
      }),
    });
    status.textContent = "Passwort geändert.";
    event.currentTarget.reset();
    state.reauthToken = "";
  } catch (error) {
    status.textContent = error.message;
  }
});

document.getElementById("settings-backup-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = document.getElementById("settings-backup-status");
  const resultBox = document.getElementById("settings-backup-result");

  try {
    const result = await api("/api/admin/settings/backup-codes", {
      method: "POST",
      body: JSON.stringify({
        reauthToken: state.reauthToken || undefined,
      }),
    });

    resultBox.classList.remove("hidden");
    resultBox.textContent = "";
    const title = document.createElement("h3");
    title.textContent = "Neue Backup-Codes";
    resultBox.appendChild(title);

    const warning = document.createElement("p");
    warning.textContent =
      "Wichtig: Diese Codes werden nur jetzt angezeigt. Speichere sie sicher.";
    resultBox.appendChild(warning);

    for (const code of result.backupCodes) {
      const line = document.createElement("code");
      line.textContent = code;
      resultBox.appendChild(line);
    }

    status.textContent = "Backup-Codes erzeugt.";
    state.reauthToken = "";
    await loadSettings();
  } catch (error) {
    status.textContent = error.message;
  }
});

document.getElementById("logout-button").addEventListener("click", async () => {
  await api("/api/logout", { method: "POST" });
  window.location.href = "/login";
});

loadOverview().catch((error) => console.error(error));
refreshLivePolling();
