import express, { type NextFunction, type Request, type Response } from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { UserRole } from "@prisma/client";
import { env, isDevAutoLoginEnabled } from "./config/env.js";
import { isDatabaseUnavailable, prisma } from "./db/prisma.js";
import {
  attachClientIp,
  loadSession,
  requireAdmin,
  requireAuth,
  requireUser,
} from "./middleware/auth.js";
import { globalRateLimit } from "./middleware/rateLimit.js";
import { getSessionCookieName } from "./security/cookies.js";
import { ensureCsrfCookie, requireCsrf } from "./security/csrf.js";
import {
  adminExists,
  clearCookieOptions,
  cookieOptions,
  issueDevAutoLoginSession,
  login,
  logout,
  registerUser,
  setupAdmin,
} from "./services/auth/authService.js";
import {
  blockUser,
  createRegistrationKey,
  deleteUser,
  getOverviewData,
  listDashboardData,
  listAuditLogsPaged,
  listRegistrationKeysPaged,
  adminSearch,
  revokeRegistrationKey,
  revokeSessionByAdmin,
} from "./services/admin/adminService.js";
import {
  getLivePresence,
  getOfflinePresence,
  markOffline,
  recordHeartbeat,
} from "./services/freunde/presenceService.js";
import {
  getPlayerProfile,
  listPlayerActivity,
  listPlayers,
} from "./services/admin/playerAdminService.js";
import {
  acknowledgeWarnings,
  createAdminNote,
  createBan,
  createMute,
  createWarning,
  getPlayerAlerts,
  liftBan,
  listModerationOverview,
  verifyAdminReauth,
} from "./services/admin/moderationService.js";
import {
  adjustWallet,
  adjustWalletBulk,
  createItem,
  getEconomyOverview,
} from "./services/wirtschaft/economyService.js";
import {
  changeAdminPassword,
  getAdminSettings,
  regenerateAdminBackupCodes,
} from "./services/einstellungen/settingsService.js";
import {
  acceptCurrentLegalVersions,
  createPrivacyRequest,
  deleteOwnAccount,
  exportOwnData,
  getLegalAdminOverview,
  listPrivacyRequests,
  needsLegalReaccept,
  updatePrivacyRequest,
} from "./services/auth/privacyService.js";
import { legalPageMeta, type LegalSlug } from "./legal/pages.js";
import { canAccessCasino, casinoNoticeHtml, isCasinoEnabled } from "./legal/casino.js";
import { LEGAL_MIN_AGE_PLACEHOLDER } from "./legal/versions.js";
import {
  renderErrorPage,
  renderLayout,
  renderLegalPage,
  renderMessagePage,
  renderPublicPage,
} from "./utils/html.js";
import { markAppReady, perfMiddleware, span } from "./perf/timing.js";
import {
  clearSessionCache,
  invalidateCachedSessionsOfUser,
} from "./middleware/sessionCache.js";
import { HttpError } from "./utils/httpError.js";
import { registerSocialRoutes } from "./routes/freunde/socialRoutes.js";
import { registerAdminSocialRoutes } from "./routes/admin/adminSocialRoutes.js";
import { registerMultiplayerRoutes } from "./routes/duelle/multiplayerRoutes.js";
import { registerRouletteRoutes } from "./routes/casino/rouletteRoutes.js";
import { registerPlinkoRoutes } from "./routes/casino/plinkoRoutes.js";
import { registerInternalRoutes } from "./routes/intern/internalRoutes.js";
import { getSocialCounters } from "./services/freunde/notificationService.js";
import { isMultiplayerEnabled } from "./services/einstellungen/appSettingsService.js";
import { getDuelHeartbeatState } from "./services/duelle/duelService.js";

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = join(projectRoot, "public");
/** Außerhalb von public/, damit Vercel die SPA nicht ohne Auth ausliefert. */
const spieleDir = join(projectRoot, "spa", "spiele");
/** Skripte, die nur angemeldete Konten bekommen. */
const privateJsDir = join(projectRoot, "private", "js");
const PLAYER_HOME = "/app/";

/**
 * Ladeseite, wenn die Datenbank noch aufwacht. Kein Inline-Skript (CSP):
 * der Meta-Refresh lädt die Seite nach 2 Sekunden erneut.
 */
function renderConnectingPage(): string {
  return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="2">
<title>Verbinde …</title>
<link rel="stylesheet" href="/css/site.css">
</head>
<body>
<main class="connecting" role="status" aria-live="polite">
  <h1>Verbinde …</h1>
  <p>Der Server wird gerade gestartet. Die Seite lädt gleich automatisch neu.</p>
</main>
</body>
</html>`;
}

/**
 * App-Index: In Entwicklung immer die Quell-SPA (kein veraltetes dist/).
 * Auf Vercel ebenfalls die Quell-SPA: dist/ ist gitignored und kann im
 * Function-Bundle fehlen oder von einem älteren Build stammen, während die
 * gepushten Quelldateien schon aktuell sind.
 * Sonst die gebündelte Fassung, falls vorhanden.
 */
function appIndexFile(): string {
  const source = join(spieleDir, "index.html");
  if (env.NODE_ENV === "development" || process.env.VERCEL) {
    return source;
  }
  const bundled = join(spieleDir, "dist", "index.html");
  return existsSync(bundled) ? bundled : source;
}

/**
 * Cache-Regeln für den App-Bereich. Immer "private": die Dateien liegen hinter
 * dem Login und dürfen nie im CDN landen.
 */
function setAppAssetHeaders(response: Response, filePath: string) {
  const normalized = filePath.replaceAll("\\", "/");
  if (normalized.includes("/dist/") && !normalized.endsWith(".html")) {
    // Dateiname enthält einen Content-Hash → unveränderlich.
    response.setHeader("Cache-Control", "private, max-age=31536000, immutable");
  } else if (normalized.includes("/assets/")) {
    response.setHeader("Cache-Control", "private, max-age=86400, stale-while-revalidate=604800");
  } else {
    response.setHeader("Cache-Control", "private, no-cache");
  }
}

/** Erlaubte WebSocket-Ziele für die CSP: nur der konfigurierte Spiel-Server. */
function gameServerConnectSources(): string[] {
  if (!env.GAME_SERVER_PUBLIC_URL) return [];
  const url = new URL(env.GAME_SERVER_PUBLIC_URL);
  const wsProtocol = url.protocol === "https:" ? "wss:" : "ws:";
  return [url.origin, `${wsProtocol}//${url.host}`];
}

function getClientIp(request: Request): string {
  return request.clientIp ?? request.ip ?? "0.0.0.0";
}

function asyncRoute(
  handler: (request: Request, response: Response, next: NextFunction) => Promise<void>,
) {
  return (request: Request, response: Response, next: NextFunction) => {
    void handler(request, response, next).catch(next);
  };
}

function authForm(id: string, action: string, fields: string, submitLabel: string): string {
  return `
      <form data-form="${id}" data-endpoint="${action}" class="form">
        ${fields}
        <p class="status" data-status="${id}" role="status" aria-live="polite"></p>
        <button type="submit" class="button primary">${submitLabel}</button>
      </form>`;
}

function textField(options: {
  label: string;
  name: string;
  attributes: string;
  hint?: string;
}): string {
  const hintId = `${options.name}-hinweis`;
  const describedBy = options.hint ? ` aria-describedby="${hintId}"` : "";
  const hint = options.hint ? `<span class="field-hint" id="${hintId}">${options.hint}</span>` : "";
  return `
        <label class="field">
          <span class="field-label">${options.label}</span>
          <input name="${options.name}" ${options.attributes}${describedBy} />
          ${hint}
        </label>`;
}

const usernameLoginField = textField({
  label: "Benutzername",
  name: "username",
  attributes:
    'maxlength="20" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required',
});

