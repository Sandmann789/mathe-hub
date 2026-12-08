import { describe, expect, it } from "vitest";
import { FriendshipStatus, UserStatus } from "@prisma/client";
import { createApp } from "../../src/app.js";
import { prisma } from "../../src/db/prisma.js";
import { sortPair } from "../../src/services/freunde/socialCommon.js";
import { createAgent } from "../auth/helpers.js";
import { createAndLogin, createPlayer, ensureAdmin, makeFriends } from "./helpers.js";

describe("Freunde: Suche", () => {
  it("braucht mindestens 3 Zeichen und liefert höchstens 10 Treffer", async () => {
    const app = createApp();
    const me = await createAndLogin(app, "sucher1");
    for (let index = 1; index <= 12; index += 1) {
      await createPlayer(`treffer${String(index).padStart(2, "0")}`);
    }

    const tooShort = await me.get("/api/friends/search?q=tr");
    expect(tooShort.status).toBe(400);

    const result = await me.get("/api/friends/search?q=TREF");
    expect(result.status).toBe(200);
    expect(result.body.results).toHaveLength(10);
    // Nur Username und Beziehung, sonst nichts
    expect(Object.keys(result.body.results[0]).sort()).toEqual(["relation", "username"]);
  });

  it("versteckt Gesperrte, Gelöschte, Admin, Unsichtbare, sich selbst und wer mich blockiert hat", async () => {
    const app = createApp();
    await ensureAdmin(app);
    const me = await createAndLogin(app, "versteck1");
    await createPlayer("versteck2");
    await createPlayer("versteck3", { status: UserStatus.banned });
    await createPlayer("versteck4", { status: UserStatus.deleted });
    await createPlayer("versteck5", { friendSearchVisible: false });
    const blocker = await createPlayer("versteck6");
    await prisma.userBlock.create({ data: { blockerId: blocker.id, blockedId: me.id } });

    const result = await me.get("/api/friends/search?q=versteck");
    expect(result.body.results.map((row: { username: string }) => row.username)).toEqual(["versteck2"]);

    const admin = await me.get("/api/friends/search?q=adm");
    expect(admin.body.results).toEqual([]);
  });

  it("sperrt schnelles Durchprobieren (keine Aufzählung der Nutzerliste)", async () => {
    const app = createApp();
    const me = await createAndLogin(app, "aufzaehler");
    const statuses: number[] = [];
    for (const prefix of ["aaa", "aab", "aac", "aad", "aae", "aaf", "aag", "aah", "aai", "aaj", "aak", "aal", "aam", "aan"]) {
      statuses.push((await me.get(`/api/friends/search?q=${prefix}`)).status);
    }
    expect(statuses.slice(0, 12).every((status) => status === 200)).toBe(true);
    expect(statuses.slice(12)).toEqual([429, 429]);
  });
});

