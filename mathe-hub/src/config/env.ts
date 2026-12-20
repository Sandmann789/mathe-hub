import { config } from "dotenv";
import { z } from "zod";

config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  APP_ORIGIN: z.string().url().default("http://localhost:3000"),
  DATABASE_PROVIDER: z.enum(["sqlite", "postgresql"]).default("sqlite"),
  /** Gepoolte URL (Neon/Vercel) – Prisma Client / Laufzeit */
  DATABASE_URL: z.string().min(1),
  /** Direkte URL (ungepoolt) – nur Migrationen; optional lokal/SQLite */
  DATABASE_URL_UNPOOLED: z.string().min(1).optional(),
  SESSION_COOKIE_NAME: z.string().min(1).default("__Host-mathehub-session"),
  SESSION_SECRET: z.string().min(32),
  PASSWORD_PEPPER: z.string().min(32),
  SETUP_TOKEN: z.string().min(24),
  TRUST_PROXY: z
    .string()
    .default("false")
    .transform((value) => value === "true"),
  ENABLE_HSTS: z
    .string()
    .default("false")
    .transform((value) => value === "true"),
  COOKIE_SECURE: z
    .string()
    .default("false")
    .transform((value) => value === "true"),
  GLOBAL_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(60_000),
  GLOBAL_RATE_LIMIT_MAX: z.coerce.number().int().min(10).default(120),
  LOGIN_WINDOW_MINUTES: z.coerce.number().int().min(1).default(15),
  LOGIN_LOCK_THRESHOLD: z.coerce.number().int().min(3).default(5),
  LOGIN_MAX_DELAY_MS: z.coerce.number().int().min(100).default(3000),
  ADMIN_IDLE_MINUTES: z.coerce.number().int().min(5).default(30),
  ADMIN_ABSOLUTE_HOURS: z.coerce.number().int().min(1).default(12),
  USER_IDLE_DAYS: z.coerce.number().int().min(1).default(7),
  USER_ABSOLUTE_DAYS: z.coerce.number().int().min(1).default(30),
  ACTIVITY_RETENTION_DAYS: z.coerce.number().int().min(1).default(30),
  /** Aufbewahrung fehlgeschlagener/ erfolgreicher Login-Versuche */
  LOGIN_ATTEMPT_RETENTION_DAYS: z.coerce.number().int().min(1).default(90),
  /** Aufbewahrung Audit-Log (Nachvollziehbarkeit) */
  AUDIT_RETENTION_DAYS: z.coerce.number().int().min(1).default(365),
  /**
   * Vorläufige Mindestalter-Zahl für die Registrierungsprüfung.
   * 0 = nur Bestätigung der Platzhalter-Altersgruppe, keine numerische Sperre.
   */
  LEGAL_MIN_AGE: z.coerce.number().int().min(0).max(25).default(0),
  /** Casino-/Zufallsspiele zentral (Default an) */
  CASINO_ENABLED: z
    .string()
    .default("true")
    .transform((value) => value === "true"),
  CASINO_MIN_AGE: z.coerce.number().int().min(0).max(25).default(0),
  CASINO_PAUSE_HINT_MINUTES: z.coerce.number().int().min(0).default(30),
  CASINO_DAILY_LIMIT_MINUTES: z.coerce.number().int().min(0).default(0),

  /* ---------- Roulette ---------- */
  /** Mindestabstand zwischen zwei Runden desselben Spielers (ms) */
  ROULETTE_MIN_ROUND_INTERVAL_MS: z.coerce.number().int().min(0).default(4000),
  /** Play-Anfragen pro Spieler und Minute */
  ROULETTE_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(20),
  /** DB-Sperre während einer laufenden Rundenbuchung (ms) */
  ROULETTE_LOCK_TTL_MS: z.coerce.number().int().min(1000).default(30_000),
  /** Deal- und Settle-Anfragen pro Spieler und Minute (Auto-Drop braucht Luft) */
  PLINKO_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(180),

  /* ---------- Freunde-System ---------- */
  /** Sperrfrist nach abgelehnter Anfrage, bevor derselbe Absender erneut anfragen darf */
  FRIEND_REQUEST_COOLDOWN_DAYS: z.coerce.number().int().min(0).max(365).default(7),
  /** Offene Anfragen laufen danach ab */
  FRIEND_REQUEST_EXPIRY_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  FRIEND_MAX_OPEN_OUTGOING: z.coerce.number().int().min(1).max(500).default(20),
  FRIEND_MAX_REQUESTS_PER_DAY: z.coerce.number().int().min(1).max(1000).default(30),
  FRIEND_MAX_FRIENDS: z.coerce.number().int().min(1).max(5000).default(100),
  /** Suche: Anfragen pro Nutzer im 10-Minuten-Fenster und pro Tag */
  FRIEND_SEARCH_PER_10_MIN: z.coerce.number().int().min(1).default(30),
  FRIEND_SEARCH_PER_DAY: z.coerce.number().int().min(1).default(200),
  /** Suche: Anfragen pro Session und Minute */
  FRIEND_SEARCH_PER_MINUTE_SESSION: z.coerce.number().int().min(1).default(12),
  /** Allgemeines Limit für schreibende Freunde-Aktionen pro Nutzer und Minute */
  SOCIAL_ACTIONS_PER_MINUTE: z.coerce.number().int().min(1).default(30),
  /** Lesende Freunde-/Bestenlisten-Abrufe pro Nutzer und Minute */
  SOCIAL_READS_PER_MINUTE: z.coerce.number().int().min(1).default(90),
  REPORTS_PER_DAY: z.coerce.number().int().min(1).default(10),
  NOTIFICATION_RETENTION_DAYS: z.coerce.number().int().min(1).default(30),
  /** Erledigte Meldungen werden danach gelöscht */
  REPORT_RETENTION_DAYS: z.coerce.number().int().min(1).default(180),
  /** Wochen-/Monats-Bestenlisten werden nach dieser Zeit gelöscht (Gesamtliste bleibt) */
  LEADERBOARD_PERIOD_RETENTION_DAYS: z.coerce.number().int().min(7).default(400),
  /** Ab diesem Zuwachs in einer Abrechnung wird ein Eintrag als auffällig markiert */
  LEADERBOARD_JUMP_FLAG: z.coerce.number().int().min(1).default(500),
  /** Geheimnis für den täglichen Vercel-Cron (Authorization: Bearer …) */
  CRON_SECRET: z.string().min(16).optional(),

  /* ---------- Multiplayer (Standard: aus, Schalter im Admin-Dashboard) ---------- */
  /** Öffentliche WebSocket-Adresse des Spiel-Servers, z. B. wss://spiel.example.de */
  GAME_SERVER_PUBLIC_URL: z.string().url().optional(),
  /** Interne HTTPS-Adresse des Spiel-Servers für Admin-Abbrüche */
  GAME_SERVER_INTERNAL_URL: z.string().url().optional(),
  /** Signiert Join-Tokens (getrennt von SESSION_SECRET) */
  GAME_JOIN_SECRET: z.string().min(32).optional(),
  /** Signiert Server-zu-Server-Anfragen (Ergebnis, Neustart, Abbruch) */
  GAME_RESULT_SECRET: z.string().min(32).optional(),
  DUEL_INVITE_TTL_SECONDS: z.coerce.number().int().min(10).max(600).default(60),
  DUEL_JOIN_TOKEN_TTL_SECONDS: z.coerce.number().int().min(10).max(300).default(60),
  DUEL_INVITES_PER_10_MIN: z.coerce.number().int().min(1).default(10),
  /** Belohnte Matches pro Spielerpaar und Tag (Schutz vor Absprachen) */
  DUEL_PAIR_REWARD_LIMIT_PER_DAY: z.coerce.number().int().min(0).default(5),
  /** Test-Spiel "Zahlen-Duell" (nur Entwicklung/Tests, in Produktion immer aus) */
  ENABLE_TEST_DUEL_GAME: z
    .string()
    .default("false")
    .transform((value) => value === "true"),
  /**
   * Lokal ohne Login direkt ins Hauptmenü (/app/).
   * Nur wirksam bei NODE_ENV=development — in Produktion/Tests immer aus.
   */
  DEV_AUTO_LOGIN: z
    .string()
    .default("false")
    .transform((value) => value === "true"),
});

export const env = envSchema.parse(process.env);
export const isProduction = env.NODE_ENV === "production";
export const isDevAutoLoginEnabled =
  env.NODE_ENV === "development" && env.DEV_AUTO_LOGIN;
