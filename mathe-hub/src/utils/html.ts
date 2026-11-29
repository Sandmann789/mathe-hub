function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

type AuthNav = "home" | "login" | "register" | "admin-login" | "setup" | "none";

type LayoutOptions = {
  title: string;
  heading: string;
  description: string;
  body: string;
  script?: string;
  admin?: boolean;
  /** Schlichtes Weiß/Schwarz-Layout für Rechtstexte */
  legal?: boolean;
  /** Navigation zwischen Auth-Seiten */
  authNav?: AuthNav;
};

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
      <a href="#cookie-settings" data-open-cookie-settings>Cookie-Einstellungen</a>
    </nav>
  </footer>
`;

function authSwitchLinks(authNav: AuthNav | undefined): string {
  if (!authNav || authNav === "home" || authNav === "none" || authNav === "setup") {
    return "";
  }

  if (authNav === "login") {
    return `
      <nav class="auth-switch" aria-label="Account-Wechsel">
        <a href="/">Zur Startseite</a>
        <a href="/register">Noch keinen Account? Registrieren</a>
      </nav>`;
  }

  if (authNav === "register") {
    return `
      <nav class="auth-switch" aria-label="Account-Wechsel">
        <a href="/">Zur Startseite</a>
        <a href="/login">Schon registriert? Anmelden</a>
      </nav>`;
  }

  return `
    <nav class="auth-switch" aria-label="Account-Wechsel">
      <a href="/">Zur Startseite</a>
    </nav>`;
}

export function renderLayout(options: LayoutOptions): string {
  const scriptTag = options.script
    ? `<script type="module" src="${escapeHtml(options.script)}"></script>`
    : "";

  const bodyClass = [
    options.admin ? "admin-shell" : "public-shell",
    options.legal ? "legal-shell" : "",
    !options.admin && !options.legal ? "game-shell" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const topBar =
    options.admin || options.legal
      ? ""
      : `
    <header class="auth-top-bar">
      <a class="auth-brand" href="/">Zockerhöhle</a>
      ${
        options.authNav && options.authNav !== "home"
          ? `<a class="auth-top-link" href="/">Startseite</a>`
          : `<span class="auth-top-tag">Willkommen</span>`
      }
    </header>
    <div class="page-background casino-bg" aria-hidden="true">
      <div class="casino-stars"></div>
    </div>`;

  return `<!DOCTYPE html>
<html lang="de">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(options.title)}</title>
    <link rel="stylesheet" href="/css/app.css" />
  </head>
  <body class="${bodyClass}">
    ${options.legal ? "" : options.admin ? '<div class="background-glow"></div>' : topBar}
    <main class="page ${options.admin ? "page-admin" : ""} ${options.legal ? "page-legal" : "page-game"}">
      <header class="hero ${options.admin ? "hero-admin" : ""} ${options.legal ? "hero-legal" : "hero-game"}">
        <p class="eyebrow">${options.admin ? "Admin" : "Zockerhöhle"}</p>
        <h1>${escapeHtml(options.heading)}</h1>
        ${
          options.description
            ? `<p class="hero-copy">${escapeHtml(options.description)}</p>`
            : ""
        }
      </header>
      ${options.body}
      ${authSwitchLinks(options.authNav)}
      ${LEGAL_FOOTER}
    </main>
    ${scriptTag}
    <script type="module" src="/js/password-toggle.js"></script>
    <script type="module" src="/js/cookies.js"></script>
  </body>
</html>`;
}

export function renderMessagePage(
  title: string,
  heading: string,
  message: string,
): string {
  return renderLayout({
    title,
    heading,
    description: message,
    body: `<section class="card"><p>${escapeHtml(message)}</p></section>`,
    authNav: "none",
  });
}

export { escapeHtml };
