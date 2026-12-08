function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export const SITE_NAME = "Mathe Hub";
const SITE_DESCRIPTION = "Mathe Hub – dein Arbeitsbereich.";

export function pageTitle(subtitle?: string): string {
  return subtitle ? `${SITE_NAME} – ${subtitle}` : SITE_NAME;
}

function headTags(options: { title: string; description: string; stylesheet: string }): string {
  const title = escapeHtml(options.title);
  const description = escapeHtml(options.description);
  return `<meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <meta name="robots" content="noindex, nofollow" />
    <meta name="color-scheme" content="light dark" />
    <meta name="theme-color" content="#f7f8fa" media="(prefers-color-scheme: light)" />
    <meta name="theme-color" content="#14181e" media="(prefers-color-scheme: dark)" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${SITE_NAME}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:locale" content="de_DE" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <link rel="stylesheet" href="${options.stylesheet}" />`;
}

const SCRIPT_FOOTER = `<script type="module" src="/js/password-toggle.js"></script>
    <script type="module" src="/js/cookies.js"></script>`;

function scriptTag(src?: string): string {
  return src ? `<script type="module" src="${escapeHtml(src)}"></script>` : "";
}

/* ---------- Öffentliche Seiten (vor dem Login) ---------- */

export type PublicNav = "login" | "register" | "home-link" | "none";

type PublicPageOptions = {
  /** Teil hinter „Mathe Hub – “ im Tab; leer = nur „Mathe Hub“ */
  title?: string;
  heading: string;
  intro: string;
  body: string;
  description?: string;
  nav?: PublicNav;
  script?: string;
  variant?: "home" | "wide";
};

const PUBLIC_FOOTER = `
  <footer class="site-footer">
    <nav class="footer-nav" aria-label="Rechtliches">
      <a href="/impressum">Impressum</a>
      <a href="/datenschutz">Datenschutz</a>
      <a href="/nutzungsbedingungen">Nutzungsbedingungen</a>
      <a href="/admin-login">Verwaltung</a>
      <button type="button" class="link-button" data-open-cookie-settings>Cookie-Einstellungen</button>
    </nav>
  </footer>`;

function publicNav(nav: PublicNav | undefined): string {
  if (nav === "login") {
    return `<nav class="auth-switch" aria-label="Weitere Optionen">
      <span>Noch kein Konto? <a href="/register">Konto erstellen</a></span>
    </nav>`;
  }
  if (nav === "register") {
    return `<nav class="auth-switch" aria-label="Weitere Optionen">
      <span>Schon ein Konto? <a href="/login">Anmelden</a></span>
    </nav>`;
  }
  if (nav === "home-link") {
    return `<nav class="auth-switch" aria-label="Weitere Optionen">
      <a href="/">Zur Startseite</a>
    </nav>`;
  }
  return "";
}

export function renderPublicPage(options: PublicPageOptions): string {
  const title = pageTitle(options.title);
  const description = options.description ?? SITE_DESCRIPTION;
  const panelClass = ["panel", options.variant ? `panel--${options.variant}` : ""]
    .filter(Boolean)
    .join(" ");

  return `<!DOCTYPE html>
<html lang="de">
  <head>
    ${headTags({ title, description, stylesheet: "/css/site.css" })}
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
      <section class="${panelClass}" aria-labelledby="seitentitel">
        <h1 id="seitentitel">${escapeHtml(options.heading)}</h1>
        <p class="panel-intro">${escapeHtml(options.intro)}</p>
        ${options.body}
      </section>
      ${publicNav(options.nav)}
    </main>
    ${PUBLIC_FOOTER}
    ${scriptTag(options.script)}
    ${SCRIPT_FOOTER}
    <script type="module" src="/js/hintergrund.js"></script>
  </body>
</html>`;
}

export function renderMessagePage(title: string, heading: string, message: string): string {
  return renderPublicPage({
    title,
    heading,
    intro: message,
    body: `<div class="panel-actions"><a class="button primary" href="/">Zur Startseite</a></div>`,
  });
}

