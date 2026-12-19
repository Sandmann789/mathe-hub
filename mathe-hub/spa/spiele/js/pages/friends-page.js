import { createNode } from "../core/dom.js";
import { createTabs } from "../components/tabs.js";
import { openModal } from "../components/modal.js";
import {
  blockedList,
  blockPlayer,
  friendProfile,
  friendRequests,
  friendsList,
  leaderboard,
  leaderboardGames,
  removeFriend,
  reportPlayer,
  respondRequest,
  saveSocialSettings,
  searchPlayers,
  sendRequest,
  socialSettings,
  unblockPlayer,
  withdrawRequest,
} from "../social/api.js";
import {
  PRESENCE_LABELS,
  RELATION_LABELS,
  REPORT_REASONS,
  presenceClass,
} from "../social/labels.js";

const TABS = [
  { id: "friends", label: "Freunde" },
  { id: "requests", label: "Anfragen" },
  { id: "search", label: "Suchen" },
  { id: "blocked", label: "Blockiert" },
  { id: "settings", label: "Einstellungen" },
];

function skeletonList(count = 6) {
  const list = createNode("div", "social-list social-list--skeleton");
  for (let i = 0; i < count; i += 1) {
    list.append(createNode("div", "social-row social-row--skeleton layered"));
  }
  return list;
}

function emptyState(title, text) {
  const box = createNode("div", "social-empty layered");
  box.append(createNode("p", "social-empty-title", title));
  box.append(createNode("p", "social-empty-text", text));
  return box;
}

function errorState(message) {
  return createNode("p", "social-error", message);
}

function actionButton(label, className, onClick) {
  const button = createNode("button", `social-action layered layered-button ${className || ""}`.trim(), label);
  button.type = "button";
  button.addEventListener("click", onClick);
  return button;
}

function statusDot(status) {
  const wrap = createNode("span", `social-status ${presenceClass(status)}`);
  wrap.append(createNode("span", "social-status-dot"));
  wrap.append(document.createTextNode(PRESENCE_LABELS[status] || status));
  return wrap;
}

function confirmAction({ title, text, confirmLabel, danger = false }) {
  return new Promise((resolve) => {
    const content = createNode("div", "social-confirm");
    content.append(createNode("p", "social-confirm-text", text));
    const actions = createNode("div", "social-actions");
    const modal = openModal({ title, content });
    actions.append(
      actionButton("Abbrechen", "", () => {
        modal.close();
        resolve(false);
      }),
      actionButton(confirmLabel, danger ? "is-danger" : "", () => {
        modal.close();
        resolve(true);
      }),
    );
    content.append(actions);
  });
}

function openReportDialog(username, onDone) {
  const content = createNode("div", "social-report");
  content.append(createNode("p", "social-hint", `Du meldest „${username}“. Der Admin prüft das.`));

  const select = createNode("select", "social-select");
  select.setAttribute("aria-label", "Grund");
  for (const reason of REPORT_REASONS) {
    const option = createNode("option", "", reason.label);
    option.value = reason.id;
    select.append(option);
  }

  const textarea = createNode("textarea", "social-textarea");
  textarea.rows = 4;
  textarea.maxLength = 500;
  textarea.placeholder = "Kurz beschreiben (bei Sonstiges Pflicht) …";
  textarea.setAttribute("aria-label", "Freitext");

  const error = createNode("p", "social-error");
  error.hidden = true;

  const actions = createNode("div", "social-actions");
  const modal = openModal({ title: "Spieler melden", content });

  actions.append(
    actionButton("Abbrechen", "", () => modal.close()),
    actionButton("Melden", "is-danger", async () => {
      error.hidden = true;
      try {
        await reportPlayer({
          username,
          reason: select.value,
          message: textarea.value.trim(),
        });
        modal.close();
        onDone?.("Danke, die Meldung ist angekommen.");
      } catch (err) {
        error.textContent = err.message;
        error.hidden = false;
      }
    }),
  );

  content.append(select, textarea, error, actions);
}

