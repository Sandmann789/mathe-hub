import { createNode } from "../../core/dom.js";
import { formatAmount } from "../../core/format.js";
import { createStripeBack } from "./bar.js";
import { formatBonus } from "./bonus-text.js";
import { BUFFS, BUFF_DEPOSITS, iconPath } from "./config.js";
import { createIcon, createIconFromPath } from "./icon.js";
import { getBuffBonus } from "./logic.js";
import { toPixels } from "./scale.js";
import { depositBuff, getBuffDeposit, previewBuffDeposit } from "./state.js";

const POP_FRAMES = [{ transform: "scale(1)" }, { transform: "scale(1.03)" }, { transform: "scale(1)" }];
const GLOW_FRAMES = [{ opacity: 1 }, { opacity: 0 }];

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

function createDepositButton(fraction) {
  const node = createNode("button", "gd-buff-btn");
  node.type = "button";
  const label = createNode("span", "gd-buff-btn-label text-outline", `${Math.round(fraction * 100)} %`);
  const gain = createNode("span", "gd-buff-btn-gain text-outline");
  const cost = createNode("span", "gd-buff-btn-cost text-outline");
  const costRow = createNode("span", "gd-buff-btn-row");
  costRow.append(createIcon("crystals", "gd-icon gd-buff-btn-icon"), cost);
  node.append(label, gain, costRow);
  return { node, fraction, gain, cost };
}

export function createBuffsView(onChange) {
  const node = createNode("div", "gd-buffs");
  const entries = BUFFS.map((buff) => {
    const glow = createNode("div", "gd-buff-glow");
    const back = createStripeBack("gd-buff-back");
    back.append(glow);
    const slot = createNode("span", "gd-buff-slot");
    slot.append(createIconFromPath(iconPath("buffs", buff.id), "gd-icon gd-buff-art"));
    const name = createNode("span", "gd-buff-name text-outline", buff.name);
    const effect = createNode("span", "gd-buff-effect text-outline");
    const deposited = createNode("span", "gd-buff-deposited text-outline");
    const info = createNode("div", "gd-buff-info");
    info.append(name, effect, deposited);
    const top = createNode("div", "gd-buff-top");
    top.append(slot, info);
    const buttons = BUFF_DEPOSITS.map(createDepositButton);
    const actions = createNode("div", "gd-buff-actions");
    actions.append(...buttons.map((button) => button.node));
    const card = createNode("div", "gd-buff");
    card.append(back, top, actions);
    for (const button of buttons) {
      button.node.addEventListener("click", () => {
        if (!depositBuff(buff.id, button.fraction)) {
          card.animate(createDeniedFrames(), { duration: 260 });
          return;
        }
        card.animate(POP_FRAMES, { duration: 220 });
        glow.animate(GLOW_FRAMES, { duration: 700, easing: "ease-out" });
        onChange();
      });
    }
    node.append(card);
    return { buff, effect, deposited, buttons };
  });

  function refresh() {
    for (const entry of entries) {
      const { buff } = entry;
      const total = getBuffDeposit(buff.id);
      entry.effect.textContent = `${formatBonus("percent", getBuffBonus(buff, total))} ${buff.label}`;
      entry.deposited.textContent = `Eingezahlt: ${formatAmount(total)}`;
      for (const button of entry.buttons) {
        const preview = previewBuffDeposit(buff, button.fraction);
        const possible = preview.amount >= 1;
        button.node.disabled = !possible;
        button.gain.textContent = possible ? formatBonus("percent", preview.gain) : "—";
        button.cost.textContent = formatAmount(preview.amount);
      }
    }
  }

  refresh();
  return { node, refresh };
}