import { createProfileView } from "../components/profile/profile-view.js";
import { MOCK_PLAYER } from "../config/mock-player.js";

export function createProfilePage() {
  return createProfileView(MOCK_PLAYER);
}