describe("Freunde: Anfragen", () => {
  it("Anfrage, Benachrichtigung, Annehmen und Freundesliste", async () => {
    const app = createApp();
    const a = await createAndLogin(app, "anna_1");
    const b = await createAndLogin(app, "bernd-1");

    expect((await a.post("/api/friends/requests", { username: "BERND-1" })).status).toBe(201);

    const bRequests = await b.get("/api/friends/requests");
    expect(bRequests.body.incoming).toEqual([{ username: "anna_1" }]);

    const heartbeat = await b.post("/api/heartbeat", { area: "Lobby", visibility: "active" });
    expect(heartbeat.body.social).toEqual({ unreadNotifications: 1, incomingRequests: 1 });

    const notes = await b.get("/api/notifications");
    expect(notes.body.items[0]).toMatchObject({ type: "friend_request", fromUsername: "anna_1", read: false });

    expect((await b.post("/api/friends/requests/respond", { username: "anna_1", action: "accept" })).status).toBe(200);

    const aFriends = await a.get("/api/friends");
    expect(aFriends.body.friends.map((row: { username: string }) => row.username)).toEqual(["bernd-1"]);
    const aNotes = await a.get("/api/notifications");
    expect(aNotes.body.items[0]).toMatchObject({ type: "friend_accepted", fromUsername: "bernd-1" });

    expect((await a.post("/api/notifications/read", { all: true })).body.updated).toBe(1);
    const after = await a.post("/api/heartbeat", { area: "Lobby", visibility: "active" });
    expect(after.body.social.unreadNotifications).toBe(0);
  });

  it("gleichzeitige Gegen-Anfragen ergeben genau eine Beziehung (Freundschaft)", async () => {
    const app = createApp();
    const a = await createAndLogin(app, "gleich_a");
    const b = await createAndLogin(app, "gleich_b");

    const [first, second] = await Promise.all([
      a.post("/api/friends/requests", { username: b.username }),
      b.post("/api/friends/requests", { username: a.username }),
    ]);
    expect([first.status, second.status].every((status) => status === 201)).toBe(true);

    const rows = await prisma.friendship.findMany({ where: sortPair(a.id, b.id) });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.status).toBe(FriendshipStatus.accepted);
  });

  it("doppelte gleichzeitige Anfragen ergeben eine Zeile und einmal 409", async () => {
    const app = createApp();
    const a = await createAndLogin(app, "doppel_a");
    const b = await createAndLogin(app, "doppel_b");

    const responses = await Promise.all([
      a.post("/api/friends/requests", { username: b.username }),
      a.post("/api/friends/requests", { username: b.username }),
      a.post("/api/friends/requests", { username: b.username }),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409, 409]);
    expect(await prisma.friendship.count({ where: sortPair(a.id, b.id) })).toBe(1);
    expect(await prisma.notification.count({ where: { userId: b.id } })).toBe(1);
  });

  it("an sich selbst, an Blockierte und von Blockierten schlägt fehl", async () => {
    const app = createApp();
    const a = await createAndLogin(app, "selbst_a");
    const b = await createAndLogin(app, "selbst_b");
    const c = await createAndLogin(app, "selbst_c");

    expect((await a.post("/api/friends/requests", { username: a.username })).status).toBe(400);

    await a.post("/api/friends/block", { username: b.username });
    expect((await a.post("/api/friends/requests", { username: b.username })).status).toBe(409);
    // Der Blockierte bekommt eine neutrale Antwort, als gäbe es den Account nicht
    const blocked = await b.post("/api/friends/requests", { username: a.username });
    const unknown = await b.post("/api/friends/requests", { username: "gibtsnicht" });
    expect(blocked.status).toBe(404);
    expect(blocked.body).toEqual(unknown.body);

    expect((await c.post("/api/friends/requests", { username: "x" })).status).toBe(400);
    expect(await prisma.friendship.count()).toBe(0);
  });

  it("Ablehnen setzt eine Sperrfrist; der Absender erfährt nichts", async () => {
    const app = createApp();
    const a = await createAndLogin(app, "ablehn_a");
    const b = await createAndLogin(app, "ablehn_b");

    await a.post("/api/friends/requests", { username: b.username });
    expect((await b.post("/api/friends/requests/respond", { username: a.username, action: "decline" })).status).toBe(200);

    // Für den Absender sieht es aus wie "keine Beziehung", keine Benachrichtigung
    const search = await a.get(`/api/friends/search?q=${b.username}`);
    expect(search.body.results[0].relation).toBe("none");
    expect((await a.get("/api/notifications")).body.items).toEqual([]);

    expect((await a.post("/api/friends/requests", { username: b.username })).status).toBe(429);

    // Nach Ablauf der Sperrfrist geht es wieder
    await prisma.friendship.updateMany({ data: { cooldownUntil: new Date(Date.now() - 1000) } });
    expect((await a.post("/api/friends/requests", { username: b.username })).status).toBe(201);
  });

  it("Zurückziehen entfernt die ungelesene Benachrichtigung beim Empfänger", async () => {
    const app = createApp();
    const a = await createAndLogin(app, "zurueck_a");
    const b = await createAndLogin(app, "zurueck_b");
    await a.post("/api/friends/requests", { username: b.username });
    expect((await a.post("/api/friends/requests/withdraw", { username: b.username })).status).toBe(200);
    expect(await prisma.notification.count({ where: { userId: b.id } })).toBe(0);
    expect((await b.get("/api/friends/requests")).body.incoming).toEqual([]);
  });

  it("Anfragen verfallen nach 30 Tagen", async () => {
    const app = createApp();
    const a = await createAndLogin(app, "verfall_a");
    const b = await createAndLogin(app, "verfall_b");
    await a.post("/api/friends/requests", { username: b.username });
    await prisma.friendship.updateMany({ data: { requestedAt: new Date(Date.now() - 31 * 24 * 60 * 60_000) } });
    expect((await b.get("/api/friends/requests")).body.incoming).toEqual([]);
    expect((await b.post("/api/friends/requests/respond", { username: a.username, action: "accept" })).status).toBe(404);
  });

  it("Limits: offene ausgehende Anfragen und maximale Freundeszahl", async () => {
    const app = createApp();
    const a = await createAndLogin(app, "limit_a");
    const targets = [];
    for (let index = 0; index < 21; index += 1) {
      targets.push(await createPlayer(`limit_t${String(index).padStart(2, "0")}`));
    }
    // 20 offene Anfragen direkt anlegen, die 21. muss scheitern
    for (const target of targets.slice(0, 20)) {
      await prisma.friendship.create({
        data: { ...sortPair(a.id, target.id), requesterId: a.id, status: FriendshipStatus.pending },
      });
    }
    const tooMany = await a.post("/api/friends/requests", { username: targets[20]!.username });
    expect(tooMany.status).toBe(409);

    // Maximale Freundeszahl: 100 Freundschaften anlegen
    const b = await createAndLogin(app, "limit_b");
    await prisma.friendship.deleteMany({ where: { requesterId: a.id } });
    for (let index = 0; index < 100; index += 1) {
      const friend = await createPlayer(`limit_f${String(index).padStart(3, "0")}`);
      await prisma.friendship.create({
        data: { ...sortPair(b.id, friend.id), requesterId: friend.id, status: FriendshipStatus.accepted },
      });
    }
    await a.post("/api/friends/requests", { username: b.username });
    expect((await b.post("/api/friends/requests/respond", { username: a.username, action: "accept" })).status).toBe(409);
  });

  it("Tageslimit für Anfragen greift", async () => {
    const app = createApp();
    const a = await createAndLogin(app, "tages_a");
    const target = await createPlayer("tages_b");
    const dayIndex = Math.floor(Date.now() / (24 * 60 * 60_000));
    await prisma.rateLimitBucket.create({
      data: { key: `freq:d:${a.id}:${dayIndex}`, count: 30, expiresAt: BigInt(Date.now() + 60_000) },
    });
    expect((await a.post("/api/friends/requests", { username: target.username })).status).toBe(429);
  });
});

