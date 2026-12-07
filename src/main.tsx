import ErrorBoundary from "./ErrorBoundary";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./style.css";
import { initializeTheme } from "./theme";
initializeTheme();
// Handle unexpected runtime failures without printing exception payloads.
window.addEventListener("unhandledrejection", event => {
  event.preventDefault();
  window.dispatchEvent(new Event("app-error"));
});
window.addEventListener("error", event => {
  if (event instanceof ErrorEvent) {
    event.preventDefault();
    window.dispatchEvent(new Event("app-error"));
  }
});
ReactDOM.createRoot(document.getElementById("root")!, {
  onCaughtError: () => {},
  onUncaughtError: () => { window.dispatchEvent(new Event("app-error")); },
  onRecoverableError: () => { window.dispatchEvent(new Event("app-error")); },
}).render(
  <React.StrictMode>
    <ErrorBoundary><App /></ErrorBoundary>
  </React.StrictMode>,
);
