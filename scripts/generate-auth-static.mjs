import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const outDir = join(process.cwd(), "auth-static");
mkdirSync(outDir, { recursive: true });

const footer = `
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
</footer>`;

function layout({ title, heading, description, body, script }) {
  const scriptTag = script ? `<script type="module" src="${script}"></script>` : "";
  return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title}</title>
<link rel="stylesheet" href="/css/app.css" />
</head>
<body class="public-shell">
<div class="background-glow"></div>
<main class="page">
  <header class="hero">
    <p class="eyebrow">Mathe Hub</p>
    <h1>${heading}</h1>
    <p class="hero-copy">${description}</p>
  </header>
  ${body}
  ${footer}
</main>
${scriptTag}
<script type="module" src="/js/cookies.js"></script>
</body>
</html>`;
}

function card(id, title, action, extraFields) {
  return `
<section class="card auth-card">
  <h2>${title}</h2>
  <form data-form="${id}" data-endpoint="${action}" class="stack">
    ${extraFields}
    <p class="status" data-status="${id}"></p>
    <button type="submit" class="button primary">Absenden</button>
  </form>
</section>`;
}

const home = layout({
  title: "Mathe Hub",
  heading: "Willkommen bei Mathe Hub",
  description: "",
  body: `
<section class="home-grid">
  <section class="card feature-card">
    <h2>Spieler registrieren</h2>
    <p>Mit Registrierungsschlüssel, Username und Passwort einen neuen Spieler anlegen.</p>
    <a class="button primary" href="/register">Zur Registrierung</a>
  </section>
  <section class="card feature-card">
    <h2>Spieler anmelden</h2>
    <p>Direkter Login für normale Spieler. Danach geht es in die Spiele-Lobby.</p>
    <a class="button secondary" href="/login">Zum Spieler-Login</a>
  </section>
  <section class="card feature-card">
    <h2>Admin anmelden</h2>
    <p>Getrennter Admin-Zugang mit Passwort und 2FA.</p>
    <a class="button secondary" href="/admin-login">Zum Admin-Login</a>
  </section>
</section>`,
});

const register = layout({
  title: "Registrieren",
  heading: "Spieler-Account erstellen",
  description:
    "Registrierung nur mit gültigem Schlüssel. Username und Passwort werden serverseitig geprüft.",
  body: card(
    "register",
    "Registrierung",
    "/api/register",
    `
    <label>Registrierungsschlüssel<input name="registrationKey" maxlength="64" required /></label>
    <label>Username<input name="username" minlength="3" maxlength="20" required /></label>
    <label>Passwort<input name="password" type="password" minlength="12" maxlength="128" autocomplete="new-password" required /></label>
    <fieldset class="stack">
      <legend>Altersregelung</legend>
      <p>Zielgruppe: Kein festes Mindestalter; Erziehungsberechtigte sollen die Nutzung begleiten.</p>
      <label class="checkbox-row"><input name="ageBand" type="checkbox" value="ok" required /> Ich habe zur Kenntnis genommen, dass kein Mindestalter gilt und Erziehungsberechtigte die Nutzung begleiten sollen.</label>
    </fieldset>
    <label class="checkbox-row"><input name="acceptTerms" type="checkbox" required /> Ich akzeptiere die <a href="/nutzungsbedingungen" target="_blank" rel="noopener">Nutzungsbedingungen</a></label>
    <label class="checkbox-row"><input name="acceptPrivacy" type="checkbox" required /> Ich habe die <a href="/datenschutz" target="_blank" rel="noopener">Datenschutzerklärung</a> gelesen</label>
  `,
  ),
  script: "/js/auth.js",
});

const login = layout({
  title: "Login",
  heading: "Spieler anmelden",
  description: "Normale Spieler landen nach dem Login direkt in der Spiele-Lobby.",
  body: card(
    "login",
    "Login",
    "/api/login",
    `
    <label>Username<input name="username" maxlength="20" autocomplete="username" required /></label>
    <label>Passwort<input name="password" type="password" maxlength="128" autocomplete="current-password" required /></label>
    <label class="checkbox-row"><input name="remember" type="checkbox" /> Eingeloggt bleiben</label>
  `,
  ),
  script: "/js/auth.js",
});

const adminLogin = layout({
  title: "Admin-Login",
  heading: "Admin sicher anmelden",
  description:
    "Der Admin meldet sich getrennt vom Spielerbereich an und bestätigt zusätzlich die 2FA.",
  body: card(
    "admin-login",
    "Admin-Login",
    "/api/admin-login",
    `
    <label>Username<input name="username" maxlength="20" autocomplete="username" required /></label>
    <label>Passwort<input name="password" type="password" maxlength="128" autocomplete="current-password" required /></label>
    <label>TOTP oder Backup-Code<input name="totpToken" inputmode="numeric" maxlength="32" autocomplete="one-time-code" required /></label>
  `,
  ),
  script: "/js/auth.js",
});

writeFileSync(join(outDir, "index.html"), home);
writeFileSync(join(outDir, "register.html"), register);
writeFileSync(join(outDir, "login.html"), login);
writeFileSync(join(outDir, "admin-login.html"), adminLogin);
console.log("wrote auth-static pages");
