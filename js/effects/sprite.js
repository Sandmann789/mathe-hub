import { SPRITE } from "../config/effects.js";

const urls = new Map();
const pending = new Map();
const kept = [];

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = source;
  });
}

function bakeShadow(image) {
  const scale = Math.min(1, SPRITE.maxSize / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.round(image.naturalWidth * scale);
  const height = Math.round(image.naturalHeight * scale);
  const offset = Math.round(height * SPRITE.shadowOffset);
  const silhouette = document.createElement("canvas");
  silhouette.width = width;
  silhouette.height = height;
  const silhouetteContext = silhouette.getContext("2d");
  silhouetteContext.drawImage(image, 0, 0, width, height);
  silhouetteContext.globalCompositeOperation = "source-in";
  silhouetteContext.fillStyle = "#000000";
  silhouetteContext.fillRect(0, 0, width, height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height + offset;
  const context = canvas.getContext("2d");
  context.globalAlpha = SPRITE.shadowAlpha;
  context.drawImage(silhouette, 0, offset);
  context.globalAlpha = 1;
  context.drawImage(image, 0, 0, width, height);
  return canvas.toDataURL("image/png");
}

export function loadSprite(source) {
  if (urls.has(source)) return Promise.resolve(urls.get(source));
  if (!pending.has(source)) {
    pending.set(
      source,
      loadImage(source)
        .then(bakeShadow)
        .catch(() => source)
        .then((url) => {
          urls.set(source, url);
          return url;
        }),
    );
  }
  return pending.get(source);
}

export function getSprite(source) {
  return urls.get(source) ?? source;
}

export function preloadSprites(sources) {
  return Promise.all(sources.map(loadSprite));
}

export function preloadImages(sources) {
  return Promise.all(
    sources.map(async (source) => {
      const image = new Image();
      image.src = source;
      kept.push(image);
      try {
        await image.decode();
      } catch {
        return;
      }
    }),
  );
}