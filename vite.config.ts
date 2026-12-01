/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { en } from "./src/shared/i18n/en.ts";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      registerType: "prompt",
      injectManifest: {
        // PNG icons are added from the manifest; matching them here would list them twice.
        globPatterns: ["**/*.{js,css,html,svg}"],
      },
      manifest: {
        id: "/",
        name: en.appName,
        short_name: en.appName,
        lang: "en",
        start_url: "/today",
        scope: "/",
        display: "standalone",
        // theme_color matches the icon; background_color matches --color-surface.
        theme_color: "#0f5f5c",
        background_color: "#ffffff",
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "/icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
    }),
  ],
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["src/test/setup.ts"],
  },
});
