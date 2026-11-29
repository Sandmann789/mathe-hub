import { ALL_ROUTES, DEFAULT_ROUTE_ID } from "../config/routes.js";

function findRoute(id) {
  return ALL_ROUTES.find((route) => route.id === id) ?? ALL_ROUTES.find((route) => route.id === DEFAULT_ROUTE_ID);
}

export function navigateTo(routeId) {
  location.hash = routeId;
}

export function startRouter(onRouteChange) {
  const handleHashChange = () => onRouteChange(findRoute(location.hash.slice(1)));
  window.addEventListener("hashchange", handleHashChange);

  // Leere URL -> Default-Route setzen, damit man nicht „hängend“ ohne Hash landet
  if (!location.hash.slice(1)) {
    location.replace(`${location.pathname}${location.search}#${DEFAULT_ROUTE_ID}`);
  }

  handleHashChange();
}