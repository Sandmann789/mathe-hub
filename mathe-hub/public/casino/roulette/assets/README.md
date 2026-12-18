# Roulette-Assets (europäisch)

Pfadbasis: `/casino/roulette/assets/` → Dateien unter `public/casino/roulette/assets/`.

Der Client lädt `assets.json` und fällt bei fehlenden Dateien auf **programmatische Platzhalter** zurück.

| Befehl | Zweck |
|---|---|
| `npm run import:roulette-art` | Echte Kunst aus `../assets` (oder `ROULETTE_ART_SRC`) → WebP/JPG + Alpha |
| `npm run generate:roulette-audio` | Kurze, lizenzfreie WAV-SFX |
| `npm run generate:roulette-placeholders` | Nur fehlende Neutrale anlegen – **überschreibt keine importierte Kunst** |
| `npm run check-assets` | Existenz / Format / Dimensionen |
| `npm run check-assets:selftest` | Checker-Selbsttest |

Cache: Client hängt `?v=<contentHash>` aus `assets.json` an.

Budget Erstladen: Qualität Hoch ≈ 6 MB, Niedrig ≈ 1,5 MB (Rest nachladen).

---

## Kanonische Pfade (`assets.json`)

### `textures/`

| Datei | Inhalt | Zielgröße |
|---|---|---|
| `felt.webp` (+ Alias `felt-emerald.webp`) | Filz, kachelbar | ≤ 2048² |
| `rail.webp` (+ `leather-rail.webp`, `ui/leather-rail.webp`) | Leder-Rail | ≤ 2048×256 |
| `trim_gold.webp` (+ `gold-trim.webp`, `ui/gold-trim.webp`) | Goldzier | ≤ 2048×256 |
| `background_desktop.webp` (+ `ui/salon-backdrop.webp`) | Salon Quer | ≤ 2560×1440 |
| `background_mobile.webp` (+ `ui/salon-backdrop-portrait.webp`) | Salon Hoch | ≤ 1080×1920 |
| `mahogany.webp` | Alias auf Rad-Holz | |
| `brass.webp` | Alias auf Rad-Metall | |

### `chips/`

| Datei | Nennwert |
|---|---|
| `chip_1.webp` … `chip_1000.webp` (+ Alias `chip-N.webp`) | 1…1000, Alpha, ≤ 512² |
| `chip_side.webp` (+ `ui/chip-edge.webp`) | Chip-Randstreifen |

### `wheel/`

| Datei | Inhalt |
|---|---|
| `wheel_wood.webp` | Mahagoni |
| `wheel_metal.webp` | Messing |
| `wheel_center.webp` (+ `cone-hub.webp`) | Nabe / Kegel, Alpha |

### `ball/`

| Datei | Inhalt |
|---|---|
| `ball.webp` (+ `ball-equirect.webp`) | Equirect-Kugel |

### `ui/`

| Datei | Inhalt |
|---|---|
| `panel_frame.webp` | Goldrahmen (Status/Balance) |
| `banner_win.webp` | Gewinn-Banner (Text im Zentrum) |
| `sparkle.webp` / `coin.webp` | Gewinn-FX |

### `audio/` (WAV)

`chip-place`, `spin-start`, `ball-roll`, `ball-drop`, `win`, `lose`

### `env/`

| Datei | Format |
|---|---|
| `env.jpg` | Equirect-Salon |
| `env-16x9.jpg` | 16:9-Variante |
| `salon.hdr` | optional HDR |

### `models/`

| Datei | Status |
|---|---|
| `wheel.glb` | **noch nicht geliefert** – Client nutzt Procedural/2D |
