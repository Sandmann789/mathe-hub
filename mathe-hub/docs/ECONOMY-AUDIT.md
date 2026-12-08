# Economy-Audit (Phase 1) — Bestandsaufnahme

Stand: 2026-11-30. **Keine Codeänderungen** in dieser Phase.

Kanonischer App-Root: `mathe-hub/` (Express mountet `spa/spiele`). Parallel existieren Spiegel unter `public/spiele/` und Root-`js/` — Economy-Configs sind weitgehend identisch; Express bedient die SPA aus `spa/spiele`.

---

## 1. Kurzfazit

> **Update Etappe 2:** Zentrale `applyTransaction` ist der einzige Schreibweg; Admin-Adjust nutzt sie; Enum `shop`; DB-CHECK/Trigger gegen Negativsalden; Economy-Tests für Parallelität, Idempotency, Sperre, Admin-Schutz und Ledger-Konsistenz sind grün.

| Bereich | Ist-Zustand |
|--------|-------------|
| Server-Wallet / Ledger / Items / Inventar | Schema + zentrale Buchung (`applyTransaction`) + Admin-Pfad |
| Spieler-APIs (Shop, Inventar, Spielbelohnung, Runden) | **Fehlen noch** (Etappe 3/4) |
| Anzeige Lobby | Coins/Gems aus `/api/me` (DB) |
| Anzeige SPA-Kopfzeile | Start aus Mock; nach Login Wallet aus `/api/me`; Gewinne nur lokal |
| Einziges spielbares Spiel | Glücksbrett (`lucky-board`) — rein clientseitig |
| Casino-Zufall | `Math.random` im Browser; `secureGameRoll` ungenutzt |
| Shop / Bestenliste / Freunde / Spiele-Hub | Leere Placeholder-Grids (keine Dummy-Ranglisten-Spieler) |
| localStorage für Währung | **Nein** (nur Cookie-Consent) |

**Kernproblem:** Der Server ist Wahrheit für Admin und Lobby-Anzeige, aber Spiele ändern nur den In-Memory-Client. Nach Reload sind lokale Gewinne weg; bis dahin kann der Client Belohnungen beliebig aufblasen.

---

## 2. Hartcodierte Beispiel-/Platzhalterwerte

Zeilen beziehen sich auf `spa/spiele/` (gleiche Werte in `public/spiele/` und teils Root-`js/`).

### 2.1 Mock-Spieler (primäre Dummy-Economy)

**Datei:** `spa/spiele/js/config/mock-player.js`

| Zeile | Wert | Kontext |
|------:|------|---------|
| 2 | `name: "Spieler"` | Fallback-Name |
| 3 | `level: 7` | Anzeige Profil/Button; nie vom Server |
| 4–5 | `xp: 340`, `xpForNextLevel: 500` | XP-Leiste; nie vom Server |
| 7–8 | `coins: 0`, `gems: 5` | Start-Wallet Client; Gems=5 bis `/api/me` |
| 13 | `title: "neuling"` | Equipped Cosmetic |
| 18 | `title: ["neuling", "pokerface", "goldrausch"]` | Fake-Inventar Titel |
| 21 | `roundsPlayed: 128` | Fake-Stat |
| 22 | `coinsEarned: 54300` | Fake-Stat |
| 23 | `biggestCasinoWin: 3200` | Fake-Stat |
| 24 | `playTimeMinutes: 750` | Fake-Stat (= 12:30 h) |
| 25 | `gamesTried: 4` | Fake-Stat |
| 26 | `bestDailyStreak: 3` | Fake-Stat |
| 29–35 | Achievement-Progress (128, 54300, 3200, …) | Fake-Fortschritt |

**Nutzung:** `js/state/player-store.js` klont das Objekt; `addCurrency` / `spendCurrency` / `grantCosmetic` mutieren **nur lokal**.

### 2.2 Player-Store / Session-Overlay

**Datei:** `spa/spiele/js/state/player-store.js`

| Zeile | Verhalten |
|------:|-----------|
| 3 | `structuredClone(MOCK_PLAYER)` — gesamte UI startet mit Mock |
| 21–31 | `applySession`: nur `name`, `coins`, `gems` vom Server; Level/XP/Stats/Owned bleiben Mock |
| 40–53 | `addCurrency` / `spendCurrency` — lokal, kein API-Write |
| 56–62 | `grantCosmetic` — lokal |

**Datei:** `spa/spiele/js/main.js` Zeilen 24–34 — lädt `/api/me`, ruft `applySession` auf.

### 2.3 Glücksbrett: Preise, Belohnungen, Gewichte

**Datei:** `spa/spiele/js/games/lucky-board/config.js`

