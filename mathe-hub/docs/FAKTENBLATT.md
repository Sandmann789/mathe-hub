# Faktenblatt Datenschutz & Recht (mathe-hub)

**Stand:** aus dem Quellcode abgeleitet (kein Entwurf von Verarbeitungen „auf Vorrat“).  
**Hinweis:** Dieses Dokument ist keine Rechtsberatung. Texte und Schlussfolgerungen sind Entwürfe.

Quellverzeichnis: `mathe-hub/` (Express/TypeScript, Prisma, SQLite oder Postgres laut `DATABASE_URL`).

---

## 1. Personenbezogene und accountbezogene Daten

| Speicherort | Felder (Auswahl) | Zweck laut Code | Speicherdauer / Löschung |
|---|---|---|---|
| `users` | `username`, `usernameLower`, `passwordHash`, `role`, `status`, `createdAt`, `lastLogin`, `forcePasswordReset`, `deletedAt`, `registrationKeyId` | Account, Login, Rollen | Soft-Delete setzt `status=deleted` und `deletedAt`; Passwort-Hash bleibt bis physischer Löschung/Anonymisierung (bisher Admin-Soft-Delete) |
| `users` (Presence) | `lastSeenAt`, `lastOnlineAt`, `currentArea`, `currentGame`, `currentTabState`, `lastInteractionAt`, `sessionStartedAt`, `totalPlaytimeMinutes` | Live-Status / Lobby-Heartbeat | Kein automatisches Leeren der Presence-Felder im Cleanup-Job |
| `users` (Admin-2FA) | `totpEnabled`, `totpSecret` (versiegelt), `totpBackupCodes` (versiegelte Hashes) | Admin-TOTP | Bis Änderung / Regeneration |
| `registration_keys` | `keyHash`, **`label`**, `createdById`, `expiresAt`, `status`, `usedById`, `usedAt` | Einladung; Admin-Label verknüpft Person ↔ Account | Bleibt nach Nutzung; Widerruf ändert Status |
| `sessions` | `sessionHash`, `csrfToken`, `type`, `persistent`, Zeiten, `ipHash`, `userAgent` | Sitzung | Bis Ablauf / Widerruf / Logout |
| `login_attempts` | `usernameLower`, `userId?`, `ipHash`, `success`, `createdAt` | Brute-Force-Schutz | Kein Cleanup im Code |
| `audit_log` | `actorId?`, `action`, `targetType/Id`, `detail`, `ipHash`, `createdAt` | Nachvollziehbarkeit Admin/Auth | Kein Cleanup im Code |
| `activity_events` | `userId`, `type`, `detail`, `createdAt` | Aktivitätsverlauf | Löschung nach `ACTIVITY_RETENTION_DAYS` (Default **30**) |
| `warnings`, `mutes`, `bans`, `admin_notes` | Gründe, Severity, Dauer, Autor | Moderation | Kein automatisches Löschen |
| `wallets` | `coins`, `gems` | Virtuelle Spielwerte | Mit Account; Admin kann ändern |
| `items`, `inventory` | Katalog + Besitz | Virtuelle Items | Mit Account / Katalog |
| `economy_transactions` | Deltas, Gründe, `source`, Idempotency | Buchungsjournal | Kein Cleanup im Code |
| `reauth_tokens` | `tokenHash`, `expiresAt` | Sensible Admin-Aktionen | TTL 5 Minuten (Verbrauch/Ablauf) |

**Nicht im Code vorhanden:** E-Mail, Telefon, Anschrift, Geburtsdatum, Klartext-IP, Zahlungsdaten, Tracking-IDs, Marketing-Profile.

---

## 2. Cookies / Browser-Speicher

| Name | Zweck | Laufzeit / Attribute | Technisch notwendig |
|---|---|---|---|
| `mathehub-session` bzw. `__Host-mathehub-session` | Session-Token (HttpOnly) | Session-Cookie (aktuell ohne `maxAge` beim Setzen in Login-Routen); DB-seitige Idle/Absolut-Fristen | Ja |
| `mathehub-csrf` | CSRF Double-Submit (nicht HttpOnly) | Session; SameSite=strict; Secure laut Env | Ja |

**localStorage / sessionStorage / IndexedDB:** nicht verwendet.  
**Fremd-Cookies / Analytics:** nicht vorhanden.

---

## 3. Externe Dienste, Fonts, CDNs, Hoster

