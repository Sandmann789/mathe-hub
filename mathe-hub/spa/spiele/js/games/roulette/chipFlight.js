/**
 * Chip-Flugbahn + feldbezogene Stapelverteilung.
 */

function easeOutCubic(t) {
  const u = 1 - Math.min(1, Math.max(0, t));
  return 1 - u * u * u;
}

/**
 * @param {{
 *   fromEl: Element,
 *   toEl: Element,
 *   textureUrl: string,
 *   valueLabel: string,
 *   chipTone?: string,
 *   durationMs?: number,
 *   layer?: HTMLElement,
 *   onLand?: () => void,
 * }} opts
 * @returns {Promise<void>}
 */
export function flyChipToTarget(opts) {
  const from = opts.fromEl?.getBoundingClientRect?.();
  const to = opts.toEl?.getBoundingClientRect?.();
  if (!from || !to || from.width < 2 || to.width < 2) {
    opts.onLand?.();
    return Promise.resolve();
  }

  const layer = opts.layer || document.body;
  const duration = Math.max(180, opts.durationMs ?? 300);

  const chip = document.createElement("div");
  chip.className = "rou-chip-fly";
  chip.dataset.chipTone = opts.chipTone || "dark";
  chip.setAttribute("aria-hidden", "true");

  const img = document.createElement("img");
  img.className = "rou-chip-face";
  img.alt = "";
  img.draggable = false;
  img.src = opts.textureUrl;

  const label = document.createElement("span");
  label.className = "rou-chip-value";
  label.textContent = opts.valueLabel;

  chip.append(img, label);
  layer.append(chip);

  const size = Math.min(52, Math.max(36, from.width * 0.85));
  const x0 = from.left + from.width / 2;
  const y0 = from.top + from.height / 2;
  const x1 = to.left + to.width / 2;
  const y1 = to.top + to.height / 2;

  chip.style.width = `${size}px`;
  chip.style.height = `${size}px`;
  chip.style.left = "0";
  chip.style.top = "0";

  const start = performance.now();
  let landed = false;

  return new Promise((resolve) => {
    function frame(now) {
      const t = Math.min(1, (now - start) / duration);
      const e = easeOutCubic(t);
      const lift = Math.sin(Math.PI * e) * Math.min(40, Math.abs(y1 - y0) * 0.22 + 22);
      const x = x0 + (x1 - x0) * e;
      const y = y0 + (y1 - y0) * e - lift;
      const rot = (1 - e) * 16 - 5;
      const scale = 1.04 - e * 0.16;

      chip.style.transform = `translate(${x - size / 2}px, ${y - size / 2}px) rotate(${rot}deg) scale(${scale})`;
      chip.style.opacity = t > 0.9 ? String(1 - (t - 0.9) / 0.1) : "1";

      if (t >= 0.88 && !landed) {
        landed = true;
        opts.onLand?.();
      }

      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        if (!landed) opts.onLand?.();
        chip.remove();
        resolve();
      }
    }
    requestAnimationFrame(frame);
  });
}

/** Stabiler Jitter aus String-Key. */
export function stableJitter(key, salt = 0) {
  let h = salt + 2166136261;
  const s = String(key);
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const u = (h >>> 0) / 4294967296;
  const v = ((h >>> 8) & 0xff) / 255;
  return {
    x: (u - 0.5) * 6,
    y: (v - 0.5) * 4,
    rot: (u - 0.5) * 10,
    u,
    v,
  };
}

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

/**
 * Verteilt Chips innerhalb einer Platzierungsfläche (Feld-relativ, normalised −1…1).
 *
 * @param {number[]} parts
 * @param {string} betKey
 * @param {{
 *   width?: number,
 *   height?: number,
 *   betType?: string,
 * }} [layout]
 */
