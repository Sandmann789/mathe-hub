import { createNode } from "../core/dom.js";
import { navigateTo } from "../core/router.js";
import { NAV_ROUTES } from "../config/routes.js";
import { getPlayer } from "../state/player-store.js";

const navTabs = document.getElementById("nav-tabs");
let friendsBadge = 0;
let lastActiveRouteId = "games";

export function setFriendsNavBadge(count) {
  friendsBadge = Math.max(0, Number(count) || 0);
  renderNavTabs(lastActiveRouteId);
}

export function renderNavTabs(activeRouteId) {
  lastActiveRouteId = activeRouteId;
  navTabs.replaceChildren();
  const casinoOn = getPlayer().features?.casino !== false;
  for (const route of NAV_ROUTES) {
    if (route.id === "casino" && !casinoOn) continue;
    const tab = createNode("button", "nav-tab");
    tab.type = "button";
    tab.append(document.createTextNode(route.label));
    if (route.id === "friends" && friendsBadge > 0) {
      tab.append(createNode("span", "nav-tab-badge", friendsBadge > 99 ? "99+" : String(friendsBadge)));
    }
    tab.classList.toggle("layered", route.id === activeRouteId);
    tab.addEventListener("click", () => navigateTo(route.id));
    navTabs.append(tab);
  }
}