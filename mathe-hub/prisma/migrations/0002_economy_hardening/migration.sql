-- Economy-Härtung: Quelle "shop", Nicht-Negativ-Checks für Wallet und Inventar.
-- Keine Datenlöschung; bestehende Zeilen bleiben erhalten.

ALTER TYPE "EconomySource" ADD VALUE 'shop';

ALTER TABLE "wallets" ADD CONSTRAINT "wallets_coins_non_negative" CHECK ("coins" >= 0);
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_gems_non_negative" CHECK ("gems" >= 0);
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_amount_non_negative" CHECK ("menge" >= 0);
