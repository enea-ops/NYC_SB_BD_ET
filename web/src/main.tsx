import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { Theme } from "@astryxdesign/core/theme";
import "./app.css";
import { toteTheme } from "./themes/tote/toteTheme";
import { registerServiceWorker } from "./pwa";

// StyleX: in production the compiled CSS is appended to the built stylesheet.
// In dev it is served from a virtual module that hot-reloads.
if (import.meta.env.DEV) {
  // @ts-expect-error virtual module provided by @stylexjs/unplugin in dev
  void import("virtual:stylex:runtime");
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Theme theme={toteTheme} mode="light">
      <App />
    </Theme>
  </React.StrictMode>,
);

registerServiceWorker();
