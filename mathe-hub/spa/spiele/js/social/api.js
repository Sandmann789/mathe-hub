/** Gemeinsame API-Aufrufe für Freunde, Bestenliste und Benachrichtigungen. */

function getCsrfToken() {
  const csrfCookie = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith("mathehub-csrf="));
  return csrfCookie ? decodeURIComponent(csrfCookie.split("=")[1]) : "";
}

export async function socialGet(path) {
  const response = await fetch(path, { credentials: "same-origin" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Das hat nicht geklappt. Bitte versuche es später.");
  }
  return data;
}

export async function socialPost(path, body = {}) {
  const response = await fetch(path, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      "x-csrf-token": getCsrfToken(),
    },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Das hat nicht geklappt. Bitte versuche es später.");
  }
  return data;
}

export function friendsList() {
  return socialGet("/api/friends");
}

export function friendRequests() {
  return socialGet("/api/friends/requests");
}

export function blockedList() {
  return socialGet("/api/friends/blocked");
}

export function searchPlayers(query) {
  return socialGet(`/api/friends/search?q=${encodeURIComponent(query)}`);
}

export function friendProfile(username) {
  return socialGet(`/api/friends/profile/${encodeURIComponent(username)}`);
}

export function sendRequest(username) {
  return socialPost("/api/friends/requests", { username });
}

export function respondRequest(username, action) {
  return socialPost("/api/friends/requests/respond", { username, action });
}

export function withdrawRequest(username) {
  return socialPost("/api/friends/requests/withdraw", { username });
}

export function removeFriend(username) {
  return socialPost("/api/friends/remove", { username });
}

export function blockPlayer(username) {
  return socialPost("/api/friends/block", { username });
}

export function unblockPlayer(username) {
  return socialPost("/api/friends/unblock", { username });
}

export function reportPlayer(payload) {
  return socialPost("/api/reports", payload);
}

export function socialSettings() {
  return socialGet("/api/social/settings");
}

export function saveSocialSettings(settings) {
  return socialPost("/api/social/settings", settings);
}

export function socialSummary() {
  return socialGet("/api/social/summary");
}

export function notificationsList() {
  return socialGet("/api/notifications");
}

export function markNotificationsRead(payload) {
  return socialPost("/api/notifications/read", payload);
}

export function leaderboardGames() {
  return socialGet("/api/leaderboard/games");
}

export function leaderboard(params) {
  const query = new URLSearchParams(params).toString();
  return socialGet(`/api/leaderboard?${query}`);
}

export function sendHeartbeat(payload) {
  return socialPost("/api/heartbeat", payload);
}
