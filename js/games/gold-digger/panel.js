import { createNode } from "../../core/dom.js";
import { PANEL_TABS } from "./config.js";

export function createSidePanel() {
  const node = createNode("aside", "gd-card gd-panel");
  const tabBar = createNode("div", "gd-tabs");
  const content = createNode("div", "gd-panel-content");
  const buttons = new Map();
  const bodies = new Map();

  function select(id) {
    for (const tab of PANEL_TABS) {
      buttons.get(tab.id).classList.toggle("is-active", tab.id === id);
      bodies.get(tab.id).hidden = tab.id !== id;
    }
  }

  for (const tab of PANEL_TABS) {
    const button = createNode("button", "gd-btn gd-tab text-outline", tab.label);
    button.type = "button";
    button.addEventListener("click", () => select(tab.id));
    const body = createNode("div", "gd-panel-body");
    body.hidden = true;
    buttons.set(tab.id, button);
    bodies.set(tab.id, body);
    tabBar.append(button);
    content.append(body);
  }

  node.append(tabBar, content);
  select(PANEL_TABS[0].id);
  return { node, getBody: (id) => bodies.get(id) };
}