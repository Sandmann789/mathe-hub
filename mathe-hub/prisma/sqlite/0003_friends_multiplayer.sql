-- SQLite (nur lokal): Gegenstueck zu prisma/migrations/0003_friends_multiplayer (Postgres).
-- Empfohlen lokal: npm run db:push (additiv, ohne --accept-data-loss).
-- Dieses Skript ist die manuelle Alternative. RedefineTables kopiert alle Zeilen
-- von users in die neue Tabelle (SQLite ergaenzt Spalten so sicher), es gehen keine Daten verloren.

-- CreateTable
CREATE TABLE "friendships" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_low_id" TEXT NOT NULL,
    "user_high_id" TEXT NOT NULL,
    "requester_id" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "requested_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" DATETIME,
    "accepted_at" DATETIME,
    "cooldown_until" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "friendships_user_low_id_fkey" FOREIGN KEY ("user_low_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "friendships_user_high_id_fkey" FOREIGN KEY ("user_high_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "friendships_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "user_blocks" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "blocker_id" TEXT NOT NULL,
    "blocked_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "user_blocks_blocker_id_fkey" FOREIGN KEY ("blocker_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "user_blocks_blocked_id_fkey" FOREIGN KEY ("blocked_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "user_reports" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "reporter_id" TEXT,
    "reported_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'offen',
    "admin_note" TEXT,
    "resolved_by_id" TEXT,
    "resolved_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "user_reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "user_reports_reported_id_fkey" FOREIGN KEY ("reported_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "user_reports_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "payload" TEXT NOT NULL,
    "read_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "rate_limit_buckets" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "count" INTEGER NOT NULL DEFAULT 0,
    "expires_at" BIGINT NOT NULL
);

-- CreateTable
CREATE TABLE "leaderboard_scores" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "game_id" TEXT NOT NULL,
    "metric" TEXT NOT NULL,
    "period_key" TEXT NOT NULL,
    "value" INTEGER NOT NULL DEFAULT 0,
    "last_delta" INTEGER NOT NULL DEFAULT 0,
    "flagged" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "leaderboard_scores_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "app_settings" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "value" TEXT NOT NULL,
    "updated_by_id" TEXT,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "duel_invites" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "from_user_id" TEXT NOT NULL,
    "to_user_id" TEXT NOT NULL,
    "game_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "expires_at" DATETIME NOT NULL,
    "responded_at" DATETIME,
    "match_id" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "duel_invites_from_user_id_fkey" FOREIGN KEY ("from_user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "duel_invites_to_user_id_fkey" FOREIGN KEY ("to_user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "duel_invites_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "matches" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "game_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'created',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at" DATETIME,
    "ended_at" DATETIME,
    "duration_ms" INTEGER,
    "settled_at" DATETIME,
    "end_reason" TEXT,
    "flags" TEXT
);

-- CreateTable
CREATE TABLE "match_players" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "match_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "outcome" TEXT,
    "score" INTEGER,
    "reward_coins" INTEGER NOT NULL DEFAULT 0,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "match_players_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "match_players_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "server_request_nonces" (
    "nonce" TEXT NOT NULL PRIMARY KEY,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_users" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "username" TEXT NOT NULL,
    "username_lower" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_login" DATETIME,
    "last_seen_at" DATETIME,
    "last_online_at" DATETIME,
    "current_area" TEXT,
    "current_game" TEXT,
    "current_tab_state" TEXT,
    "last_interaction_at" DATETIME,
    "session_started_at" DATETIME,
    "total_playtime_minutes" INTEGER NOT NULL DEFAULT 0,
    "force_password_reset" BOOLEAN NOT NULL DEFAULT false,
    "deleted_at" DATETIME,
    "totp_enabled" BOOLEAN NOT NULL DEFAULT false,
    "totp_secret" TEXT,
    "totp_backup_codes" TEXT,
    "registration_key_id" TEXT,
    "terms_version" TEXT,
    "privacy_version" TEXT,
    "accepted_at" DATETIME,
    "age_group_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "age_confirmed_at" DATETIME,
    "friend_search_visible" BOOLEAN NOT NULL DEFAULT true,
    "friend_hide_online" BOOLEAN NOT NULL DEFAULT false,
    "profile_show_wallet" BOOLEAN NOT NULL DEFAULT false,
    "leaderboard_global_opt_in" BOOLEAN NOT NULL DEFAULT false,
    "leaderboard_hidden" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "users_registration_key_id_fkey" FOREIGN KEY ("registration_key_id") REFERENCES "registration_keys" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_users" ("accepted_at", "age_confirmed_at", "age_group_confirmed", "created_at", "current_area", "current_game", "current_tab_state", "deleted_at", "force_password_reset", "id", "last_interaction_at", "last_login", "last_online_at", "last_seen_at", "password_hash", "privacy_version", "registration_key_id", "role", "session_started_at", "status", "terms_version", "total_playtime_minutes", "totp_backup_codes", "totp_enabled", "totp_secret", "username", "username_lower") SELECT "accepted_at", "age_confirmed_at", "age_group_confirmed", "created_at", "current_area", "current_game", "current_tab_state", "deleted_at", "force_password_reset", "id", "last_interaction_at", "last_login", "last_online_at", "last_seen_at", "password_hash", "privacy_version", "registration_key_id", "role", "session_started_at", "status", "terms_version", "total_playtime_minutes", "totp_backup_codes", "totp_enabled", "totp_secret", "username", "username_lower" FROM "users";
DROP TABLE "users";
ALTER TABLE "new_users" RENAME TO "users";
CREATE UNIQUE INDEX "users_username_lower_key" ON "users"("username_lower");
CREATE UNIQUE INDEX "users_registration_key_id_key" ON "users"("registration_key_id");
CREATE INDEX "users_role_idx" ON "users"("role");
CREATE INDEX "users_status_idx" ON "users"("status");
CREATE INDEX "users_last_seen_at_idx" ON "users"("last_seen_at");
CREATE INDEX "users_last_online_at_idx" ON "users"("last_online_at");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "friendships_user_low_id_status_idx" ON "friendships"("user_low_id", "status");

-- CreateIndex
CREATE INDEX "friendships_user_high_id_status_idx" ON "friendships"("user_high_id", "status");

-- CreateIndex
CREATE INDEX "friendships_requester_id_status_idx" ON "friendships"("requester_id", "status");

-- CreateIndex
CREATE INDEX "friendships_status_requested_at_idx" ON "friendships"("status", "requested_at");

-- CreateIndex
CREATE UNIQUE INDEX "friendships_user_low_id_user_high_id_key" ON "friendships"("user_low_id", "user_high_id");

-- CreateIndex
CREATE INDEX "user_blocks_blocked_id_idx" ON "user_blocks"("blocked_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_blocks_blocker_id_blocked_id_key" ON "user_blocks"("blocker_id", "blocked_id");

-- CreateIndex
CREATE INDEX "user_reports_status_created_at_idx" ON "user_reports"("status", "created_at");

-- CreateIndex
CREATE INDEX "user_reports_reported_id_created_at_idx" ON "user_reports"("reported_id", "created_at");

-- CreateIndex
CREATE INDEX "user_reports_reporter_id_created_at_idx" ON "user_reports"("reporter_id", "created_at");

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_idx" ON "notifications"("user_id", "read_at");

-- CreateIndex
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "notifications_read_at_created_at_idx" ON "notifications"("read_at", "created_at");

-- CreateIndex
CREATE INDEX "rate_limit_buckets_expires_at_idx" ON "rate_limit_buckets"("expires_at");

-- CreateIndex
CREATE INDEX "leaderboard_scores_game_id_metric_period_key_value_idx" ON "leaderboard_scores"("game_id", "metric", "period_key", "value");

-- CreateIndex
CREATE INDEX "leaderboard_scores_flagged_updated_at_idx" ON "leaderboard_scores"("flagged", "updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "leaderboard_scores_user_id_game_id_metric_period_key_key" ON "leaderboard_scores"("user_id", "game_id", "metric", "period_key");

-- CreateIndex
CREATE UNIQUE INDEX "duel_invites_match_id_key" ON "duel_invites"("match_id");

-- CreateIndex
CREATE INDEX "duel_invites_to_user_id_status_idx" ON "duel_invites"("to_user_id", "status");

-- CreateIndex
CREATE INDEX "duel_invites_from_user_id_status_idx" ON "duel_invites"("from_user_id", "status");

-- CreateIndex
CREATE INDEX "duel_invites_from_user_id_created_at_idx" ON "duel_invites"("from_user_id", "created_at");

-- CreateIndex
CREATE INDEX "matches_status_created_at_idx" ON "matches"("status", "created_at");

-- CreateIndex
CREATE INDEX "matches_game_id_created_at_idx" ON "matches"("game_id", "created_at");

-- CreateIndex
CREATE INDEX "match_players_user_id_created_at_idx" ON "match_players"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "match_players_match_id_user_id_key" ON "match_players"("match_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "match_players_match_id_role_key" ON "match_players"("match_id", "role");

-- CreateIndex
CREATE INDEX "server_request_nonces_created_at_idx" ON "server_request_nonces"("created_at");
