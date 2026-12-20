/**
 * Einstellbare Physik der Roulette-Kugel.
 * Preset "realistisch" ist der Standard. "legacy" bleibt als Fallback erhalten.
 * Die goldenen Diamanten der Bahn kommen hier nicht vor: sie lenken die Kugel nicht ab.
 */

export const SPIN_PRESETS = {
  realistisch: {
    id: "realistisch",
    /** Abwurf bis zur Außenbahn, Sekunden. */
    launchS: 0.66,
    /** Starttempo der Kugel auf der Bahn, Umdrehungen pro Sekunde. */
    startRevPerSec: 2.72,
    /** Luftwiderstand, bremst mit dem Quadrat der Geschwindigkeit. */
    airDrag: 0.0048,
    /** Rollreibung, bremst gleichmäßig. */
    rollFriction: 0.18,
    /** Bahnradius in Rad-Einheiten. */
    trackRadius: 1.24,
    /** Radius, ab dem die Kugel die Schräge hinunterläuft. */
    slopeRadius: 0.96,
    /** Unterhalb dieser Bahngeschwindigkeit reicht die Führung der Bahn nicht mehr. */
    releaseOmega: 6.8,
    /** Mindest-Zentripetalwert omega² * r, darunter löst sich die Kugel. */
    releaseHold: 52,
    /** Radtempo direkt nach dem Anlauf, Grad pro Sekunde. */
    wheelPeakDeg: 430,
    /** Das Rad hält dieses hohe Tempo, bis die Kugel die Außenbahn verlässt. */
    wheelHoldS: 3.1,
    /** Radtempo zu Beginn des sichtbaren Ausrollens. */
    wheelCruiseDeg: 62,
    /** Radtempo, während die letzten Fächer vorbeiziehen. */
    wheelFinaleDeg: 44,
    /** Gesamtdauer ohne Zeitlupe. */
    durationS: 8.6,
    /** Sichtbare letzte Fächer, an denen die Kugel vorbeihüpft. */
    clickPockets: 5,
    /** Dauer dieses langsamen Ausrollens, Sekunden. */
    clickS: 2.15,
    /** Fall von der Außenbahn auf den Rotor. */
    dropS: 0.46,
    /** Erster Kontakt mit dem gegenläufigen Zahlenkranz. */
    impactS: 0.52,
    /** Stegtreffer, bis die Relativgeschwindigkeit fast weg ist. */
    rattleS: 1.28,
    /** Gleitreibung beim Aufprall, 1/s. */
    impactGrip: 3.15,
    /** Weitere Anpassung an das Rotortempo nach den Stegtreffern. */
    rattleGrip: 2.4,
    /** Anzahl der sichtbaren Aufpralle, wird pro Lauf leicht variiert. */
    bounceMin: 2,
    bounceMax: 5,
    /** Optionale Zeitlupe ab dem ersten Aufprall. */
    slowMo: false,
    slowMoScale: 0.4,
    slowMoS: 0.8,
  },
  legacy: {
    id: "legacy",
  },
};

/** Aktives Preset. Kann im Entwicklungsmodus über window gesetzt werden. */
export function resolveSpinPreset(name) {
  if (name === "legacy") return SPIN_PRESETS.legacy;
  return SPIN_PRESETS.realistisch;
}
