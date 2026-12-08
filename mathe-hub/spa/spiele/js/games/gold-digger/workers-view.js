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
} from "./state.js";

function formatDps(value) {
  return formatAmount(Math.round(value * 10) / 10);
}

export function createWorkersView(onBuy) {
  const currency = WORKER_SETTINGS.currency;
  const node = createNode("div", "gd-upgrades");
  const entries = WORKERS.map((worker) => {
    const parts = createShopRow({
      folder: "workers",
      id: worker.id,
      name: worker.name,
      currency,
      labelText: WORKER_SETTINGS.labelText,
      withNote: true,
    });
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
      const count = getWorkerCount(worker.id);
      const cost = getWorkerCurrentCost(worker);
      const next = getNextWorkerMilestone(count);
      entry.level.textContent = `${WORKER_SETTINGS.countLabel} ${formatAmount(count)}`;
      entry.effect.textContent = `${WORKER_SETTINGS.effectLabel}: ${formatDps(getWorkerOutput(worker))} → ${formatDps(getWorkerOutputAfterBuy(worker))}`;
      entry.note.textContent =
        next === null
          ? "Alle Boni erreicht"
          : `Nächster Bonus: ×${WORKER_SETTINGS.milestoneMultiplier} bei ${formatAmount(next)}`;
      entry.price.textContent = formatAmount(cost);
      entry.row.classList.toggle("is-ready", gameState[currency] >= cost);
    }
  }

  refresh();
  return { node, refresh };
}