function passwordField(options: {
  label: string;
  name: string;
  minlength?: number;
  maxlength?: number;
  autocomplete?: string;
  required?: boolean;
  hint?: string;
}): string {
  const minlength = options.minlength ? ` minlength="${options.minlength}"` : "";
  const maxlength = options.maxlength ? ` maxlength="${options.maxlength}"` : ' maxlength="128"';
  const autocomplete = options.autocomplete
    ? ` autocomplete="${options.autocomplete}"`
    : "";
  const required = options.required === false ? "" : " required";
  const hintId = `${options.name}-hinweis`;
  const describedBy = options.hint ? ` aria-describedby="${hintId}"` : "";
  const hint = options.hint ? `<span class="field-hint" id="${hintId}">${options.hint}</span>` : "";
  return `
    <label class="password-field">
      <span>${options.label}</span>
      <span class="password-field-control">
        <input name="${options.name}" type="password"${minlength}${maxlength}${autocomplete}${required}${describedBy} />
        <button class="password-toggle" type="button" aria-pressed="false" aria-label="Passwort anzeigen">Anzeigen</button>
      </span>
      ${hint}
    </label>`;
}

function homePage(): string {
  return renderPublicPage({
    heading: "Mathe Hub",
    intro:
      "Dein persönlicher Arbeitsbereich. Melde dich mit deinem Konto an oder erstelle ein neues Konto mit deinem Zugangscode.",
    variant: "home",
    body: `
        <div class="panel-actions">
          <a class="button primary" href="/login">Anmelden</a>
          <a class="button secondary" href="/register">Konto erstellen</a>
        </div>`,
  });
}

function setupPage(): string {
  return renderPublicPage({
    title: "Einrichtung",
    heading: "Ersteinrichtung",
    intro:
      "Diese Seite steht nur einmalig zur Verfügung, solange noch kein Administrationskonto existiert.",
    nav: "home-link",
    body: `
      ${authForm(
        "setup",
        "/api/setup",
        `
        ${textField({ label: "Benutzername", name: "setupUsername", attributes: 'value="Admin" disabled' })}
        ${passwordField({
          label: "Setup-Token",
          name: "setupToken",
          autocomplete: "one-time-code",
        })}
        ${passwordField({
          label: "Passwort",
          name: "password",
          minlength: 14,
          autocomplete: "new-password",
          hint: "Mindestens 14 Zeichen.",
        })}`,
        "Einrichten",
      )}
      <section id="setup-result" class="panel-result hidden" aria-live="polite"></section>`,
    script: "/js/auth.js",
  });
}

function registerPage(): string {
  return renderPublicPage({
    title: "Konto erstellen",
    heading: "Konto erstellen",
    intro: "Für ein neues Konto brauchst du einen gültigen Zugangscode.",
    nav: "register",
    variant: "wide",
    body: authForm(
      "register",
      "/api/register",
      `
        ${textField({
          label: "Zugangscode",
          name: "registrationKey",
          attributes:
            'maxlength="64" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" required',
        })}
        ${textField({
          label: "Benutzername",
          name: "username",
          attributes:
            'minlength="3" maxlength="20" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required',
          hint: "3 bis 20 Zeichen: Buchstaben, Ziffern, _ und -",
        })}
        ${passwordField({
          label: "Passwort",
          name: "password",
          minlength: 12,
          autocomplete: "new-password",
          hint: "Mindestens 12 Zeichen mit mindestens drei dieser Arten: Kleinbuchstaben, Großbuchstaben, Ziffern, Sonderzeichen.",
        })}
        ${passwordField({
          label: "Passwort wiederholen",
          name: "passwordConfirm",
          minlength: 12,
          autocomplete: "new-password",
        })}
        <fieldset class="form-group">
          <legend>Altersregelung</legend>
          <p>Zielgruppe: ${LEGAL_MIN_AGE_PLACEHOLDER}.</p>
          <label class="check"><input name="ageBand" type="checkbox" value="ok" required /> <span>Ich habe zur Kenntnis genommen, dass kein Mindestalter gilt und Erziehungsberechtigte die Nutzung begleiten sollen.</span></label>
        </fieldset>
        <label class="check"><input name="acceptTerms" type="checkbox" required /> <span>Ich akzeptiere die <a href="/nutzungsbedingungen" target="_blank" rel="noopener">Nutzungsbedingungen</a>.</span></label>
        <label class="check"><input name="acceptPrivacy" type="checkbox" required /> <span>Ich habe die <a href="/datenschutz" target="_blank" rel="noopener">Datenschutzerklärung</a> gelesen.</span></label>`,
      "Konto erstellen",
    ),
    script: "/js/auth.js",
  });
}

function legalDocumentPage(slug: LegalSlug): string {
  const meta = legalPageMeta(slug);
  return renderLegalPage({
    title: meta.title,
    heading: meta.heading,
    description: meta.description,
    body: meta.body,
  });
}

function consentPage(): string {
  return renderLayout({
    title: "Zustimmung aktualisieren",
    heading: "Neue Textversionen",
    description: "Bitte bestätige die aktuellen Nutzungsbedingungen und die Datenschutzerklärung.",
    body: `
      <section class="card stack">
        <p>Die Rechtstexte wurden aktualisiert. Ohne erneute Zustimmung geht es nicht weiter in die Lobby.</p>
        <p><a href="/nutzungsbedingungen">Nutzungsbedingungen</a> · <a href="/datenschutz">Datenschutz</a></p>
        <form id="consent-form" class="stack">
          <label class="checkbox-row"><input name="acceptTerms" type="checkbox" required /> Nutzungsbedingungen akzeptieren</label>
          <label class="checkbox-row"><input name="acceptPrivacy" type="checkbox" required /> Datenschutzerklärung gelesen</label>
          <p class="status" id="consent-status"></p>
          <button class="button primary" type="submit">Zustimmen und weiter</button>
        </form>
      </section>
    `,
    script: "/js/konto.js",
  });
}

function loginPage(admin: boolean): string {
  const extraField = admin
    ? textField({
        label: "Bestätigungscode",
        name: "totpToken",
        attributes:
          'inputmode="numeric" maxlength="32" autocomplete="one-time-code" autocapitalize="none" autocorrect="off" spellcheck="false" required',
        hint: "Sechsstelliger Code aus der Authenticator-App oder ein Backup-Code.",
      })
    : '<label class="check"><input name="remember" type="checkbox" /> <span>Angemeldet bleiben</span></label>';

  return renderPublicPage({
    title: admin ? "Admin-Anmeldung" : "Anmelden",
    heading: admin ? "Admin-Anmeldung" : "Anmelden",
    intro: admin
      ? "Anmeldung für die Verwaltung mit Passwort und Bestätigungscode."
      : "Willkommen zurück. Melde dich mit deinem Benutzernamen und Passwort an.",
    nav: admin ? "home-link" : "login",
    body: authForm(
      admin ? "admin-login" : "login",
      admin ? "/api/admin-login" : "/api/login",
      `
        ${usernameLoginField}
        ${passwordField({
          label: "Passwort",
          name: "password",
          autocomplete: "current-password",
        })}
        ${extraField}`,
      "Anmelden",
    ),
    script: "/js/auth.js",
  });
}

function kontoPage(username: string): string {
  return renderLayout({
    title: "Konto",
    heading: "Willkommen in der Spiele-Lobby",
    description: `Angemeldet als ${username}.`,
    body: `
      ${casinoNoticeHtml()}
      <section id="player-alerts" class="card hidden"></section>
      <section class="card">
        <div class="section-header">
          <div>
            <h2>Spiele-Lobby</h2>
            <p>Dein Wallet und dein Account-Status kommen vom Server, nicht vom Browser.</p>
          </div>
          <div id="lobby-wallet" class="stats-row">
            <p>Coins: -</p>
            <p>Gems: -</p>
          </div>
        </div>
        <p>Dieser Bereich ist im Moment noch ein Platzhalter. Anmeldung und Sitzungsschutz funktionieren aber bereits vollständig.</p>
        <div class="button-row">
          <a class="button primary" href="${PLAYER_HOME}">Zu den Spielen</a>
          <a class="button secondary" href="/datenschutz">Datenschutz</a>
          <button class="button danger" id="logout-button" type="button">Logout</button>
        </div>
      </section>
      <section class="card stack">
        <h2>Konto &amp; Datenschutz</h2>
        <p>Datenexport, Account-Löschung und Anfragen an den Betreiber.</p>
        <div class="button-row">
          <button class="button secondary" id="export-data-button" type="button">Meine Daten exportieren</button>
        </div>
        <form id="privacy-request-form" class="stack">
          <label>Art
            <select name="type" required>
              <option value="auskunft">Auskunft</option>
              <option value="loeschung">Löschung</option>
              <option value="berichtigung">Berichtigung</option>
              <option value="sonstiges">Sonstiges / Meldung</option>
            </select>
          </label>
          <label>Nachricht<textarea name="message" minlength="5" maxlength="2000" required></textarea></label>
          <p class="status" id="privacy-request-status"></p>
          <button class="button secondary" type="submit">Anfrage stellen</button>
        </form>
        <form id="delete-account-form" class="stack">
          ${passwordField({
            label: "Passwort zur Bestätigung der Löschung",
            name: "password",
            autocomplete: "current-password",
          })}
          <p class="status" id="delete-account-status"></p>
          <button class="button danger" type="submit">Account unwiderruflich löschen</button>
        </form>
      </section>
    `,
    script: "/js/konto.js",
  });
}

