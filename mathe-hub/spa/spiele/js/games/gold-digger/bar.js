import { createNode } from "../../core/dom.js";
import { BAR_TRAIL } from "./config.js";

function clipFor(fraction, vertical) {
  const hidden = ((1 - fraction) * 100).toFixed(2);
  return vertical ? `inset(0 0 ${hidden}% 0)` : `inset(0 ${hidden}% 0 0)`;
}

export function createStripeBack(className = "") {
  const back = createNode("div", `gd-btn-back ${className}`.trim());
  back.append(createNode("div", "gd-bar-stripes"), createNode("div", "gd-bar-shine"));
  return back;
}

export function createBar(className, withTrail = false) {
  const node = createNode("div", `gd-bar ${className}`);
  const trail = withTrail ? createNode("div", "gd-bar-trail") : null;
  const fill = createNode("div", "gd-bar-fill");
  fill.append(createNode("div", "gd-bar-stripes"), createNode("div", "gd-bar-shine"));
  const text = createNode("span", "gd-bar-text text-outline");
  if (trail) node.append(trail);
  node.append(fill, text);
  return { node, fill, trail, text, last: 1 };
}

export function setBarFill(bar, fraction, vertical = false) {
  const clamped = Math.min(1, Math.max(0, fraction));
  const clip = clipFor(clamped, vertical);
  bar.fill.style.clipPath = clip;
  if (bar.trail) {
    for (const animation of bar.trail.getAnimations()) animation.cancel();
    bar.trail.style.clipPath = clip;
    if (clamped < bar.last) {
      const start = Math.min(bar.last, clamped + BAR_TRAIL.max);
      bar.trail.animate([{ clipPath: clipFor(start, vertical) }, { clipPath: clip }], {
        duration: BAR_TRAIL.duration,
        delay: BAR_TRAIL.delay,
        easing: "ease-out",
        fill: "backwards",
      });
    }
  }
  bar.last = clamped;
}