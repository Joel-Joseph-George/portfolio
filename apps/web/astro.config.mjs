import { defineConfig } from "astro/config";

// Fully static: content is pulled from Supabase at build time, so the live
// site keeps working even if the free Supabase project is paused.
export default defineConfig({
  output: "static",
  site: process.env.PUBLIC_SITE_URL || undefined,
});
