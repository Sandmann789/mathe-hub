import { createNode } from "../../core/dom.js";
import { formatAmount } from "../../core/format.js";
import { UPGRADES } from "./config.js";
import { createIcon } from "./icon.js";
import {
  buyUpgrade,
  gameState,
  getCurrentUpgradeCost,
  getStat,
  getUpgradeLevel,
  isUpgradeMaxed,
} from "./state.js";

function formatValue(value, format) {
  if (format === "percent") return `${Math.round(value * 100)} %`;
  if (format === "seconds") return `${Math.round(value)} s`;
  return formatAmount(value);
}

export function createUpgradesView(tabId, onBuy) {
  const upgrades = UPGRADES.filter((upgrade) => upgrade.tab === tabId);
  if (upgrades.length === 0) return null;

  const node = createNode("div", "gd-upgrades");
  const entries = upgrades.map((upgrade) => {
    const name = createNode("span", "gd-upgrade-name text-outline", upgrade.name);
    const level = createNode("span", "gd-upgrade-level text-outline");
    const head = createNode("div", "gd-upgrade-head");
    head.append(name, level);
    const effect = createNode("span", "gd-upgrade-effect");
    const info = createNode("div", "gd-upgrade-info");
    info.append(head, effect);

    const button = createNode("button", "gd-btn gd-buy");
    button.type = "button";
    const price = createNode("span", "gd-buy-price text-outline");
    button.append(createIcon(upgrade.currency, "gd-icon gd-buy-icon"), price);
    button.addEventListener("click", () => {
      if (buyUpgrade(upgrade.id)) onBuy();
    });

    const card = createNode("div", "gd-upgrade");
    card.append(info, button);
    node.append(card);
    return { upgrade, level, effect, price, button };
  });

  function refresh() {
    for (const entry of entries) {
      const { upgrade } = entry;
      const current = getStat(upgrade.stat);
      entry.level.textContent = `Lv ${getUpgradeLevel(upgrade.id)}`;
      if (isUpgradeMaxed(upgrade)) {
        entry.effect.textContent = `${upgrade.label}: ${formatValue(current, upgrade.format)}`;
        entry.price.textContent = "MAX";
        entry.button.disabled = true;
        continue;
      }
      const next = formatValue(current + upgrade.perLevel, upgrade.format);
      const cost = getCurrentUpgradeCost(upgrade);
      entry.effect.textContent = `${upgrade.label}: ${formatValue(current, upgrade.format)} → ${next}`;
      entry.price.textContent = formatAmount(cost);
      entry.button.disabled = gameState[upgrade.currency] < cost;
    }
  }

  refresh();
  return { node, refresh };
}