import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App";
import "./styles/global.css";

/**
 * Service worker registration.
 *
 * The plugin's own injected script only *registers* the worker: when a new
 * version is deployed it installs and takes control, but the page already
 * running keeps executing the JavaScript it loaded, so a fix reaches the
 * user only on their second reload — and nothing tells them to do it. That
 * is how a corrected bug kept reproducing on a phone that had "updated".
 *
 * Registering here instead activates the plugin's auto-update path, which
 * reloads once the new worker takes over. The periodic check matters for an
 * installed PWA: it can stay open for days without a single navigation, and
 * without it would never notice a new version at all.
 */
const UPDATE_CHECK_MS = 60 * 60 * 1000; // 1 h

registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (!registration) return;
    setInterval(() => void registration.update(), UPDATE_CHECK_MS);
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
