import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import tailwind from "@astrojs/tailwind";

// Static, no-backend site. All data is fetched client-side from ESPN's public API.
export default defineConfig({
  output: "static",
  integrations: [react(), tailwind({ applyBaseStyles: false })],
});
