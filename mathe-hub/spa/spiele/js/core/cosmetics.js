import { COSMETICS } from "../config/cosmetics.js";
import { createNode } from "./dom.js";

export function findCosmetic(category, id) {
  return COSMETICS[category].find((item) => item.id === id) ?? null;
}

export function applyAvatarFit(image, item) {
  const fit = item?.fit ?? {};
  image.style.setProperty("--avatar-scale", String(fit.scale ?? 1));
  image.style.setProperty("--avatar-x", `${fit.x ?? 0}%`);
  image.style.setProperty("--avatar-y", `${fit.y ?? 0}%`);
}

export function createAvatarImage(item, className = "avatar-image") {
  if (!item?.image) return null;
  const image = createNode("img", className);
  image.src = item.image;
  image.alt = "";
  image.draggable = false;
  applyAvatarFit(image, item);
  return image;
}

export function applyFrameFit(stack, item) {
  const fit = item?.fit ?? {};
  const left = (fit.left ?? 12) / 100;
  const top = (fit.top ?? 12) / 100;
  const right = (fit.right ?? 12) / 100;
  const bottom = (fit.bottom ?? 12) / 100;
  const holeW = Math.max(0.01, 1 - left - right);
  const holeH = Math.max(0.01, 1 - top - bottom);
  const hole = Math.min(holeW, holeH);
  const frameScale = 1 / hole;
  const holeCenterX = left + holeW / 2;
  const holeCenterY = top + holeH / 2;
  stack.style.setProperty("--frame-size", `${(frameScale * 100).toFixed(3)}%`);
  stack.style.setProperty("--frame-left", `${((0.5 - holeCenterX * frameScale) * 100).toFixed(3)}%`);
  stack.style.setProperty("--frame-top", `${((0.5 - holeCenterY * frameScale) * 100).toFixed(3)}%`);
}

export function createFramedAvatar(avatarItem, frameItem, className = "") {
  const stack = createNode("div", ["framed-avatar", className].filter(Boolean).join(" "));
  const picture = createNode("div", "framed-avatar-picture");
  const avatarImage = createAvatarImage(avatarItem);
  if (avatarImage) picture.append(avatarImage);
  stack.append(picture);
  if (frameItem?.image) {
    stack.classList.add("has-frame");
    applyFrameFit(stack, frameItem);
    const frame = createNode("img", "framed-avatar-frame");
    frame.src = frameItem.image;
    frame.alt = "";
    frame.draggable = false;
    stack.append(frame);
  }
  return stack;
}
