import { createNode } from "../../core/dom.js";
import { createTabs } from "../tabs.js";
import { createProfileCard } from "./profile-card.js";
import { createStatsPanel } from "./stats-panel.js";
import { createAchievementsPanel } from "./achievements-panel.js";
import { openCosmeticsMenu } from "./cosmetics-menu.js";

const TABS = [
  { id: "stats", label: "Stats", createPanel: createStatsPanel },
  { id: "achievements", label: "Erfolge", createPanel: createAchievementsPanel },
];

export function createProfileView(getProfile, { isOwn }) {
  const view = createNode("section", "profile-view");
  const cardHost = createNode("div", "profile-card-host");
  const main = createNode("div", "profile-main");
  const content = createNode("div", "profile-content");

  function renderCard() {
    cardHost.replaceChildren(
      createProfileCard(getProfile(), {
        isOwn,
        onEditAvatar: () => openCosmeticsMenu({ onChange: renderCard }),
      }),
    );
  }

  function showTab(tabId) {
    const tab = TABS.find((entry) => entry.id === tabId);
    main.replaceChildren(createTabs(TABS, tab.id, showTab), content);
    content.replaceChildren(tab.createPanel(getProfile()));
    content.scrollTop = 0;
  }

  view.append(cardHost, main);
  renderCard();
  showTab(TABS[0].id);
  return view;
}