| Zeile | Wert | Kontext |
|------:|------|---------|
| 32 | Normal-Dreh `price: 0` | Kostenlos (Coins-Modus) |
| 33 | Weights common60/rare25/epic10/legendary4/jackpot1 | Client-RNG |
| 40 | Premium-Dreh `price: 0` | Kostenlos (Gems-Modus) |
| 41 | Weights 30/35/22/10/3 | Client-RNG |
| 49 | COMMON = 50 Coins | Belohnung |
| 50 | RARE = 250 Coins | Belohnung |
| 51 | EPIC = 1000 Coins | Belohnung |
| 52 | LEGENDARY = 10000 Coins | Belohnung |
| 53 | JACKPOT = 100000 Coins | Belohnung |
| 54 | JACKPOT_TITLE = title `"jackpot"` | Cosmetic |
| 56–75 | `FIELDS` Layout | Anzeige + Logik |

**Datei:** `spa/spiele/js/games/lucky-board/view.js`

| Zeile | Verhalten |
|------:|-----------|
| 231–238 | `addCurrency("coins", …)` — nur Client-Wallet |
| 255–257 | `spendCurrency` wenn price > 0 (aktuell nie) |
| 263–267 | Gewichtete Auswahl → Feld-Belohnung |

### 2.4 Achievements / Cosmetics (Schwellen als Text)

**Datei:** `spa/spiele/js/config/achievements.js`

| Zeile | goal / Text |
|------:|-------------|
| 2 | goal 1 — erste Runde |
| 3 | goal 100 — Runden |
| 4 | goal 5 — Spiele |
| 5 | goal 10000 — „10.000 Coins“ |
| 6 | goal 5000 — Casino-Gewinn |
| 7 | goal 7 — Streak |

**Datei:** `spa/spiele/js/config/cosmetics.js`

| Zeile | Unlock-Text (nur Anzeige) |
|------:|---------------------------|
| 2–8 | u. a. „100.000 Coins“, „50.000 Coins“, „3 Poker-Runden“, Jackpot-Titel |
| 12–14 | `avatar: []`, `frame: []` — leere Kataloge |

### 2.5 Profile / Currency-UI (Verbraucher des Mocks)

| Datei | Zeile | Was |
|-------|------:|-----|
| `components/currency-bar.js` | 9–22 | Zeigt `player.currencies` |
| `components/profile-button.js` | 19 | `Lv ${player.level}` → immer Mock `7` bis Sync (Level nie vom Server) |
| `components/profile/profile-card.js` | (Level/XP aus Mock) | Level 7, 340/500 XP |
| `config/stats.js` | 1–8 | Label-Katalog („Coins verdient“ …); Werte aus Mock |
| `config/effects.js` | 3–7 | Partikel-Schwellen 0/250/1000/10000/100000 (nur FX) |
| `config/currencies.js` | 1–4 | Label/Icons (kein Saldo) |
| `core/format.js` | 1–2 | Compact-Format ab 10000 |

### 2.6 Shop / Bestenliste / Placeholder

| Datei | Zeile | Wert |
|-------|------:|------|
| `pages/placeholder-page.js` | 3, 9–10 | `PLACEHOLDER_CARD_COUNT = 24` leere Karten |
| `config/casino-games.js` | 9–21 | zwei „Neues Spiel“ stubs (`isAvailable: false`) |
| `config/routes.js` | shop, leaderboard | Nav — **keine** Preise/Ranglisten-Spieler |

**Keine** hartcodierten Dummy-Ranglisten-Spieler oder Shop-Preise gefunden. Seiten sind leere Placeholder-Grids (nicht „saubere Leerzustände“ im Sinne echter Empty-States).

### 2.7 Server / Admin (Defaults, keine Demo-Salden)

| Datei | Zeile | Wert |
|-------|------:|------|
| `prisma/schema.prisma` | 344–345 | `coins`/`gems` `@default(0)` |
| `economyService.ts` | 12, 22 | amount max `1_000_000` |
| `economyService.ts` | 45–47 | Wallet create → 0/0 |
| `economyService.ts` | 162–163 | Overview take 30 txs / 50 items |
| `privacyService.ts` | ~187 | Wipe auf coins/gems 0 |
| `app.ts` | ~322–324 | Lobby HTML `Coins: -` / `Gems: -` bis JS |
| `app.ts` | ~743, 763 | Admin-Form `max="1000000"` |
| Registration | — | **Kein** Wallet bei User-Create; lazy via `ensureWallet` |

**Test:** `tests/auth/economy.spec.ts` — Admin +50 Coins (Test, kein Prod-Seed).

### 2.8 Orphan Firebase-Rangliste

**Datei:** `Datenbank/js/datenbank.js` (falls im Workspace) — `ladeRangliste` default Top-10; **nicht** an SPA angebunden.

---

## 3. localStorage / sessionStorage / Cookies

