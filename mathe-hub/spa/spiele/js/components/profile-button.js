import { createNode } from "../core/dom.js";
import { navigateTo } from "../core/router.js";
import { createAvatarImage, createFramedAvatar, findCosmetic } from "../core/cosmetics.js";
import { createTitleText } from "./title-text.js";
import { PROFILE_ROUTE } from "../config/routes.js";

const profileButton = document.getElementById("profile-button");

profileButton.addEventListener("click", () => navigateTo(PROFILE_ROUTE.id));

export function renderProfileButton(player) {
  const text = createNode("div", "profile-text");
  text.append(createNode("span", "profile-name", player.name));
  const title = findCosmetic("title", player.equipped.title);
  if (title) text.append(createTitleText(title, "profile-title"));
  const avatar = createNode("div", "profile-avatar");
  const avatarItem = findCosmetic("avatar", player.equipped.avatar);
  const frameItem = findCosmetic("frame", player.equipped.frame);
  if (frameItem) {
    avatar.classList.add("has-cosmetic-frame");
    avatar.append(createFramedAvatar(avatarItem, frameItem));
  } else {
    const avatarImage = createAvatarImage(avatarItem);
    if (avatarImage) avatar.append(avatarImage);
  }
  profileButton.replaceChildren(
    avatar,
    text,
    createNode("span", "profile-level", `Lv ${player.level}`),
  );
}