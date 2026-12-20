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
    startRevPerSec: 2.62,
    /** Luftwiderstand, bremst mit dem Quadrat der Geschwindigkeit. */
    airDrag: 0.0062,
    /** Rollreibung, bremst gleichmäßig. */
    rollFriction: 0.26,
    /** Bahnradius in Rad-Einheiten. */
    trackRadius: 1.24,
    /** Radius, ab dem die Kugel die Schräge hinunterläuft. */
    slopeRadius: 0.96,
    /** Unterhalb dieser Bahngeschwindigkeit reicht die Führung der Bahn nicht mehr. */
    releaseOmega: 6.8,
    /** Mindest-Zentripetalwert omega² * r, darunter löst sich die Kugel. */
    releaseHold: 52,
    /** Radtempo direkt nach dem Anlauf, Grad pro Sekunde. */
    wheelPeakDeg: 380,
    /** Das Rad hält dieses hohe Tempo, Sekunden nach dem Anlauf. */
    wheelHoldS: 4.2,
    /** Radtempo gegen Ende der Bahnphase, bevor es in den Leerlauf geht. */
    wheelCruiseDeg: 210,
    /** Gesamtdauer ohne Zeitlupe. */
    durationS: 9.8,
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