| Mechanismus | Zweck | Spielstand / Währung? |
|-------------|-------|------------------------|
| `localStorage` `mathehub-cookie-consent` | Cookie-Banner (`spa/spiele/js/cookies.js`, `public/js/cookies.js`) | **Nein** |
| Cookie `mathehub-cookie-consent` | Consent-Spiegel | Nein |
| Cookie `mathehub-csrf` | CSRF Double-Submit | Nein |
| Session-Cookie | Auth | Nein |
| `sessionStorage` | — | **Nicht genutzt** für Economy |
| In-Memory `player-store` | Coins/Gems/Cosmetics während SPA-Session | **Ja** — volatil, nicht persistiert |

---

## 4. Spiele — Ablauf, Manipulation, Belohnung

### 4.1 Inventar spielbarer Inhalte

| ID / Route | Status | Ort |
|------------|--------|-----|
| `lucky-board` / `#lucky-board` | **Spielbar** | `spa/spiele/js/games/lucky-board/` |
| `soon-teal`, `soon-purple` | Nur Karten, nicht spielbar | `config/casino-games.js` |
| `#games`, `#shop`, `#leaderboard`, `#friends` | Placeholder-Grid | `pages/placeholder-page.js` |
| Casino-Hub `#casino` | Carousel, keine Belohnung | `casino-page.js` |

### 4.2 Glücksbrett (einzige Belohnungsquelle im Client)

| Frage | Antwort |
|-------|---------|
| Browser vs. Server? | **Rein Browser.** Kein Game-/Round-/Reward-Endpoint. |
| Ablauf | Spin → Client wählt Rarity (`pickWeighted` + `Math.random`) → Feld → `addCurrency` / `grantCosmetic` lokal |
| Belohnung derzeit | 50 / 250 / 1000 / 10000 / 100000 Coins oder Titel `jackpot`; Preise beider Modi **0** |
| Manipulation | `Math.random` überschreiben; `player-store.addCurrency` in DevTools; `config.js` Weights/FIELDS ändern; Belohnung ohne Server-Ledger |
| Persistenz | **Keine.** Reload → `/api/me` überschreibt Coins/Gems mit DB (meist 0/0) |
| Server-Wallet | Wird **nicht** gutgeschrieben; `EconomySource.spiel` ungenutzt |

### 4.3 Restrisiko bei rein clientseitigem Spiel (Vorschau Phase 3)

Selbst mit Server-Runden + harten Obergrenzen bleibt: Spieler können „Gewinne“ melden ohne echtes Spielen, bis zum Limit (pro Runde/Stunde/Tag). Der Server kann das Ergebnis des Glücksbretts nicht nachrechnen, solange die Zufallsauswahl nicht serverseitig läuft. **Für Casino ist daher Server-RNG Pflicht** (siehe Abschnitt 5).

---

## 5. Casino- / Zufallsspiele — Herkunft des Zufalls

| Schicht | Quelle | Datei |
|---------|--------|-------|
| Gameplay Glücksbrett | `Math.random()` | `core/random.js` L3; `lucky-board/logic.js` L18; `view.js` L47 (Sparkles) |
| Partikel-FX | `Math.random()` | `effects/particles.js` (nur Optik) |
| Server-Helfer (ungenutzt) | `crypto.randomInt` via `secureGameRoll` | `src/legal/casino.ts` L35–40 |
| Feature-Flag | `CASINO_ENABLED` default typ. `"false"` | `env.ts` / `versions.ts` |
| Zugang | `canAccessCasino` / `isCasinoEnabled` | **Nicht** an `/spiele`-Mount gebunden |
| Hinweis „Spielgeld“ | `casinoNoticeHtml()` in Lobby | `casino.ts` / `app.ts` |

**Fazit:** Live-Zufall = Client `Math.random`. Server-Crypto und Feature-Gates existieren, steuern aber das laufende Glücksbrett nicht.

---

## 6. Wallet, Items, Inventar, Ledger — Schema & Code

### 6.1 Vorhandene Modelle (SQLite + Postgres, Inhalt gleich)

| Modell | Tabelle | Wesentliches |
|--------|---------|--------------|
| `Wallet` | `wallets` | `coins`/`gems` Int default 0; unique `userId`; **kein** DB-CHECK ≥ 0 |
| `Item` | `items` | Katalog; `active`-Index |
| `Inventory` | `inventory` | unique `(userId, itemId)`; amount; Index `(userId, updatedAt)` |
| `EconomyTransaction` | `economy_transactions` | Ledger: delta, balanceAfter, reason, source, optional idempotencyKey unique, Indexes user/asset/admin + createdAt |

**Enums:** `EconomyAssetType`: coins \| gems \| item; `EconomySource`: admin \| system \| spiel.

