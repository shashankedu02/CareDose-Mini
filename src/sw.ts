/// <reference lib="webworker" />
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";

declare let self: ServiceWorkerGlobalScope;

// App shell only: never cache API responses with resident data (SECURITY section 6).
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

// Every screen address opens the cached app, so /today works offline (NFR-03).
// Addresses ending in a file name are left alone.
registerRoute(
  new NavigationRoute(createHandlerBoundToURL("index.html"), {
    denylist: [/\/[^/?]+\.[^/?]+$/],
  }),
);
