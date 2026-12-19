/**
 * Maestro am Roulettetisch.
 * Eine Szene spricht einmal. Weitere Chips oder Posenwechsel ändern die Blase nicht.
 */

import { createNode } from "../../core/dom.js";
import { ASSET_BASE } from "./assets.js";

export const CROUPIER_POSE_IDS = [
  "idle",
  "place_bets",
  "no_more_bets",
  "suspense",
  "win_small",
  "win_big",
  "loss",
  "zero",
  "welcome",
  "waiting",
  "spinning",
  "broke",
  "break",
  "rake",
];

const LINES = {
  welcome: [
    "Willkommen am Tisch. Schön, dass Sie da sind.",
    "Treten Sie näher, der Filz ist bereit.",
    "Guten Abend. Der Maestro begrüßt Sie.",
    "Schön, Sie zu sehen. Suchen Sie sich einen Platz.",
    "Der Salon ist offen. Ich zeige Ihnen den Tisch.",
    "Bitte, der Tisch ist frei. Ich bin Ihr Croupier.",
  ],
  idle: [
    "Ich warte. Der Tisch gehört Ihnen.",
    "Alles bereit. Sagen Sie Bescheid, wenn Sie setzen möchten.",
    "Die Kugel ruht. Ich auch, vorerst.",
    "Wenn Sie so weit sind, legen wir los.",
    "Schauen Sie sich den Tisch in Ruhe an.",
    "Bereit, sobald Sie es sind.",
  ],
  place_bets: [
    "Einsätze bitte. Legen Sie Ihre Chips.",
    "Bitte setzen. Der Tisch ist offen.",
    "Ihre Einsätze, meine Damen und Herren.",
    "Setzen Sie, solange der Tisch offen ist.",
    "Wählen Sie Ihre Felder. Ich passe auf.",
    "Machen Sie Ihr Spiel.",
  ],
  no_more_bets: [
    "Nichts geht mehr.",
    "Die Einsätze sind geschlossen.",
    "Hände weg vom Tisch. Nichts geht mehr.",
    "Keine weiteren Chips. Die Runde läuft.",
    "Nichts geht mehr. Augen aufs Rad.",
    "Der Tisch ist zu.",
  ],
  suspense: [
    "Die Kugel läuft noch…",
    "Gleich fällt sie.",
    "Noch ein Moment. Dann wissen wir es.",
    "Die Spannung steigt.",
  ],
  win_small: [
    "Ein Treffer. Sauber gespielt.",
    "Kleiner Gewinn, aber ein Gewinn.",
    "Da hat es geklappt. Glückwunsch.",
    "Ein Gewinn ist ein Gewinn.",
    "Gut gesetzt. Das zählt.",
  ],
  win_big: [
    "Was für ein Treffer! Großer Gewinn!",
    "Das nenne ich eine Runde!",
    "Großer Gewinn! Herzlichen Glückwunsch!",
    "Fantastisch gespielt!",
    "Bravo! Das war eine starke Runde.",
  ],
  loss: [
    "Diesmal hat es nicht gereicht. Kopf hoch.",
    "Schade. Die nächste Runde ist eine neue.",
    "Kein Treffer. Das gehört dazu.",
    "Nicht Ihre Runde. Das kommt vor.",
    "Verloren, aber fair. Nächster Versuch?",
  ],
  zero: [
    "Die Null! Die grüne Null!",
    "Zero. Damit hat kaum jemand gerechnet.",
    "Die Null hat zugeschlagen.",
    "Ausgerechnet die Null.",
    "Grün. Die Null nimmt sich die Runde.",
  ],
  waiting: [
    "Ich schaue nur kurz auf die Uhr.",
    "Nehmen Sie sich Zeit. Ich bin bereit.",
    "Sobald Sie fertig sind, drehe ich.",
    "Die Runde kann kommen, wann Sie wollen.",
  ],
  spinning: [
    "Das Rad dreht sich.",
    "Die Kugel ist unterwegs.",
    "Jetzt entscheidet der Lauf.",
  ],
  broke: [
    "Die Taschen sind leer. Das tut mir leid.",
    "Kein Guthaben mehr. Kopf hoch.",
    "Ohne Chips geht leider nichts mehr.",
    "Leer gespielt. Das kommt vor.",
  ],
  break: [
    "Kurze Pause. Ein Schluck Tee.",
    "Einen Moment. Gleich geht es weiter.",
    "Kleine Pause am Tisch.",
    "Tee, dann wieder volle Aufmerksamkeit.",
  ],
  rake: [
    "Ich sammle die Chips ein.",
    "Der Rechen räumt den Tisch.",
    "Tisch frei machen. Einen Moment.",
    "Die Chips wandern zurück.",
  ],
};

const SCENE_POSE = {
  welcome: "welcome",
  idle: "idle",
  betting: "place_bets",
  closed: "no_more_bets",
  spinning: "spinning",
  suspense: "suspense",
  collect: "rake",
  waiting: "waiting",
  pause: "break",
  result: "idle",
};

function poseUrl(id, hash) {
  const suffix = hash ? `?v=${encodeURIComponent(hash)}` : "";
  return `${ASSET_BASE}croupier/${id}.webp${suffix}`;
}

function pickLine(pose, previous) {
  const pool = LINES[pose] || LINES.idle;
  if (pool.length === 1) return pool[0];
  let line = pool[Math.floor(Math.random() * pool.length)];
  let guard = 0;
  while (line === previous && guard < 8) {
    line = pool[Math.floor(Math.random() * pool.length)];
    guard += 1;
  }
  return line;
}

