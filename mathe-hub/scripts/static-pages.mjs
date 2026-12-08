/**
 * Statische Fassungen von Start-, Login-, Registrierungs- und Admin-Login-Seite
 * im neutralen Mathe-Hub-Design. Gleiches Markup wie renderPublicPage in src/utils/html.ts.
 */

const SITE_NAME = "Mathe Hub";
const DESCRIPTION = "Mathe Hub – dein Arbeitsbereich.";

/** Dateien aus mathe-hub/public, die die statischen Seiten brauchen. */
export const STATIC_ASSETS = [
  "css/site.css",
  "js/auth.js",
  "js/password-toggle.js",
  "js/cookies.js",
  "js/hintergrund.js",
  "img/koordinatensystem.svg",
  "img/formeln.svg",
  "favicon.svg",
  "apple-touch-icon.png",
  "robots.txt",
];

function layout({ title, heading, intro, body, nav = "", variant = "" }) {
  const fullTitle = title ? `${SITE_NAME} – ${title}` : SITE_NAME;
  return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${fullTitle}</title>
<meta name="description" content="${DESCRIPTION}" />
<meta name="robots" content="noindex, nofollow" />
<meta name="color-scheme" content="light dark" />
<meta name="theme-color" content="#f7f8fa" media="(prefers-color-scheme: light)" />
<meta name="theme-color" content="#14181e" media="(prefers-color-scheme: dark)" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="${SITE_NAME}" />
<meta property="og:title" content="${fullTitle}" />
<meta property="og:description" content="${DESCRIPTION}" />
<meta property="og:locale" content="de_DE" />
<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<link rel="stylesheet" href="/css/site.css" />
</head>
<body class="site">
<div class="math-bg" aria-hidden="true">
  <div class="math-bg__graphs"></div>
  <div class="math-bg__formulas"></div>
</div>
<header class="site-header">
  <a class="site-brand" href="/"><img src="/favicon.svg" alt="" width="28" height="28" />${SITE_NAME}</a>
</header>
<main class="site-main">
  <section class="panel${variant ? ` panel--${variant}` : ""}" aria-labelledby="seitentitel">
    <h1 id="seitentitel">${heading}</h1>
    <p class="panel-intro">${intro}</p>
    ${body}
  </section>
  ${nav}
</main>
<footer class="site-footer">
  <nav class="footer-nav" aria-label="Rechtliches">
    <a href="/impressum">Impressum</a>
    <a href="/datenschutz">Datenschutz</a>
    <a href="/nutzungsbedingungen">Nutzungsbedingungen</a>
    <a href="/admin-login">Verwaltung</a>
    <button type="button" class="link-button" data-open-cookie-settings>Cookie-Einstellungen</button>
  </nav>
</footer>
<script type="module" src="/js/auth.js"></script>
<script type="module" src="/js/password-toggle.js"></script>
<script type="module" src="/js/cookies.js"></script>
<script type="module" src="/js/hintergrund.js"></script>
</body>
</html>
`;
}

function form(id, action, fields, submitLabel) {
  return `<form data-form="${id}" data-endpoint="${action}" class="form">
      ${fields}
      <p class="status" data-status="${id}" role="status" aria-live="polite"></p>
      <button type="submit" class="button primary">${submitLabel}</button>
    </form>`;
}

function field(label, name, attributes, hint = "") {
  const describedBy = hint ? ` aria-describedby="${name}-hinweis"` : "";
  const hintHtml = hint ? `<span class="field-hint" id="${name}-hinweis">${hint}</span>` : "";
  return `<label class="field"><span class="field-label">${label}</span><input name="${name}" ${attributes}${describedBy} />${hintHtml}</label>`;
}

function passwordField(label, name, attributes, hint = "") {
  const describedBy = hint ? ` aria-describedby="${name}-hinweis"` : "";
  const hintHtml = hint ? `<span class="field-hint" id="${name}-hinweis">${hint}</span>` : "";
  return `<label class="password-field"><span>${label}</span><span class="password-field-control"><input name="${name}" type="password" ${attributes}${describedBy} /><button class="password-toggle" type="button" aria-pressed="false" aria-label="Passwort anzeigen">Anzeigen</button></span>${hintHtml}</label>`;
}

const USERNAME_LOGIN = field(
  "Benutzername",
  "username",
  'maxlength="20" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required',
);

const navTo = (text, href, label) =>
  `<nav class="auth-switch" aria-label="Weitere Optionen"><span>${text} <a href="${href}">${label}</a></span></nav>`;

export function renderStaticAuthPages() {
  return {
    index: layout({
      heading: SITE_NAME,
      intro:
        "Dein persönlicher Arbeitsbereich. Melde dich mit deinem Konto an oder erstelle ein neues Konto mit deinem Zugangscode.",
      variant: "home",
      body: `<div class="panel-actions">
      <a class="button primary" href="/login">Anmelden</a>
      <a class="button secondary" href="/register">Konto erstellen</a>
    </div>`,
    }),
    login: layout({
      title: "Anmelden",
      heading: "Anmelden",
      intro: "Willkommen zurück. Melde dich mit deinem Benutzernamen und Passwort an.",
      nav: navTo("Noch kein Konto?", "/register", "Konto erstellen"),
      body: form(
        "login",
        "/api/login",
        `${USERNAME_LOGIN}
      ${passwordField("Passwort", "password", 'maxlength="128" autocomplete="current-password" required')}
      <label class="check"><input name="remember" type="checkbox" /> <span>Angemeldet bleiben</span></label>`,
        "Anmelden",
      ),
    }),
    register: layout({
      title: "Konto erstellen",
      heading: "Konto erstellen",
      intro: "Für ein neues Konto brauchst du einen gültigen Zugangscode.",
      nav: navTo("Schon ein Konto?", "/login", "Anmelden"),
      variant: "wide",
      body: form(
        "register",
        "/api/register",
        `${field("Zugangscode", "registrationKey", 'maxlength="64" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" required')}
      ${field("Benutzername", "username", 'minlength="3" maxlength="20" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required', "3 bis 20 Zeichen: Buchstaben, Ziffern, _ und -")}
      ${passwordField("Passwort", "password", 'minlength="12" maxlength="128" autocomplete="new-password" required', "Mindestens 12 Zeichen mit mindestens drei dieser Arten: Kleinbuchstaben, Großbuchstaben, Ziffern, Sonderzeichen.")}
      ${passwordField("Passwort wiederholen", "passwordConfirm", 'minlength="12" maxlength="128" autocomplete="new-password" required')}
      <fieldset class="form-group">
        <legend>Altersregelung</legend>
        <p>Zielgruppe: kein festes Mindestalter; Erziehungsberechtigte sollen die Nutzung begleiten.</p>
        <label class="check"><input name="ageBand" type="checkbox" value="ok" required /> <span>Ich habe zur Kenntnis genommen, dass kein Mindestalter gilt und Erziehungsberechtigte die Nutzung begleiten sollen.</span></label>
      </fieldset>
      <label class="check"><input name="acceptTerms" type="checkbox" required /> <span>Ich akzeptiere die <a href="/nutzungsbedingungen" target="_blank" rel="noopener">Nutzungsbedingungen</a>.</span></label>
      <label class="check"><input name="acceptPrivacy" type="checkbox" required /> <span>Ich habe die <a href="/datenschutz" target="_blank" rel="noopener">Datenschutzerklärung</a> gelesen.</span></label>`,
        "Konto erstellen",
      ),
    }),
    "admin-login": layout({
      title: "Admin-Anmeldung",
      heading: "Admin-Anmeldung",
      intro: "Anmeldung für die Verwaltung mit Passwort und Bestätigungscode.",
      nav: '<nav class="auth-switch" aria-label="Weitere Optionen"><a href="/">Zur Startseite</a></nav>',
      body: form(
        "admin-login",
        "/api/admin-login",
        `${USERNAME_LOGIN}
      ${passwordField("Passwort", "password", 'maxlength="128" autocomplete="current-password" required')}
      ${field("Bestätigungscode", "totpToken", 'inputmode="numeric" maxlength="32" autocomplete="one-time-code" autocapitalize="none" autocorrect="off" spellcheck="false" required', "Sechsstelliger Code aus der Authenticator-App oder ein Backup-Code.")}`,
        "Anmelden",
      ),
    }),
  };
}
