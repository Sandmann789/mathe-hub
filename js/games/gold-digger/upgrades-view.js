import { createNode } from "../../core/dom.js";
import { formatAmount } from "../../core/format.js";
import { formatBonus } from "./bonus-text.js";
import { LOCK_TEXT, UPGRADES, UPGRADE_FX, UPGRADE_ROWS } from "./config.js";
import { createShopRow } from "./shop-row.js";
import {
  buyUpgrade,
  gameState,
  getCurrentUpgradeCost,
  getUpgradeLevel,
  isUpgradeLocked,
  isUpgradeMaxed,
} from "./state.js";

function getLockText(upgrade) {
  if (upgrade.minDepth !== undefined && upgrade.lock === undefined) return `Ab Tiefe ${upgrade.minDepth} m`;
  return LOCK_TEXT;
}

export function createUpgradesView(tabId, onBuy) {
  const upgrades = UPGRADES.filter((upgrade) => upgrade.tab === tabId);
  if (upgrades.length === 0) return null;

  const node = createNode("div", "gd-upgrades");
  const entries = upgrades.map((upgrade) => {
    const parts = createShopRow({
      folder: "upgrades",
      id: upgrade.id,
      name: UPGRADE_ROWS.showName ? upgrade.name : "",
      currency: upgrade.currency,
      labelText: UPGRADE_FX.labelText,
    });
    parts.lockLabel.textContent = upgrade.label;
    parts.lockText.textContent = getLockText(upgrade);
    parts.effect.hidden = !UPGRADE_ROWS.showName;
    parts.row.addEventListener("click", () => {
      if (isUpgradeLocked(upgrade)) {
        parts.playDenied();
        return;
      }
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
      const locked = isUpgradeLocked(upgrade);
      const level = getUpgradeLevel(upgrade.id);
      const maxed = isUpgradeMaxed(upgrade);
      const total = formatBonus(upgrade.format, upgrade.perLevel * level);
      const next = maxed ? "" : ` (${formatBonus(upgrade.format, upgrade.perLevel)})`;
      const text = `${total} ${upgrade.label}${next}`;
      if (UPGRADE_ROWS.showName) entry.effect.textContent = text;
      else entry.name.textContent = text;
      entry.level.textContent = `Stufe ${level}`;
      entry.row.classList.toggle("is-locked", locked);
      entry.row.classList.toggle("is-max", maxed && !locked);
      if (maxed) {
        entry.price.textContent = "MAX";
        entry.row.classList.remove("is-ready");
        continue;
      }
      const cost = getCurrentUpgradeCost(upgrade);
      entry.price.textContent = formatAmount(cost);
      entry.row.classList.toggle("is-ready", !locked && gameState[upgrade.currency] >= cost);
    }
  }

  refresh();
  return { node, refresh };
}