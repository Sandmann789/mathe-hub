-- Plinko: Economy-Quelle, Audit-Aktion, Einsatz-Tickets.
-- Rein additiv – keine Datenlöschung.

ALTER TYPE "EconomySource" ADD VALUE 'plinko';
ALTER TYPE "AuditAction" ADD VALUE 'plinko_wager_settled';

CREATE TABLE "plinko_wagers" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "stake" INTEGER NOT NULL,
    "risk" TEXT NOT NULL,
    "rows" INTEGER NOT NULL,
    "path_json" TEXT NOT NULL,
    "bucket" INTEGER NOT NULL,
    "multiplier_hundredths" INTEGER NOT NULL,
    "owed" INTEGER NOT NULL,
    "settled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plinko_wagers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "plinko_wagers_idempotency_key_key" ON "plinko_wagers"("idempotency_key");
CREATE INDEX "plinko_wagers_user_id_settled_at_idx" ON "plinko_wagers"("user_id", "settled_at");
CREATE INDEX "plinko_wagers_user_id_created_at_idx" ON "plinko_wagers"("user_id", "created_at");

ALTER TABLE "plinko_wagers"
  ADD CONSTRAINT "plinko_wagers_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "plinko_wagers" ADD CONSTRAINT "plinko_wagers_stake_positive" CHECK ("stake" > 0);
ALTER TABLE "plinko_wagers" ADD CONSTRAINT "plinko_wagers_owed_non_negative" CHECK ("owed" >= 0);
ALTER TABLE "plinko_wagers" ADD CONSTRAINT "plinko_wagers_rows_range" CHECK ("rows" >= 8 AND "rows" <= 16);
ALTER TABLE "plinko_wagers" ADD CONSTRAINT "plinko_wagers_bucket_range" CHECK ("bucket" >= 0 AND "bucket" <= "rows");
