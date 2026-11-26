// Verbindet unsere Spiele mit der Firebase Realtime Database.
// Import über das CDN – kein npm nötig.

import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  getDatabase,
  ref,
  push,
  query,
  orderByChild,
  limitToLast,
  get,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js";

// Einstellungen für unser Firebase-Projekt (ohne Analytics)
const firebaseConfig = {
  apiKey: "AIzaSyBgfSxQJAEdQZImFowXkCBMJQ1W-CS5uDI",
  authDomain: "mathe-hub.firebaseapp.com",
  databaseURL: "https://mathe-hub-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "mathe-hub",
  storageBucket: "mathe-hub.firebasestorage.app",
  messagingSenderId: "466051866720",
  appId: "1:466051866720:web:19169bd1ef94c106de6305",
};

// App, Auth und Datenbank starten
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

// Merkt sich, ob wir gerade die anonyme Anmeldung starten
let anmeldePromise = null;

/**
 * Meldet den Spieler anonym an, falls noch niemand angemeldet ist.
 * So können wir sicher in die Datenbank schreiben und lesen.
 */
async function sicherAngemeldet() {
  if (auth.currentUser) {
    return auth.currentUser;
  }

  if (!anmeldePromise) {
    anmeldePromise = signInAnonymously(auth)
      .then((ergebnis) => ergebnis.user)
      .catch((fehler) => {
        // Bei Fehler darf ein neuer Versuch starten
        anmeldePromise = null;
        throw fehler;
      });
  }

  return anmeldePromise;
}

/**
 * Prüft, ob der Spielname erlaubt ist:
 * nur Kleinbuchstaben a–z, Ziffern 0–9 und Bindestrich, max. 30 Zeichen.
 */
function istGueltigesSpiel(spiel) {
  return typeof spiel === "string" && /^[a-z0-9-]{1,30}$/.test(spiel);
}

/**
 * Speichert einen Highscore unter scores/<spiel>.
 * @param {string} spiel - Kurzname des Spiels (a–z, 0–9, -, max. 30)
 * @param {string} name - Spielername (max. 20 Zeichen)
 * @param {number} punkte - ganze Zahl, mindestens 0
 */
export async function speicherePunkte(spiel, name, punkte) {
  if (!istGueltigesSpiel(spiel)) {
    throw new Error(
      "Ungültiger Spielname. Erlaubt: a–z, 0–9, Bindestrich, max. 30 Zeichen."
    );
  }

  if (typeof name !== "string" || name.length === 0 || name.length > 20) {
    throw new Error("Name muss ein Text mit 1 bis 20 Zeichen sein.");
  }

  if (!Number.isInteger(punkte) || punkte < 0) {
    throw new Error("Punkte müssen eine ganze Zahl ab 0 sein.");
  }

  await sicherAngemeldet();

  // Neuen Eintrag unter scores/<spiel> anlegen
  await push(ref(db, `scores/${spiel}`), {
    name: name,
    score: punkte,
  });
}

/**
 * Lädt die besten Einträge eines Spiels (höchste Punkte zuerst).
 * @param {string} spiel - Kurzname des Spiels
 * @param {number} [anzahl=10] - wie viele Einträge maximal
 * @returns {Promise<Array<{name: string, score: number}>>}
 */
export async function ladeRangliste(spiel, anzahl = 10) {
  if (!istGueltigesSpiel(spiel)) {
    throw new Error(
      "Ungültiger Spielname. Erlaubt: a–z, 0–9, Bindestrich, max. 30 Zeichen."
    );
  }

  if (!Number.isInteger(anzahl) || anzahl < 1) {
    throw new Error("Anzahl muss eine ganze Zahl ab 1 sein.");
  }

  await sicherAngemeldet();

  // Die höchsten Scores stehen am Ende → limitToLast
  const anfrage = query(
    ref(db, `scores/${spiel}`),
    orderByChild("score"),
    limitToLast(anzahl)
  );

  const snapshot = await get(anfrage);
  const liste = [];

  snapshot.forEach((eintrag) => {
    const daten = eintrag.val();
    liste.push({
      name: daten.name,
      score: daten.score,
    });
  });

  // Firebase liefert aufsteigend → umdrehen, beste zuerst
  return liste.reverse();
}
