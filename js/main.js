import { startRouter } from "./core/router.js";
import { renderNavTabs } from "./components/nav-tabs.js";
import { renderCurrencyBar } from "./components/currency-bar.js";
import { renderProfileButton } from "./components/profile-button.js";
import { renderBackground } from "./backgrounds/registry.js";
import { renderPage } from "./pages/registry.js";
import { MOCK_PLAYER } from "./config/mock-player.js";

renderCurrencyBar(MOCK_PLAYER.currencies);
renderProfileButton(MOCK_PLAYER);

startRouter((route) => {
  renderNavTabs(route.id);
  renderBackground(route);
  renderPage(route);
});