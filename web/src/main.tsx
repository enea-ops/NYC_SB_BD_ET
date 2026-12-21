import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles.css";
import "./cooking.css";
import "./eating-out.css";
import "./alerts.css";
import { registerServiceWorker } from "./pwa";
import { installAnalytics } from "./analytics";
import ErrorBoundary from "./components/ErrorBoundary";

// Error reports and usage stats go to our own database (src/analytics.ts).
installAnalytics();

// StyleX: in production the compiled CSS is appended to the built stylesheet.
// In dev it is served from a virtual module that hot-reloads.
if (import.meta.env.DEV) {
  // @ts-expect-error virtual module provided by @stylexjs/unplugin in dev
  void import("virtual:stylex:runtime");
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
);

registerServiceWorker();
