import { waitUntil } from "@vercel/functions";

/**
 * Nicht kritische Schreibzugriffe (Audit-Log, Activity, lastLogin, Session-Touch)
 * laufen nach der Antwort. Auf Vercel hält `waitUntil` die Funktion am Leben,
 * bis die Aufgabe fertig ist. Fehler werden mehrfach wiederholt; scheitert
 * auch der letzte Versuch, wird ein Ersatz-Logeintrag geschrieben, damit
 * nichts unbemerkt verloren geht.
 *
 * Sicherheitsrelevante Schritte (Passwortprüfung, Rate-Limit, Fehlversuche,
 * Session-Erstellung/-Widerruf) dürfen NICHT hierüber laufen.
 */

const RETRY_DELAYS_MS = [100, 400, 1500];
const pending = new Set<Promise<void>>();
let failedTasks = 0;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function errorCode(error: unknown): string {
  if (error && typeof error === "object" && "code" in error) {
    return String((error as { code: unknown }).code);
  }
  return error instanceof Error ? error.name : "unbekannt";
}

export type BackgroundOptions = {
  /** Wird nur nach dem letzten Fehlversuch geloggt – keine Passwörter/Tokens hineingeben. */
  fallbackLog?: Record<string, string | null | undefined>;
  retryDelaysMs?: number[];
};

export function runInBackground(
  label: string,
  task: () => Promise<unknown>,
  options: BackgroundOptions = {},
): void {
  const delays = options.retryDelaysMs ?? RETRY_DELAYS_MS;
  const promise = (async () => {
    for (let attempt = 0; ; attempt += 1) {
      try {
        await task();
        return;
      } catch (error) {
        if (attempt >= delays.length) {
          failedTasks += 1;
          console.error(
            `[hintergrund] ${label} nach ${attempt + 1} Versuchen fehlgeschlagen (${errorCode(error)})`,
            options.fallbackLog ? JSON.stringify(options.fallbackLog) : "",
          );
          return;
        }
        await sleep(delays[attempt]);
      }
    }
  })();

  pending.add(promise);
  void promise.finally(() => pending.delete(promise));
  try {
    waitUntil(promise);
  } catch {
    // Außerhalb von Vercel wirft waitUntil manchmal – die Aufgabe läuft trotzdem.
  }
}

/** Wartet, bis alle laufenden Hintergrund-Aufgaben fertig sind (Tests, Shutdown). */
export async function flushBackgroundTasks(): Promise<void> {
  while (pending.size > 0) {
    await Promise.all([...pending]);
  }
}

export function getFailedBackgroundTaskCount(): number {
  return failedTasks;
}
