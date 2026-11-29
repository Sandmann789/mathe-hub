import { createNode } from "../core/dom.js";
import { navigateTo } from "../core/router.js";
import { findCosmetic } from "../core/cosmetics.js";
import { createTitleText } from "./title-text.js";
import { PROFILE_ROUTE } from "../config/routes.js";

const profileButton = document.getElementById("profile-button");

profileButton.addEventListener("click", () => navigateTo(PROFILE_ROUTE.id));

export function renderProfileButton(player) {
  const text = createNode("div", "profile-text");
  text.append(createNode("span", "profile-name", player.name));
  const title = findCosmetic("title", player.equipped.title);
  if (title) text.append(createTitleText(title, "profile-title"));
  profileButton.replaceChildren(
    createNode("div", "profile-avatar"),
    text,
    createNode("span", "profile-level", `Lv ${player.level}`),
  );
}