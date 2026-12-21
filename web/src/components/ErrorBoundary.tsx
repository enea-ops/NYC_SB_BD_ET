import { Component, type ErrorInfo, type ReactNode } from "react";
import { reportError } from "../analytics";

/** If a screen crashes, report it and show a way back instead of a blank page. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportError("react", error, info.componentStack ? `component stack:${info.componentStack}` : undefined);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="splash crash" role="alert">
        <h1>Something went wrong</h1>
        <p className="muted">We’ve been told about it. Reloading usually fixes it, and nothing you saved is lost.</p>
        <button type="button" className="primary" onClick={() => window.location.reload()}>Reload</button>
      </div>
    );
  }
}
