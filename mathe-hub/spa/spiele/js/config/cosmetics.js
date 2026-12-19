import { asset } from "../core/assets.js";

export const TITLES = [
  { id: "neuling", name: "Neuling", colors: ["#ffd35c", "#ff7ab8"], howToGet: "Den Titel hast du von Anfang an." },
  { id: "pokerface", name: "Pokerface", colors: ["#9fb4ff", "#ffffff"], howToGet: "Gewinne 3 Poker-Runden hintereinander." },
  { id: "goldrausch", name: "Goldrausch", colors: ["#ffe27a", "#ff9d2e"], howToGet: "Verdiene insgesamt 100.000 Coins." },
  { id: "highroller", name: "Highroller", colors: ["#ff6b6b", "#ffb86b"], howToGet: "Gewinne in einer Casino-Runde 50.000 Coins." },
  { id: "nachteule", name: "Nachteule", colors: ["#b69cff", "#5ad7ff"], howToGet: "Spiele 7 Tage in Folge." },
  { id: "glueckspilz", name: "Glückspilz", colors: ["#7dffb0", "#4dd8ff"], howToGet: "Gewinne im Casino 5 Runden in Folge." },
  { id: "jackpot", name: "Jackpot", colors: ["#ffd35c", "#5fe07a", "#ff9d2e", "#ff5a5a"], howToGet: "Gewinne den Titel-Jackpot im Glücksbrett." },
];

export const COSMETICS = {
  avatar: [
    {
      id: "profilbild-1",
      name: "Profilbild 1",
      image: `${asset("assets/profilepictures/profilbild-1.png")}?v=2`,
      howToGet: "Dieses Profilbild hast du von Anfang an.",
      fit: { scale: 1.12, x: 6, y: 3 },
    },
    {
      id: "profilbild-girl",
      name: "Profilbild Girl",
      image: `${asset("assets/profilepictures/profilbild-girl.png")}?v=2`,
      howToGet: "Dieses Profilbild hast du von Anfang an.",
      fit: { scale: 1.14, x: 0, y: 3 },
    },
  ],
  frame: [
    {
      id: "rahmen-blitzstahl",
      name: "Blitzstahl",
      image: `${asset("assets/frames/rahmen-blitzstahl.png")}?v=1`,
      howToGet: "Diesen Rahmen hast du von Anfang an.",
      fit: { left: 16.36, top: 16.3, right: 16.48, bottom: 16.54 },
    },
    {
      id: "rahmen-goldfluegel",
      name: "Goldflügel",
      image: `${asset("assets/frames/rahmen-goldfluegel.png")}?v=1`,
      howToGet: "Diesen Rahmen hast du von Anfang an.",
      fit: { left: 18.85, top: 15.27, right: 18.85, bottom: 22.44 },
    },
    {
      id: "rahmen-saphir",
      name: "Saphir",
      image: `${asset("assets/frames/rahmen-saphir.png")}?v=1`,
      howToGet: "Diesen Rahmen hast du von Anfang an.",
      fit: { left: 8.66, top: 8.51, right: 8.77, bottom: 8.92 },
    },
    {
      id: "rahmen-amethyst",
      name: "Amethyst",
      image: `${asset("assets/frames/rahmen-amethyst.png")}?v=1`,
      howToGet: "Diesen Rahmen hast du von Anfang an.",
      fit: { left: 16.67, top: 15.81, right: 15.81, bottom: 16.67 },
    },
    {
      id: "rahmen-blaudiamant",
      name: "Blaudiamant",
      image: `${asset("assets/frames/rahmen-blaudiamant.png")}?v=1`,
      howToGet: "Diesen Rahmen hast du von Anfang an.",
      fit: { left: 11.78, top: 12.35, right: 12.09, bottom: 11.52 },
    },
    {
      id: "rahmen-smaragdlaub",
      name: "Smaragdlaub",
      image: `${asset("assets/frames/rahmen-smaragdlaub.png")}?v=1`,
      howToGet: "Diesen Rahmen hast du von Anfang an.",
      fit: { left: 12.54, top: 13.85, right: 12.64, bottom: 11.34 },
    },
    {
      id: "rahmen-runenstein",
      name: "Runenstein",
      image: `${asset("assets/frames/rahmen-runenstein.png")}?v=1`,
      howToGet: "Diesen Rahmen hast du von Anfang an.",
      fit: { left: 18.55, top: 18.09, right: 18.7, bottom: 19.16 },
    },
    {
      id: "rahmen-silberlorbeer",
      name: "Silberlorbeer",
      image: `${asset("assets/frames/rahmen-silberlorbeer.png")}?v=1`,
      howToGet: "Diesen Rahmen hast du von Anfang an.",
      fit: { left: 17.44, top: 22.19, right: 17.56, bottom: 12.81 },
    },
    {
      id: "rahmen-sonnengold",
      name: "Sonnengold",
      image: `${asset("assets/frames/rahmen-sonnengold.png")}?v=1`,
      howToGet: "Diesen Rahmen hast du von Anfang an.",
      fit: { left: 18.38, top: 18.99, right: 18.74, bottom: 18.13 },
    },
    {
      id: "rahmen-bronzelorbeer",
      name: "Bronzelorbeer",
      image: `${asset("assets/frames/rahmen-bronzelorbeer.png")}?v=1`,
      howToGet: "Diesen Rahmen hast du von Anfang an.",
      fit: { left: 17.01, top: 22.14, right: 17.52, bottom: 12.39 },
    },
    {
      id: "rahmen-felslaub",
      name: "Felslaub",
      image: `${asset("assets/frames/rahmen-felslaub.png")}?v=1`,
      howToGet: "Diesen Rahmen hast du von Anfang an.",
      fit: { left: 15.6, top: 15.35, right: 15.6, bottom: 15.85 },
    },
    {
      id: "rahmen-smaragd",
      name: "Smaragd",
      image: `${asset("assets/frames/rahmen-smaragd.png")}?v=1`,
      howToGet: "Diesen Rahmen hast du von Anfang an.",
      fit: { left: 9.88, top: 9.62, right: 9.7, bottom: 9.97 },
    },
    {
      id: "rahmen-rosaquarz",
      name: "Rosaquarz",
      image: `${asset("assets/frames/rahmen-rosaquarz.png")}?v=1`,
      howToGet: "Diesen Rahmen hast du von Anfang an.",
      fit: { left: 8.16, top: 8.11, right: 8.26, bottom: 8.32 },
    },
    {
      id: "rahmen-goldlorbeer",
      name: "Goldlorbeer",
      image: `${asset("assets/frames/rahmen-goldlorbeer.png")}?v=1`,
      howToGet: "Diesen Rahmen hast du von Anfang an.",
      fit: { left: 17.62, top: 22.19, right: 17.88, bottom: 13.31 },
    },
  ],
  title: TITLES,
};

export const COSMETIC_CATEGORIES = [
  { id: "avatar", label: "Profilbild", emptyText: "Hier kommen bald Profilbilder hin.", lockedStyle: "gray" },
  { id: "frame", label: "Rahmen", emptyText: "Hier kommen bald Rahmen hin.", lockedStyle: "gray" },
  { id: "title", label: "Titel", emptyText: "Noch keine Titel vorhanden.", lockedStyle: "dim" },
];