function openProfileDialog(username, { onChanged } = {}) {
  const content = createNode("div", "social-profile");
  content.append(createNode("p", "social-hint", "Lade Profil …"));
  const modal = openModal({ title: username, content });

  friendProfile(username)
    .then((profile) => {
      content.replaceChildren();
      content.append(createNode("p", "social-profile-meta", `Mitglied seit ${profile.memberSince}`));
      content.append(statusDot(profile.status));

      if (profile.wallet) {
        content.append(
          createNode(
            "p",
            "social-profile-wallet",
            `${profile.wallet.coins} Coins · ${profile.wallet.gems} Gems`,
          ),
        );
      }

      if (profile.stats?.length) {
        const stats = createNode("ul", "social-profile-stats");
        for (const row of profile.stats) {
          stats.append(createNode("li", "", `${row.gameId}: ${row.metric} = ${row.value}`));
        }
        content.append(stats);
      } else {
        content.append(createNode("p", "social-hint", "Noch keine Spielstatistiken."));
      }

      if (!profile.isOwn) {
        const actions = createNode("div", "social-actions");
        actions.append(
          actionButton("Entfernen", "is-danger", async () => {
            const ok = await confirmAction({
              title: "Freundschaft beenden",
              text: `„${username}“ wirklich aus der Freundesliste entfernen?`,
              confirmLabel: "Entfernen",
              danger: true,
            });
            if (!ok) return;
            await removeFriend(username);
            modal.close();
            onChanged?.();
          }),
          actionButton("Blockieren", "is-danger", async () => {
            const ok = await confirmAction({
              title: "Spieler blockieren",
              text: `„${username}“ blockieren? Die Freundschaft endet und ihr seht euch in der Suche nicht mehr.`,
              confirmLabel: "Blockieren",
              danger: true,
            });
            if (!ok) return;
            await blockPlayer(username);
            modal.close();
            onChanged?.();
          }),
          actionButton("Melden", "", () => {
            openReportDialog(username, () => {});
          }),
        );
        content.append(actions);
      }
    })
    .catch((err) => {
      content.replaceChildren(errorState(err.message));
    });
}

function createRow({ title, subtitle, meta, actions }) {
  const row = createNode("article", "social-row layered");
  const main = createNode("div", "social-row-main");
  main.append(createNode("div", "social-row-title", title));
  if (subtitle) main.append(subtitle);
  if (meta) main.append(createNode("div", "social-row-meta", meta));
  row.append(main);
  if (actions?.length) {
    const bar = createNode("div", "social-row-actions");
    for (const action of actions) bar.append(action);
    row.append(bar);
  }
  return row;
}

async function renderFriendsTab(host, { filter = "", onBadge } = {}) {
  host.replaceChildren(skeletonList());
  try {
    const data = await friendsList();
    onBadge?.(data.friends.length);
    const query = filter.trim().toLowerCase();
    const friends = data.friends.filter((friend) =>
      !query ? true : friend.username.toLowerCase().includes(query),
    );

    if (!friends.length) {
      host.replaceChildren(
        emptyState(
          data.friends.length ? "Kein Treffer" : "Noch keine Freunde",
          data.friends.length
            ? "Unter diesem Suchbegriff ist niemand in deiner Liste."
            : "Suche nach Spielernamen und schick eine Anfrage.",
        ),
      );
      return;
    }

    const list = createNode("div", "social-list");
    for (const friend of friends) {
      list.append(
        createRow({
          title: friend.username,
          subtitle: statusDot(friend.status),
          actions: [
            actionButton("Profil", "", () =>
              openProfileDialog(friend.username, { onChanged: () => renderFriendsTab(host, { filter, onBadge }) }),
            ),
          ],
        }),
      );
    }
    host.replaceChildren(list);
  } catch (err) {
    host.replaceChildren(errorState(err.message));
  }
}

