# Performance

Stand: 08.12.2026. Phase 1 (Messung) und Phase 2 (Optimierung) sind umgesetzt.
Zeitmessung: standardmäßig **aus**; einschalten mit `PERF_TIMING=true` (Log mit `PERF_LOG=false` stumm).

## Vorher / Nachher

Hochrechnung mit DB-Roundtrip **90 ms** (früher: Function in `iad1`, DB in Europa) bzw. **3 ms** (nach Deploy: Function `fra1` neben Neon Frankfurt).
Lokale Zahlen: `npm run perf:measure` (SQLite). Login-Zeiten enthalten ggf. die absichtliche Brute-Force-Verzögerung nach Fehlversuchen (Sicherheitsfunktion).

| Schritt | Vorher (iad1) | Nachher (fra1, warm) | DB vorher → nachher |
|---|---|---|---|
| Login Erfolg (ohne Strafverzögerung) | ≈ 1,0 s (9 Ops / 8 seq.) | ≈ 0,1–0,2 s (4 seq. Sync-Ops; Audit/Activity/lastLogin im Hintergrund) | 9 sequentiell → 4 sequentiell + Hintergrund |
| Login kalt (Function + DB wacht auf) | ≈ 2–4 s | ≈ 0,5–1,5 s (freundliche Anzeige „Verbinde …“) | – |
| Erste Lobby-Anfrage `GET /api/me` | ≈ 0,73 s (3 Ops / 8 SQL) | ≈ 10–50 ms warm (Session-Cache + paralleles Wallet/Flag) | 3 → 1–2 |
| Login → Spiele-Seite fertig | ≈ 5–7 s (163 Ops / 568 SQL, 79 Dateien) | ≈ 0,3–0,8 s warm (Bundle ≈ 9 Dateien, Session-Cache) | 568 SQL → wenige |
| Session-Prüfung pro CSS/JS/Bild | 2 Ops / 7 SQL je Datei | öffentliche Dateien: 0; App-Dateien: Cache (TTL 10 s) | – |

### Gemessen nach Optimierung (`perf:measure`, lokal)

| Schritt | Prisma-Ops | seq. Roundtrips | geschätzt iad1 | geschätzt fra1 |
|---|---|---|---|---|
| `POST /api/register` | 7 | 6 | ≈ 0,6 s | ≈ 0,12 s |
| `POST /api/login` unbekannt | 5 | 3 | ≈ 0,3 s | ≈ 0,08 s |
| `POST /api/login` Erfolg¹ | 9² | 4 | ≈ 0,4 s³ | ≈ 0,1 s³ |
| `GET /app/` | 1 | 1 | ≈ 0,19 s | ≈ 0,02 s |
| `GET /app/*` (9 Bundle-Dateien) | 0 | 0 | ≈ 0,04 s | ≈ 0,04 s |
| `GET /api/me` erste | 2 | 1 | ≈ 0,10 s | ≈ 0,01 s |
| `GET /api/me` mit Cache | 1 | 1 | ≈ 0,09 s | ≈ 0,01 s |

¹ Argon2 Verify ≈ 40–50 ms (OWASP-Minimum, bleibt).  
² Zählt auch Hintergrund-Schreibzugriffe, die parallel starten, die Antwort aber nicht blockieren.  
³ Abzüglich der 400 ms Strafverzögerung aus dem vorherigen Fehlversuch.

## Was geändert wurde

1. **Region `fra1`** in `vercel.json` (`regions: ["fra1"]`).
2. **Session nur wo nötig:** `express.static(public/)` vor `loadSession`; App-Assets hinter Login, aber mit **Session-Cache** (TTL 10 s, max. 30 s, Admin nie, Schreibzugriffe immer frisch).
3. **Hintergrund-Schreiben** (`waitUntil` / `runInBackground`): Audit, Activity, erfolgreicher Login-Versuch, `lastLogin`, Session-Touch – mit Wiederholung. Fehlversuche und Session-Erstellung bleiben synchron.
4. **Login:** Rate-Limit-Zählung und Nutzersuche parallel; Argon2-Hash bei Registrierung vor der Transaktion.
5. **SPA-Bundle** (`scripts/build-spa.mjs`, beim Vercel-Build): ~83 KB statt Import-Wasserfall aus 44 Modulen + 20 CSS-`@import`s; Content-Hash → `private, immutable` Cache.
6. **Prisma:** eine Instanz pro Function; `connect_timeout=15`, `connection_limit=1`; Fehlerpfad „Verbinde …“ (503 + Retry im Frontend).
7. **CSRF:** kein neues Cookie bei unverändertem Token auf cachebaren `/app/dist|assets|css|js`-Dateien.
8. **Argon2:** unverändert OWASP-Minimum (`m=19456,t=2,p=1`), `@node-rs/argon2` nativ; Dummy-Hash fest (kein sync Hash beim Kaltstart).
9. **Kein Neon-Keepalive** – Aufwachen wird mit „Verbinde …“ überbrückt.

## Session-Cache – Kompromiss

- Lesende Anfragen (GET/HEAD) dürfen bis zu **10 Sekunden** (konfigurierbar `SESSION_CACHE_TTL_MS`, max. 30 s) eine lokal zwischengespeicherte Session nutzen.
- Schreibende Anfragen und **Admin-Sessions** prüfen immer die Datenbank → Logout/Sperre greifen dort sofort.
- Logout, Login und Admin-Aktionen auf **derselben** Instanz leeren den Cache sofort.
- Widerruf auf einer **anderen** Instanz: schreibend sofort, lesend spätestens nach Ablauf der TTL.

## Was du im Vercel-Dashboard prüfen musst

1. **Settings → Functions → Region:** muss **Frankfurt (`fra1`)** sein (nicht `iad1`). Nach Deploy von `vercel.json` mit `regions: ["fra1"]` kontrollieren.
2. **Environment Variables (Production + Preview + Build):**
   - `DATABASE_URL` = **gepoolte** Neon-URL (Host enthält typischerweise `-pooler`, Region Frankfurt).
   - `DATABASE_URL_UNPOOLED` = direkte Neon-URL (für Migrationen).
   - Aktuell zeigte die Production-Env zeitweise auf `db.prisma.io` statt Neon – das korrigieren.
3. **Keine Dauer-Pings** an die DB einrichten (Free-Tarif-Rechenzeit).
4. Nach Deploy Header prüfen: `X-Vercel-Id` sollte `fra1::fra1::…` (oder ohne `iad1`) zeigen.
5. Optional: `PERF_TIMING=true` kurz setzen, Logs/`Server-Timing` lesen, danach wieder entfernen.

## Messung wiederholen

```bash
npm run perf:measure          # Standard: 90 ms / 3 ms RTT
PERF_TIMING=true npm run dev  # Server-Timing + [perf]-Logs
```
