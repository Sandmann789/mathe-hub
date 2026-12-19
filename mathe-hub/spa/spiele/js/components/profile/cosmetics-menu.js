import { createNode } from "../../core/dom.js";
import { createTabs } from "../tabs.js";
import { openModal } from "../modal.js";
import { createTitleText } from "../title-text.js";
import { createAvatarImage, createFramedAvatar, findCosmetic } from "../../core/cosmetics.js";
import { COSMETIC_CATEGORIES, COSMETICS } from "../../config/cosmetics.js";
import { getPlayer, equipCosmetic } from "../../state/player-store.js";

export function openCosmeticsMenu({ onChange }) {
  let activeCategoryId = COSMETIC_CATEGORIES[0].id;
  let infoText = "";
  const content = createNode("div", "cosmetics-menu");

  function createPreview(categoryId, item) {
    if (categoryId === "title") return createTitleText(item, "cosmetic-title");
    if (categoryId === "avatar") {
      const preview = createNode("div", "cosmetic-avatar-preview");
      const image = createAvatarImage(item);
      if (image) preview.append(image);
      return preview;
    }
    if (categoryId === "frame") {
      const player = getPlayer();
      return createFramedAvatar(
        findCosmetic("avatar", player.equipped.avatar),
        item,
        "cosmetic-frame-preview",
      );
    }
    const image = createNode("img", "cosmetic-image");
    image.src = item.image;
    image.alt = item.name;
    return image;
  }

  function switchCategory(categoryId) {
    activeCategoryId = categoryId;
    infoText = "";
    render();
  }

  function selectItem(categoryId, item, isOwned) {
    if (isOwned) {
      equipCosmetic(categoryId, item.id);
      infoText = "";
      onChange();
    } else {
      infoText = `${item.name}: ${item.howToGet}`;
    }
    render();
  }

  function render() {
    const category = COSMETIC_CATEGORIES.find((entry) => entry.id === activeCategoryId);
    const player = getPlayer();
    const items = COSMETICS[category.id];
    const body = createNode("div", "cosmetics-body");
    if (items.length === 0) {
      body.append(createNode("div", "cosmetics-empty", category.emptyText));
    } else {
      const grid = createNode("div", "cosmetics-grid");
      for (const item of items) {
        const isOwned = player.owned[category.id].includes(item.id);
        const tile = createNode("button", "cosmetic-tile layered layered-button");
        tile.type = "button";
        tile.classList.toggle("is-locked", !isOwned);
        tile.classList.toggle(`lock-${category.lockedStyle}`, !isOwned);
        tile.classList.toggle("is-equipped", player.equipped[category.id] === item.id);
        tile.append(createPreview(category.id, item));
        if (category.id !== "title") tile.append(createNode("span", "cosmetic-name", item.name));
        if (!isOwned) tile.append(createNode("span", "cosmetic-lock-label", "Gesperrt"));
        tile.addEventListener("click", () => selectItem(category.id, item, isOwned));
        grid.append(tile);
      }
      body.append(grid);
    }
    const parts = [createTabs(COSMETIC_CATEGORIES, category.id, switchCategory), body];
    if (infoText) parts.push(createNode("div", "cosmetics-info", infoText));
    content.replaceChildren(...parts);
  }

  render();
  openModal({ title: "Anpassen", content });
}