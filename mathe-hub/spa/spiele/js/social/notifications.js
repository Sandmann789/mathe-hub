import { createNode } from "../core/dom.js";
import { markNotificationsRead, notificationsList } from "./api.js";
import { NOTIFICATION_LABELS } from "./labels.js";

let unreadCount = 0;
let open = false;

function formatTime(iso) {
  try {
    return new Date(iso).toLocaleString("de-DE", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function renderCount(button) {
  button.querySelector(".notification-bell-count")?.remove();
  if (unreadCount <= 0) {
    button.setAttribute("aria-label", "Benachrichtigungen");
    return;
  }
  const badge = createNode("span", "notification-bell-count", unreadCount > 99 ? "99+" : String(unreadCount));
  button.append(badge);
  button.setAttribute("aria-label", `Benachrichtigungen, ${unreadCount} ungelesen`);
}

export function setNotificationCount(count) {
  unreadCount = Math.max(0, Number(count) || 0);
  const button = document.querySelector(".notification-bell-button");
  if (button) renderCount(button);
}

async function openPanel(host) {
  const existing = host.querySelector(".notification-panel");
  if (existing) {
    existing.remove();
    open = false;
    return;
  }

  open = true;
  const panel = createNode("div", "notification-panel layered");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Benachrichtigungen");

  const header = createNode("div", "notification-panel-header");
  header.append(createNode("strong", "", "Benachrichtigungen"));
  const markAll = createNode("button", "social-action layered layered-button", "Alle gelesen");
  markAll.type = "button";
  header.append(markAll);
  panel.append(header);
  panel.append(createNode("p", "social-hint", "Lade …"));
  host.append(panel);

  markAll.addEventListener("click", async () => {
    try {
      await markNotificationsRead({ all: true });
      setNotificationCount(0);
      panel.querySelectorAll(".notification-item").forEach((node) => {
        node.classList.remove("is-unread");
      });
    } catch {
      /* absichtlich still: Liste bleibt nutzbar */
    }
  });

  try {
    const data = await notificationsList();
    const items = data.items || [];
    if (!items.length) {
      panel.lastChild.replaceWith(createNode("p", "social-hint", "Keine Benachrichtigungen."));
      return;
    }
    const list = createNode("div", "notification-list");
    for (const item of items) {
      const row = createNode("div", `notification-item${item.read ? "" : " is-unread"}`);
      const title = NOTIFICATION_LABELS[item.type] || "Hinweis";
      const detail = item.fromUsername ? `${title} von ${item.fromUsername}` : title;
      row.append(
        createNode("div", "notification-item-title", detail),
        createNode("div", "notification-item-meta", formatTime(item.createdAt)),
      );
      list.append(row);
    }
    panel.lastChild.replaceWith(list);
  } catch (err) {
    panel.lastChild.replaceWith(createNode("p", "social-error", err.message));
  }
}

export function initNotificationBell() {
  const host = document.getElementById("notification-bell");
  if (!host) return;

  const button = createNode("button", "notification-bell-button layered layered-button");
  button.type = "button";
  button.setAttribute("aria-haspopup", "dialog");
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("width", "20");
  icon.setAttribute("height", "20");
  icon.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute(
    "d",
    "M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 1 0-14 0v5l-2 2v1h18v-1l-2-2Z",
  );
  path.setAttribute("fill", "currentColor");
  icon.append(path);
  button.append(icon);
  renderCount(button);
  host.replaceChildren(button);

  button.addEventListener("click", (event) => {
    event.stopPropagation();
    openPanel(host);
  });

  document.addEventListener("click", (event) => {
    if (!open) return;
    if (host.contains(event.target)) return;
    host.querySelector(".notification-panel")?.remove();
    open = false;
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !open) return;
    host.querySelector(".notification-panel")?.remove();
    open = false;
  });
}
