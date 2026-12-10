import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Relative base so the build works on GitHub Pages (/<repo>/) and any static host.
export default defineConfig({ plugins: [react()], base: "./" });
