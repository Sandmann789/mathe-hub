import { createNode } from "../core/dom.js";
import { navigateTo } from "../core/router.js";
import { NAV_ROUTES } from "../config/routes.js";

const navTabs = document.getElementById("nav-tabs");

export function renderNavTabs(activeRouteId) {
  navTabs.replaceChildren();
  for (const route of NAV_ROUTES) {
    const tab = createNode("button", "nav-tab", route.label);
    tab.type = "button";
    tab.classList.toggle("layered", route.id === activeRouteId);
    tab.addEventListener("click", () => navigateTo(route.id));
    navTabs.append(tab);
  }
}
