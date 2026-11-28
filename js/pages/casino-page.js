import { createNode } from "../core/dom.js";
import { navigateTo } from "../core/router.js";
import { setCasinoColors } from "../backgrounds/casino-background.js";
import { CASINO_GAMES } from "../config/casino-games.js";

let lastIndex = 0;

function createSlide(game) {
  const slide = createNode("div", "casino-slide");
  const card = createNode("button", "casino-card");
  card.type = "button";
  card.disabled = !game.isAvailable;
  card.style.setProperty("--card-top", game.colors.top);
  card.style.setProperty("--card-bottom", game.colors.bottom);
  if (game.image) {
    const image = createNode("img", "casino-card-image");
    image.src = game.image;
    image.alt = game.name;
    card.append(image);
  } else {
    card.append(createNode("span", "casino-card-placeholder", game.name));
  }
  if (game.isAvailable) card.addEventListener("click", () => navigateTo(game.id));
  slide.append(
    card,
    createNode("div", "casino-slide-title", game.name),
    createNode("div", "casino-slide-hint", game.isAvailable ? "Tippe zum Spielen" : "Bald verfügbar"),
  );
  return slide;
}

function createArrow(label, className, onClick) {
  const button = createNode("button", `casino-arrow ${className} layered layered-button`, label);
  button.type = "button";
  button.addEventListener("click", onClick);
  return button;
}

export function createCasinoPage() {
  const page = createNode("section", "casino-page");
  const carousel = createNode("div", "casino-carousel");
  for (const game of CASINO_GAMES) carousel.append(createSlide(game));

  const previousButton = createArrow("‹", "casino-arrow-previous", () => scrollByPage(-1));
  const nextButton = createArrow("›", "casino-arrow-next", () => scrollByPage(1));

  function scrollByPage(direction) {
    carousel.scrollBy({ left: direction * carousel.clientWidth, behavior: "smooth" });
  }

  function applyIndex(index) {
    lastIndex = index;
    setCasinoColors(CASINO_GAMES[index].colors);
    previousButton.disabled = index === 0;
    nextButton.disabled = index === CASINO_GAMES.length - 1;
  }

  carousel.addEventListener(
    "scroll",
    () => {
      if (carousel.clientWidth === 0) return;
      const index = Math.round(carousel.scrollLeft / carousel.clientWidth);
      if (index !== lastIndex) applyIndex(index);
    },
    { passive: true },
  );

  applyIndex(lastIndex);
  requestAnimationFrame(() => {
    carousel.scrollLeft = lastIndex * carousel.clientWidth;
  });

  page.append(carousel, previousButton, nextButton);
  return page;
}