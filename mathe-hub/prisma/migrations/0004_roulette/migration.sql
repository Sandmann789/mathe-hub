-- Europäische Roulette: Economy-Quelle, Audit-Aktion, Runden- und Spielerzustand-Tabellen.
-- Rein additiv – keine Datenlöschung.

ALTER TYPE "EconomySource" ADD VALUE 'roulette';
ALTER TYPE "AuditAction" ADD VALUE 'roulette_round_settled';

CREATE TABLE "roulette_rounds" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "bets_json" TEXT NOT NULL,
    "result" INTEGER NOT NULL,
    "total_stake" INTEGER NOT NULL,
    "total_payout" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roulette_rounds_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "roulette_rounds_idempotency_key_key" ON "roulette_rounds"("idempotency_key");
CREATE INDEX "roulette_rounds_user_id_created_at_idx" ON "roulette_rounds"("user_id", "created_at");

ALTER TABLE "roulette_rounds"
  ADD CONSTRAINT "roulette_rounds_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "roulette_player_states" (
    "user_id" TEXT NOT NULL,
    "locked_until" TIMESTAMP(3),
    "last_round_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "roulette_player_states_pkey" PRIMARY KEY ("user_id")
);

ALTER TABLE "roulette_player_states"
  ADD CONSTRAINT "roulette_player_states_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
