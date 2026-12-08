import { createNode } from "../../core/dom.js";
import { formatAmount } from "../../core/format.js";
import { UPGRADES, UPGRADE_FX } from "./config.js";
import { createShopRow } from "./shop-row.js";
import {
  buyUpgrade,
  gameState,
  getCurrentUpgradeCost,
  getStat,
  getStatAfterBuy,
  getUpgradeLevel,
  isUpgradeMaxed,
} from "./state.js";

function round(value, digits) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function formatValue(value, format) {
  if (format === "percent") return `${formatAmount(round(value * 100, 1))} %`;
  if (format === "multiplier") return `×${formatAmount(round(value, 2))}`;
  if (format === "seconds") return `${formatAmount(Math.round(value))} s`;
  return formatAmount(round(value, 2));
}

export function createUpgradesView(tabId, onBuy) {
  const upgrades = UPGRADES.filter((upgrade) => upgrade.tab === tabId);
  if (upgrades.length === 0) return null;

  const node = createNode("div", "gd-upgrades");
  const entries = upgrades.map((upgrade) => {
    const parts = createShopRow({
      folder: "upgrades",
      id: upgrade.id,
      name: upgrade.name,
      currency: upgrade.currency,
      labelText: UPGRADE_FX.labelText,
    });
    parts.row.addEventListener("click", () => {
      if (isUpgradeMaxed(upgrade)) return;
      const cost = getCurrentUpgradeCost(upgrade);
      if (!buyUpgrade(upgrade.id)) {
        parts.playDenied();
        return;
      }
      parts.playBought(cost);
      onBuy();
    });
    node.append(parts.row);
    return { upgrade, ...parts };
  });

  function refresh() {
    for (const entry of entries) {
      const { upgrade } = entry;
      const current = getStat(upgrade.stat);
      const maxed = isUpgradeMaxed(upgrade);
      entry.level.textContent = `Stufe ${getUpgradeLevel(upgrade.id)}`;
      entry.row.classList.toggle("is-max", maxed);
      if (maxed) {
        entry.effect.textContent = `${upgrade.label}: ${formatValue(current, upgrade.format)}`;
        entry.price.textContent = "MAX";
        entry.row.classList.remove("is-ready");
        continue;
      }
      const cost = getCurrentUpgradeCost(upgrade);
      const next = formatValue(getStatAfterBuy(upgrade), upgrade.format);
      entry.effect.textContent = `${upgrade.label}: ${formatValue(current, upgrade.format)} → ${next}`;
      entry.price.textContent = formatAmount(cost);
      entry.row.classList.toggle("is-ready", gameState[upgrade.currency] >= cost);
    }
  }

  refresh();
  return { node, refresh };
}