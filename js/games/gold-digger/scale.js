import { DESIGN } from "./config.js";

let unitPixels = 5;

export function observeScale(stage) {
  const observer = new ResizeObserver(() => {
    if (!stage.isConnected) {
      observer.disconnect();
      return;
    }
    unitPixels = stage.clientWidth / DESIGN.width;
  });
  observer.observe(stage);
}

export function toPixels(units) {
  return units * unitPixels;
}