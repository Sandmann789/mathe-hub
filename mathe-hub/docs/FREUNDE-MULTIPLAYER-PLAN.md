# Freunde-System und Multiplayer-Grundlage – Plan (Phase 0)

Stand: 2026-12-08. Kanonischer App-Root: `mathe-hub/` (Express/TypeScript auf Vercel, Neon-Postgres in Frankfurt, Spiele-SPA unter `spa/spiele`).

**Phase 0 liefert nur diesen Plan.** Umsetzung startet nach Okay. Die Wahl des Hosting-Anbieters für den Spiel-Server kann später fallen; der Spiel-Server wird hosting-neutral gebaut (Dockerfile, Env, Healthcheck).

---

## 1. Bestandsaufnahme – Was wiederverwendet wird

| Bereich | Ist-Zustand | Wiederverwendung |
|---|---|---|
| **Auth / Sessions** | Cookie-Session (`__Host-…` wenn Secure), Session-Hash in DB, `requireUser` / `requireAdmin` / `requireUserApi`, getrennte Admin-Sessions | Alle Spieler-APIs: `requireUserApi` + `requireCsrf`; Admin: `requireAdmin` + CSRF |
| **CSRF** | Double-Submit (`mathehub-csrf` + Header `x-csrf-token`) + Session-Bindung (`src/security/csrf.ts`) | Pflicht auf allen mutierenden Endpunkten |
| **Validierung** | zod in Services | Jeder neue Endpunkt/Service-Eingang hat ein zod-Schema |
| **Presence / Heartbeat** | `POST /api/heartbeat` → `presenceService`: `lastSeenAt`, `currentTabState`; Status **online** / **inaktiv** (Tab hidden) / **offline** (> 60 s ohne Heartbeat) | Freunde-Online-Status **aus denselben User-Feldern**, keine neue Presence-Tabelle. SPA sendet bisher **keinen** Heartbeat → wird ergänzt |
| **Economy** | `applyTransaction` in `economyService.ts` (Idempotency-Key, Serializable, Ledger) | Duell-Belohnungen **nur** darüber (`duel:<matchId>:…`) |
| **Audit** | `writeAuditLog` / `AuditAction`-Enum | Neue Social-/Multiplayer-Aktionen additiv |
| **Moderation** | Warnings, Mutes, Bans, Alerts (`moderationService`) | Gebannte/gesperrte Spieler aus Suche & Listen ausblenden; Admin-Schnellaktionen bei Meldungen |
| **Admin-Dashboard** | SSR-HTML in `app.ts` + `private/js/admin.js` (Tabs: Übersicht, Live, Spieler, …) | Gleiches Muster für Tab „Freunde“ am Spieler, Bereich „Meldungen“, „Multiplayer“ |
| **Rate-Limits** | `globalRateLimit` = In-Memory (auf Vercel pro Instanz schwach); Login-Schutz bereits DB-basiert | Social: **DB-Buckets** (`rate_limit_buckets`), atomar – serverless-tauglich |
| **Datenschutz** | `privacyService` (Export/Löschung), Texte in `legal/pages.ts` | Freundschaften, Notifications, Reports, Bestenlisten in Export/Löschung/Erklärung |
| **Design** | Dunkles Theme in `public/css/app.css` / SPA-CSS (`--panel`, `--accent`, layered Buttons, sub-tabs, Modal) | Keine neuen Frameworks; kein Inline-JS (CSP `scriptSrc: 'self'`) |
| **Benachrichtigungen (alt)** | Nur Moderation-Alerts (`/api/player/alerts`) | Neue `notifications`-Tabelle für Freunde/Duelle; Zähler über Heartbeat mitschicken |

### Frontend-Hinweis

- Ausgeliefert wird die **eingeloggte** SPA `mathe-hub/spa/spiele` (Nav-Eintrag „Freunde“ existiert, Seite ist noch Placeholder).
- Das Root-Frontend ohne Backend bekommt **keine** Freunde-Funktionen.
- Öffentliche Seiten vor Login: nichts davon sichtbar.

### Bereits vorhandener Backend-Stand (Arbeitskopie)

In diesem Repo liegen bereits Schema/Migration `0003_friends_multiplayer`, Services (`friendService`, `notificationService`, `duelService`, `leaderboardService`, …), Routes und `tests/freunde/friends.spec.ts`. **Fehlt vor allem:** SPA-UI (`js/social/`), SPA-Heartbeat/Glocke, Admin-HTML/JS-Verdrahtung, Ordner `game-server/`, Multiplayer-Last-/Token-Tests. Beim Bau wird der Ist-Stand gegen diese Spezifikation geprüft, Lücken geschlossen und nichts „halb“ ausgeliefert.

