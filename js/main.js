import { startRouter } from "./core/router.js";
import { renderNavTabs } from "./components/nav-tabs.js";
import { renderCoinDisplay } from "./components/coin-display.js";
import { renderProfileButton } from "./components/profile-button.js";
import { renderPage } from "./pages/registry.js";
import { MOCK_PLAYER } from "./config/mock-player.js";

renderCoinDisplay(MOCK_PLAYER.coins);
renderProfileButton(MOCK_PLAYER);

startRouter((route) => {
  renderNavTabs(route.id);
  renderPage(route);
});
