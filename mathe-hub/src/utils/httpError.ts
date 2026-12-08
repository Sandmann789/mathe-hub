import type { ZodType } from "zod";

/** Fehler mit HTTP-Status und einer Meldung, die dem Spieler gezeigt werden darf. */
export class HttpError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/**
 * Validiert Eingaben mit zod. Bei Fehlern gibt es eine verständliche Meldung
 * statt der technischen zod-Ausgabe (die Eingaben nie zurückspiegelt).
 */
export function parseInput<T>(schema: ZodType<T>, value: unknown, message = "Ungültige Eingabe."): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new HttpError(400, message, "invalid_input");
  }
  return result.data;
}
