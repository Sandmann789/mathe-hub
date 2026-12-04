import { createNode } from "../../core/dom.js";
import { formatAmount } from "../../core/format.js";
import { setBarFill } from "./bar.js";
import { UPGRADES, UPGRADE_FX } from "./config.js";
import { createIcon } from "./icon.js";
import { createParticleBurst } from "./particles.js";
import {
  buyUpgrade,
  gameState,
  getCurrentUpgradeCost,
  getStat,
  getUpgradeLevel,
  isUpgradeMaxed,
} from "./state.js";

const POP_FRAMES = [{ transform: "scale(1)" }, { transform: "scale(1.03)" }, { transform: "scale(1)" }];
const LEVEL_FRAMES = [{ transform: "scale(1)" }, { transform: "scale(1.5)" }, { transform: "scale(1)" }];
const SWEEP_FRAMES = [
  { opacity: 1, transform: "translateX(-120%)" },
  { opacity: 1, transform: "translateX(320%)" },
];
const LABEL_FRAMES = [
  { opacity: 1, transform: "translate(-50%, -50%) scale(0.7)" },
  { opacity: 1, transform: "translate(-50%, -80%) scale(1.1)", offset: 0.3 },
  { opacity: 0, transform: "translate(-50%, -220%) scale(1)" },
];
const DENIED_FRAMES = [
  { transform: "translateX(0)" },
  { transform: "translateX(-1.2cqmin)" },
  { transform: "translateX(1.2cqmin)" },
  { transform: "translateX(-0.6cqmin)" },
  { transform: "translateX(0)" },
];
const DENIED_COST_FRAMES = [{ backgroundColor: "rgb(201, 58, 44)" }, { backgroundColor: "rgba(20, 14, 10, 0.55)" }];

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
    const fill = createNode("div", "gd-bar-fill gd-upgrade-fill");
    fill.append(createNode("div", "gd-bar-stripes"), createNode("div", "gd-bar-shine"));
    const sweep = createNode("div", "gd-upgrade-sweep");
    const back = createNode("div", "gd-upgrade-back");
    back.append(fill, sweep);

    const name = createNode("span", "gd-upgrade-name text-outline", upgrade.name);
    const level = createNode("span", "gd-upgrade-level text-outline");
    const head = createNode("div", "gd-upgrade-head");
    head.append(name, level);
    const effect = createNode("span", "gd-upgrade-effect text-outline");
    const info = createNode("div", "gd-upgrade-info");
    info.append(head, effect);

    const price = createNode("span", "gd-upgrade-price text-outline");
    const priceBox = createNode("div", "gd-upgrade-cost");
    priceBox.append(createIcon(upgrade.currency, "gd-icon gd-upgrade-icon"), price);

    const burst = createParticleBurst(UPGRADE_FX.poolSize);
    const label = createNode("span", "gd-upgrade-label text-outline", UPGRADE_FX.labelText);

    const row = createNode("button", "gd-upgrade");
    row.type = "button";
    row.append(back, info, priceBox, burst.layer, label);

    const bar = { fill, trail: null, last: 0 };

    row.addEventListener("click", () => {
      if (isUpgradeMaxed(upgrade)) return;
      if (!buyUpgrade(upgrade.id)) {
        row.animate(DENIED_FRAMES, { duration: UPGRADE_FX.deniedDuration });
        priceBox.animate(DENIED_COST_FRAMES, { duration: UPGRADE_FX.deniedDuration });
        return;
      }
      row.animate(POP_FRAMES, { duration: 200 });
      sweep.animate(SWEEP_FRAMES, { duration: UPGRADE_FX.sweepDuration });
      level.animate(LEVEL_FRAMES, { duration: 300 });
      label.animate(LABEL_FRAMES, { duration: 800 });
      burst.spawn(UPGRADE_FX.particles, UPGRADE_FX.count, 88, 50, UPGRADE_FX.colors);
      onBuy();
    });

    node.append(row);
    return { upgrade, row, bar, level, effect, price };
  });

  function refresh() {
    for (const entry of entries) {
      const { upgrade } = entry;
      const current = getStat(upgrade.stat);
      const maxed = isUpgradeMaxed(upgrade);
      entry.level.textContent = `Lv ${getUpgradeLevel(upgrade.id)}`;
      entry.row.classList.toggle("is-max", maxed);
      if (maxed) {
        entry.effect.textContent = `${upgrade.label}: ${formatValue(current, upgrade.format)}`;
        entry.price.textContent = "MAX";
        entry.row.classList.remove("is-ready");
        setBarFill(entry.bar, 1);
        continue;
      }
      const cost = getCurrentUpgradeCost(upgrade);
      const owned = gameState[upgrade.currency];
      const next = formatValue(current + upgrade.perLevel, upgrade.format);
      entry.effect.textContent = `${upgrade.label}: ${formatValue(current, upgrade.format)} → ${next}`;
      entry.price.textContent = formatAmount(cost);
      entry.row.classList.toggle("is-ready", owned >= cost);
      setBarFill(entry.bar, owned / cost);
    }
  }

  refresh();
  return { node, refresh };
}