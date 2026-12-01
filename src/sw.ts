/// <reference lib="webworker" />
import { cleanupOutdatedCaches, precacheAndRoute } from "workbox-precaching";

declare let self: ServiceWorkerGlobalScope;

// App shell only: never cache API responses with resident data (SECURITY section 6).
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
