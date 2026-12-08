/**
 * Kurzlebiger Session-Zwischenspeicher pro Funktionsinstanz.
 *
 * Kompromiss: Ein Widerruf (Logout auf einer anderen Instanz, Sperre durch den
 * Admin) wird für lesende Anfragen spätestens nach SESSION_CACHE_TTL_MS wirksam.
 * Schreibende Anfragen (POST/PUT/PATCH/DELETE) und Admin-Sessions nutzen den
 * Speicher nie – dort greift ein Widerruf sofort. Logout, Login und
 * Admin-Sperren auf derselben Instanz leeren die betroffenen Einträge sofort.
 * SESSION_CACHE_TTL_MS=0 schaltet den Speicher ab.
 */

export const SESSION_CACHE_TTL_MS = Math.max(
  0,
  Math.min(Number(process.env.SESSION_CACHE_TTL_MS ?? 10_000) || 0, 30_000),
);
const MAX_ENTRIES = 5_000;

type CachedSession = {
  userId: string;
  expiresAt: Date;
  absoluteExpiresAt: Date;
};

type Entry<T extends CachedSession> = { session: T; validUntil: number };

const cache = new Map<string, Entry<CachedSession>>();
let clock = () => Date.now();

/** Nur für Tests: Uhr ersetzen, um den Ablauf der Gültigkeit zu prüfen. */
export function setSessionCacheClock(fn: (() => number) | null) {
  clock = fn ?? (() => Date.now());
}

export function getCachedSession<T extends CachedSession>(sessionHash: string): T | undefined {
  const entry = cache.get(sessionHash);
  if (!entry) return undefined;
  if (entry.validUntil <= clock()) {
    cache.delete(sessionHash);
    return undefined;
  }
  return entry.session as T;
}

export function setCachedSession(sessionHash: string, session: CachedSession) {
  if (SESSION_CACHE_TTL_MS === 0) return;
  const now = clock();
  // Nie länger als die Session selbst gültig ist.
  const validUntil = Math.min(
    now + SESSION_CACHE_TTL_MS,
    session.expiresAt.getTime(),
    session.absoluteExpiresAt.getTime(),
  );
  if (validUntil <= now) return;
  if (cache.size >= MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(sessionHash, { session, validUntil });
}

export function invalidateCachedSession(sessionHash: string) {
  cache.delete(sessionHash);
}

export function invalidateCachedSessionsOfUser(userId: string) {
  for (const [key, entry] of cache) {
    if (entry.session.userId === userId) cache.delete(key);
  }
}

export function clearSessionCache() {
  cache.clear();
}