export function renderErrorPage(status: 404 | 500): string {
  return status === 404
    ? renderMessagePage(
        "Seite nicht gefunden",
        "Seite nicht gefunden",
        "Unter dieser Adresse gibt es leider keine Seite.",
      )
    : renderMessagePage(
        "Fehler",
        "Etwas ist schiefgelaufen",
        "Bitte versuche es in einem Moment noch einmal.",
      );
}

/* ---------- Rechtstexte ---------- */

const LEGAL_FOOTER = `
  <footer class="site-footer">
    <nav class="footer-nav" aria-label="Rechtliches">
      <a href="/impressum">Impressum</a>
      <a href="/datenschutz">Datenschutz</a>
      <a href="/nutzungsbedingungen">Nutzungsbedingungen</a>
      <a href="/jugendschutz">Jugendschutz</a>
      <a href="/virtuelle-waehrung">Virtuelle Währung</a>
      <a href="/schulnutzung">Schulnutzung</a>
      <a href="/cookies">Cookies</a>
      <button type="button" class="link-button" data-open-cookie-settings>Cookie-Einstellungen</button>
    </nav>
  </footer>`;

export function renderLegalPage(options: {
  title: string;
  heading: string;
  description: string;
  body: string;
}): string {
  return `<!DOCTYPE html>
<html lang="de">
  <head>
    ${headTags({
      title: pageTitle(options.title),
      description: options.description || SITE_DESCRIPTION,
      stylesheet: "/css/site.css",
    })}
  </head>
  <body class="legal-shell">
    <main class="page-legal">
      <header class="hero-legal">
        <p class="eyebrow"><a href="/">${SITE_NAME}</a></p>
        <h1>${escapeHtml(options.heading)}</h1>
        ${options.description ? `<p class="hero-copy">${escapeHtml(options.description)}</p>` : ""}
      </header>
      ${options.body}
      ${LEGAL_FOOTER}
    </main>
    ${SCRIPT_FOOTER}
  </body>
</html>`;
}

/* ---------- Bereich nach dem Login und Admin-Dashboard ---------- */

const APP_FOOTER = `
  <footer class="site-footer">
    <nav class="footer-nav" aria-label="Rechtliches">
      <a href="/impressum">Impressum</a>
      <a href="/datenschutz">Datenschutz</a>
      <a href="/nutzungsbedingungen">Nutzungsbedingungen</a>
      <a href="/jugendschutz">Jugendschutz</a>
      <a href="/virtuelle-waehrung">Virtuelle Währung</a>
      <a href="/schulnutzung">Schulnutzung</a>
      <a href="/cookies">Cookies</a>
      <a href="#cookie-settings" data-open-cookie-settings>Cookie-Einstellungen</a>
    </nav>
  </footer>
`;

type LayoutOptions = {
  title: string;
  heading: string;
  description: string;
  body: string;
  script?: string;
  admin?: boolean;
};

export function renderLayout(options: LayoutOptions): string {
  const bodyClass = options.admin ? "admin-shell" : "public-shell game-shell";

  const topBar = options.admin
    ? '<div class="background-glow"></div>'
    : `
    <header class="auth-top-bar">
      <a class="auth-brand" href="/">Zockerhöhle</a>
      <span class="auth-top-tag">Willkommen</span>
    </header>
    <div class="page-background games-bg" aria-hidden="true"></div>`;

  return `<!DOCTYPE html>
<html lang="de">
  <head>
    ${headTags({
      title: pageTitle(options.title),
      description: SITE_DESCRIPTION,
      stylesheet: "/css/app.css",
    })}
  </head>
  <body class="${bodyClass}">
    ${topBar}
    <main class="page ${options.admin ? "page-admin" : ""} page-game">
      <header class="hero ${options.admin ? "hero-admin" : ""} hero-game">
        <p class="eyebrow">${options.admin ? "Admin" : "Zockerhöhle"}</p>
        <h1>${escapeHtml(options.heading)}</h1>
        ${
          options.description
            ? `<p class="hero-copy">${escapeHtml(options.description)}</p>`
            : ""
        }
      </header>
      ${options.body}
      ${APP_FOOTER}
    </main>
    ${scriptTag(options.script)}
    ${SCRIPT_FOOTER}
  </body>
</html>`;
}

export { escapeHtml };
