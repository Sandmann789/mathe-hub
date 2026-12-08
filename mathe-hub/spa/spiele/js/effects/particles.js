import { createNode } from "../core/dom.js";

let layer = null;

function getLayer() {
  if (!layer) {
    layer = createNode("div", "fx-layer");
    document.body.append(layer);
  }
  return layer;
}

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export function getVmin() {
  return Math.min(window.innerWidth, window.innerHeight) / 100;
}

export function getCenterPoint(element) {
  const rect = element.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

function pickBurstOffset(index, count, spread) {
  if (count === 1 || spread.max === 0) return { x: 0, y: 0 };
  const angle = (index / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
  const distance = (spread.min + Math.random() * (spread.max - spread.min)) * getVmin();
  return { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance };
}

async function runParticle({ origin, index, count, createParticle, getTarget, onArrive, settings }) {
  const node = createParticle();
  node.classList.add("fx-particle");
  node.style.left = `${origin.x}px`;
  node.style.top = `${origin.y}px`;
  getLayer().append(node);
  const burst = pickBurstOffset(index, count, settings.spread);
  const base = "translate(-50%, -50%)";
  await node.animate(
    [
      { transform: `${base} scale(0.2)`, opacity: 0 },
      { transform: `${base} translate(${burst.x}px, ${burst.y}px) scale(1)`, opacity: 1 },
    ],
    { duration: settings.burstDuration, easing: "cubic-bezier(0.15, 0.85, 0.3, 1)", fill: "forwards" },
  ).finished;
  const stagger = settings.staggerBudget ? Math.min(settings.stagger, settings.staggerBudget / count) : settings.stagger;
  await sleep(index * stagger);
  const target = getTarget();
  if (target) {
    const point = getCenterPoint(target);
    await node.animate(
      [
        { transform: `${base} translate(${burst.x}px, ${burst.y}px) scale(1)` },
        { transform: `${base} translate(${point.x - origin.x}px, ${point.y - origin.y}px) scale(0.5)` },
      ],
      { duration: settings.flyDuration, easing: "cubic-bezier(0.55, 0.05, 0.85, 0.4)", fill: "forwards" },
    ).finished;
  }
  node.remove();
  onArrive(index);
}

export function burstAndFly({ origin, count, createParticle, getTarget, onArrive, settings }) {
  const flights = [];
  for (let index = 0; index < count; index += 1) {
    flights.push(runParticle({ origin, index, count, createParticle, getTarget, onArrive, settings }));
  }
  return Promise.all(flights);
}

export function bump(element) {
  if (!element) return;
  element.animate(
    [{ transform: "scale(1)" }, { transform: "scale(1.15)" }, { transform: "scale(1)" }],
    { duration: 180, easing: "ease-out" },
  );
}