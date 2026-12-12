import { createNode } from "../../core/dom.js";
import { createAmountNode } from "./amount.js";
import { createStripeBack } from "./bar.js";
import { ICONS, LOCK_TEXT, UPGRADE_FX, iconPath } from "./config.js";
import { createIcon, createIconFromPath } from "./icon.js";
import { createParticleBurst } from "./particles.js";
import { toPixels } from "./scale.js";

const POP_FRAMES = [{ transform: "scale(1)" }, { transform: "scale(1.03)" }, { transform: "scale(1)" }];
const LEVEL_FRAMES = [{ transform: "scale(1)" }, { transform: "scale(1.5)" }, { transform: "scale(1)" }];
const SWEEP_FRAMES = [
  { opacity: 1, transform: "translateX(-120%)" },
  { opacity: 1, transform: "translateX(320%)" },
];
const GOLD_FRAMES = [{ opacity: 1 }, { opacity: 0 }];
const LABEL_FRAMES = [
  { opacity: 1, transform: "translate(-50%, -50%) scale(0.7)" },
  { opacity: 1, transform: "translate(-50%, -80%) scale(1.1)", offset: 0.3 },
  { opacity: 0, transform: "translate(-50%, -220%) scale(1)" },
];
const DENIED_COST_FRAMES = [{ backgroundColor: "rgb(201, 58, 44)" }, { backgroundColor: "rgba(58, 38, 24, 0.6)" }];

function createDeniedFrames() {
  const amount = toPixels(1.2);
  return [
    { transform: "translateX(0)" },
    { transform: `translateX(${-amount}px)` },
    { transform: `translateX(${amount}px)` },
    { transform: `translateX(${-amount / 2}px)` },
    { transform: "translateX(0)" },
  ];
}

export function createShopRow({ folder, id, name, currency, labelText, withNote = false }) {
  const gold = createNode("div", "gd-upgrade-gold");
  const sweep = createNode("div", "gd-upgrade-sweep");
  const back = createStripeBack("gd-upgrade-back");
  back.append(gold, sweep);

  const slot = createNode("span", "gd-upgrade-slot");
  slot.append(createIconFromPath(iconPath(folder, id), "gd-icon gd-upgrade-art"));

  const nameNode = createNode("span", "gd-upgrade-name text-outline", name);
  const level = createNode("span", "gd-upgrade-level text-outline");
  const head = createNode("div", "gd-upgrade-head");
  head.append(nameNode, level);
  const effect = createNode("span", "gd-upgrade-effect text-outline");
  const info = createNode("div", "gd-upgrade-info");
  info.append(head, effect);
  let note = null;
  if (withNote) {
    note = createNode("span", "gd-upgrade-note text-outline");
    info.append(note);
  }

  const price = createNode("span", "gd-upgrade-price text-outline");
  const priceBox = createNode("div", "gd-upgrade-cost");
  priceBox.append(createIcon(currency, "gd-icon gd-upgrade-icon"), price);

  const lockLabel = createNode("span", "gd-upgrade-lock-label text-outline");
  const lockColumn = createNode("div", "gd-upgrade-lock-column");
  const lockText = createNode("span", "gd-upgrade-lock-text text-outline", LOCK_TEXT);
  lockColumn.append(lockLabel, lockText);
  const lockBox = createNode("div", "gd-upgrade-lockbox");
  lockBox.append(createIconFromPath(ICONS.lock, "gd-icon gd-upgrade-lock"), lockColumn);

  const burst = createParticleBurst(UPGRADE_FX.poolSize);
  const label = createNode("span", "gd-upgrade-label text-outline");

  const row = createNode("button", "gd-upgrade");
  row.type = "button";
  row.append(back, slot, info, priceBox, lockBox, burst.layer, label);

  function playDenied() {
    row.animate(createDeniedFrames(), { duration: UPGRADE_FX.deniedDuration });
    priceBox.animate(DENIED_COST_FRAMES, { duration: UPGRADE_FX.deniedDuration });
  }

  function playBought(cost) {
    label.replaceChildren(
      createNode("span", "gd-upgrade-label-title", labelText),
      createAmountNode(currency, cost, { sign: "−" }),
    );
    row.animate(POP_FRAMES, { duration: 200 });
    gold.animate(GOLD_FRAMES, { duration: UPGRADE_FX.goldDuration, easing: "ease-out" });
    sweep.animate(SWEEP_FRAMES, { duration: UPGRADE_FX.sweepDuration });
    level.animate(LEVEL_FRAMES, { duration: 300 });
    label.animate(LABEL_FRAMES, { duration: 800 });
    burst.spawn(UPGRADE_FX.particles, UPGRADE_FX.count, 88, 50, UPGRADE_FX.colors);
  }

  return { row, name: nameNode, level, effect, note, price, lockLabel, lockText, playBought, playDenied };
}