function adminPage(username: string): string {
  return renderLayout({
    title: "Admin",
    heading: "Admin-Dashboard",
    description: `Angemeldet als ${username}.`,
    body: `
      <section class="admin-main">
          <header class="admin-topbar card">
            <div class="topbar-row">
              <div>
                <h2 class="topbar-title">Verwaltung</h2>
                <p class="topbar-subtitle">Alle Bereiche direkt oben erreichbar.</p>
              </div>
              <div class="topbar-actions">
                <label class="search-box">
                  <span>Suche</span>
                  <input id="admin-global-search" maxlength="80" placeholder="Username, Label oder Spieler-ID" />
                </label>
                <button class="button secondary" id="refresh-dashboard" type="button">Aktualisieren</button>
                <button class="button danger" id="logout-button" type="button">Logout</button>
              </div>
            </div>
            <nav class="admin-nav">
              <button class="sidebar-link is-active" data-view-target="overview" type="button">Übersicht</button>
              <button class="sidebar-link" data-view-target="live" type="button">Live</button>
              <button class="sidebar-link" data-view-target="players" type="button">Spieler</button>
              <button class="sidebar-link" data-view-target="moderation" type="button">Moderation</button>
              <button class="sidebar-link" data-view-target="economy" type="button">Economy</button>
              <button class="sidebar-link" data-view-target="keys" type="button">Schlüssel</button>
              <button class="sidebar-link" data-view-target="logs" type="button">Logs</button>
              <button class="sidebar-link" data-view-target="settings" type="button">Einstellungen</button>
              <button class="sidebar-link" data-view-target="legal" type="button">Recht &amp; Datenschutz</button>
            </nav>
          </header>

          <section class="card hidden" id="search-results-card">
            <div class="section-header">
              <div>
                <h2>Suchergebnisse</h2>
                <p>Soforttreffer für Spieler und Schlüssel.</p>
              </div>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Typ</th>
                    <th>Titel</th>
                    <th>Zusatz</th>
                  </tr>
                </thead>
                <tbody id="search-results-body"></tbody>
              </table>
            </div>
          </section>

          <section class="admin-view" data-view="overview">
            <div class="stats-grid" id="overview-cards"></div>
            <section class="card">
              <div class="section-header">
                <div>
                  <h2>Wichtige letzte Aktionen</h2>
                  <p>Nur die jüngsten Admin-Änderungen im Schnellüberblick.</p>
                </div>
              </div>
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Aktion</th>
                      <th>Von</th>
                      <th>Details</th>
                      <th>Zeit</th>
                    </tr>
                  </thead>
                  <tbody id="overview-actions-body"></tbody>
                </table>
              </div>
            </section>
          </section>

          <section class="admin-view hidden" data-view="live">
            <section class="overview-grid">
              <section class="card">
                <div class="section-header">
                  <div>
                    <h2>Online und inaktiv</h2>
                    <p>Aktualisiert sich automatisch alle 10 Sekunden.</p>
                  </div>
                </div>
                <div class="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Username</th>
                        <th>Status</th>
                        <th>Aktivität</th>
                        <th>Online seit</th>
                        <th>Gerät</th>
                      </tr>
                    </thead>
                    <tbody id="presence-live-body"></tbody>
                  </table>
                </div>
              </section>
              <section class="card">
                <div class="section-header">
                  <div>
                    <h2>Offline</h2>
                    <p>Zuletzt online, relativ und absolut.</p>
                  </div>
                </div>
                <div class="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Username</th>
                        <th>Zuletzt online</th>
                        <th>Zeitpunkt</th>
                        <th>Gerät</th>
                      </tr>
                    </thead>
                    <tbody id="presence-offline-body"></tbody>
                  </table>
                </div>
              </section>
            </section>
          </section>

          <section class="admin-view hidden" data-view="players">
            <section class="overview-grid players-layout">
              <section class="card">
                <div class="section-header">
                  <div>
                    <h2>Spielerliste</h2>
                    <p>Paginierte Übersicht mit Suche und Statusfiltern.</p>
                  </div>
                </div>
                <form id="players-filter-form" class="stats-row">
                  <label>Suche
                    <input name="query" maxlength="80" placeholder="Username oder Label" />
                  </label>
                  <label>Status
                    <select name="status">
                      <option value="alle">Alle</option>
                      <option value="online">Online</option>
                      <option value="inaktiv">Inaktiv</option>
                      <option value="offline">Offline</option>
                      <option value="gesperrt">Gesperrt</option>
                    </select>
                  </label>
                  <button class="button secondary" type="submit">Filtern</button>
                </form>
                <div class="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Username</th>
                        <th>Status</th>
                        <th>Zuletzt online</th>
                        <th>Label</th>
                        <th>Coins</th>
                        <th>Gems</th>
                        <th>Verwarnungen</th>
                      </tr>
                    </thead>
                    <tbody id="players-table-body"></tbody>
                  </table>
                </div>
              </section>
              <section class="card">
                <div class="section-header">
                  <div>
                    <h2>Spielerprofil</h2>
                    <p>Ein Klick auf die Liste lädt Details, Aktivität und Sitzungen.</p>
                  </div>
                </div>
                <div id="player-profile-empty">
                  <p>Wähle links einen Spieler aus.</p>
                </div>
                <section id="player-profile-panel" class="hidden">
                  <header class="player-profile-header">
                    <div>
                      <h3 id="player-profile-name">-</h3>
                      <p id="player-profile-meta">-</p>
                    </div>
                  </header>
                  <nav class="profile-tabs">
                    <button class="sidebar-link is-active" data-profile-tab="overview" type="button">Übersicht</button>
                    <button class="sidebar-link" data-profile-tab="activity" type="button">Aktivität</button>
                    <button class="sidebar-link" data-profile-tab="moderation" type="button">Moderation</button>
                    <button class="sidebar-link" data-profile-tab="economy" type="button">Economy</button>
                    <button class="sidebar-link" data-profile-tab="sessions" type="button">Sessions</button>
                  </nav>

                  <section class="profile-tab" data-profile-view="overview">
                    <div class="stats-grid mini-profile-grid" id="player-profile-stats"></div>
                    <div class="table-wrap">
                      <table>
                        <tbody id="player-profile-overview"></tbody>
                      </table>
                    </div>
                  </section>

                  <section class="profile-tab hidden" data-profile-view="activity">
                    <div class="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Typ</th>
                            <th>Details</th>
                            <th>Zeit</th>
                          </tr>
                        </thead>
                        <tbody id="player-activity-body"></tbody>
                      </table>
                    </div>
                  </section>

                  <section class="profile-tab hidden" data-profile-view="moderation">
                    <div class="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Art</th>
                            <th>Grund</th>
                            <th>Admin</th>
                            <th>Status</th>
                            <th>Zeit</th>
                          </tr>
                        </thead>
                        <tbody id="player-moderation-body"></tbody>
                      </table>
                    </div>
                  </section>

                  <section class="profile-tab hidden" data-profile-view="economy">
                    <div class="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Typ</th>
                            <th>Delta</th>
                            <th>Saldo</th>
                            <th>Grund</th>
                            <th>Zeit</th>
                          </tr>
                        </thead>
                        <tbody id="player-economy-body"></tbody>
                      </table>
                    </div>
                  </section>

                  <section class="profile-tab hidden" data-profile-view="sessions">
                    <div class="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Erstellt</th>
                            <th>Zuletzt aktiv</th>
                            <th>Gerät</th>
                          </tr>
                        </thead>
                        <tbody id="player-sessions-body"></tbody>
                      </table>
                    </div>
                  </section>
                </section>
              </section>
            </section>
          </section>

          <section class="admin-view hidden" data-view="moderation">
            <section class="overview-grid">
              <section class="card">
                <div class="section-header">
                  <div>
                    <h2>Neue Moderation</h2>
                    <p>Warnungen, Notizen und Sperren direkt anlegen.</p>
                  </div>
                </div>
                <form id="warning-form" class="stack">
                  <label>Spieler-ID<input name="userId" required /></label>
                  <label>Grund<input name="reason" maxlength="240" required /></label>
                  <label>Schwere
                    <select name="severity">
                      <option value="leicht">leicht</option>
                      <option value="mittel">mittel</option>
                      <option value="schwer">schwer</option>
                    </select>
                  </label>
                  <p class="status" id="warning-form-status"></p>
                  <button class="button primary" type="submit">Verwarnung speichern</button>
                </form>
                <form id="note-form" class="stack">
                  <label>Spieler-ID<input name="userId" required /></label>
                  <label>Interne Notiz<textarea name="note" maxlength="500" rows="4" required></textarea></label>
                  <p class="status" id="note-form-status"></p>
                  <button class="button secondary" type="submit">Notiz speichern</button>
                </form>
                <form id="reauth-form" class="stack">
                  ${passwordField({
                    label: "Admin-Passwort für sensible Aktionen",
                    name: "password",
                    autocomplete: "current-password",
                  })}
                  <p class="status" id="reauth-form-status"></p>
                  <button class="button secondary" type="submit">Re-Auth bestätigen</button>
                </form>
                <form id="ban-form" class="stack">
                  <label>Spieler-ID<input name="userId" required /></label>
                  <label>Kategorie<input name="category" maxlength="60" required /></label>
                  <label>Grund<input name="reason" maxlength="240" required /></label>
                  <label>Dauer in Stunden (leer für permanent mit Re-Auth)<input name="durationHours" type="number" min="1" max="8760" /></label>
                  <label class="checkbox-row"><input name="permanent" type="checkbox" /> Permanenter Bann</label>
                  <p class="status" id="ban-form-status"></p>
                  <button class="button danger" type="submit">Sperre oder Bann speichern</button>
                </form>
                <form id="mute-form" class="stack">
                  <label>Spieler-ID<input name="userId" required /></label>
                  <label>Grund<input name="reason" maxlength="240" required /></label>
                  <label>Dauer in Stunden<input name="durationHours" type="number" min="1" max="8760" value="24" required /></label>
                  <p class="status" id="mute-form-status"></p>
                  <button class="button secondary" type="submit">Stummschaltung speichern</button>
                </form>
              </section>
              <section class="card">
                <div class="section-header">
                  <div>
                    <h2>Aktive Moderation</h2>
                    <p>Letzte Verwarnungen und aktive Sperren.</p>
                  </div>
                </div>
                <div class="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Art</th>
                        <th>Spieler</th>
                        <th>Grund</th>
                        <th>Admin</th>
                        <th>Zeit</th>
                      </tr>
                    </thead>
                    <tbody id="moderation-table-body"></tbody>
                  </table>
                </div>
              </section>
            </section>
          </section>

          <section class="admin-view hidden" data-view="economy">
            <section class="overview-grid">
              <section class="card">
                <div class="section-header">
                  <div>
                    <h2>Wallet anpassen</h2>
                    <p>Coins und Gems laufen nur serverseitig über das Ledger.</p>
                  </div>
                </div>
                <form id="economy-form" class="stack">
                  <label>Spieler-ID<input name="userId" required /></label>
                  <label>Wert
                    <select name="assetType">
                      <option value="coins">Coins</option>
                      <option value="gems">Gems</option>
                    </select>
                  </label>
                  <label>Aktion
                    <select name="mode">
                      <option value="add">Geben</option>
                      <option value="remove">Entziehen</option>
                      <option value="set">Auf Betrag setzen</option>
                    </select>
                  </label>
                  <label>Anzahl<input name="amount" type="number" min="0" max="1000000" required /></label>
                  <label>Grund<input name="reason" maxlength="240" required /></label>
                  <p class="status" id="economy-form-status"></p>
                  <button class="button primary" type="submit">Buchung ausführen</button>
                </form>
                <form id="economy-bulk-form" class="stack">
                  <label>Spieler-IDs (eine pro Zeile)<textarea name="targetUserIds" rows="4" required></textarea></label>
                  <label>Wert
                    <select name="assetType">
                      <option value="coins">Coins</option>
                      <option value="gems">Gems</option>
                    </select>
                  </label>
                  <label>Aktion
                    <select name="mode">
                      <option value="add">Geben</option>
                      <option value="remove">Entziehen</option>
                      <option value="set">Auf Betrag setzen</option>
                    </select>
                  </label>
                  <label>Anzahl<input name="amount" type="number" min="0" max="1000000" required /></label>
                  <label>Grund<input name="reason" maxlength="240" required /></label>
                  <p class="status" id="economy-bulk-form-status"></p>
                  <button class="button secondary" type="submit">Massenbuchung ausführen</button>
                </form>
              </section>
              <section class="card">
                <div class="section-header">
                  <div>
                    <h2>Economy-Log</h2>
                    <p>Letzte Buchungen und Gesamtstände.</p>
                  </div>
                </div>
                <div id="economy-summary" class="stats-row"></div>
                <div class="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Spieler</th>
                        <th>Wert</th>
                        <th>Delta</th>
                        <th>Saldo</th>
                        <th>Grund</th>
                      </tr>
                    </thead>
                    <tbody id="economy-table-body"></tbody>
                  </table>
                </div>
                <div class="section-header">
                  <div>
                    <h2>Item-Katalog</h2>
                    <p>Items anlegen und im Inventar vorbereiten.</p>
                  </div>
                </div>
                <form id="item-form" class="stack">
                  <label>Name<input name="name" maxlength="80" required /></label>
                  <label>Beschreibung<input name="description" maxlength="240" required /></label>
                  <label>Seltenheit<input name="rarity" maxlength="40" required /></label>
                  <label class="checkbox-row"><input name="stackable" type="checkbox" checked /> Stapelbar</label>
                  <p class="status" id="item-form-status"></p>
                  <button class="button secondary" type="submit">Item anlegen</button>
                </form>
                <div class="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Seltenheit</th>
                        <th>Beschreibung</th>
                        <th>Aktiv</th>
                      </tr>
                    </thead>
                    <tbody id="items-table-body"></tbody>
                  </table>
                </div>
              </section>
            </section>
          </section>

          <section class="admin-view hidden" data-view="keys">
            <section class="dashboard-grid">
              <section class="card card-span">
                <div class="section-header">
                  <div>
                    <h2>Schlüsselgenerator</h2>
                    <p>Neue Registrierungsschlüssel werden nur einmal im Klartext gezeigt.</p>
                  </div>
                </div>
                <form id="key-form" class="stack">
                  <label>Für wen?
                    <input name="label" maxlength="120" required />
                  </label>
                  <label>Ablaufdatum (optional)
                    <input name="expiresAt" type="datetime-local" />
                  </label>
                  <p class="status" id="key-form-status"></p>
                  <button class="button primary" type="submit">Neuen Schlüssel generieren</button>
                </form>
                <section id="new-key-result" class="warning-box hidden"></section>
              </section>
              <section class="card card-span">
                <div class="section-header">
                  <div>
                    <h2>Registrierungsschlüssel</h2>
                    <p>Paginierte Übersicht aller Schlüssel.</p>
                  </div>
                </div>
                <div class="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Label</th>
                        <th>Status</th>
                        <th>Verwendet von</th>
                        <th>Erstellt</th>
                        <th>Aktion</th>
                      </tr>
                    </thead>
                    <tbody id="key-table"></tbody>
                  </table>
                </div>
              </section>
            </section>
          </section>

          <section class="admin-view hidden" data-view="logs">
            <section class="card">
              <div class="section-header">
                <div>
                  <h2>Audit-Log</h2>
                  <p>Paginierte Übersicht der letzten Admin- und Systemaktionen.</p>
                </div>
              </div>
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Aktion</th>
                      <th>Von</th>
                      <th>Ziel</th>
                      <th>Details</th>
                      <th>Zeit</th>
                    </tr>
                  </thead>
                  <tbody id="logs-table-body"></tbody>
                </table>
              </div>
            </section>
          </section>

          <section class="admin-view hidden" data-view="settings">
            <section class="overview-grid">
              <section class="card">
                <div class="section-header">
                  <div>
                    <h2>Konto und Sicherheit</h2>
                    <p>Admin-Status, 2FA und Passwortwechsel.</p>
                  </div>
                </div>
                <div class="table-wrap">
                  <table>
                    <tbody id="settings-account-body"></tbody>
                  </table>
                </div>
                <form id="settings-reauth-form" class="stack">
                  ${passwordField({
                    label: "Admin-Passwort für sensible Aktionen",
                    name: "password",
                    autocomplete: "current-password",
                  })}
                  <p class="status" id="settings-reauth-status"></p>
                  <button class="button secondary" type="submit">Re-Auth bestätigen</button>
                </form>
                <form id="settings-password-form" class="stack">
                  ${passwordField({
                    label: "Aktuelles Passwort",
                    name: "currentPassword",
                    autocomplete: "current-password",
                  })}
                  ${passwordField({
                    label: "Neues Passwort",
                    name: "newPassword",
                    minlength: 14,
                    autocomplete: "new-password",
                  })}
                  <p class="status" id="settings-password-status"></p>
                  <button class="button danger" type="submit">Passwort ändern</button>
                </form>
                <form id="settings-backup-form" class="stack">
                  <p class="status" id="settings-backup-status"></p>
                  <button class="button secondary" type="submit">Backup-Codes neu erzeugen</button>
                </form>
                <section id="settings-backup-result" class="warning-box hidden"></section>
              </section>
              <section class="card">
                <div class="section-header">
                  <div>
                    <h2>System</h2>
                    <p>Nur lesbare Betriebsdaten, keine Geheimnisse.</p>
                  </div>
                </div>
                <div class="table-wrap">
                  <table>
                    <tbody id="settings-system-body"></tbody>
                  </table>
                </div>
                <div class="section-header">
                  <div>
                    <h2>Aktive Admin-Sessions</h2>
                    <p>Laufende Sitzungen dieses Admin-Accounts.</p>
                  </div>
                </div>
                <div class="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Erstellt</th>
                        <th>Zuletzt aktiv</th>
                        <th>Gerät</th>
                        <th>Aktion</th>
                      </tr>
                    </thead>
                    <tbody id="settings-sessions-body"></tbody>
                  </table>
                </div>
              </section>
            </section>
          </section>

          <section class="admin-view hidden" data-view="legal">
            <section class="overview-grid">
              <section class="card stack">
                <div class="section-header">
                  <div>
                    <h2>Recht &amp; Datenschutz</h2>
                    <p>Versionsstand, Platzhalter und offene Betroffenenanfragen.</p>
                  </div>
                </div>
                <div class="table-wrap">
                  <table>
                    <tbody id="legal-meta-body"></tbody>
                  </table>
                </div>
                <h3>Offene Platzhalter</h3>
                <ul id="legal-placeholders"></ul>
              </section>
              <section class="card">
                <div class="section-header">
                  <div>
                    <h2>Anfragen (Frist 1 Monat)</h2>
                    <p>Auskunft, Löschung und sonstige Meldungen.</p>
                  </div>
                </div>
                <div class="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Eingang</th>
                        <th>Frist</th>
                        <th>Typ</th>
                        <th>Status</th>
                        <th>Wer</th>
                        <th>Aktion</th>
                      </tr>
                    </thead>
                    <tbody id="legal-requests-body"></tbody>
                  </table>
                </div>
              </section>
            </section>
          </section>
      </section>
    `,
    script: "/js/admin.js",
    admin: true,
  });
}