async function renderRequestsTab(host, { onBadge } = {}) {
  host.replaceChildren(skeletonList(4));
  try {
    const data = await friendRequests();
    onBadge?.(data.incoming.length);

    const wrap = createNode("div", "social-stack");
    wrap.append(createNode("h2", "social-section-title", "Erhalten"));
    if (!data.incoming.length) {
      wrap.append(emptyState("Keine offenen Anfragen", "Wenn jemand dich hinzufügen will, erscheint es hier."));
    } else {
      const list = createNode("div", "social-list");
      for (const row of data.incoming) {
        list.append(
          createRow({
            title: row.username,
            meta: "Möchte befreundet sein",
            actions: [
              actionButton("Annehmen", "", async () => {
                await respondRequest(row.username, "accept");
                await renderRequestsTab(host, { onBadge });
              }),
              actionButton("Ablehnen", "is-danger", async () => {
                await respondRequest(row.username, "decline");
                await renderRequestsTab(host, { onBadge });
              }),
            ],
          }),
        );
      }
      wrap.append(list);
    }

    wrap.append(
      createNode(
        "h2",
        "social-section-title",
        `Gesendet (${data.outgoing.length}/${data.maxOutgoing})`,
      ),
    );
    if (!data.outgoing.length) {
      wrap.append(emptyState("Keine gesendeten Anfragen", "Unter „Suchen“ findest du Spieler."));
    } else {
      const list = createNode("div", "social-list");
      for (const row of data.outgoing) {
        list.append(
          createRow({
            title: row.username,
            meta: "Wartet auf Antwort",
            actions: [
              actionButton("Zurückziehen", "is-danger", async () => {
                await withdrawRequest(row.username);
                await renderRequestsTab(host, { onBadge });
              }),
            ],
          }),
        );
      }
      wrap.append(list);
    }

    host.replaceChildren(wrap);
  } catch (err) {
    host.replaceChildren(errorState(err.message));
  }
}

function renderSearchTab(host) {
  const wrap = createNode("div", "social-stack");
  const form = createNode("form", "social-search-form");
  const input = createNode("input", "social-input");
  input.type = "search";
  input.minLength = 3;
  input.maxLength = 20;
  input.placeholder = "Benutzername (ab 3 Zeichen) …";
  input.setAttribute("aria-label", "Spieler suchen");
  const submit = actionButton("Suchen", "", () => {});
  submit.type = "submit";
  form.append(input, submit);

  const results = createNode("div", "social-list");
  results.append(
    emptyState("Spieler suchen", "Gib mindestens 3 Zeichen ein. Es werden nur Namen angezeigt, die so beginnen."),
  );

  async function runSearch() {
    const query = input.value.trim();
    if (query.length < 3) {
      results.replaceChildren(errorState("Bitte mindestens 3 Zeichen eingeben."));
      return;
    }
    results.replaceChildren(skeletonList(3));
    try {
      const data = await searchPlayers(query);
      if (!data.results.length) {
        results.replaceChildren(emptyState("Nichts gefunden", "Kein sichtbarer Spieler beginnt so."));
        return;
      }
      const list = createNode("div", "social-list");
      for (const row of data.results) {
        const actions = [];
        if (row.relation === "none") {
          actions.push(
            actionButton("Anfrage senden", "", async () => {
              await sendRequest(row.username);
              await runSearch();
            }),
          );
        } else if (row.relation === "incoming") {
          actions.push(
            actionButton("Annehmen", "", async () => {
              await respondRequest(row.username, "accept");
              await runSearch();
            }),
          );
        } else if (row.relation === "outgoing") {
          actions.push(
            actionButton("Zurückziehen", "is-danger", async () => {
              await withdrawRequest(row.username);
              await runSearch();
            }),
          );
        }
        list.append(
          createRow({
            title: row.username,
            meta: RELATION_LABELS[row.relation] || row.relation,
            actions,
          }),
        );
      }
      results.replaceChildren(list);
    } catch (err) {
      results.replaceChildren(errorState(err.message));
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    await runSearch();
  });

  wrap.append(form, results);
  host.replaceChildren(wrap);
}

async function renderBlockedTab(host) {
  host.replaceChildren(skeletonList(3));
  try {
    const data = await blockedList();
    if (!data.blocked.length) {
      host.replaceChildren(
        emptyState("Niemand blockiert", "Blockierte Spieler erscheinen hier. Sie erfahren das nicht."),
      );
      return;
    }
    const list = createNode("div", "social-list");
    for (const row of data.blocked) {
      list.append(
        createRow({
          title: row.username,
          meta: "Blockiert",
          actions: [
            actionButton("Entsperren", "", async () => {
              const ok = await confirmAction({
                title: "Entsperren",
                text: `„${row.username}“ wieder entsperren?`,
                confirmLabel: "Entsperren",
              });
              if (!ok) return;
              await unblockPlayer(row.username);
              await renderBlockedTab(host);
            }),
          ],
        }),
      );
    }
    host.replaceChildren(list);
  } catch (err) {
    host.replaceChildren(errorState(err.message));
  }
}

