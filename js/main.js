import { startRouter } from "./core/router.js";
import { renderNavTabs } from "./components/nav-tabs.js";
import { renderCurrencyBar } from "./components/currency-bar.js";
import { renderProfileButton } from "./components/profile-button.js";
import { renderBackground } from "./backgrounds/registry.js";
import { renderPage } from "./pages/registry.js";
import { getPlayer, subscribe } from "./state/player-store.js";

function renderPlayerBar(player) {
  renderCurrencyBar(player.currencies);
  renderProfileButton(player);
}

renderPlayerBar(getPlayer());
subscribe(renderPlayerBar);

startRouter((route) => {
  renderNavTabs(route.parent ?? route.id);
  renderBackground(route);
  renderPage(route);
});