export function createApp() {
  const app = express();
  app.use(perfMiddleware);

  if (env.TRUST_PROXY) {
    app.set("trust proxy", 1);
  }

  app.disable("x-powered-by");

  app.use(
    helmet({
      hsts: env.ENABLE_HSTS,
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'"],
          imgSrc: ["'self'", "data:"],
          connectSrc: ["'self'", ...gameServerConnectSources()],
          fontSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          formAction: ["'self'"],
          baseUri: ["'none'"],
        },
      },
      referrerPolicy: { policy: "no-referrer" },
    }),
  );

  // Dynamische Antworten (HTML mit Session, JSON) nie in geteilten Caches ablegen.
  app.use((_request, response, next) => {
    response.setHeader("Cache-Control", "private, no-store");
    next();
  });

  // Öffentliche Dateien brauchen weder Session noch CSRF-Cookie → keine DB-Anfrage.
  // (Auf Vercel liefert das CDN public/ ohnehin direkt aus.)
  app.use(
    express.static(publicDir, {
      extensions: ["html"],
      setHeaders: (response, filePath) => {
        // Roulette-Assets: lange Cache-Zeit; Client versioniert über assets.json contentHash.
        if (filePath.replace(/\\/g, "/").includes("/casino/roulette/assets/")) {
          response.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          return;
        }
        response.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
      },
    }),
  );

  app.use(
    express.json({
      limit: "16kb",
      // Server-zu-Server-Nachrichten werden über den exakten Rohtext signiert.
      verify: (request, _response, buffer) => {
        if (request.url?.startsWith("/api/internal/")) {
          (request as Request).rawBody = buffer.toString("utf8");
        }
      },
    }),
  );
  app.use(express.urlencoded({ extended: false, limit: "16kb" }));
  // Spiel-Server und Cron brauchen keine Session; sie prüfen eigene Signaturen.
  registerInternalRoutes(app);
  app.use(cookieParser(env.SESSION_SECRET));
  app.use(attachClientIp);
  app.use(loadSession);
  app.use(ensureCsrfCookie);
  // Jede erfolgreiche schreibende Admin-Aktion (Sperre, Bann, Löschen, Session-Widerruf …)
  // leert den Session-Zwischenspeicher dieser Instanz, damit sie hier sofort greift.
  app.use("/api/admin", (request, response, next) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.on("finish", () => {
        if (response.statusCode < 400) clearSessionCache();
      });
    }
    next();
  });
  // Alte Adresse des Bereichs nach dem Login; Lesezeichen bleiben gültig.
  app.use("/spiele", (request, response) => {
    response.redirect(301, `/app${request.url}`);
  });

  app.use("/app", requireUser, (request, response, next) => {
    if (needsLegalReaccept(request.authUser!)) {
      response.redirect("/consent");
      return;
    }
    next();
  }, express.static(spieleDir, { index: false, setHeaders: setAppAssetHeaders }));

  // Ohne trailing slash würden relative Asset-Pfade nach /css statt /app/css zeigen.
  // Wichtig: Express matched /app und /app/ standardmäßig gleich – deshalb nur anhand
  // von request.path umleiten, sonst entsteht ERR_TOO_MANY_REDIRECTS.
  app.get(["/app", "/app/"], requireUser, (request, response) => {
    if (needsLegalReaccept(request.authUser!)) {
      response.redirect("/consent");
      return;
    }
    if (!request.path.endsWith("/")) {
      const query = request.url.includes("?") ? request.url.slice(request.url.indexOf("?")) : "";
      response.redirect(302, `/app/${query}`);
      return;
    }
    response.setHeader("Cache-Control", "private, no-cache");
    response.sendFile(appIndexFile(), { cacheControl: false }, (error) => {
      if (error) {
        response
          .status(404)
          .type("html")
          .send(renderMessagePage("Nicht verfügbar", "Nicht verfügbar", "Dieser Bereich fehlt in diesem Deploy."));
      }
    });
  });

  app.get("/js/konto.js", requireUser, (_request, response) => {
    response.sendFile(join(privateJsDir, "konto.js"));
  });

  app.get("/js/admin.js", requireAdmin, (_request, response) => {
    response.sendFile(join(privateJsDir, "admin.js"));
  });
  app.use(globalRateLimit);

  async function tryDevAutoLogin(request: Request, response: Response): Promise<boolean> {
    if (!isDevAutoLoginEnabled || request.authUser) {
      return false;
    }

    const result = await issueDevAutoLoginSession({
      ip: getClientIp(request),
      userAgent: request.get("user-agent") ?? undefined,
    });
    response.cookie(getSessionCookieName(), result.sessionToken, cookieOptions(true));
    response.cookie("mathehub-csrf", result.csrfToken, {
      httpOnly: false,
      sameSite: "strict",
      secure: env.COOKIE_SECURE,
      path: "/",
    });
    response.redirect(PLAYER_HOME);
    return true;
  }

  app.get("/", asyncRoute(async (request, response) => {
    if (await tryDevAutoLogin(request, response)) {
      return;
    }

    if (request.authUser?.role === UserRole.admin) {
      response.redirect("/admin");
      return;
    }

    if (request.authUser?.role === UserRole.user) {
      response.redirect(PLAYER_HOME);
      return;
    }

    response.type("html").send(homePage());
  }));

  app.get("/setup", asyncRoute(async (request, response) => {
    if ((await adminExists()) || request.query.token !== env.SETUP_TOKEN) {
      response.status(404).type("html").send(renderErrorPage(404));
      return;
    }

    response.type("html").send(setupPage());
  }));

  app.get("/register", (_request, response) => {
    response.type("html").send(registerPage());
  });

  app.get("/login", asyncRoute(async (request, response) => {
    if (await tryDevAutoLogin(request, response)) {
      return;
    }
    response.type("html").send(loginPage(false));
  }));

  app.get("/admin-login", (_request, response) => {
    response.type("html").send(loginPage(true));
  });

  const publicLegalSlugs: LegalSlug[] = [
    "impressum",
    "datenschutz",
    "nutzungsbedingungen",
    "jugendschutz",
    "virtuelle-waehrung",
    "schulnutzung",
    "cookies",
    "roulette-regeln",
    "plinko-regeln",
  ];

  for (const slug of publicLegalSlugs) {
    app.get(`/${slug}`, (_request, response) => {
      response.type("html").send(legalDocumentPage(slug));
    });
  }

  // Alias: alte URL bleibt erreichbar
  app.get("/privacy", (_request, response) => {
    response.redirect(301, "/datenschutz");
  });

  app.get("/consent", requireUser, (request, response) => {
    if (!needsLegalReaccept(request.authUser!)) {
      response.redirect(PLAYER_HOME);
      return;
    }

    response.type("html").send(consentPage());
  });

  app.get("/lobby", (_request, response) => {
    response.redirect(301, "/konto");
  });

  app.get("/konto", requireUser, (request, response) => {
    if (needsLegalReaccept(request.authUser!)) {
      response.redirect("/consent");
      return;
    }

    // Konto-/Datenschutz-Tools liegen unter /konto, der Bereich nach dem Login unter /app.
    response.type("html").send(kontoPage(request.authUser!.username));
  });

  app.get("/admin", requireAdmin, (request, response) => {
    response.type("html").send(adminPage(request.authUser!.username));
  });

  app.get("/api/me", asyncRoute(async (request, response) => {
    let wallet = null;
    let features = null;

    // Wallet und Feature-Flag parallel – ein DB-Roundtrip statt zwei.
    if (request.authUser?.role === UserRole.user) {
      const [row, multiplayer] = await Promise.all([
        prisma.wallet.findUnique({
          where: { userId: request.authUser.id },
          select: { coins: true, gems: true },
        }),
        isMultiplayerEnabled(),
      ]);
      wallet = { coins: row?.coins ?? 0, gems: row?.gems ?? 0 };
      features = {
        multiplayer,
        casino: isCasinoEnabled() && canAccessCasino(request.authUser),
      };
    }

    response.json({
      user: request.authUser ?? null,
      wallet,
      features,
      csrfToken: request.authSession?.csrfToken ?? request.cookies["mathehub-csrf"] ?? null,
    });
  }));

  app.post("/api/heartbeat", requireAuth, requireCsrf, asyncRoute(async (request, response) => {
    await span("presence", () => recordHeartbeat({
      user: request.authUser!,
      session: request.authSession!,
      area: String(request.body.area ?? "Lobby"),
      currentGame:
        typeof request.body.currentGame === "string" ? request.body.currentGame : null,
      visibility:
        request.body.visibility === "hidden" ? "hidden" : "active",
    }));

    // Zähler für Glocke und Freunde-Menü kommen mit dem Heartbeat (kein eigener Poll).
    if (request.authUser!.role === UserRole.user) {
      const [social, duel] = await Promise.all([
        getSocialCounters(request.authUser!.id),
        request.body.duel === true ? getDuelHeartbeatState(request.authUser!.id) : Promise.resolve(null),
      ]);
      response.json({ ok: true, social, duel });
      return;
    }
    response.json({ ok: true });
  }));

  app.post("/api/presence/offline", requireAuth, asyncRoute(async (request, response) => {
    await markOffline({ userId: request.authUser!.id });
    response.json({ ok: true });
  }));

  app.get("/api/player/alerts", requireUser, asyncRoute(async (request, response) => {
    response.json(await getPlayerAlerts(request.authUser!.id));
  }));

  app.post("/api/player/warnings/acknowledge", requireUser, requireCsrf, asyncRoute(async (request, response) => {
    await acknowledgeWarnings(request.authUser!.id);
    response.json({ ok: true });
  }));

  app.get("/api/admin/dashboard", requireAdmin, asyncRoute(async (request, response) => {
    const data = await listDashboardData(
      typeof request.query.search === "string" ? request.query.search : undefined,
    );
    response.json(data);
  }));

  app.get("/api/admin/overview", requireAdmin, asyncRoute(async (_request, response) => {
    response.json(await getOverviewData());
  }));

  app.get("/api/admin/search", requireAdmin, asyncRoute(async (request, response) => {
    response.json(
      await adminSearch({
        query: typeof request.query.query === "string" ? request.query.query : undefined,
        page: typeof request.query.page === "string" ? Number(request.query.page) : undefined,
        pageSize:
          typeof request.query.pageSize === "string" ? Number(request.query.pageSize) : undefined,
      }),
    );
  }));

  app.get("/api/admin/keys", requireAdmin, asyncRoute(async (request, response) => {
    response.json(
      await listRegistrationKeysPaged({
        query: typeof request.query.query === "string" ? request.query.query : undefined,
        page: typeof request.query.page === "string" ? Number(request.query.page) : undefined,
        pageSize:
          typeof request.query.pageSize === "string" ? Number(request.query.pageSize) : undefined,
      }),
    );
  }));

  app.get("/api/admin/logs", requireAdmin, asyncRoute(async (request, response) => {
    response.json(
      await listAuditLogsPaged({
        page: typeof request.query.page === "string" ? Number(request.query.page) : undefined,
        pageSize:
          typeof request.query.pageSize === "string" ? Number(request.query.pageSize) : undefined,
      }),
    );
  }));

  app.get("/api/admin/presence/live", requireAdmin, asyncRoute(async (_request, response) => {
    response.json({ items: await getLivePresence() });
  }));

  app.get("/api/admin/presence/offline", requireAdmin, asyncRoute(async (_request, response) => {
    response.json({ items: await getOfflinePresence() });
  }));

  app.get("/api/admin/moderation", requireAdmin, asyncRoute(async (_request, response) => {
    response.json(await listModerationOverview());
  }));

  app.post("/api/admin/reauth", requireAdmin, requireCsrf, asyncRoute(async (request, response) => {
    response.json(await verifyAdminReauth({
      adminId: request.authUser!.id,
      password: String(request.body.password ?? ""),
      ip: getClientIp(request),
    }));
  }));

  app.post("/api/admin/moderation/warnings", requireAdmin, requireCsrf, asyncRoute(async (request, response) => {
    response.status(201).json(await createWarning({
      userId: String(request.body.userId ?? ""),
      adminId: request.authUser!.id,
      reason: String(request.body.reason ?? ""),
      severity: String(request.body.severity ?? "mittel") as "leicht" | "mittel" | "schwer",
      ip: getClientIp(request),
    }));
  }));

  app.post("/api/admin/moderation/notes", requireAdmin, requireCsrf, asyncRoute(async (request, response) => {
    response.status(201).json(await createAdminNote({
      userId: String(request.body.userId ?? ""),
      authorId: request.authUser!.id,
      note: String(request.body.note ?? ""),
      ip: getClientIp(request),
    }));
  }));

  app.post("/api/admin/moderation/bans", requireAdmin, requireCsrf, asyncRoute(async (request, response) => {
    response.status(201).json(await createBan({
      userId: String(request.body.userId ?? ""),
      adminId: request.authUser!.id,
      category: String(request.body.category ?? ""),
      reason: String(request.body.reason ?? ""),
      durationHours: request.body.durationHours ? Number(request.body.durationHours) : undefined,
      permanent: Boolean(request.body.permanent),
      reauthToken: typeof request.body.reauthToken === "string" ? request.body.reauthToken : undefined,
      ip: getClientIp(request),
    }));
  }));

  app.post("/api/admin/moderation/mutes", requireAdmin, requireCsrf, asyncRoute(async (request, response) => {
    response.status(201).json(await createMute({
      userId: String(request.body.userId ?? ""),
      adminId: request.authUser!.id,
      reason: String(request.body.reason ?? ""),
      durationHours: Number(request.body.durationHours ?? 1),
      ip: getClientIp(request),
    }));
  }));

  app.post("/api/admin/moderation/bans/:id/lift", requireAdmin, requireCsrf, asyncRoute(async (request, response) => {
    await liftBan({
      banId: request.params.id,
      adminId: request.authUser!.id,
      reason: String(request.body.reason ?? ""),
      ip: getClientIp(request),
    });
    response.json({ ok: true });
  }));

  app.get("/api/admin/economy", requireAdmin, asyncRoute(async (_request, response) => {
    response.json(await getEconomyOverview());
  }));

  app.post("/api/admin/economy/adjust", requireAdmin, requireCsrf, asyncRoute(async (request, response) => {
    response.status(201).json(await adjustWallet({
      userId: String(request.body.userId ?? ""),
      adminId: request.authUser!.id,
      assetType: String(request.body.assetType ?? "coins") as "coins" | "gems",
      mode: String(request.body.mode ?? "add") as "add" | "remove" | "set",
      amount: Number(request.body.amount ?? 0),
      reason: String(request.body.reason ?? ""),
      idempotencyKey: String(request.body.idempotencyKey ?? ""),
      ip: getClientIp(request),
    }));
  }));

  app.post("/api/admin/economy/bulk-adjust", requireAdmin, requireCsrf, asyncRoute(async (request, response) => {
    response.status(201).json(await adjustWalletBulk({
      adminId: request.authUser!.id,
      assetType: String(request.body.assetType ?? "coins") as "coins" | "gems",
      mode: String(request.body.mode ?? "add") as "add" | "remove" | "set",
      amount: Number(request.body.amount ?? 0),
      reason: String(request.body.reason ?? ""),
      idempotencyKey: String(request.body.idempotencyKey ?? ""),
      targetUserIds: Array.isArray(request.body.targetUserIds) ? request.body.targetUserIds.map(String) : [],
      ip: getClientIp(request),
    }));
  }));

  app.post("/api/admin/items", requireAdmin, requireCsrf, asyncRoute(async (request, response) => {
    response.status(201).json(await createItem({
      name: String(request.body.name ?? ""),
      description: String(request.body.description ?? ""),
      rarity: String(request.body.rarity ?? ""),
      stackable: Boolean(request.body.stackable),
      active: request.body.active !== false,
      adminId: request.authUser!.id,
      ip: getClientIp(request),
    }));
  }));

  app.get("/api/admin/settings", requireAdmin, asyncRoute(async (request, response) => {
    response.json(await getAdminSettings(request.authUser!.id));
  }));

  app.post("/api/admin/settings/password", requireAdmin, requireCsrf, asyncRoute(async (request, response) => {
    await changeAdminPassword({
      adminId: request.authUser!.id,
      currentPassword: String(request.body.currentPassword ?? ""),
      newPassword: String(request.body.newPassword ?? ""),
      reauthToken: String(request.body.reauthToken ?? ""),
      ip: getClientIp(request),
    });
    response.json({ ok: true });
  }));

  app.post("/api/admin/settings/backup-codes", requireAdmin, requireCsrf, asyncRoute(async (request, response) => {
    response.json(await regenerateAdminBackupCodes({
      adminId: request.authUser!.id,
      reauthToken: String(request.body.reauthToken ?? ""),
      ip: getClientIp(request),
    }));
  }));

  app.get("/api/admin/players", requireAdmin, asyncRoute(async (request, response) => {
    response.json(
      await listPlayers({
        page: typeof request.query.page === "string" ? Number(request.query.page) : undefined,
        pageSize:
          typeof request.query.pageSize === "string" ? Number(request.query.pageSize) : undefined,
        query: typeof request.query.query === "string" ? request.query.query : undefined,
        status:
          typeof request.query.status === "string"
            ? (request.query.status as "alle" | "online" | "inaktiv" | "offline" | "gesperrt")
            : undefined,
      }),
    );
  }));

  app.get("/api/admin/players/:id", requireAdmin, asyncRoute(async (request, response) => {
    response.json(await getPlayerProfile(request.params.id));
  }));

  app.get("/api/admin/players/:id/activity", requireAdmin, asyncRoute(async (request, response) => {
    response.json(
      await listPlayerActivity(
        request.params.id,
        typeof request.query.page === "string" ? Number(request.query.page) : 1,
        typeof request.query.pageSize === "string" ? Number(request.query.pageSize) : 20,
      ),
    );
  }));

  app.post("/api/setup", requireCsrf, asyncRoute(async (request, response) => {
    if (await adminExists()) {
      response.status(404).json({ error: "Setup nicht verfuegbar." });
      return;
    }

    const result = await setupAdmin({
      setupToken: String(request.body.setupToken ?? ""),
      password: String(request.body.password ?? ""),
      ip: getClientIp(request),
    });

    response.json(result);
  }));

  app.post("/api/register", requireCsrf, asyncRoute(async (request, response) => {
    const acceptTerms =
      request.body.acceptTerms === true || request.body.acceptTerms === "on";
    const acceptPrivacy =
      request.body.acceptPrivacy === true || request.body.acceptPrivacy === "on";
    const ageBand = String(request.body.ageBand ?? "");

    if (!acceptTerms || !acceptPrivacy) {
      response.status(400).json({
        error: "Zustimmung zu Nutzungsbedingungen und Datenschutz ist erforderlich.",
      });
      return;
    }

    // Kein Mindestalter: Checkbox sendet value "ok" bzw. Boolean true
    const ageOk =
      ageBand === "ok" ||
      request.body.ageBand === true ||
      request.body.ageGroupConfirmed === true;

    if (!ageOk) {
      response.status(400).json({ error: "Altersregelung muss zur Kenntnis genommen werden." });
      return;
    }

    const user = await registerUser({
      registrationKey: String(request.body.registrationKey ?? ""),
      username: String(request.body.username ?? ""),
      password: String(request.body.password ?? ""),
      passwordConfirm: String(request.body.passwordConfirm ?? ""),
      acceptTerms: true,
      acceptPrivacy: true,
      ageGroupConfirmed: true,
      underMinAge: false,
      ip: getClientIp(request),
    });

    response.status(201).json({
      message: "Konto erstellt. Du kannst dich jetzt anmelden.",
      username: user.username,
    });
  }));

  app.post("/api/login", requireCsrf, asyncRoute(async (request, response) => {
    const result = await login({
      username: String(request.body.username ?? ""),
      password: String(request.body.password ?? ""),
      remember: Boolean(request.body.remember),
      ip: getClientIp(request),
      userAgent: request.get("user-agent"),
      kind: "user",
    });

    const remember = Boolean(request.body.remember);
    response.cookie(
      getSessionCookieName(),
      result.sessionToken,
      cookieOptions(remember),
    );
    response.cookie("mathehub-csrf", result.csrfToken, {
      httpOnly: false,
      sameSite: "strict",
      secure: env.COOKIE_SECURE,
      path: "/",
    });
    response.json({
      redirectTo: needsLegalReaccept(result.user) ? "/consent" : PLAYER_HOME,
    });
  }));

  app.post("/api/consent", requireUser, requireCsrf, asyncRoute(async (request, response) => {
    const acceptTerms =
      request.body.acceptTerms === true || request.body.acceptTerms === "on";
    const acceptPrivacy =
      request.body.acceptPrivacy === true || request.body.acceptPrivacy === "on";

    if (!acceptTerms || !acceptPrivacy) {
      response.status(400).json({ error: "Beide Zustimmungen sind erforderlich." });
      return;
    }

    await acceptCurrentLegalVersions({
      userId: request.authUser!.id,
      ip: getClientIp(request),
    });
    invalidateCachedSessionsOfUser(request.authUser!.id);
    response.json({ redirectTo: PLAYER_HOME });
  }));

  app.post("/api/me/export", requireUser, requireCsrf, asyncRoute(async (request, response) => {
    const data = await exportOwnData(request.authUser!.id);
    response.setHeader("Content-Disposition", 'attachment; filename="mathe-hub-datenexport.json"');
    response.json(data);
  }));

  app.post("/api/me/delete", requireUser, requireCsrf, asyncRoute(async (request, response) => {
    await deleteOwnAccount({
      userId: request.authUser!.id,
      password: String(request.body.password ?? ""),
      ip: getClientIp(request),
    });
    invalidateCachedSessionsOfUser(request.authUser!.id);
    response.clearCookie(getSessionCookieName(), clearCookieOptions());
    response.clearCookie("mathehub-csrf", {
      httpOnly: false,
      sameSite: "strict",
      secure: env.COOKIE_SECURE,
      path: "/",
    });
    response.json({ redirectTo: "/login", message: "Account geloescht." });
  }));

  app.post("/api/me/privacy-request", requireUser, requireCsrf, asyncRoute(async (request, response) => {
    const row = await createPrivacyRequest({
      userId: request.authUser!.id,
      usernameHint: request.authUser!.username,
      type: String(request.body.type ?? "sonstiges"),
      message: String(request.body.message ?? ""),
      ip: getClientIp(request),
    });
    response.status(201).json({ id: row.id, dueAt: row.dueAt });
  }));

  app.get("/api/admin/legal", requireAdmin, asyncRoute(async (_request, response) => {
    response.json({
      overview: getLegalAdminOverview(),
      requests: await listPrivacyRequests(),
    });
  }));

  app.post("/api/admin/legal/requests/:id", requireAdmin, requireCsrf, asyncRoute(async (request, response) => {
    response.json(
      await updatePrivacyRequest({
        id: String(request.params.id),
        status: String(request.body.status ?? ""),
        adminNote: typeof request.body.adminNote === "string" ? request.body.adminNote : undefined,
        adminId: request.authUser!.id,
        ip: getClientIp(request),
      }),
    );
  }));

  app.post("/api/admin-login", requireCsrf, asyncRoute(async (request, response) => {
    const result = await login({
      username: String(request.body.username ?? ""),
      password: String(request.body.password ?? ""),
      totpToken: String(request.body.totpToken ?? ""),
      ip: getClientIp(request),
      userAgent: request.get("user-agent"),
      kind: "admin",
    });

    response.cookie(
      getSessionCookieName(),
      result.sessionToken,
      cookieOptions(false),
    );
    response.cookie("mathehub-csrf", result.csrfToken, {
      httpOnly: false,
      sameSite: "strict",
      secure: env.COOKIE_SECURE,
      path: "/",
    });
    response.json({ redirectTo: "/admin" });
  }));

  app.post("/api/logout", requireAuth, requireCsrf, asyncRoute(async (request, response) => {
    await logout(
      request.authSession!.id,
      request.authUser?.id ?? null,
      getClientIp(request),
    );

    response.clearCookie(getSessionCookieName(), clearCookieOptions());
    response.clearCookie("mathehub-csrf", {
      httpOnly: false,
      sameSite: "strict",
      secure: env.COOKIE_SECURE,
      path: "/",
    });
    response.json({ redirectTo: "/login" });
  }));

  app.post("/api/admin/keys", requireAdmin, requireCsrf, asyncRoute(async (request, response) => {
    const result = await createRegistrationKey({
      label: String(request.body.label ?? ""),
      expiresAt:
        typeof request.body.expiresAt === "string" ? request.body.expiresAt : undefined,
      actorId: request.authUser!.id,
      ip: getClientIp(request),
    });

    response.status(201).json(result);
  }));

  app.post(
    "/api/admin/keys/:id/revoke",
    requireAdmin,
    requireCsrf,
    asyncRoute(async (request, response) => {
      await revokeRegistrationKey({
        keyId: request.params.id,
        actorId: request.authUser!.id,
        ip: getClientIp(request),
      });
      response.json({ ok: true });
    }),
  );

  app.post(
    "/api/admin/users/:id/block",
    requireAdmin,
    requireCsrf,
    asyncRoute(async (request, response) => {
      await blockUser({
        userId: request.params.id,
        actorId: request.authUser!.id,
        ip: getClientIp(request),
      });
      response.json({ ok: true });
    }),
  );

  app.post(
    "/api/admin/users/:id/delete",
    requireAdmin,
    requireCsrf,
    asyncRoute(async (request, response) => {
      await deleteUser({
        userId: request.params.id,
        actorId: request.authUser!.id,
        ip: getClientIp(request),
      });
      response.json({ ok: true });
    }),
  );

  app.post(
    "/api/admin/sessions/:id/revoke",
    requireAdmin,
    requireCsrf,
    asyncRoute(async (request, response) => {
      await revokeSessionByAdmin({
        sessionId: request.params.id,
        actorId: request.authUser!.id,
        ip: getClientIp(request),
      });
      response.json({ ok: true });
    }),
  );

  registerSocialRoutes(app);
  registerMultiplayerRoutes(app);
  registerRouletteRoutes(app);
  registerPlinkoRoutes(app);
  registerAdminSocialRoutes(app);

  app.use((_request, response) => {
    response.status(404).type("html").send(renderErrorPage(404));
  });

  app.use((error: unknown, request: Request, response: Response, next: NextFunction) => {
    // Datenbank wacht gerade auf (Neon Free) → freundlich um einen neuen Versuch bitten.
    if (isDatabaseUnavailable(error) && !response.headersSent) {
      console.error("[db] nicht erreichbar", (error as { errorCode?: string }).errorCode ?? "");
      response.setHeader("Retry-After", "2");
      if (request.path.startsWith("/api/")) {
        response.status(503).json({ error: "Verbinde mit der Datenbank …", retry: true });
      } else {
        response.status(503).type("html").send(renderConnectingPage());
      }
      return;
    }
    next(error);
  });

  app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
    // Gewollte Fehler mit festem Status und verständlicher Meldung
    if (error instanceof HttpError) {
      if (response.headersSent) return;
      if (_request.path.startsWith("/api/")) {
        response.status(error.status).json({ error: error.message, ...(error.code ? { code: error.code } : {}) });
      } else {
        response
          .status(error.status)
          .type("html")
          .send(error.status === 404 ? renderErrorPage(404) : renderMessagePage("Fehler", "Fehler", error.message));
      }
      return;
    }

    console.error(error);

    const message =
      error instanceof Error ? error.message : "Interner Serverfehler.";
    const status =
      message === "Benutzername oder Passwort falsch" ||
      message === "Ungültiger oder bereits verwendeter Zugangscode"
        ? 400
        : message === "Zu viele Fehlversuche. Bitte spaeter erneut versuchen."
          ? 429
          : message === "Setup nicht verfuegbar."
            ? 404
            : 400;

    if (response.headersSent) {
      return;
    }

    if (_request.path.startsWith("/api/")) {
      response.status(status).json({
        error:
          status === 400 || status === 404 || status === 429
            ? message
            : "Interner Serverfehler.",
      });
      return;
    }

    response
      .status(status)
      .type("html")
      .send(
        status >= 500
          ? renderErrorPage(500)
          : status === 404
            ? renderErrorPage(404)
            : renderMessagePage("Fehler", "Fehler", message),
      );
  });

  markAppReady();
  return app;
}
