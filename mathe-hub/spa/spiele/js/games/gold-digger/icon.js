import { createNode } from "../../core/dom.js";
import { ICONS } from "./config.js";

function placeholderDataUri(label, color = "#f0c070") {
  const text = encodeURIComponent(String(label || "?").slice(0, 2).toUpperCase());
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="${color}"/><text x="32" y="40" text-anchor="middle" font-size="22" font-weight="700" fill="#2a1a0a" font-family="system-ui,sans-serif">${text}</text></svg>`;
  return `data:image/svg+xml,${svg}`;
}

export function createIconFromPath(path, className, fallbackLabel = "?") {
  const image = createNode("img", className);
  image.alt = "";
  image.draggable = false;
  image.addEventListener("error", () => {
    if (image.dataset.fallback === "1") return;
    image.dataset.fallback = "1";
    image.src = placeholderDataUri(fallbackLabel);
  });
  image.src = path;
  return image;
}

export function createIcon(name, className) {
  const labels = { cash: "M", crystals: "K", stars: "S", boss: "B" };
  const path = name === "boss" ? ICONS.crystals : ICONS[name];
  return createIconFromPath(path, className, labels[name] || "?");
}
