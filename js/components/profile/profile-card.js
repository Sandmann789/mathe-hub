import { createNode } from "../../core/dom.js";
import { createProgressBar } from "../progress-bar.js";

export function createProfileCard(profile) {
  const card = createNode("aside", "profile-card layered");
  const frame = createNode("div", "profile-card-avatar-frame");
  frame.append(createNode("div", "profile-card-avatar"));
  card.append(
    frame,
    createNode("h1", "profile-card-name", profile.name),
    createNode("div", "profile-card-title", profile.title),
    createNode("div", "profile-card-level", `Level ${profile.level}`),
    createProgressBar(profile.xp / profile.xpForNextLevel),
    createNode("div", "profile-card-xp-text", `${profile.xp} / ${profile.xpForNextLevel} XP`),
  );
  return card;
}