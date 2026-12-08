import { createNode } from "../../core/dom.js";
import { ICONS } from "./config.js";

export function createIconFromPath(path, className) {
  const image = createNode("img", className);
  image.alt = "";
  image.draggable = false;
  image.addEventListener("error", () => {
    image.hidden = true;
  });
  image.src = path;
  return image;
}

export function createIcon(name, className) {
  return createIconFromPath(ICONS[name], className);
}