async function renderLeaderboardTab(host) {
  host.replaceChildren(skeletonList(5));
  try {
    const gamesData = await leaderboardGames();
    if (!gamesData.games.length) {
      host.replaceChildren(
        emptyState(
          "Noch keine Ergebnisse",
          "Sobald es geprüfte Spielergebnisse gibt, erscheint hier die Bestenliste. Coins und Gems zählen nicht.",
        ),
      );
      return;
    }

    const wrap = createNode("div", "social-stack");
    const filters = createNode("div", "social-filters");

    const gameSelect = createNode("select", "social-select");
    gameSelect.setAttribute("aria-label", "Spiel");
    for (const game of gamesData.games) {
      const option = createNode("option", "", game.name);
      option.value = game.id;
      gameSelect.append(option);
    }

    const metricSelect = createNode("select", "social-select");
    metricSelect.setAttribute("aria-label", "Kennzahl");

    const periodSelect = createNode("select", "social-select");
    periodSelect.setAttribute("aria-label", "Zeitraum");
    for (const [value, label] of [
      ["week", "Woche"],
      ["month", "Monat"],
      ["all", "Gesamt"],
    ]) {
      const option = createNode("option", "", label);
      option.value = value;
      periodSelect.append(option);
    }

    const scopeSelect = createNode("select", "social-select");
    scopeSelect.setAttribute("aria-label", "Bereich");
    scopeSelect.append(createNode("option", "", "Freunde"));
    scopeSelect.firstChild.value = "friends";
    const globalOption = createNode("option", "", "Global");
    globalOption.value = "global";
    scopeSelect.append(globalOption);

    function fillMetrics() {
      const game = gamesData.games.find((entry) => entry.id === gameSelect.value);
      metricSelect.replaceChildren();
      for (const metric of game?.metrics || []) {
        const option = createNode("option", "", metric.label);
        option.value = metric.id;
        metricSelect.append(option);
      }
    }
    fillMetrics();

    const board = createNode("div", "social-list");
    async function loadBoard() {
      board.replaceChildren(skeletonList(4));
      try {
        const data = await leaderboard({
          gameId: gameSelect.value,
          metric: metricSelect.value,
          period: periodSelect.value,
          scope: scopeSelect.value,
        });
        if (!data.entries.length) {
          board.replaceChildren(
            emptyState("Noch keine Ergebnisse", "Für diese Auswahl gibt es noch keine Werte."),
          );
          return;
        }
        const list = createNode("div", "social-list");
        for (const entry of data.entries) {
          list.append(
            createRow({
              title: `${entry.rank}. ${entry.username}`,
              meta: String(entry.value),
              subtitle: entry.isMe ? createNode("span", "social-chip", "Du") : null,
            }),
          );
        }
        if (data.me && !data.entries.some((entry) => entry.isMe)) {
          list.append(
            createRow({
              title: `${data.me.rank}. Du`,
              meta: String(data.me.value),
              subtitle: createNode("span", "social-chip", "Meine Position"),
            }),
          );
        }
        board.replaceChildren(list);
      } catch (err) {
        board.replaceChildren(errorState(err.message));
      }
    }

    gameSelect.addEventListener("change", () => {
      fillMetrics();
      loadBoard();
    });
    metricSelect.addEventListener("change", loadBoard);
    periodSelect.addEventListener("change", loadBoard);
    scopeSelect.addEventListener("change", loadBoard);

    filters.append(gameSelect, metricSelect, periodSelect, scopeSelect);
    wrap.append(filters, board);
    host.replaceChildren(wrap);
    await loadBoard();
  } catch (err) {
    host.replaceChildren(errorState(err.message));
  }
}