| Kategorie | Befund im Code |
|---|---|
| Fonts | Nur Systemfonts (`Segoe UI`, Arial, sans-serif) – kein Google Fonts |
| CDNs / externe Skripte | Keine; CSP: `script/style/font/connect` → `'self'` |
| Bilder | `'self'`, `data:` |
| Analytics / Werbe-Tracker | Nicht vorhanden |
| Zahlungsanbieter | Nicht vorhanden |
| Hoster / Infrastruktur | Nur Konfiguration `APP_ORIGIN` / `DATABASE_URL` – konkreter Hoster **nicht** im Code → `[PLATZHALTER: Hoster / AV-Vertrag]` |

---

## 4. Presence, Heartbeat, Aktivität, Audit, IP

- **Heartbeat:** `POST /api/heartbeat` ca. alle 30 s aus der Lobby; aktualisiert Presence-Felder; bei Area/Game-Wechsel `activity_events` (`area_change`).
- **Offline:** `POST /api/presence/offline` / `sendBeacon`.
- **Online-Regel:** `lastSeenAt` innerhalb von 60 Sekunden und Tab nicht offline.
- **Aktivität:** Cleanup löscht `activity_events` älter als `ACTIVITY_RETENTION_DAYS` (Default 30), Job beim Start + alle 24 h.
- **Audit:** Auth-, Moderations- und Economy-Ereignisse mit `ipHash`.
- **IP:** `HMAC-SHA256(SESSION_SECRET, ip)` → Hex in `ipHash`; **keine** Klartext-IP in der DB; **keine** Kürzung vor dem Hash.

---

## 5. Admin-Funktionen mit Bezug zu Spielerdaten

- Registrierungsschlüssel erzeugen/widerrufen; **`label`** sichtbar (Person hinter Account).
- Spielerliste, Suche, Profil (inkl. Label, Sessions/`userAgent`, Wallet, Inventar, Ledger, Warnungen, Bann, Notizen, Aktivität).
- Blockieren, Soft-Löschen, Session widerrufen.
- Verwarnungen, Mutes, Banns (permanent mit Re-Auth), Bann aufheben, Admin-Notizen.
- Coins/Gems anpassen (einzeln/Masse), Items im Katalog anlegen.
- Eigene Admin-Sessions beenden, Passwort/Backup-Codes (mit Re-Auth).

---

## 6. Geldwert / Economy – rechtliches Risiko

| Vorgang | Im Code? |
|---|---|
| Kauf von Coins/Gems/Items gegen Echtgeld | **Nein** |
| Auszahlung / Verkauf gegen Echtgeld | **Nein** |
| Spieler-zu-Spieler-Handel / Verschenken | **Nein** |
| Shop-Checkout / Stripe etc. | **Nein** |
| Admin-Anpassung Coins/Gems | **Ja** (protokolliert) |
| Enum `EconomySource.spiel` | Im Schema, **nicht** von `economyService` genutzt |

**Bewertung:** Derzeit reine Admin-/System-Spielwerte ohne Echtgeldpfad. Jede spätere Kauf-/Verkaufsfunktion wäre ein **rechtliches Risiko** und muss hart geprüft/blockiert werden.

---

## 7. Zufallsbasierte / Casino-Mechaniken

- **Keine** spielbaren Casino-/Zufallsspiele im aktuellen Code (Lobby ist Platzhalter).
- `crypto.random*` wird für Sessions, CSRF, Keys, Backup-Codes, IVs genutzt – **nicht** für Glücksspiel-RNG.
- Feature-Flags für spätere Casino-Spiele sind als technische Vorsorge vorgesehen (siehe Technik-Etappe).

---

## 8. Sitzungsfristen (Defaults laut `env.ts`)

| Parameter | Default |
|---|---|
| Admin Idle / Absolut | 30 Min / 12 Std |
| User Idle / Absolut | 7 / 30 Tage |
| Login-Sperrfenster / Schwelle | 15 Min / 5 Fehlversuche |
| Re-Auth-Token | 5 Min |
| Aktivitätsretention | 30 Tage |

---

## 9. Bestehende Datenschutzseite

- Route `GET /privacy` mit Kurzhinweis (kein vollständiges Impressum/DSGVO-Paket). Wird durch die neuen Rechtstexte ersetzt/erweitert.

---

## 10. Registrierung (nach Rechts-Etappe)

- Felder: Registrierungsschlüssel, Username, Passwort, Altersband (`ok`/`under`), Checkboxen Nutzungsbedingungen + Datenschutz.
- Gespeichert: `termsVersion`, `privacyVersion`, `acceptedAt`, `ageGroupConfirmed`, `ageConfirmedAt` (kein Geburtsdatum).
- Unter Mindestalter: Registrierung blockiert (Elterneinwilligung-Platzhalter).
- Zusätzlich: `privacy_requests`, Selbstlöschung, JSON-Export, Cleanup für Login-Versuche/Audit gemäß Env.
