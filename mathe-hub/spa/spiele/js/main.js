import { startRouter } from "./core/router.js";
import { ensureAppTrailingSlash } from "./core/assets.js";
import { renderNavTabs } from "./components/nav-tabs.js";
import { renderCurrencyBar } from "./components/currency-bar.js";
import { renderProfileButton } from "./components/profile-button.js";
import { renderBackground } from "./backgrounds/registry.js";
import { renderPage } from "./pages/registry.js";
import { getPlayer, subscribe, applySession } from "./state/player-store.js";
import { fetchSession } from "./auth-session.js";
import { initNotificationBell } from "./social/notifications.js";
import { startSocialHeartbeat } from "./social/heartbeat.js";

ensureAppTrailingSlash();

function renderPlayerBar(player) {
  renderCurrencyBar(player.currencies);
  renderProfileButton(player);
}

renderPlayerBar(getPlayer());
subscribe(renderPlayerBar);
initNotificationBell();

startRouter((route) => {
  renderNavTabs(route.parent ?? route.id);
  renderBackground(route);
  renderPage(route);
});

fetchSession()
  .then((session) => {
    if (!session.user?.username) {
      window.location.href = "/login";
      return;
    }
    applySession(session);
    // Casino-Tab nach Feature-Flag neu zeichnen
    const hash = (window.location.hash || "").replace(/^#/, "") || "games";
    renderNavTabs(
      hash.startsWith("roulette") || hash.startsWith("lucky") || hash.startsWith("plinko")
        ? "casino"
        : hash.split("/")[0],
    );
    if (
      session.features?.casino === false &&
      (hash === "casino" || hash === "roulette" || hash === "lucky-board" || hash === "plinko")
    ) {
      window.location.hash = "games";
    }
    startSocialHeartbeat();
  })
  .catch(() => {
    window.location.href = "/login";
  });
