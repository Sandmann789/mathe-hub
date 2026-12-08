-- Freunde-System, Benachrichtigungen, Meldungen, Bestenlisten und Multiplayer-Grundlage.
-- Rein additiv: neue Tabellen, neue Enum-Werte und neue users-Spalten mit Default.
-- Keine Datenloeschung, bestehende Zeilen bleiben unveraendert.

-- CreateEnum
CREATE TYPE "FriendshipStatus" AS ENUM ('pending', 'accepted', 'declined', 'withdrawn', 'expired', 'removed');

-- CreateEnum
CREATE TYPE "UserReportReason" AS ENUM ('spam', 'beleidigung', 'belaestigung', 'betrug', 'unangemessener_name', 'sonstiges');

-- CreateEnum
CREATE TYPE "UserReportStatus" AS ENUM ('offen', 'in_bearbeitung', 'erledigt');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('friend_request', 'friend_accepted', 'duel_invite');

-- CreateEnum
CREATE TYPE "DuelInviteStatus" AS ENUM ('pending', 'accepted', 'declined', 'withdrawn', 'expired');

-- CreateEnum
CREATE TYPE "MatchStatus" AS ENUM ('created', 'running', 'finished', 'aborted');

-- CreateEnum
CREATE TYPE "MatchOutcome" AS ENUM ('win', 'loss', 'draw', 'aborted', 'forfeit');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'friendship_removed_by_admin';
ALTER TYPE "AuditAction" ADD VALUE 'friend_request_deleted_by_admin';
ALTER TYPE "AuditAction" ADD VALUE 'user_report_created';
ALTER TYPE "AuditAction" ADD VALUE 'user_report_updated';
ALTER TYPE "AuditAction" ADD VALUE 'leaderboard_entry_removed';
ALTER TYPE "AuditAction" ADD VALUE 'leaderboard_reset';
ALTER TYPE "AuditAction" ADD VALUE 'leaderboard_visibility_changed';
ALTER TYPE "AuditAction" ADD VALUE 'multiplayer_setting_changed';
ALTER TYPE "AuditAction" ADD VALUE 'match_aborted';
ALTER TYPE "AuditAction" ADD VALUE 'match_settled';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "friend_hide_online" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "friend_search_visible" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "leaderboard_global_opt_in" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "leaderboard_hidden" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "profile_show_wallet" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "friendships" (
    "id" TEXT NOT NULL,
    "user_low_id" TEXT NOT NULL,
    "user_high_id" TEXT NOT NULL,
    "requester_id" TEXT NOT NULL,
    "status" "FriendshipStatus" NOT NULL,
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" TIMESTAMP(3),
    "accepted_at" TIMESTAMP(3),
    "cooldown_until" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "friendships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_blocks" (
    "id" TEXT NOT NULL,
    "blocker_id" TEXT NOT NULL,
    "blocked_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_blocks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_reports" (
    "id" TEXT NOT NULL,
    "reporter_id" TEXT,
    "reported_id" TEXT NOT NULL,
    "reason" "UserReportReason" NOT NULL,
    "message" TEXT NOT NULL,
    "status" "UserReportStatus" NOT NULL DEFAULT 'offen',
    "admin_note" TEXT,
    "resolved_by_id" TEXT,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "payload" TEXT NOT NULL,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate_limit_buckets" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "expires_at" BIGINT NOT NULL,

    CONSTRAINT "rate_limit_buckets_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "leaderboard_scores" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "game_id" TEXT NOT NULL,
    "metric" TEXT NOT NULL,
    "period_key" TEXT NOT NULL,
    "value" INTEGER NOT NULL DEFAULT 0,
    "last_delta" INTEGER NOT NULL DEFAULT 0,
    "flagged" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leaderboard_scores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app_settings" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updated_by_id" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "app_settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "duel_invites" (
    "id" TEXT NOT NULL,
    "from_user_id" TEXT NOT NULL,
    "to_user_id" TEXT NOT NULL,
    "game_id" TEXT NOT NULL,
    "status" "DuelInviteStatus" NOT NULL DEFAULT 'pending',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "responded_at" TIMESTAMP(3),
    "match_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "duel_invites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "matches" (
    "id" TEXT NOT NULL,
    "game_id" TEXT NOT NULL,
    "status" "MatchStatus" NOT NULL DEFAULT 'created',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at" TIMESTAMP(3),
    "ended_at" TIMESTAMP(3),
    "duration_ms" INTEGER,
    "settled_at" TIMESTAMP(3),
    "end_reason" TEXT,
    "flags" TEXT,

    CONSTRAINT "matches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "match_players" (
    "id" TEXT NOT NULL,
    "match_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "outcome" "MatchOutcome",
    "score" INTEGER,
    "reward_coins" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "match_players_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "server_request_nonces" (
    "nonce" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "server_request_nonces_pkey" PRIMARY KEY ("nonce")
);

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

-- AddForeignKey
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_user_low_id_fkey" FOREIGN KEY ("user_low_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_user_high_id_fkey" FOREIGN KEY ("user_high_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_blocker_id_fkey" FOREIGN KEY ("blocker_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_blocked_id_fkey" FOREIGN KEY ("blocked_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_reports" ADD CONSTRAINT "user_reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_reports" ADD CONSTRAINT "user_reports_reported_id_fkey" FOREIGN KEY ("reported_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_reports" ADD CONSTRAINT "user_reports_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leaderboard_scores" ADD CONSTRAINT "leaderboard_scores_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "duel_invites" ADD CONSTRAINT "duel_invites_from_user_id_fkey" FOREIGN KEY ("from_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "duel_invites" ADD CONSTRAINT "duel_invites_to_user_id_fkey" FOREIGN KEY ("to_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "duel_invites" ADD CONSTRAINT "duel_invites_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_players" ADD CONSTRAINT "match_players_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_players" ADD CONSTRAINT "match_players_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Sortiertes Paar erzwingen: jede Beziehung existiert genau einmal.
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_sorted_pair" CHECK ("user_low_id" < "user_high_id");
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_not_self" CHECK ("blocker_id" <> "blocked_id");
ALTER TABLE "leaderboard_scores" ADD CONSTRAINT "leaderboard_scores_value_non_negative" CHECK ("value" >= 0);
