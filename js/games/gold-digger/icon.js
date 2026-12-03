import { createNode } from "../../core/dom.js";
import { ICONS } from "./config.js";

export function createIcon(name, className) {
  const image = createNode("img", className);
  image.alt = "";
  image.draggable = false;
  image.addEventListener("error", () => {
    image.hidden = true;
  });
  image.src = ICONS[name];
  return image;
}