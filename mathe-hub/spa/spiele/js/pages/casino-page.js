import { createNode } from "../core/dom.js";
import { navigateTo } from "../core/router.js";
import { setCasinoColors } from "../backgrounds/casino-background.js";
import { CASINO_GAMES } from "../config/casino-games.js";

const SCENE_SRC = "/casino/lobby/assets/scene/casino_lobby.webp";
const RAIL_LEFT_SRC = "/casino/lobby/assets/rails/rail-left.png";
const RAIL_RIGHT_SRC = "/casino/lobby/assets/rails/rail-right.png";
const TRIM_SRC = "/casino/lobby/assets/rails/lobby-trim.png";
const TRIM_TOP_SRC = "/casino/lobby/assets/rails/lobby-trim-top.png";
const TRIM_WIDTH = 1024;
const TRIM_HEIGHT = 202;
const TRIM_TOP_WIDTH = 1024;
const TRIM_TOP_HEIGHT = 225;
const SCENE_WIDTH = 1024;
const SCENE_HEIGHT = 576;
const RAIL_WIDTH = 256;
const RAIL_HEIGHT = 1024;

/** Große Klick-Ellipsen auf dem 1024×576-Lobbybild. */
const HOTSPOTS = [
  { id: "roulette", cx: 452, cy: 448, rx: 232, ry: 128 },
  { id: "plinko", cx: 736, cy: 284, rx: 98, ry: 132 },
  { id: "lucky-board", cx: 922, cy: 292, rx: 92, ry: 124 },
];

function lobbyLayout(containerWidth, containerHeight) {
  const sceneAspect = SCENE_WIDTH / SCENE_HEIGHT;
  const railAspect = RAIL_WIDTH / RAIL_HEIGHT;
  const railHeight = containerHeight;
  const railWidth = railHeight * railAspect;
  // Inner rail edges are open flourishes. The scene runs underneath them
  // until the opaque curtain, so no backdrop shows between rail and picture.
  const tuck = railWidth * 0.42;
  const containScale = Math.min(containerWidth / SCENE_WIDTH, containerHeight / SCENE_HEIGHT);
  let sceneWidth = SCENE_WIDTH * containScale;
  let sceneHeight = SCENE_HEIGHT * containScale;
  const minSceneWidth = containerWidth - 2 * (railWidth - tuck);
  if (sceneWidth < minSceneWidth) {
    sceneWidth = minSceneWidth;
    sceneHeight = sceneWidth / sceneAspect;
  }
  return {
    sceneLeft: (containerWidth - sceneWidth) / 2,
    sceneTop: (containerHeight - sceneHeight) / 2,
    sceneWidth,
    sceneHeight,
    railWidth,
    railHeight,
    railTop: 0,
    leftRail: 0,
    rightRail: containerWidth - railWidth,
  };
}

function createRail(side, src) {
  const rail = createNode("img", `casino-lobby-rail casino-lobby-rail-${side}`);
  rail.src = src;
  rail.alt = "";
  rail.draggable = false;
  return rail;
}

function createHotspot(game, hotspot) {
  const button = createNode("button", `casino-hotspot casino-hotspot-${game.id}`);
  button.type = "button";
  button.disabled = !game.isAvailable;
  button.setAttribute("aria-label", game.isAvailable ? `${game.name} spielen` : `${game.name} bald verfügbar`);
  button.style.left = `${((hotspot.cx - hotspot.rx) / SCENE_WIDTH) * 100}%`;
  button.style.top = `${((hotspot.cy - hotspot.ry) / SCENE_HEIGHT) * 100}%`;
  button.style.width = `${((hotspot.rx * 2) / SCENE_WIDTH) * 100}%`;
  button.style.height = `${((hotspot.ry * 2) / SCENE_HEIGHT) * 100}%`;
  button.style.clipPath = "ellipse(50% 50% at 50% 50%)";

  if (game.isAvailable) {
    button.addEventListener("click", () => navigateTo(game.id));
  }
  return button;
}

export function createCasinoPage() {
  setCasinoColors({ top: "#5c0a16", bottom: "#3a0c48" });

  const page = createNode("section", "casino-page casino-lobby");
  const leftRail = createRail("left", RAIL_LEFT_SRC);
  const rightRail = createRail("right", RAIL_RIGHT_SRC);
  const trim = createNode("div", "casino-lobby-trim casino-lobby-trim-bottom");
  trim.setAttribute("aria-hidden", "true");
  trim.style.backgroundImage = `url("${TRIM_SRC}")`;
  const trimTop = createNode("div", "casino-lobby-trim casino-lobby-trim-top");
  trimTop.setAttribute("aria-hidden", "true");
  trimTop.style.backgroundImage = `url("${TRIM_TOP_SRC}")`;
  const stage = createNode("div", "casino-lobby-stage");
  const scene = createNode("img", "casino-lobby-scene");
  scene.src = SCENE_SRC;
  scene.alt = "Casino-Lobby";
  scene.draggable = false;

  const hotspotLayer = createNode("div", "casino-lobby-hotspots");
  for (const hotspot of HOTSPOTS) {
    const game = CASINO_GAMES.find((entry) => entry.id === hotspot.id);
    if (!game) continue;
    hotspotLayer.append(createHotspot(game, hotspot));
  }

  function layoutStage() {
    const box = lobbyLayout(page.clientWidth, page.clientHeight);
    for (const rail of [leftRail, rightRail]) {
      rail.style.top = `${box.railTop}px`;
      rail.style.width = `${box.railWidth}px`;
      rail.style.height = `${box.railHeight}px`;
    }
    leftRail.style.left = `${box.leftRail}px`;
    rightRail.style.left = `${box.rightRail}px`;
    stage.style.left = `${box.sceneLeft}px`;
    stage.style.top = `${box.sceneTop}px`;
    stage.style.width = `${box.sceneWidth}px`;
    stage.style.height = `${box.sceneHeight}px`;

    const visibleSceneHeight = Math.min(page.clientHeight, box.sceneTop + box.sceneHeight) - Math.max(0, box.sceneTop);
    const trimHeight = Math.max(22, Math.min(44, visibleSceneHeight * 0.046));
    const visibleBottom = Math.min(page.clientHeight, box.sceneTop + box.sceneHeight);
    const visibleTop = Math.max(0, box.sceneTop);
    trim.style.left = "0px";
    trim.style.width = `${page.clientWidth}px`;
    trim.style.height = `${trimHeight}px`;
    trim.style.top = `${visibleBottom - trimHeight}px`;
    trim.style.backgroundSize = `${trimHeight * (TRIM_WIDTH / TRIM_HEIGHT)}px ${trimHeight}px`;
    trimTop.style.left = "0px";
    trimTop.style.width = `${page.clientWidth}px`;
    trimTop.style.height = `${trimHeight}px`;
    trimTop.style.top = `${visibleTop}px`;
    trimTop.style.backgroundSize = `${trimHeight * (TRIM_TOP_WIDTH / TRIM_TOP_HEIGHT)}px ${trimHeight}px`;
  }

  const resizeObserver = new ResizeObserver(layoutStage);
  resizeObserver.observe(page);
  scene.addEventListener("load", layoutStage, { once: true });

  stage.append(scene, hotspotLayer);
  page.append(stage, trim, trimTop, leftRail, rightRail);
  requestAnimationFrame(layoutStage);
  return page;
}
