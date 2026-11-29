CREATE TYPE "UserRole" AS ENUM ('admin', 'user');
CREATE TYPE "UserStatus" AS ENUM ('active', 'blocked', 'deleted');
CREATE TYPE "RegistrationKeyStatus" AS ENUM ('open', 'used', 'revoked');
CREATE TYPE "SessionType" AS ENUM ('admin', 'user');
CREATE TYPE "AuditAction" AS ENUM (
  'admin_setup',
  'admin_setup_failed',
  'admin_login_success',
  'admin_login_failed',
  'user_login_success',
  'user_login_failed',
  'user_registered',
  'registration_failed',
  'registration_key_created',
  'registration_key_revoked',
  'user_blocked',
  'user_deleted',
  'session_revoked',
  'session_revoked_by_admin',
  'logout'
);

CREATE TABLE "users" (
  "id" TEXT PRIMARY KEY,
  "username" TEXT NOT NULL,
  "username_lower" TEXT NOT NULL UNIQUE,
  "password_hash" TEXT NOT NULL,
  "role" "UserRole" NOT NULL,
  "status" "UserStatus" NOT NULL DEFAULT 'active',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "last_login" TIMESTAMP(3),
  "totp_enabled" BOOLEAN NOT NULL DEFAULT FALSE,
  "totp_secret" TEXT,
  "totp_backup_codes" TEXT,
  "registration_key_id" TEXT UNIQUE
);

CREATE TABLE "registration_keys" (
  "id" TEXT PRIMARY KEY,
  "key_hash" TEXT NOT NULL UNIQUE,
  "label" TEXT NOT NULL,
  "created_by" TEXT NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMP(3),
  "status" "RegistrationKeyStatus" NOT NULL DEFAULT 'open',
  "used_by" TEXT UNIQUE REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "used_at" TIMESTAMP(3)
);

ALTER TABLE "users"
ADD CONSTRAINT "users_registration_key_id_fkey"
FOREIGN KEY ("registration_key_id") REFERENCES "registration_keys"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "sessions" (
  "id" TEXT PRIMARY KEY,
  "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "session_hash" TEXT NOT NULL UNIQUE,
  "csrf_token" TEXT NOT NULL,
  "type" "SessionType" NOT NULL,
  "persistent" BOOLEAN NOT NULL DEFAULT FALSE,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "absolute_expires_at" TIMESTAMP(3) NOT NULL,
  "revoked_at" TIMESTAMP(3),
  "ip_hash" TEXT,
  "user_agent" TEXT
);

CREATE TABLE "login_attempts" (
  "id" TEXT PRIMARY KEY,
  "username_lower" TEXT,
  "user_id" TEXT REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "ip_hash" TEXT NOT NULL,
  "success" BOOLEAN NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "audit_log" (
  "id" TEXT PRIMARY KEY,
  "actor_id" TEXT REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "action" "AuditAction" NOT NULL,
  "target_type" TEXT,
  "target_id" TEXT,
  "detail" TEXT,
  "ip_hash" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "users_role_idx" ON "users"("role");
CREATE INDEX "users_status_idx" ON "users"("status");
CREATE INDEX "registration_keys_status_idx" ON "registration_keys"("status");
CREATE INDEX "registration_keys_expires_at_idx" ON "registration_keys"("expires_at");
CREATE INDEX "sessions_user_id_revoked_at_idx" ON "sessions"("user_id", "revoked_at");
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");
CREATE INDEX "sessions_absolute_expires_at_idx" ON "sessions"("absolute_expires_at");
CREATE INDEX "login_attempts_username_lower_created_at_idx" ON "login_attempts"("username_lower", "created_at");
CREATE INDEX "login_attempts_ip_hash_created_at_idx" ON "login_attempts"("ip_hash", "created_at");
CREATE INDEX "audit_log_action_created_at_idx" ON "audit_log"("action", "created_at");
CREATE INDEX "audit_log_actor_id_created_at_idx" ON "audit_log"("actor_id", "created_at");

CREATE UNIQUE INDEX "users_single_admin_idx" ON "users" ((CASE WHEN "role" = 'admin' THEN "role"::text ELSE NULL END));
