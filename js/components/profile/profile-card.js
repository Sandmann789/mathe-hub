import { createNode } from "../../core/dom.js";
import { createAvatarImage, createFramedAvatar, findCosmetic } from "../../core/cosmetics.js";
import { ICONS } from "../../config/icons.js";
import { createProgressBar } from "../progress-bar.js";
import { createTitleText } from "../title-text.js";

export function createProfileCard(profile, { isOwn, onEditAvatar }) {
  const card = createNode("aside", "profile-card layered");
  const frame = createNode(isOwn ? "button" : "div", "profile-card-avatar-frame");
  const avatarItem = findCosmetic("avatar", profile.equipped.avatar);
  const frameItem = findCosmetic("frame", profile.equipped.frame);
  if (frameItem) {
    frame.classList.add("has-cosmetic-frame");
    frame.append(createFramedAvatar(avatarItem, frameItem, "profile-card-framed-avatar"));
  } else {
    const avatar = createNode("div", "profile-card-avatar");
    const avatarImage = createAvatarImage(avatarItem);
    if (avatarImage) avatar.append(avatarImage);
    frame.append(avatar);
  }
  if (isOwn) {
    frame.type = "button";
    frame.setAttribute("aria-label", "Profil anpassen");
    const badge = createNode("span", "profile-card-edit-badge layered");
    const icon = createNode("img", "profile-card-edit-icon");
    icon.src = ICONS.edit;
    icon.alt = "";
    badge.append(icon);
    frame.append(badge);
    frame.addEventListener("click", onEditAvatar);
  }
  card.append(frame, createNode("h1", "profile-card-name", profile.name));
  const title = findCosmetic("title", profile.equipped.title);
  if (title) card.append(createTitleText(title, "profile-card-title"));
  card.append(
    createNode("div", "profile-card-level", `Level ${profile.level}`),
    createProgressBar(profile.xp / profile.xpForNextLevel),
    createNode("div", "profile-card-xp-text", `${profile.xp} / ${profile.xpForNextLevel} XP`),
  );
  return card;
}