describe("Freunde: Profil, Block, Bann", () => {
  it("Fremde können Profil und Freundesliste nicht lesen (neutrale Antwort)", async () => {
    const app = createApp();
    const a = await createAndLogin(app, "profil_a");
    const b = await createAndLogin(app, "profil_b");
    const c = await createAndLogin(app, "profil_c");
    await makeFriends(a, b);

    const stranger = await c.get(`/api/friends/profile/${a.username}`);
    const missing = await c.get("/api/friends/profile/gibtsnicht");
    expect(stranger.status).toBe(404);
    expect(stranger.body).toEqual(missing.body);

    const friend = await b.get(`/api/friends/profile/${a.username}`);
    expect(friend.status).toBe(200);
    expect(friend.body).toMatchObject({ username: "profil_a", isOwn: false, wallet: null, items: null });
    const text = JSON.stringify(friend.body);
    for (const forbidden of ["label", "ip", "note", "ban", "activity", "registration", "email"]) {
      expect(text.toLowerCase()).not.toContain(`"${forbidden}`);
    }

    // Wallet nur bei Opt-in
    await a.post("/api/social/settings", { showWallet: true });
    expect((await b.get(`/api/friends/profile/${a.username}`)).body.wallet).toEqual({ coins: 0, gems: 0 });

    // Die Freundesliste gibt es nur für sich selbst – es gibt keinen Endpunkt für fremde Listen
    const list = await c.get("/api/friends");
    expect(list.body.friends).toEqual([]);
    expect((await c.get(`/api/friends?user=${a.username}`)).body.friends).toEqual([]);
  });

  it("Online-Status nur für Freunde und verbergbar", async () => {
    const app = createApp();
    const a = await createAndLogin(app, "status_a");
    const b = await createAndLogin(app, "status_b");
    await makeFriends(a, b);
    await a.post("/api/heartbeat", { area: "Lobby", visibility: "active" });
    expect((await b.get("/api/friends")).body.friends[0].status).toBe("online");
    await a.post("/api/social/settings", { hideOnline: true });
    expect((await b.get("/api/friends")).body.friends[0].status).toBe("verborgen");
  });

  it("Blockieren beendet die Freundschaft und versteckt beide voreinander", async () => {
    const app = createApp();
    const a = await createAndLogin(app, "block_a");
    const b = await createAndLogin(app, "block_b");
    await makeFriends(a, b);

    expect((await a.post("/api/friends/block", { username: b.username })).status).toBe(200);
    expect((await a.get("/api/friends")).body.friends).toEqual([]);
    expect((await b.get("/api/friends")).body.friends).toEqual([]);
    expect((await a.get("/api/friends/search?q=block_")).body.results).toEqual([]);
    expect((await b.get("/api/friends/search?q=block_")).body.results).toEqual([]);
    expect((await a.get("/api/friends/blocked")).body.blocked).toEqual([{ username: "block_b" }]);
    // B wird nicht informiert
    expect((await b.get("/api/notifications")).body.items.some((item: { type: string }) => item.type !== "friend_request" && item.type !== "friend_accepted")).toBe(false);

    await a.post("/api/friends/unblock", { username: b.username });
    expect((await a.get("/api/friends/search?q=block_")).body.results).toHaveLength(1);
  });

  it("Gesperrte Spieler verschwinden sofort aus Liste, Anfragen und Benachrichtigungen", async () => {
    const app = createApp();
    const a = await createAndLogin(app, "bann_a");
    const b = await createAndLogin(app, "bann_b");
    const c = await createAndLogin(app, "bann_c");
    await makeFriends(a, b);
    await c.post("/api/friends/requests", { username: a.username });

    await prisma.user.updateMany({ where: { id: { in: [b.id, c.id] } }, data: { status: UserStatus.banned } });

    expect((await a.get("/api/friends")).body.friends).toEqual([]);
    expect((await a.get("/api/friends/requests")).body.incoming).toEqual([]);
    expect((await a.get("/api/notifications")).body.items).toEqual([]);
    expect((await a.post("/api/heartbeat", { area: "Lobby" })).body.social.incomingRequests).toBe(0);
    // Intern bleibt die Beziehung nachvollziehbar
    expect(await prisma.friendship.count({ where: sortPair(a.id, b.id) })).toBe(1);
  });

  it("Melden: Gründe, Längenlimit, landet in der Admin-Queue", async () => {
    const app = createApp();
    const adminAgent = await ensureAdmin(app);
    const a = await createAndLogin(app, "melder_a");
    await createPlayer("gemeldet_b");

    expect((await a.post("/api/reports", { username: "gemeldet_b", reason: "erfunden" })).status).toBe(400);
    expect((await a.post("/api/reports", { username: "gemeldet_b", reason: "spam", message: "x".repeat(501) })).status).toBe(400);
    expect((await a.post("/api/reports", { username: "gemeldet_b", reason: "sonstiges", message: "" })).status).toBe(400);
    expect((await a.post("/api/reports", { username: "melder_a", reason: "spam" })).status).toBe(400);
    const ok = await a.post("/api/reports", { username: "gemeldet_b", reason: "beleidigung", message: "<script>alert(1)</script>" });
    expect(ok.status).toBe(201);

    const report = await prisma.userReport.findFirstOrThrow();
    expect(report.status).toBe("offen");
    // Spieler kommen nicht an die Admin-Queue
    expect([401, 403, 302]).toContain((await a.get("/api/admin/reports")).status);
    expect(adminAgent).toBeTruthy();
  });
});

