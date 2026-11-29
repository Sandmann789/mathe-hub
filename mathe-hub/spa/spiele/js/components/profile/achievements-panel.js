import { createNode } from "../../core/dom.js";
import { formatAmount } from "../../core/format.js";
import { createProgressBar } from "../progress-bar.js";
import { ACHIEVEMENTS } from "../../config/achievements.js";

export function createAchievementsPanel(profile) {
  const list = createNode("div", "achievement-list");
  for (const achievement of ACHIEVEMENTS) {
    const progress = Math.min(profile.achievementProgress[achievement.id] ?? 0, achievement.goal);
    const isDone = progress >= achievement.goal;
    const row = createNode("div", "achievement-row layered");
    row.classList.toggle("is-done", isDone);
    const text = createNode("div", "achievement-text");
    text.append(
      createNode("div", "achievement-title", achievement.title),
      createNode("div", "achievement-description", achievement.description),
    );
    const label = isDone ? "Geschafft" : `${formatAmount(progress)} / ${formatAmount(achievement.goal)}`;
    const side = createNode("div", "achievement-side");
    side.append(
      createProgressBar(progress / achievement.goal),
      createNode("div", "achievement-progress-label", label),
    );
    row.append(text, side);
    list.append(row);
  }
  return list;
}