async function renderSettingsTab(host) {
  host.replaceChildren(skeletonList(2));
  try {
    const settings = await socialSettings();
    const form = createNode("form", "social-settings");
    const intro = createNode("div", "social-settings-intro layered");
    intro.append(
      createNode("h2", "social-settings-title", "Privatsphäre"),
      createNode(
        "p",
        "social-settings-lead",
        "Lege fest, wer dich findet, was Freunde sehen und ob du in der Bestenliste erscheinst.",
      ),
    );
    form.append(intro);

    const fields = [
      {
        key: "searchVisible",
        label: "Für die Suche sichtbar",
        hint: "Andere können dich über den Benutzernamen finden.",
      },
      {
        key: "hideOnline",
        label: "Online-Status vor Freunden verbergen",
        hint: "Freunde sehen dann nicht, ob du online bist.",
      },
      {
        key: "showWallet",
        label: "Coins, Gems und Items im Freundesprofil zeigen",
        hint: "Standard aus. Nur Freunde sehen das Profil überhaupt.",
      },
      {
        key: "globalLeaderboard",
        label: "In der globalen Bestenliste anzeigen",
        hint: "Ohne Opt-in erscheinst du dort nie, auch nicht mit Rang.",
      },
    ];

    const status = createNode("p", "social-settings-status");
    status.hidden = true;
    status.setAttribute("role", "status");

    for (const field of fields) {
      const row = createNode("label", "social-check layered");
      const input = createNode("input", "");
      input.type = "checkbox";
      input.checked = Boolean(settings[field.key]);
      input.name = field.key;
      const text = createNode("span", "social-check-text");
      text.append(createNode("strong", "social-check-label", field.label));
      text.append(createNode("span", "social-check-hint", field.hint));
      const toggle = createNode("span", "social-switch");
      toggle.setAttribute("aria-hidden", "true");
      row.append(input, text, toggle);
      form.append(row);
    }

    const saveButton = actionButton("Speichern", "social-settings-save", async (event) => {
      event.preventDefault();
      status.hidden = true;
      status.classList.remove("is-error");
      const next = {};
      for (const field of fields) {
        next[field.key] = Boolean(form.elements[field.key]?.checked);
      }
      try {
        await saveSocialSettings(next);
        status.textContent = "Gespeichert.";
        status.hidden = false;
      } catch (err) {
        status.textContent = err.message;
        status.classList.add("is-error");
        status.hidden = false;
      }
    });

    const actions = createNode("div", "social-settings-actions");
    actions.append(saveButton, status);
    form.append(actions);

    host.replaceChildren(form);
  } catch (err) {
    host.replaceChildren(errorState(err.message));
  }
}

/**
 * Freunde-Bereich. Die Bestenliste liegt in der Hauptnavigation.
 * route.id === "leaderboard" öffnet die Bestenliste als eigene Seite.
 */
export function createFriendsPage(route) {
  const page = createNode("section", "page social-page");
  const panel = createNode("div", "social-panel");

  if (route.id === "leaderboard") {
    page.append(createNode("h1", "page-title", "Bestenliste"), panel);
    renderLeaderboardTab(panel);
    return page;
  }

  page.append(createNode("h1", "page-title", "Freunde"));

  let activeTab = "friends";
  const toolbar = createNode("div", "social-toolbar");
  const filterInput = createNode("input", "social-input social-filter-input");
  filterInput.type = "search";
  filterInput.placeholder = "Freunde filtern …";
  filterInput.setAttribute("aria-label", "Freundesliste filtern");

  const badgeState = { requests: 0 };

  function renderTabs() {
    const tabs = TABS.map((tab) => ({
      ...tab,
      label:
        tab.id === "requests" && badgeState.requests > 0
          ? `Anfragen (${badgeState.requests})`
          : tab.label,
    }));
    toolbar.replaceChildren(
      createTabs(tabs, activeTab, (id) => {
        activeTab = id;
        filterInput.hidden = id !== "friends";
        renderTabs();
        loadTab();
      }),
      filterInput,
    );
  }

  async function loadTab() {
    if (activeTab === "friends") {
      await renderFriendsTab(panel, {
        filter: filterInput.value,
        onBadge: () => {},
      });
      return;
    }
    if (activeTab === "requests") {
      await renderRequestsTab(panel, {
        onBadge: (count) => {
          badgeState.requests = count;
          renderTabs();
        },
      });
      return;
    }
    if (activeTab === "search") {
      renderSearchTab(panel);
      return;
    }
    if (activeTab === "blocked") {
      await renderBlockedTab(panel);
      return;
    }
    await renderSettingsTab(panel);
  }

  let filterTimer = 0;
  filterInput.addEventListener("input", () => {
    window.clearTimeout(filterTimer);
    filterTimer = window.setTimeout(() => {
      if (activeTab === "friends") loadTab();
    }, 150);
  });

  renderTabs();
  page.append(toolbar, panel);
  loadTab();
  return page;
}
