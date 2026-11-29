import { cpSync, mkdirSync, rmSync, existsSync, writeFileSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "vercel-out");
const pub = join(root, "public");

if (existsSync(out)) rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "css"), { recursive: true });
mkdirSync(join(out, "js"), { recursive: true });

const footer = `
<footer class="site-footer">
  <nav class="footer-nav" aria-label="Rechtliches">
    <a href="/impressum">Impressum</a>
    <a href="/datenschutz">Datenschutz</a>
    <a href="/nutzungsbedingungen">Nutzungsbedingungen</a>
    <a href="/cookies">Cookies</a>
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

function card(id, title, action, fields) {
  return `<section class="card auth-card"><h2>${title}</h2>
<form data-form="${id}" data-endpoint="${action}" class="stack">${fields}
<p class="status" data-status="${id}"></p>
<button type="submit" class="button primary">Absenden</button>
</form></section>`;
}

writeFileSync(
  join(out, "index.html"),
  layout({
    title: "Mathe Hub",
    heading: "Willkommen bei Mathe Hub",
    description: "",
    body: `<section class="home-grid">
<section class="card feature-card"><h2>Spieler registrieren</h2>
<p>Mit Registrierungsschlüssel, Username und Passwort einen neuen Spieler anlegen.</p>
<a class="button primary" href="/register">Zur Registrierung</a></section>
<section class="card feature-card"><h2>Spieler anmelden</h2>
<p>Direkter Login für normale Spieler. Danach geht es in die Spiele-Lobby.</p>
<a class="button secondary" href="/login">Zum Spieler-Login</a></section>
<section class="card feature-card"><h2>Admin anmelden</h2>
<p>Getrennter Admin-Zugang mit Passwort und 2FA.</p>
<a class="button secondary" href="/admin-login">Zum Admin-Login</a></section>
</section>`,
  }),
);

writeFileSync(
  join(out, "register.html"),
  layout({
    title: "Registrieren",
    heading: "Spieler-Account erstellen",
    description: "Registrierung nur mit gültigem Schlüssel.",
    body: card(
      "register",
      "Registrierung",
      "/api/register",
      `<label>Registrierungsschlüssel<input name="registrationKey" maxlength="64" required /></label>
<label>Username<input name="username" minlength="3" maxlength="20" required /></label>
<label>Passwort<input name="password" type="password" minlength="12" maxlength="128" autocomplete="new-password" required /></label>
<label class="checkbox-row"><input name="ageBand" type="checkbox" value="ok" required /> Kein Mindestalter – Erziehungsberechtigte sollen begleiten.</label>
<label class="checkbox-row"><input name="acceptTerms" type="checkbox" required /> Nutzungsbedingungen akzeptieren</label>
<label class="checkbox-row"><input name="acceptPrivacy" type="checkbox" required /> Datenschutzerklärung gelesen</label>`,
    ),
    script: "/js/auth.js",
  }),
);

writeFileSync(
  join(out, "login.html"),
  layout({
    title: "Login",
    heading: "Spieler anmelden",
    description: "Nach dem Login geht es in die Spiele-Lobby.",
    body: card(
      "login",
      "Login",
      "/api/login",
      `<label>Username<input name="username" maxlength="20" autocomplete="username" required /></label>
<label>Passwort<input name="password" type="password" maxlength="128" autocomplete="current-password" required /></label>
<label class="checkbox-row"><input name="remember" type="checkbox" /> Eingeloggt bleiben</label>`,
    ),
    script: "/js/auth.js",
  }),
);

writeFileSync(
  join(out, "admin-login.html"),
  layout({
    title: "Admin-Login",
    heading: "Admin sicher anmelden",
    description: "Admin-Login mit Passwort und 2FA.",
    body: card(
      "admin-login",
      "Admin-Login",
      "/api/admin-login",
      `<label>Username<input name="username" maxlength="20" autocomplete="username" required /></label>
<label>Passwort<input name="password" type="password" maxlength="128" autocomplete="current-password" required /></label>
<label>TOTP oder Backup-Code<input name="totpToken" inputmode="numeric" maxlength="32" autocomplete="one-time-code" required /></label>`,
    ),
    script: "/js/auth.js",
  }),
);

cpSync(join(pub, "css", "app.css"), join(out, "css", "app.css"));
cpSync(join(pub, "js", "auth.js"), join(out, "js", "auth.js"));
cpSync(join(pub, "js", "cookies.js"), join(out, "js", "cookies.js"));

writeFileSync(
  join(out, "build-id.txt"),
  `built=${new Date().toISOString()}\nfrom=mathe-hub-subdir\n`,
);

console.log("mathe-hub/vercel-out ready");
