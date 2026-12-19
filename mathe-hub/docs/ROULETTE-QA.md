# Roulette Client – QA-Checkliste

Manuelle Prüfung, falls keine Browser-Automation verfügbar ist. App: `/app/#roulette` (eingeloggt, `CASINO_ENABLED`).

## Viewports

| Gerät | Breite | Prüfpunkte |
|---|---|---|
| Phone | 360–430 CSS-px | Tisch scrollbar/nutzbar, Chip-Leiste erreichbar, Spin-Button nicht verdeckt, Rad nicht abgeschnitten |
| Tablet | 768–1024 | Zwei-Spalten oder gestapelt lesbar, Hit-Zones tippbar |
| Desktop | ≥ 1280 | Rad + Tisch nebeneinander, Hover-Odds sichtbar |

Orientation Portrait + Landscape je einmal.

## Interaktion

- [ ] Dauerhinweis sichtbar: „Spielgeld – kein Echtgeld, keine Gewinne mit Geldwert“
- [ ] Zurück → Casino-Lobby (`#casino`)
- [ ] Chip wählen, Plein / Außenwetten / Split-Linien setzen
- [ ] Undo / Löschen / Erneut / Verdoppeln
- [ ] Tastatur: Fokus auf Felder, Enter/Space setzt Chip
- [ ] Spin: Server-Ergebnis, Kugel startet außen, dreht nach innen und fällt nach ca. 9 s, Skip springt zum Ende **ohne** Ergebniswechsel
- [ ] Nach Animation: Zahl highlight, Win-Banner, Balance-Count-up
- [ ] Kein „Nochmal spielen“-Nag

## Grafik / Audio

- [ ] Qualität Auto / Hoch / Mittel / Niedrig speichert sich
- [ ] `prefers-reduced-motion: reduce` → 2D, keine störende Daueranimation
- [ ] Ohne WebGL → 2D
- [ ] Ton erst nach erster Geste; Stumm schaltet ab
- [ ] Fehlende Audio-/GLB-Dateien → kein Crash

## FPS (manuell)

Chrome DevTools → Performance oder Rendering → FPS meter.

| Szene | Ziel |
|---|---|
| Idle Tisch | ≥ 30 FPS Mid-range, ≥ 50 Desktop |
| Spin 2D | ≥ 30 FPS |
| Spin 3D (High) | ≥ 25 FPS; sonst Qualität senken |

Optional: `npm run roulette:perf` (Node-Smoke, kein Browser-FPS).

### Bericht (automatisiert, Node)

`npm run roulette:perf` (Stand Generator): Choreografie-Import und kurzer rAF-ähnlicher Lauf ok.
Echte 2D/3D-FPS und Screenshots (360 / 1280) bitte einmal manuell in DevTools dokumentieren – in dieser Umgebung keine Browser-Automation.

## API-Smoke

- [ ] `GET /api/casino/roulette/config` → chipValues, wheelOrder, limits
- [ ] `POST /api/casino/roulette/play` mit CSRF `x-csrf-token` + `idempotencyKey`
- [ ] Replay gleicher Key → gleiches Ergebnis, keine Doppelbuchung

## Assets

```bash
npm run check-assets
```

Fehlende optionale Dateien = Platzhalter OK. Einträge unter **FALSCH** vor Release klären.
