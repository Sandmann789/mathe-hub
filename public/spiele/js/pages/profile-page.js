import { createProfileView } from "../components/profile/profile-view.js";
import { getPlayer } from "../state/player-store.js";

export function createProfilePage() {
  return createProfileView(getPlayer, { isOwn: true });
}