---

## 2. Architektur

### 2.1 Freunde & Bestenliste (Haupt-App, Neon)

- Beziehung: eine Zeile pro Paar mit sortiertem `(user_low_id, user_high_id)` + Unique-Constraint.
- Suche: Präfix ab 3 Zeichen, max. 10 Treffer, Rate-Limit Nutzer **und** Session – keine Aufzählung der Nutzerliste.
- Notifications: DB-Tabelle; Abruf sparsamer Heartbeat-Piggyback + Liste on demand; Tab-sichtbar max. ca. 60 s.
- Bestenliste: Aggregat-Tabelle `leaderboard_scores`, kurze HTTP-Caches (`Cache-Control`), nie aus iframe-Partner-Spielen; global nur mit Opt-in.
- Kein Zustand in Vercel-Funktionen; Cleanup per Cron (`/api/internal/cron/cleanup` + `CRON_SECRET`).

### 2.2 Realtime / Duelle (separater Spiel-Server)

Vercel kann keine dauerhaften WebSockets halten. Deshalb:

```
Browser ──HTTPS──► Haupt-App (Vercel) ──► Neon (Frankfurt)
   │                    ▲  Join-Token (HMAC, 60 s, einmalig)
   │                    │  Ergebnis (HMAC + Timestamp + Idempotency + Nonce)
   └──WSS (Token)────► Spiel-Server (Node + ws, dauerhaft, ideal Frankfurt)
```

| Regel | Umsetzung |
|---|---|
| Autoritativ | Client sendet nur Inputs; Server rechnet Zustand/Ergebnis |
| Token | Signiert mit `GAME_JOIN_SECRET` ≠ `SESSION_SECRET`; Origin-Check am WS |
| DB während Match | Spiel-Server fasst Neon **nicht** an |
| Ergebnis | Signierte Server-zu-Server-Anfrage → Haupt-App prüft → `applyTransaction` einmal |
| Speicher | Matches nur im RAM; **Neustart = Abbruch ohne Belohnung/Strafe** (ehrlich dokumentiert) |
| Feature-Flag | `multiplayer_enabled` Standard **AUS**; UI unsichtbar bis Admin umlegt und es Duell-Spiele gibt |
| Test-Spiel | „Zahlen-Duell“ nur Tests/Dev, nie Produktion-UI |

Einladungen laufen über Haupt-App (Notification + Heartbeat). Bei 60 s Heartbeat mittlere Verzögerung ~30 s; solange Multiplayer an ist, Heartbeat der SPA auf ~20 s (nur sichtbarer Tab).

### 2.3 Latenz (ehrlich)

Deutschland → Frankfurt: typisch 10–40 ms RTT (WLAN/Schule), mobil oft 30–80 ms. Null-Latenz gibt es nicht; optionale Client-Vorhersage pro Spiel. Lasttest-Messwerte gehören in `game-server/README.md`.

---

## 3. Hosting-Vergleich Spiel-Server

Preise am **2026-12-08** von den Anbieterseiten gelesen (nicht aus dem Gedächtnis). Vor Bestellung erneut prüfen.

Quellen:

