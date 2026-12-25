import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import tailwind from "@astrojs/tailwind";
import devScrape from "./scripts/dev-scrape.mjs";

// Production stays static; the development server fetches promotion HTML directly.
export default defineConfig({
  output: "static",
  integrations: [react(), tailwind({ applyBaseStyles: false })],
  vite: { plugins: [devScrape()] },
});