**Fehlt:** `Game`, `GameRound`/`Round`, Shop-Preis/Kauf-Modelle, DB-CHECK auf nicht-negatives Guthaben.

### 6.2 Was gebaut ist

| Komponente | Status |
|------------|--------|
| Admin `adjustWallet` (add/remove/set) | Ja — Serializable Tx, Idempotency, Audit; nur `source: admin` |
| Admin Bulk-Adjust | Ja — Schleife über `adjustWallet` |
| Admin `createItem` | Ja — Katalog anlegen; **kein** Inventar-Grant |
| Overview Totals + letzte Buchungen | Ja |
| `/api/me` Wallet read | Ja — nur für `role=user` |
| Lobby zeigt Wallet | Ja — `public/js/lobby.js` |
| Admin Spielerprofil Wallet/Inventar/Ledger | Ja — `playerAdminService` |
| Privacy Export/Wipe Wallet+Inventar | Ja |
| Echtgeld-Key-Denylist | Ja — `assertNoRealMoneyPath` |
| Negativ-Check in Service | Ja — throw; **kein** SQL CHECK |
| Atomare Updates (`increment`) | **Nein** — Read-Modify-Write in Serializable Tx |
| Zentrale `applyTransaction` für alle Quellen | **Nein** — nur Admin-Pfad |
| `EconomySource.system` / `.spiel` | Enum da, **Schreibpfad fehlt** |
| Item-Grant / Inventar-Kauf | **Fehlt** |
| Spieler-Shop / Inventar-API | **Fehlt** |
| GameRound Start/End | **Fehlt** |
| Startguthaben bei Registrierung | **Fehlt** (Wallet lazy 0/0) |
| Player darf Saldo setzen | **Nein** (kein Endpoint) — gut |

### 6.3 Endpunkte Economy (Ist)

| Methode | Pfad | Auth | CSRF |
|---------|------|------|------|
| GET | `/api/me` | optional Session | — |
| GET | `/api/admin/economy` | Admin | — |
| POST | `/api/admin/economy/adjust` | Admin | ja |
| POST | `/api/admin/economy/bulk-adjust` | Admin | ja |
| POST | `/api/admin/items` | Admin | ja |

**Fehlend:** Wallet/Shop/Inventory/Games/Rounds/Rewards für Spieler.

### 6.4 Tests (Ist)

`tests/auth/economy.spec.ts`: Admin +50, Idempotency, Negativ-Ablehnung, ein Ledger-Eintrag.

**Nicht getestet:** Parallelität, Spiel-Runden, Client-Set-Versuche, Casino, Ledger-Summe = Wallet, gesperrte User, Shop, `source=spiel`.

### 6.5 Sicherheit (bestehend, darf nicht sinken)

CSRF, Rollen-Middleware, Session-Hash, Audit-Log, Helmet/CSP ohne Inline-JS, globales Rate-Limit, Serializable Admin-Buchung, Real-Money-Guard. SPA `/spiele` hinter `requireUser`. Casino-Age/Feature-Helpers existieren, sind aber nicht an die Spiel-Routes gebunden.

---

## 7. Lücken vs. Zielbild (Phasen 2–6)

1. **Zentrale Buchungsfunktion** für admin/system/spiel mit Idempotency, atomarem Wallet+Ledger, optional Inventar — Admin-Pfad darauf umbauen.
2. **DB-CHECK** coins/gems ≥ 0 (Postgres + SQLite-tauglich).
3. **Game-Katalog + GameRound** (Start/Ende, Plausibilität, einmalige Abrechnung).
4. **Glücksbrett:** Server-RNG (`crypto.randomInt`), Einsatz abbuchen → Ergebnis → Gewinn; Limits; Hinweis „Spielgeld“.
5. **Client:** Mock-Salden/Stats entfernen oder durch echte/leere Zustände ersetzen; kein lokales `addCurrency` als Wahrheit.
6. **Shop/Inventar** aus DB; Kauf atomar.
7. **Startguthaben** konfigurierbar, als Ledger-Buchung.
8. **Tests** laut Phase 6; README Anleitung neues Spiel; Security-Checkliste.

### Offene Entscheidungen (nur wenn nötig)

- Belohnungshöhen / Spin-Preise / Tageslimits für Glücksbrett (heute: free spins, bis 100k clientseitig).
- Standard-Startguthaben (Schema default 0; ob ≠ 0 gewünscht).

---

## 8. Empfohlene Reihenfolge (laut Auftrag)

1. ~~Audit~~ → **Warten auf Okay**
2. Zentrale Buchungslogik + Tests
3. Ein Spiel (Glücksbrett) komplett anbinden, dann weitere
4. Anzeige/Shop + Platzhalter entfernen
5. Abschlusstest, README, Security-Checkliste