describe("Freunde: Sicherheit", () => {
  it("IDOR: fremde Anfragen kann man weder annehmen noch zurückziehen", async () => {
    const app = createApp();
    const a = await createAndLogin(app, "idor_a");
    const b = await createAndLogin(app, "idor_b");
    const c = await createAndLogin(app, "idor_c");
    await a.post("/api/friends/requests", { username: b.username });

    // C versucht, die Anfrage von A an B anzunehmen oder zurückzuziehen
    expect((await c.post("/api/friends/requests/respond", { username: a.username, action: "accept" })).status).toBe(404);
    expect((await c.post("/api/friends/requests/withdraw", { username: b.username })).status).toBe(404);
    // B kann die eigene eingehende Anfrage nicht "zurückziehen"
    expect((await b.post("/api/friends/requests/withdraw", { username: a.username })).status).toBe(404);
    // Fremde Benachrichtigungen als gelesen markieren wirkt nicht
    const note = await prisma.notification.findFirstOrThrow({ where: { userId: b.id } });
    expect((await c.post("/api/notifications/read", { ids: [note.id] })).body.updated).toBe(0);
    expect((await prisma.notification.findUniqueOrThrow({ where: { id: note.id } })).readAt).toBeNull();
  });

  it("ohne Login und ohne CSRF geht nichts", async () => {
    const app = createApp();
    const anonymous = createAgent(app);
    expect((await anonymous.get("/api/friends")).status).toBe(401);
    expect((await anonymous.get("/api/notifications")).status).toBe(401);

    const a = await createAndLogin(app, "csrf_a");
    await createPlayer("csrf_b");
    const noCsrf = await a.agent.post("/api/friends/requests").send({ username: "csrf_b" });
    expect(noCsrf.status).toBe(403);
  });

  it("XSS: bösartige Usernames werden abgelehnt, Antworten sind JSON", async () => {
    const app = createApp();
    const a = await createAndLogin(app, "xss_a");
    for (const evil of ["<img src=x onerror=alert(1)>", "\"><script>", "abc'--", "a%00b"]) {
      const search = await a.get(`/api/friends/search?q=${encodeURIComponent(evil)}`);
      expect(search.status).toBe(400);
      expect(search.headers["content-type"]).toContain("application/json");
      const request = await a.post("/api/friends/requests", { username: evil });
      expect(request.status).toBe(400);
      expect(JSON.stringify(request.body)).not.toContain("<img");
    }
    const profile = await a.get(`/api/friends/profile/${encodeURIComponent("<b>x</b>")}`);
    expect(profile.status).toBe(404);
    expect(profile.text).not.toContain("<b>");
  });

  it("Einstellungen lehnen unbekannte Felder ab", async () => {
    const app = createApp();
    const a = await createAndLogin(app, "einst_a");
    expect((await a.post("/api/social/settings", { leaderboardHidden: false })).status).toBe(400);
    expect((await a.post("/api/social/settings", { searchVisible: "ja" })).status).toBe(400);
    const ok = await a.post("/api/social/settings", { globalLeaderboard: true });
    expect(ok.body).toEqual({ searchVisible: true, hideOnline: false, showWallet: false, globalLeaderboard: true });
  });
});

