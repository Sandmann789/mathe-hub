import { createNode } from "../core/dom.js";

export function createTabs(tabs, activeId, onSelect) {
  const bar = createNode("div", "sub-tabs");
  for (const tab of tabs) {
    const button = createNode("button", "sub-tab", tab.label);
    button.type = "button";
    button.classList.toggle("layered", tab.id === activeId);
    button.addEventListener("click", () => onSelect(tab.id));
    bar.append(button);
  }
  return bar;
}