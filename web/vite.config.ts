import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import stylex from "@stylexjs/unplugin";

// Relative base so the build works on GitHub Pages (/<repo>/) and any static host.
// StyleX compiles stylex.create() calls at build time and appends the atomic CSS
// to the app's stylesheet. Its rules go in a CSS layer, so the existing unlayered
// styles in src/styles.css keep winning until a screen is moved over on purpose.
export default defineConfig({
  plugins: [stylex.vite({ useCSSLayers: true }), react()],
  base: "./",
});
