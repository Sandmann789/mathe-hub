import { createNode } from "../../core/dom.js";
import { createTabs } from "../tabs.js";
import { createProfileCard } from "./profile-card.js";
import { createStatsPanel } from "./stats-panel.js";
import { createAchievementsPanel } from "./achievements-panel.js";

const TABS = [
  { id: "stats", label: "Stats", createPanel: createStatsPanel },
  { id: "achievements", label: "Erfolge", createPanel: createAchievementsPanel },
];

export function createProfileView(profile) {
  const view = createNode("section", "profile-view");
  const main = createNode("div", "profile-main");
  const content = createNode("div", "profile-content");

  function showTab(tabId) {
    const tab = TABS.find((entry) => entry.id === tabId);
    main.replaceChildren(createTabs(TABS, tab.id, showTab), content);
    content.replaceChildren(tab.createPanel(profile));
    content.scrollTop = 0;
  }

  view.append(createProfileCard(profile), main);
  showTab(TABS[0].id);
  return view;
}