describe("Freunde: Datenschutz", () => {
  it("Export enthält Freundschaftsdaten, Löschung entfernt sie", async () => {
    const app = createApp();
    const a = await createAndLogin(app, "export_a");
    const b = await createAndLogin(app, "export_b");
    await makeFriends(a, b);
    const c = await createAndLogin(app, "export_c");
    await a.post("/api/friends/block", { username: c.username });

    const exported = await a.post("/api/me/export");
    expect(exported.status).toBe(200);
    const social = exported.body.data.social;
    expect(social.friendships).toHaveLength(1);
    expect(social.friendships[0]).toMatchObject({ with: "export_b", status: "accepted" });
    expect(social.blocked).toEqual([expect.objectContaining({ username: "export_c" })]);
    expect(social.settings).toMatchObject({ friendSearchVisible: true, leaderboardGlobalOptIn: false });
    expect(Array.isArray(social.notifications)).toBe(true);
    expect(Array.isArray(social.leaderboard)).toBe(true);

    const deleted = await a.post("/api/me/delete", { password: "SicheresSpielerPasswort!42" });
    expect(deleted.status).toBe(200);
    expect(await prisma.userBlock.count()).toBe(0);
    expect(await prisma.friendship.count()).toBe(0);
    expect(await prisma.notification.count({ where: { OR: [{ userId: a.id }, { payload: { contains: a.id } }] } })).toBe(0);
    expect((await b.get("/api/friends")).body.friends).toEqual([]);
  });
});
