import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const outDir = join(process.cwd(), "legal-static");
mkdirSync(outDir, { recursive: true });

const email = "school.mathe.hub@protonmail.com";
const operators = "Elias Kaiser und Reto Sonnemann";

function page(title, body) {
  return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title} · Mathe Hub</title>
<link rel="stylesheet" href="/css/legal.css" />
</head>
<body class="legal-shell">
<main class="page-legal">
<header class="hero-legal">
<p class="eyebrow">Mathe Hub</p>
<h1>${title}</h1>
</header>
${body}
<footer class="site-footer">
<nav class="footer-nav">
<a href="/">Startseite</a>
<a href="/impressum">Impressum</a>
<a href="/datenschutz">Datenschutz</a>
<a href="/nutzungsbedingungen">Nutzungsbedingungen</a>
<a href="/jugendschutz">Jugendschutz</a>
<a href="/virtuelle-waehrung">Virtuelle Währung</a>
<a href="/schulnutzung">Schulnutzung</a>
<a href="/cookies">Cookies</a>
</nav>
</footer>
</main>
<script type="module" src="/js/cookies.js"></script>
</body>
</html>`;
}

const pages = {
  impressum: page(
    "Impressum",
    `<section class="legal-block"><h2>§ 1 Anbieter</h2>
<p>Diensteanbieter: <strong>${operators}</strong></p>
<p>E-Mail: <a href="mailto:${email}">${email}</a></p>
<p>Telefon: keines. Eine Anschrift wird nicht veröffentlicht.</p></section>
<section class="legal-block"><h2>§ 2 Inhalte</h2>
<p>Für eigene Inhalte sind die Anbieter verantwortlich. Es gilt das Digitale-Dienste-Gesetz (DDG).</p></section>`,
  ),
  datenschutz: page(
    "Datenschutzerklärung",
    `<section class="legal-block"><h2>Kurzfassung</h2>
<p>Wir speichern Benutzernamen und Passwort-Hashes für Login, Sessions, Moderations- und Spieldaten. Coins/Gems sind nur Spielwerte ohne Echtgeld.</p>
<p>Verantwortlich: <strong>${operators}</strong> · <a href="mailto:${email}">${email}</a></p></section>
<section class="legal-block"><h2>Cookies</h2>
<p>Technisch notwendige Cookies für Sitzung/Sicherheit sowie die Speicherung deiner Cookie-Wahl. Details unter <a href="/cookies">Cookies</a>.</p></section>
<section class="legal-block"><h2>Rechte</h2>
<p>Auskunft, Löschung und weitere Betroffenenrechte per E-Mail an ${email} bzw. über den Administrator.</p></section>`,
  ),
  nutzungsbedingungen: page(
    "Nutzungsbedingungen",
    `<section class="legal-block"><h2>§ 1 Gegenstand</h2>
<p>Nutzung der Plattform Mathe Hub / Zockerhöhle inkl. Casino mit ausschließlich virtuellem Spielgeld.</p></section>
<section class="legal-block"><h2>§ 2 Pflichten</h2>
<ul class="legal-list"><li>Keine Cheats/Exploits</li><li>Kein Handel von Spielwerten gegen Echtgeld</li><li>Schulregeln beachten</li></ul></section>
<section class="legal-block"><h2>§ 3 Anbieter</h2>
<p>${operators} · <a href="mailto:${email}">${email}</a></p></section>`,
  ),
  jugendschutz: page(
    "Jugendschutz",
    `<section class="legal-block"><h2>Hinweise</h2>
<p>Kein Mindestalter technisch erzwungen. Erziehungsberechtigte sollen die Nutzung begleiten.</p>
<p>Casino nutzt nur Spielgeld – kein Echtgeld, keine Auszahlung.</p>
<p>Kontakt: <a href="mailto:${email}">${email}</a></p></section>`,
  ),
  "virtuelle-waehrung": page(
    "Virtuelle Währung",
    `<section class="legal-block"><h2>Spielgeld</h2>
<p><strong>Coins, Gems und Items sind reine Spielelemente ohne Geldwert.</strong> Nicht kaufbar, nicht auszahlbar, kein Echtgeldhandel.</p></section>`,
  ),
  schulnutzung: page(
    "Schulnutzung",
    `<section class="legal-block"><h2>Schutz der Schülerinnen und Schüler</h2>
<p>Mathe Hub ist kein Pflicht-Lernmittel. Schule und Lehrkräfte sind nicht Vertragspartner.</p>
<p>Während des Unterrichts nur mit Erlaubnis der Aufsicht nutzen. Schulregeln gehen vor.</p>
<p>Anbieter: ${operators} · <a href="mailto:${email}">${email}</a></p></section>`,
  ),
  cookies: page(
    "Cookie-Hinweise",
    `<section class="legal-block"><h2>Cookies</h2>
<p>Notwendige Cookies für Betrieb/Sicherheit. Optional Analyse/Marketing derzeit nicht aktiv.</p>
<p><a href="#" data-open-cookie-settings>Cookie-Einstellungen öffnen</a></p></section>`,
  ),
};

for (const [slug, html] of Object.entries(pages)) {
  writeFileSync(join(outDir, `${slug}.html`), html);
  console.log("wrote", slug);
}
