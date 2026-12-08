import { createNode } from "../core/dom.js";
import { getSprite } from "./sprite.js";

export function rainIcons({ layer, icon, count, duration, size }) {
  const source = getSprite(icon);
  for (let index = 0; index < count; index += 1) {
    const node = createNode("img", "rain-icon");
    node.src = source;
    node.alt = "";
    node.style.width = `${size * (0.7 + Math.random() * 0.8)}vmin`;
    node.style.left = `${Math.random() * 100}%`;
    const drift = (Math.random() - 0.5) * 20;
    const spin = (Math.random() < 0.5 ? -1 : 1) * (180 + Math.random() * 360);
    layer.append(node);
    node
      .animate(
        [
          { transform: "translate(0, -20vmin) rotate(0deg)" },
          { transform: `translate(${drift}vw, 125vh) rotate(${spin}deg)` },
        ],
        {
          duration: 1600 + Math.random() * 1400,
          delay: Math.random() * duration,
          easing: "cubic-bezier(0.3, 0, 0.8, 0.6)",
          fill: "backwards",
        },
      )
      .finished.then(() => node.remove())
      .catch(() => {});
  }
}