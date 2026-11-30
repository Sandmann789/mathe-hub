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
  /** Casino-/Zufallsspiele zentral (derzeit keine Spiele im Code) */
  CASINO_ENABLED: z
    .string()
    .default("false")
    .transform((value) => value === "true"),
  CASINO_MIN_AGE: z.coerce.number().int().min(0).max(25).default(0),
  CASINO_PAUSE_HINT_MINUTES: z.coerce.number().int().min(0).default(30),
  CASINO_DAILY_LIMIT_MINUTES: z.coerce.number().int().min(0).default(0),
});

export const env = envSchema.parse(process.env);
export const isProduction = env.NODE_ENV === "production";
