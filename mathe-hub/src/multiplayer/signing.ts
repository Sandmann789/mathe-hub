import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/*
 * Gemeinsames Format mit game-server/src/signing.ts – beide Dateien müssen gleich bleiben.
 *
 * Join-Token:  base64url(JSON-Payload) + "." + base64url(HMAC-SHA256(GAME_JOIN_SECRET, payloadTeil))
 * Server-Anfrage: Header x-gs-timestamp, x-gs-nonce, x-gs-signature
 *   signature = hex(HMAC-SHA256(GAME_RESULT_SECRET, `${timestamp}.${nonce}.${METHOD}.${pfad}.${rohtext}`))
 */

export type JoinTokenPayload = {
  v: 1;
  /** Einmal-ID des Tokens */
  jti: string;
  /** Match-ID */
  mid: string;
  /** Spieler-ID */
  uid: string;
  /** Anzeigename (Benutzername, keine privaten Daten) */
  name: string;
  /** Rolle im Match, z. B. "a" oder "b" */
  role: string;
  /** Spiel-ID */
  gid: string;
  /** Ausgestellt / läuft ab (Sekunden seit 1970) */
  iat: number;
  exp: number;
};

const b64url = (value: Buffer | string) => Buffer.from(value).toString("base64url");

function hmac(secret: string, data: string): Buffer {
  return createHmac("sha256", secret).update(data).digest();
}

function safeEqual(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}

export function signJoinToken(
  secret: string,
  input: Omit<JoinTokenPayload, "v" | "jti" | "iat" | "exp">,
  ttlSeconds: number,
  now = Date.now(),
): string {
  const iat = Math.floor(now / 1000);
  const payload: JoinTokenPayload = {
    v: 1,
    jti: randomBytes(16).toString("base64url"),
    ...input,
    iat,
    exp: iat + ttlSeconds,
  };
  const body = b64url(JSON.stringify(payload));
  return `${body}.${b64url(hmac(secret, body))}`;
}

/** Nur für Tests der Haupt-App; der Spiel-Server hat eine eigene Kopie. */
export function verifyJoinToken(secret: string, token: string, now = Date.now()): JoinTokenPayload | null {
  const [body, signature, extra] = token.split(".");
  if (!body || !signature || extra !== undefined) return null;
  if (!safeEqual(Buffer.from(signature, "base64url"), hmac(secret, body))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as JoinTokenPayload;
    if (payload.v !== 1 || payload.exp < Math.floor(now / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export const SIGNATURE_MAX_SKEW_MS = 60_000;

export function signServerRequest(
  secret: string,
  input: { method: string; path: string; body: string },
  now = Date.now(),
) {
  const timestamp = String(now);
  const nonce = randomBytes(16).toString("hex");
  const signature = hmac(
    secret,
    `${timestamp}.${nonce}.${input.method.toUpperCase()}.${input.path}.${input.body}`,
  ).toString("hex");
  return {
    "x-gs-timestamp": timestamp,
    "x-gs-nonce": nonce,
    "x-gs-signature": signature,
  };
}

export type SignatureCheck =
  | { ok: true; nonce: string }
  | { ok: false; reason: "fehlt" | "zeit" | "signatur" };

/** Prüft Zeitfenster und Signatur. Den Nonce speichert der Aufrufer (Replay-Schutz). */
export function verifyServerRequest(
  secret: string,
  input: {
    method: string;
    path: string;
    body: string;
    timestamp: unknown;
    nonce: unknown;
    signature: unknown;
  },
  now = Date.now(),
): SignatureCheck {
  const { timestamp, nonce, signature } = input;
  if (
    typeof timestamp !== "string" ||
    typeof nonce !== "string" ||
    typeof signature !== "string" ||
    !/^\d{10,16}$/.test(timestamp) ||
    !/^[a-f0-9]{16,64}$/.test(nonce) ||
    !/^[a-f0-9]{64}$/.test(signature)
  ) {
    return { ok: false, reason: "fehlt" };
  }
  if (Math.abs(now - Number(timestamp)) > SIGNATURE_MAX_SKEW_MS) {
    return { ok: false, reason: "zeit" };
  }
  const expected = hmac(
    secret,
    `${timestamp}.${nonce}.${input.method.toUpperCase()}.${input.path}.${input.body}`,
  );
  if (!safeEqual(Buffer.from(signature, "hex"), expected)) {
    return { ok: false, reason: "signatur" };
  }
  return { ok: true, nonce };
}