export function createCroupier() {
  const root = createNode("div", "rou-maestro");
  root.dataset.pose = "welcome";

  const figureBtn = createNode("button", "rou-maestro-figure-btn");
  figureBtn.type = "button";
  figureBtn.setAttribute("aria-label", "Maestro, neuen Spruch hören");

  const figure = createNode("img", "rou-maestro-figure");
  figure.alt = "Maestro, der Croupier";
  figure.decoding = "async";
  figure.draggable = false;
  figureBtn.append(figure);

  const bubble = createNode("div", "rou-maestro-bubble");
  bubble.setAttribute("aria-live", "polite");
  const name = createNode("div", "rou-maestro-name", "Maestro");
  const speech = createNode("p", "rou-maestro-speech", "");
  bubble.append(name, speech);
  root.append(figureBtn, bubble);

  let hash = "";
  let scene = "welcome";
  let pose = "welcome";
  let lastLine = "";
  let lastClickAt = 0;
  let alive = true;
  let ambientUsed = false;
  const timers = new Set();
  const preloaded = new Set();

  function later(ms, fn) {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (alive) fn();
    }, ms);
    timers.add(id);
    return id;
  }

  function clearTimers() {
    for (const id of timers) window.clearTimeout(id);
    timers.clear();
  }

  function preload(id) {
    if (preloaded.has(id)) return;
    preloaded.add(id);
    const img = new Image();
    img.src = poseUrl(id, hash);
  }

  function showLine(nextPose) {
    lastLine = pickLine(nextPose, lastLine);
    speech.textContent = lastLine;
    bubble.classList.remove("is-fresh");
    void bubble.offsetWidth;
    bubble.classList.add("is-fresh");
  }

  function applyPose(nextPose, speak) {
    const id = CROUPIER_POSE_IDS.includes(nextPose) ? nextPose : "idle";
    const changed = pose !== id;
    pose = id;
    root.dataset.pose = id;
    preload(id);
    if (changed || !figure.getAttribute("src")) figure.src = poseUrl(id, hash);
    figure.alt = "Maestro, der Croupier";
    if (speak) showLine(id);
  }

  function scheduleAmbient(kind) {
    if (ambientUsed) return;
    later(kind === "betting" ? 20000 : 26000, () => {
      if (scene !== kind || ambientUsed) return;
      ambientUsed = true;
      if (kind === "betting") {
        scene = "waiting";
        applyPose("waiting", true);
        return;
      }
      const pause = Math.random() < 0.45;
      scene = pause ? "pause" : "waiting";
      applyPose(pause ? "break" : "waiting", true);
    });
  }

  function enter(nextScene, { pose: forcedPose, speak = true } = {}) {
    if (!alive) return;
    if (scene === nextScene && !forcedPose) return;
    clearTimers();
    ambientUsed = false;
    scene = nextScene;
    applyPose(forcedPose || SCENE_POSE[nextScene] || "idle", speak);
    if (nextScene === "welcome") {
      later(8000, () => {
        if (scene === "welcome") enter("idle");
      });
    }
    if (nextScene === "idle" || nextScene === "betting") scheduleAmbient(nextScene);
  }

  function setFigure(nextPose) {
    if (!alive) return;
    if (scene !== "closed" && scene !== "spinning" && scene !== "suspense") return;
    scene = nextPose === "suspense" ? "suspense" : nextPose === "spinning" ? "spinning" : scene;
    applyPose(nextPose, false);
  }

  figureBtn.addEventListener("click", () => {
    if (scene === "collect") return;
    const now = Date.now();
    if (now - lastClickAt < 1800) return;
    lastClickAt = now;
    showLine(pose);
  });

  applyPose("welcome", true);
  CROUPIER_POSE_IDS.forEach(preload);
  later(8000, () => {
    if (scene === "welcome") enter("idle");
  });

  return {
    root,
    figureSrc() {
      return figure.currentSrc || figure.src;
    },
    setManifest(manifest) {
      hash = manifest?.contentHash || "";
      preloaded.clear();
      CROUPIER_POSE_IDS.forEach(preload);
      figure.src = poseUrl(pose, hash);
    },
    welcome() {
      enter("welcome");
    },
    idle() {
      enter("idle");
    },
    betting() {
      if (scene === "betting" || scene === "waiting") {
        if (scene === "waiting") {
          scene = "betting";
          applyPose("place_bets", false);
        }
        return;
      }
      enter("betting");
    },
    closed() {
      enter("closed");
    },
    spinning() {
      if (scene !== "closed" && scene !== "spinning") return;
      clearTimers();
      scene = "spinning";
      applyPose("spinning", false);
    },
    react(resultPose) {
      clearTimers();
      const poseId = CROUPIER_POSE_IDS.includes(resultPose) ? resultPose : "loss";
      scene = "result";
      applyPose(poseId, true);
    },
    collect() {
      clearTimers();
      scene = "collect";
      applyPose("rake", false);
      bubble.hidden = true;
    },
    ready() {
      bubble.hidden = false;
      enter("idle");
    },
    destroy() {
      alive = false;
      clearTimers();
    },
  };
}

export function outcomePose({ result, payout, net, stake, balance, minChip }) {
  if (balance <= 0 || (minChip > 0 && balance < minChip)) return "broke";
  if (result === 0 && payout <= 0) return "zero";
  if (payout > 0 && (net >= 40 || (stake > 0 && payout >= stake * 5))) return "win_big";
  if (payout > 0) return "win_small";
  if (result === 0) return "zero";
  return "loss";
}
