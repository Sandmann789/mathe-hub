import { sendHeartbeat, socialSummary } from "./api.js";
import { setNotificationCount } from "./notifications.js";
import { setFriendsNavBadge } from "../components/nav-tabs.js";

const HEARTBEAT_MS = 60_000;
let timer = 0;
let started = false;

function applySocial(social) {
  if (!social) return;
  setNotificationCount(social.unreadNotifications);
  setFriendsNavBadge(social.incomingRequests);
}

async function beat() {
  if (document.visibilityState === "hidden") return;
  try {
    const data = await sendHeartbeat({
      area: "Lobby",
      visibility: "active",
      currentGame: null,
    });
    applySocial(data.social);
  } catch {
    /* Heartbeat darf die SPA nicht stören */
  }
}

export async function startSocialHeartbeat() {
  if (started) return;
  started = true;

  try {
    applySocial(await socialSummary());
  } catch {
    /* erster Stand optional */
  }

  await beat();
  timer = window.setInterval(beat, HEARTBEAT_MS);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") beat();
  });

  window.addEventListener("pagehide", () => {
    window.clearInterval(timer);
    const csrfCookie = document.cookie
      .split("; ")
      .find((entry) => entry.startsWith("mathehub-csrf="));
    const csrf = csrfCookie ? decodeURIComponent(csrfCookie.split("=")[1]) : "";
    if (navigator.sendBeacon && csrf) {
      const body = new Blob([JSON.stringify({})], { type: "application/json" });
      // Offline-Marker ohne CSRF-Header: eigener Endpoint erlaubt Session-Cookie.
      navigator.sendBeacon("/api/presence/offline", body);
    }
  });
}
