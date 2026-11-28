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
    avatar: [],
    frame: [],
    title: TITLES,
  };
  
  export const COSMETIC_CATEGORIES = [
    { id: "avatar", label: "Profilbild", emptyText: "Hier kommen bald Profilbilder hin.", lockedStyle: "gray" },
    { id: "frame", label: "Rahmen", emptyText: "Hier kommen bald Rahmen hin.", lockedStyle: "gray" },
    { id: "title", label: "Titel", emptyText: "Noch keine Titel vorhanden.", lockedStyle: "dim" },
  ];