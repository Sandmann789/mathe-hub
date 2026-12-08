# Mathe Hub Auth-System

Produktionsreifes Registrierungs- und Anmeldesystem fuer `mathe-hub` mit:

- Node.js + Express + TypeScript
- Prisma ORM
- SQLite fuer lokale Entwicklung und Tests
- PostgreSQL-Schema und Migration fuer Produktion
- serverseitigen Sessions
- Admin-Bootstrap mit Setup-Token
- TOTP-2FA + Backup-Codes fuer den Admin
- Registrierungsschluesseln mit atomarem Verbrauch
- Admin-Dashboard fuer Live-Status, Spieler, Moderation, Economy, Schluessel und Sessions

## Projektstruktur

```text
.
|-- .env.example
|-- package.json
|-- prisma
|   |-- schema.prisma
|   |-- schema.postgres.prisma
|   `-- migrations
|       `-- 0001_init
|           `-- migration.sql
|-- public                  (ohne Login abrufbar)
|   |-- css
|   |   |-- app.css           (Konto-Seite und Admin-Dashboard)
|   |   `-- site.css          (öffentliche Seiten und Rechtstexte)
|   |-- img
|   |   |-- formeln.svg
|   |   `-- koordinatensystem.svg
|   |-- js
|   |   |-- auth.js
|   |   |-- cookies.js
|   |   |-- hintergrund.js
|   |   `-- password-toggle.js
|   |-- favicon.svg
|   |-- apple-touch-icon.png
|   `-- robots.txt
|-- private
|   `-- js                    (nur mit Login: /js/konto.js, /js/admin.js)
|       |-- admin.js
|       `-- konto.js
|-- src
|   |-- app.ts
|   |-- server.ts
|   |-- middleware
|   |   |-- auth.ts
|   |   |-- sessionCache.ts
|   |   `-- rateLimit.ts
|   |-- services
|   |   |-- authService.ts
|   |   |-- backgroundTasks.ts
|   |   `-- ...
|   `-- perf
|       `-- timing.ts          (abschaltbar: PERF_TIMING=true)
|-- scripts
|   |-- build-spa.mjs
|   `-- perf-measure.ts
|-- docs
|   `-- PERFORMANCE.md
`-- tests
    |-- setup.ts
    `-- auth
        |-- performance.spec.ts
        `-- ...
```

## Schnellstart lokal

1. Node.js 20+ installieren.
2. `.env.example` nach `.env` kopieren.
3. Fuer lokale Entwicklung in `.env` SQLite aktiv lassen:
   - `DATABASE_URL=file:./dev.db`
   - `COOKIE_SECURE=false`
   - `ENABLE_HSTS=false`
4. Sichere Werte fuer `SESSION_SECRET`, `PASSWORD_PEPPER` und `SETUP_TOKEN` eintragen.
5. Abhaengigkeiten installieren:

```bash
npm install
```

6. Prisma-Client erzeugen und SQLite-Datenbank anlegen:

```bash
npm run prisma:generate
npm run db:push
```

7. Server starten:

```bash
npm run dev
```

8. Admin zum ersten Mal anlegen:
   - Seite aufrufen: `http://localhost:3000/setup?token=DEIN_SETUP_TOKEN`
   - Passwort setzen
   - QR-Code in eine Authenticator-App scannen
   - Backup-Codes sicher ausserhalb des Rechners speichern

9. Danach ist die Setup-Seite gesperrt. Weitere Admin-Logins laufen nur ueber `/admin-login`.

## PostgreSQL fuer Produktion

1. In `.env` eine PostgreSQL-URL eintragen:

```env
DATABASE_URL=postgresql://USER:PASSWORT@HOST:5432/mathehub
COOKIE_SECURE=true
ENABLE_HSTS=true
APP_ORIGIN=https://deine-domain.example
```

2. Prisma-Client fuer PostgreSQL generieren:

```bash
npm run prisma:generate:postgres
```

3. Migration auf PostgreSQL anwenden:

```bash
npm run db:migrate
```

4. Anwendung hinter HTTPS-Reverse-Proxy betreiben und `TRUST_PROXY=true` setzen, falls z. B. Nginx oder Caddy davor steht.

## Performance (Vercel + Neon)

Kurzfassung der Optimierungen (Details und Vorher/Nachher: `docs/PERFORMANCE.md`):

- Function-Region **`fra1`** (Frankfurt) in `vercel.json` – gleiche Region wie Neon.
- Session-Prüfung nicht für öffentliche Dateien; kurzlebiger Session-Cache für GET (TTL 10 s).
- Audit/Activity/`lastLogin` nach der Antwort (`waitUntil`), Fehlversuche und Session-Erstellung bleiben synchron.
- App nach dem Login als Bundle mit Content-Hash (`npm run build:spa`, läuft im Vercel-Build).
- Argon2id bleibt beim OWASP-Minimum (`m=19 MiB, t=2, p=1`), nativ via `@node-rs/argon2`.
- Kein Keepalive gegen Neon; bei kaltem Start zeigt das Frontend „Verbinde …“.

