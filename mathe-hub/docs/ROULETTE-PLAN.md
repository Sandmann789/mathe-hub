# Europäische Roulette – Gesamtplan

Stand: 2026-12-18. App-Root: `mathe-hub/`.

---

## Neon-Constraints

| Regel | Umsetzung |
|---|---|
| Kein In-Memory-Spielzustand | Lock + Interval in `RoulettePlayerState` |
| Eine Serializable-TX pro Runde | `playRouletteRound` |
| Kein Polling | Ergebnis in Play-Antwort; Resume via `GET …/last` |
| Zufall | `crypto.randomInt(0, 37)` |
| Idempotency | `RouletteRound.idempotencyKey` + Ledger-Keys |

---

## Etappen (Status)

| # | Inhalt | Status |
|---|---|---|
| 0 | Plan, `CASINO_ENABLED` Default an, `canAccessCasino(user)` | erledigt |
| 1 | DB, Regeln, Service, API, Economy `roulette`, Tests | erledigt |
| 2 | Setzfeld, Chips, Platzhalter | erledigt |
| 3 | Rad/Ball 2D + Choreografie 7–10 s + Skip | erledigt |
| 4 | Asset-Pipeline, README, `check-assets`, Sounds-Hooks | erledigt |
| 5 | Hinweise, `/roulette-regeln`, Datenschutz 3.2.0, Export/Löschung | erledigt |
| 6 | Three.js 3D, Qualitätsschalter, Perf-Hinweise | erledigt |

---

## Schlüsseldateien

### Server
- `src/services/casino/rouletteRules.ts` – kanonische Wetten, Auszahlung
- `src/services/casino/rouletteService.ts` – eine TX
- `src/routes/casino/rouletteRoutes.ts` – play / last / config
- `src/config/rouletteConfig.ts` – Limits
- `src/legal/casino.ts` – Zugang
- `prisma/migrations/0004_roulette/` – Postgres

### Client
- `spa/spiele/js/games/roulette/*` – UI, Board, 2D/3D, Audio
- `spa/spiele/css/games/roulette.css`
- `public/casino/roulette/assets/` – Manifest + Platzhalter

### Tooling
- `npm run check-assets` / `generate:roulette-placeholders` / `roulette:perf`

---

## Artist-Übergabe

Du ersetzt Dateien unter `public/casino/roulette/assets/` (siehe README). Optional `models/wheel.glb` und Audio. Zahlen/Odds bleiben Code.
