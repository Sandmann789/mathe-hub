import { createNode } from "../core/dom.js";
import { navigateTo } from "../core/router.js";
import { PROFILE_ROUTE } from "../config/routes.js";

const profileButton = document.getElementById("profile-button");

profileButton.addEventListener("click", () => navigateTo(PROFILE_ROUTE.id));

export function renderProfileButton(player) {
  const text = createNode("div", "profile-text");
  text.append(
    createNode("span", "profile-name", player.name),
    createNode("span", "profile-title", player.title),
  );
  profileButton.replaceChildren(
    createNode("div", "profile-avatar"),
    text,
    createNode("span", "profile-level", `Lv ${player.level}`),
  );
}
