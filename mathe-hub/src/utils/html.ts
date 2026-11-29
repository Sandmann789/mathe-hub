function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

type LayoutOptions = {
  title: string;
  heading: string;
  description: string;
  body: string;
  script?: string;
  admin?: boolean;
  /** Schlichtes Weiß/Schwarz-Layout für Rechtstexte */
  legal?: boolean;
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

export function renderLayout(options: LayoutOptions): string {
  const scriptTag = options.script
    ? `<script type="module" src="${escapeHtml(options.script)}"></script>`
    : "";

  const bodyClass = [
    options.admin ? "admin-shell" : "public-shell",
    options.legal ? "legal-shell" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return `<!DOCTYPE html>
<html lang="de">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(options.title)}</title>
    <link rel="stylesheet" href="/css/app.css" />
  </head>
  <body class="${bodyClass}">
    ${options.legal ? "" : '<div class="background-glow"></div>'}
    <main class="page ${options.admin ? "page-admin" : ""} ${options.legal ? "page-legal" : ""}">
      <header class="hero ${options.admin ? "hero-admin" : ""} ${options.legal ? "hero-legal" : ""}">
        <p class="eyebrow">${options.admin ? "Admin" : "Mathe Hub"}</p>
        <h1>${escapeHtml(options.heading)}</h1>
        <p class="hero-copy">${escapeHtml(options.description)}</p>
      </header>
      ${options.body}
      ${LEGAL_FOOTER}
    </main>
    ${scriptTag}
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
  });
}

export { escapeHtml };