Im Vercel-Dashboard prüfen: Function-Region `fra1`, `DATABASE_URL` = gepoolte Neon-URL (Frankfurt),
`DATABASE_URL_UNPOOLED` gesetzt. Messung lokal: `npm run perf:measure`. Server-Timing nur mit `PERF_TIMING=true`.

## Wichtige Routen

- `/setup?token=...` einmaliges Admin-Setup
- `/register` Konto erstellen (mit Zugangscode)
- `/login` Anmelden
- `/admin-login` Admin-Anmeldung
- `/app/` geschuetzter Bereich nach dem Login (alte Adresse `/spiele/...` leitet per 301 weiter)
- `/konto` Konto- und Datenschutz-Seite (alte Adresse `/lobby` leitet per 301 weiter)
- `/admin` Admin-Dashboard
- `/impressum`, `/datenschutz`, `/nutzungsbedingungen`, `/jugendschutz`, `/virtuelle-waehrung`, `/schulnutzung`, `/cookies` Rechtstexte (Entwuerfe, oeffentlich)
- `/privacy` Redirect auf `/datenschutz`
- Spieler: Datenexport, Selbstloeschung, Betroffenenanfrage (`/api/me/*`)
- Admin: Bereich „Recht & Datenschutz“ (`/api/admin/legal`)
- Uebergabe: `docs/FAKTENBLATT.md`, `docs/RECHTS-TODO.md`

## Oeffentliche Seiten

Startseite, Anmelden, Konto erstellen, Admin-Anmeldung, Setup und Fehlerseiten erscheinen
neutral als „Mathe Hub“ (`renderPublicPage` in `src/utils/html.ts`, Stil in `public/css/site.css`).

- Hintergrund: Millimeterpapier per CSS, Koordinatensystem mit Funktionsgraphen und
  Formeln als eigene SVG-Dateien (`public/img/`), als CSS-Maske eingefaerbt. Hell/Dunkel ueber
  `prefers-color-scheme`. Die Formeln driften langsam; ohne Bewegung bei
  `prefers-reduced-motion`, pausiert im Hintergrund-Tab und bei Datensparmodus (`public/js/hintergrund.js`).
- Keine externen Dienste, Schriften oder Bilder; CSP unveraendert.
- `robots.txt` sperrt alles, jede Seite traegt `noindex, nofollow`.
- TOTP-Anzeigename in Authenticator-Apps: „Mathe Hub“ (nur bei neuen Einrichtungen sichtbar,
  bestehende Codes bleiben gueltig).
- `tests/auth/public-pages.spec.ts` prueft die Ausgabe auf verbotene Begriffe (Liste im Test).
- Die statischen Fallback-Seiten (`scripts/static-pages.mjs`) nutzen dasselbe Markup.

## Neue Admin-API-Uebersicht

- `GET /api/admin/players`
  paginierte Spielerliste mit Suche und Statusfilter
- `GET /api/admin/players/:id`
  Spielerprofil mit Moderation, Sessions und Economy-Auszug
- `GET /api/admin/players/:id/activity`
  Aktivitaetsverlauf eines Spielers
- `GET /api/admin/presence/live`
  aktuell online oder inaktive Spieler
- `GET /api/admin/presence/offline`
  Offline-Liste mit letzter Aktivitaet
- `POST /api/admin/reauth`
  bestaetigt sensible Admin-Aktionen per Passwort
- `GET /api/admin/moderation`
  Uebersicht aktiver Verwarnungen und Sperren
- `POST /api/admin/moderation/warnings`
  neue Verwarnung anlegen
- `POST /api/admin/moderation/notes`
  interne Admin-Notiz anlegen
- `POST /api/admin/moderation/bans`
  Sperre oder Bann anlegen, permanent nur mit Re-Auth
- `POST /api/admin/moderation/bans/:id/lift`
  Sperre wieder aufheben
- `POST /api/admin/moderation/mutes`
  Stummschaltung mit Dauer anlegen
- `GET /api/admin/economy`
  Gesamtstaende, letzte Buchungen und Item-Katalog
- `POST /api/admin/economy/adjust`
  Coins oder Gems sicher per Ledger buchen
- `POST /api/admin/economy/bulk-adjust`
  Massenbuchung fuer eine Auswahl von Spieler-IDs
- `POST /api/admin/items`
  Item im Katalog anlegen
- `GET /api/admin/settings`
  Admin-Konto, Systemstatus und aktive Sessions
- `POST /api/admin/settings/password`
  Admin-Passwort aendern (mit Re-Auth)
- `POST /api/admin/settings/backup-codes`
  Backup-Codes neu erzeugen (mit Re-Auth)

## Tests

```bash
npm test
```

Abgedeckt sind:

- Registrierung ohne oder mit ungueltigem Schluessel
- Wiederverwendung eines bereits verbrauchten Schluessels
- parallele Doppelverwendung desselben Schluessels
- zweiter Admin
- Zugriff eines Spielers auf Admin-Routen
- Brute-Force-Sperre
- Bann sperrt sofort und beendet Sessions
- Economy-Ledger mit Idempotency und Negativschutz
- neutrale oeffentliche Seiten (keine verbotenen Begriffe, noindex, kein Inline-JS, Weiterleitungen)

## Security-Checkliste

Bereits umgesetzt:

- Argon2id fuer Passwoerter
- serverseitiger Pepper
- generische Login-Fehler
- Dummy-Hash-Vergleich gegen Timing-Angriffe
- Rate-Limits global, pro IP und pro Username
- TOTP-2FA und Backup-Codes fuer den Admin
- Registrierungsschluessel nur gehasht gespeichert
- Sessions nur als Hash in der Datenbank
- Session-Rotation beim Login
- Idle- und Absolute-Timeouts
- Logout mit serverseitiger Session-Invalidierung
- Admin kann aktive Sessions sehen und beenden
- CSRF-Schutz fuer zustandsaendernde Requests
- Helmet + CSP ohne Inline-JavaScript
- Zod-Validierung auf dem Server
- Audit-Log fuer sicherheitsrelevante Aktionen
- Rollenpruefung fuer alle Admin-Routen

Vor dem Livegang noch tun:

- TLS-Zertifikat einrichten und HTTPS erzwingen
- Reverse-Proxy sicher konfigurieren
- Datenbank-Backups automatisieren und Restore testen
- Betriebssystem- und Paket-Updates regelmaessig einspielen
- Firewall und nur noetige Ports freigeben
- Monitoring und Alerting fuer Login-Fehler und Admin-Aktionen einrichten
- Log-Retention und DSGVO-Loeschkonzept festlegen
- Secrets in einem Secret-Manager oder wenigstens nur serverseitig in sicheren Umgebungsvariablen speichern

## Welche Bedrohungen werden abgewehrt?

- Brute Force:
  Mehrere Fehlversuche fuehren zu Verzoegerung und zeitweiser Sperre.
- Credential Stuffing:
  Dieselben Limits und generische Fehlermeldungen erschweren Massenversuche mit geleakten Zugangsdaten.
- SQL-Injection:
  Prisma erzeugt parametrisierte Datenbankzugriffe statt String-Zusammenbau.
- XSS:
  Keine `innerHTML`-Ausgabe fuer Benutzerdaten, restriktive CSP und serverseitiges Escaping.
- CSRF:
  SameSite-Cookies plus CSRF-Token bei allen zustandsaendernden Requests.
- Session-Hijacking:
  `HttpOnly`, `Secure`, `SameSite=Strict`, serverseitige Session-Speicherung, Rotation beim Login.
- Timing-Angriffe:
  Auch bei unbekanntem Username wird ein Dummy-Hash geprueft.
- Race Conditions:
  Einmal-Schluessel und Admin-Erstellung sind datenbankseitig zusaetzlich abgesichert.
- Privilege Escalation:
  Klare Rollenpruefung in Middleware und getrennte Admin-Routen.

## Ehrliche Grenzen

- Der globale Request-Rate-Limiter ist absichtlich einfach gehalten und lokal im Prozess gespeichert. Fuer mehrere App-Instanzen sollte er durch Redis oder eine Gateway-Loesung ersetzt werden.
- SQLite ist nur fuer lokale Entwicklung und Tests gedacht, nicht fuer echten Mehrbenutzerbetrieb.
- TOTP-Secret wird serverseitig verschluesselt abgelegt. Fuer sehr hohe Schutzbedarfe sollte dafuer ein HSM oder externer Secret-Store genutzt werden.
- Gegen kompromittierte Endgeraete, Phishing oder schwache Wiederherstellungsprozesse kann die Anwendung allein keinen vollstaendigen Schutz bieten.

## Kurz erklaert: Sicherheitsmassnahmen

- Argon2id:
  Macht Passwort-Hashing absichtlich teuer in Zeit und Speicher, damit Offline-Angriffe langsamer werden.
- Pepper:
  Ein geheimes Zusatz-Secret vom Server. Selbst bei geleakter Datenbank fehlen Angreifern damit wichtige Informationen.
- TOTP:
  Neben Passwort braucht der Admin einen kurzlebigen Code aus der Authenticator-App.
- Backup-Codes:
  Einmal-Codes fuer den Notfall, falls das 2FA-Geraet verloren geht.
- Hash von Registrierungsschluesseln:
  Selbst wenn die Datenbank abhandenkommt, sind die Klartext-Schluessel nicht direkt sichtbar.
- Session-Hashing:
  Auch Session-IDs liegen nicht im Klartext in der Datenbank.
- CSRF-Token:
  Fremde Websites koennen keine gueltigen Schreib-Anfragen im Namen des Users bauen.
- CSP:
  Der Browser blockiert fremde oder inline eingeschleuste Skripte.
- Audit-Log:
  Sicherheitsrelevante Aktionen bleiben nachvollziehbar.