- Fly.io: [fly.io/pricing?view=full](https://fly.io/pricing?view=full), [docs.fly.io/about/free-plan](https://docs.fly.io/about/free-plan), [docs.fly.io/about/pricing](https://docs.fly.io/about/pricing)
- Render: [render.com/pricing](https://render.com/pricing), [render.com/docs/free](https://render.com/docs/free), [render.com/docs/regions](https://render.com/docs/regions)
- Hetzner: [hetzner.com/cloud](https://www.hetzner.com/cloud/) (Stand der Angebotsseite)

| | **Fly.io** | **Render** | **Hetzner Cloud (VPS)** |
|---|---|---|---|
| **Region** | **Frankfurt (`fra`)** | **Frankfurt** | Falkenstein / Nürnberg (Deutschland, kein FRA-Label, wenige ms zu Neon FRA) |
| **Kleinste Dauer-Instanz** | `shared-cpu-1x` · 256 MB in `fra`: **2,53 $/Monat** (Ashburn-Basis 2,19 $ × Region-Faktor 1,154; laut offizieller Regionstabelle) | Bezahlt ab **7 $/Monat** (0,5 CPU / 512 MB) | „Regular Performance“ **ab 5,49 €/Monat** zzgl. MwSt.; „Cost-Optimized“ ab 5,99 €/Monat – Seite zeigt Cost-Optimized teils als „Currently not available“ |
| **Free-Tarif** | Mit Karte: **5 $ Nutzung/Monat**, max. 3 Machines, 1 Nutzer. Ohne Karte: 1 $ für 7 Tage. **Wichtig:** Über 5 $ → automatischer Wechsel auf Pay-as-you-go und Abrechnung des **ganzen** Monats zu Standardtarifen | Free-Web-Service: schläft nach **15 min** ohne HTTP/WS-Nachrichten; Aufwachen ~1 min; Neustarts jederzeit; 750 Free-Stunden/Monat; Ephemeral-FS | Keiner |
| **WebSockets** | ja, Dauerbetrieb möglich | ja, aber Free ungeeignet (Sleep/Restart bricht Matches) | ja (eigener Prozess) |
| **Aufwand** | Gering: Dockerfile + `fly deploy --ha=false` (1 Machine), TLS mitgeliefert | Sehr gering bei bezahlter Instanz | Hoch: Linux, Firewall, TLS (z. B. Caddy), Updates, Monitoring selbst |
| **Eignung Duelle** | Sehr gut: gleiche Stadt wie Neon, passt in Free-Guthaben | Free nein; Starter teurer als Fly für vergleichbare Last | Technisch stark & DSGVO-nah, für Anfänger meiste Arbeit |

**Nicht als dritte Favoriten-Option gewählt:** Railway – Free schläft nach Idle; Dauerbetrieb braucht Hobby (**5 $/Monat** + Nutzung); Europa nur **Amsterdam**, kein Frankfurt ([docs.railway.com/reference/regions](https://docs.railway.com/reference/regions), [railway.com/pricing](https://railway.com/pricing)).

### Empfehlung

**Fly.io, Region `fra`, eine Machine `shared-cpu-1x` / 256 MB, Deploy mit `--ha=false`.**

Begründung: Frankfurt wie Neon, Dauerbetrieb ~2,53 $/Monat innerhalb der 5 $-Free-Nutzung (mit hinterlegter Karte), wenig Ops-Aufwand. Risiko: Limit überschreiten → ganzer Monat kostenpflichtig – deshalb eine Machine, Dashboard beobachten, ggf. Spend-Alerts.

Alternative bei Wunsch nach maximaler Kontrolle/DSGVO: **Hetzner VPS** (~5,49 € + MwSt.), mehr Eigenpflege.

**Entscheidung liegt bei dir.** Bis dahin: Multiplayer-Flag aus; Code hosting-neutral.

---

## 4. Sicherheit & Datenschutz (Kurz)

- Suche/Limits/Block/Report wie in der Anforderung; Profil Nicht-Freund = neutrale 404 (Existenz nicht verraten).
- Online-Status nur für Freunde; Opt-out „Online verbergen“.
- Niemals für andere: Stundenplan, Registrierungs-Label, E-Mail/IP, Aktivitätsverlauf, Notizen, Sperrhistorie.
- Keine Coin-Übertragung zwischen Spielern; Win-Trading-Limits; Mindestdauer für Belohnung.
- Datenschutztext, Export und Account-Löschung umfassen Freunde/Notifications/Bestenlisten; Meldungen befristet für Moderation.

---

## 5. Sichtbarkeit

| Feature | Sichtbar |
|---|---|
| Freunde, Suche, Anfragen, Blockieren, Melden, Bestenliste, Notification-Glocke | **ja** (nach Login) |
| Duell-Einladen, Matches, Spiel-Server-UI | **nein** bis Feature-Flag + echte Duell-Spiele |

---

## 6. Etappen (nach Okay zum Plan)

| # | Inhalt | Abschluss |
|---|---|---|
| 1 | DB + Suche + Anfragen + Notifications | Build + Tests + Kurzfazit |
| 2 | Freundesliste, Profil, Block, Melden, Einstellungen, Bestenliste, SPA-UI/Design | ebenso |
| 3 | Admin, Datenschutz, Cron, Freunde-Tests | ebenso |
| 4 | `game-server/` + Zahlen-Duell, Token, Einladungen, Abrechnung (Flag aus) | ebenso |
| 5 | Reconnect, Fairness, Lasttest, Hosting-README für Anfänger | ebenso |

Zwischen den Etappen kein weiteres Okay nötig – außer bei der Hosting-Wahl (kann parallel/später).

---

## 7. Was ich von dir brauche

1. **Okay zum Gesamtplan** → dann starte ich mit Etappe 1 (Freunde).
2. **Hosting-Wahl** (Fly / Render bezahlt / Hetzner / später) – blockiert den Code nicht; nur das echte Deploy.