export function distributeChipPile(parts, betKey = "", layout = {}) {
  const chips = parts.length ? [...parts] : [];
  if (chips.length === 0) return { stacks: [], loose: [], chipSize: 26 };

  const w = Math.max(24, layout.width || 48);
  const h = Math.max(20, layout.height || 36);
  const betType = layout.betType || "";

  // Chip-Größe an Feld anpassen
  const chipSize = clamp(Math.min(w, h) * 0.42, 16, betType === "plein" ? 24 : 28);
  const halfChip = chipSize * 0.5;

  // Sicherheitsrand innerhalb der Platzierungsfläche (px)
  const padX = Math.max(2, chipSize * 0.15);
  const padY = Math.max(2, chipSize * 0.2);
  const maxX = Math.max(0, w / 2 - halfChip - padX);
  const maxY = Math.max(0, h / 2 - halfChip - padY);

  const seed = stableJitter(betKey || "pile", chips.length + 11);
  const n = chips.length;

  // Enge Felder (Zahlen): kompakter, bei vielen Chips bis 3 Stapel
  const isTight = betType === "plein" || w < 56 || h < 40;
  let maxStacks = isTight ? (n > 8 ? 3 : 2) : 3;
  let maxHeight = isTight ? 4 : n <= 3 ? n : n <= 8 ? 4 : 5;

  let looseCount = 0;
  if (!isTight && n >= 5) looseCount = 1 + Math.floor(seed.u * 1.5);
  if (!isTight && n >= 12) looseCount = 2 + Math.floor(seed.v * 1.5);
  looseCount = Math.min(looseCount, Math.floor(n / 4), isTight ? 1 : 3);
  if (maxX < chipSize * 0.55) looseCount = 0;

  const looseChips = chips.splice(Math.max(0, chips.length - looseCount), looseCount);
  const stackChips = chips;

  // Kapazität sicherstellen (keine überhohen Türme durch Overflow)
  if (stackChips.length > maxStacks * maxHeight) {
    maxHeight = Math.ceil(stackChips.length / maxStacks);
  }
  maxStacks = Math.min(maxStacks, Math.max(1, Math.ceil(stackChips.length / maxHeight)));

  /** @type {Array<{ chips: number[], x: number, y: number, rot: number }>} */
  const stacks = [];
  if (stackChips.length > 0) {
    const stackCount = Math.max(1, Math.min(maxStacks, Math.ceil(stackChips.length / maxHeight)));
    const groups = Array.from({ length: stackCount }, () => []);

    stackChips.forEach((val, i) => {
      const j = stableJitter(`${betKey}:assign:${i}`, i + 2);
      let best = 0;
      let bestLen = Infinity;
      for (let g = 0; g < stackCount; g += 1) {
        const len = groups[g].length + j.u * 0.35;
        if (len < bestLen && groups[g].length < maxHeight) {
          bestLen = len;
          best = g;
        }
      }
      if (groups[best].length >= maxHeight) {
        best = groups.findIndex((g) => g.length < maxHeight);
        if (best < 0) best = i % stackCount;
      }
      groups[best].push(val);
    });

    const active = groups.filter((g) => g.length > 0);
    const spreadX = active.length <= 1 ? 0 : Math.min(maxX * 0.92, chipSize * (0.55 + active.length * 0.2));

    active.forEach((group, i) => {
      const j = stableJitter(`${betKey}:stack:${i}`, i * 17 + group.length);
      const t = active.length === 1 ? 0 : i / (active.length - 1) - 0.5;
      let x = t * 2 * spreadX + j.x * 0.25;
      let y = (isTight ? 0.15 : 0.05) * maxY + j.y * 0.2;
      // Stapel etwas nach unten verankern (Höhe wächst nach oben)
      y = clamp(y + group.length * 0.35, -maxY * 0.35, maxY * 0.85);
      x = clamp(x, -maxX, maxX);
      stacks.push({
        chips: group,
        x,
        y,
        rot: clamp(j.rot * 0.4 + t * 4, -12, 12),
      });
    });
  }

  const loose = looseChips.map((value, i) => {
    const j = stableJitter(`${betKey}:loose:${i}:${value}`, i * 31 + 5);
    const side = i % 2 === 0 ? -1 : 1;
    let x = side * Math.min(maxX * 0.9, chipSize * (0.7 + i * 0.25)) + j.x * 0.3;
    let y = Math.min(maxY * 0.85, chipSize * 0.35 + (i % 2) * 4) + j.y * 0.25;
    x = clamp(x, -maxX, maxX);
    y = clamp(y, -maxY * 0.2, maxY);
    return {
      value,
      x,
      y,
      rot: clamp(j.rot * 1.1 + side * 6, -18, 18),
    };
  });

  return { stacks, loose, chipSize };
}
