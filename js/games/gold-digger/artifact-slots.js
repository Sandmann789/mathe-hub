import { createNode } from "../../core/dom.js";
import { ARTIFACT_BY_ID, RARITY_BY_ID, iconPath } from "./config.js";
import { createIconFromPath } from "./icon.js";
import { gameState, getArtifactSlots, unequipArtifact } from "./state.js";

export function createArtifactSlots(onChange) {
  const strip = createNode("div", "gd-slot-strip");
  const floatRow = createNode("div", "gd-float-row");
  let signature = "";

  function refresh() {
    const equipped = gameState.equippedArtifacts;
    const slots = getArtifactSlots();
    const key = `${slots}:${equipped.join(",")}`;
    if (key === signature) return;
    signature = key;
    strip.replaceChildren();
    floatRow.replaceChildren();
    for (let index = 0; index < slots; index += 1) {
      const id = equipped[index];
      const slot = createNode("button", "gd-slot");
      slot.type = "button";
      if (id) {
        const artifact = ARTIFACT_BY_ID.get(id);
        const color = RARITY_BY_ID.get(artifact.rarity).color;
        slot.classList.add("is-filled");
        slot.style.setProperty("--rarity", color);
        slot.append(
          createNode("div", "gd-slot-rays"),
          createIconFromPath(iconPath("artifacts", id), "gd-icon gd-slot-art"),
        );
        slot.addEventListener("click", () => {
          unequipArtifact(id);
          onChange();
        });
        const floater = createNode("div", "gd-float");
        floater.style.setProperty("--rarity", color);
        floater.style.setProperty("--delay", `${index * -0.7}s`);
        floater.append(
          createNode("div", "gd-float-rays"),
          createIconFromPath(iconPath("artifacts", id), "gd-icon gd-float-art"),
        );
        floatRow.append(floater);
      }
      strip.append(slot);
    }
  }

  refresh();
  return { strip, floatRow, refresh };
}