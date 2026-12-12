import { createNode } from "../../core/dom.js";
import { formatAmount } from "../../core/format.js";
import { WORKERS, WORKER_SETTINGS } from "./config.js";
import { getNextWorkerMilestone } from "./logic.js";
import { createShopRow } from "./shop-row.js";
import {
  buyWorker,
  gameState,
  getWorkerCount,
  getWorkerCurrentCost,
  getWorkerOutput,
  getWorkerOutputAfterBuy,
  revealWorker,
} from "./state.js";

const ART_VARIABLES = { size: "--art-size", x: "--art-x", y: "--art-y" };

function formatDps(value) {
  return formatAmount(Math.round(value * 10) / 10);
}

export function createWorkersView(onBuy) {
  const currency = WORKER_SETTINGS.currency;
  const node = createNode("div", "gd-upgrades gd-workers");
  const entries = WORKERS.map((worker) => {
    const parts = createShopRow({
      folder: "workers",
      id: worker.id,
      name: worker.name,
      currency,
      labelText: WORKER_SETTINGS.labelText,
      withNote: true,
    });
    for (const [key, variable] of Object.entries(ART_VARIABLES)) {
      if (worker.art?.[key] !== undefined) {
        parts.row.style.setProperty(variable, `calc(var(--u) * ${worker.art[key]})`);
      }
    }
    parts.row.addEventListener("click", () => {
      const cost = getWorkerCurrentCost(worker);
      if (!buyWorker(worker.id)) {
        parts.playDenied();
        return;
      }
      parts.playBought(cost);
      onBuy();
    });
    node.append(parts.row);
    return { worker, ...parts };
  });

  function refresh() {
    for (const entry of entries) {
      const { worker } = entry;
      const stage = revealWorker(worker);
      const hidden = stage === "hidden";
      const cost = getWorkerCurrentCost(worker);
      entry.row.classList.toggle("is-mystery", hidden);
      entry.row.classList.toggle("is-seen", stage === "seen");
      entry.row.classList.toggle("is-ready", !hidden && gameState[currency] >= cost);
      entry.price.textContent = formatAmount(cost);
      const count = getWorkerCount(worker.id);
      entry.level.hidden = hidden || count === 0;
      entry.effect.hidden = hidden;
      entry.note.hidden = hidden;
      if (hidden) {
        entry.name.textContent = WORKER_SETTINGS.hiddenName;
        continue;
      }
      const current = getWorkerOutput(worker);
      const gain = getWorkerOutputAfterBuy(worker) - current;
      const next = getNextWorkerMilestone(count);
      entry.name.textContent = worker.name;
      entry.level.textContent = `×${formatAmount(count)}`;
      entry.effect.textContent = `${formatDps(current)} ${WORKER_SETTINGS.effectLabel} (+${formatDps(gain)})`;
      entry.note.textContent =
        next === null
          ? "Alle Boni erreicht"
          : `Bonus ×${WORKER_SETTINGS.milestoneMultiplier} bei ${formatAmount(next)}`;
    }
  }

  refresh();
  return { node, refresh };
}