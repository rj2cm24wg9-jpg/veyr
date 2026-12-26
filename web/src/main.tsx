import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { applyFlags } from "./ui/flags";
import { applyHudText } from "./ui/hudText";
import { applyPlatform } from "./input/platform";
import { keepStorage } from "./net/keep-storage";
import "@fontsource/cinzel/latin-500.css";
import "@fontsource/cinzel/latin-700.css";
import "@fontsource/alegreya-sans/latin-400.css";
import "@fontsource/alegreya-sans/latin-400-italic.css";
import "@fontsource/alegreya-sans/latin-700.css";
import "./styles.css";
import "./ui/phoneHud.css";
import "./ui/xbox.css";

// A tab opened before a new deployment asks for code files that are no longer served (each
// deployment has its own), so Play would wait on "Reaching the realm…" forever. Reload once to
// pick up the current build; a second failure within a minute is shown as an error instead.
window.addEventListener("vite:preloadError", (e) => {
  try {
    const last = Number(sessionStorage.getItem("veyrmarch.reloaded") ?? 0);
    if (Date.now() - last < 60_000) return;
    sessionStorage.setItem("veyrmarch.reloaded", String(Date.now()));
  } catch {
    return;
  }
  e.preventDefault();
  location.reload();
});

// Keep the game's files on the device so it opens offline. Built versions only: the dev server changes too often.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* offline play is a nicety; the game runs without it */
    });
  });
}

keepStorage();
applyFlags();
applyHudText();
applyPlatform();
// the page's own watch over this download (index.html) can stand down
(window as { __veyrUp?: boolean }).__veyrUp = true;
const root = createRoot(document.getElementById("root")!);
// `?ui=sheet` draws the component sheet instead of the game (U-01).
if (new URLSearchParams(location.search).get("ui") === "sheet") {
  document.documentElement.classList.add("vm-sheet-page");
  import("./ui/Sheet").then(({ Sheet }) =>
    root.render(
      <StrictMode>
        <Sheet />
      </StrictMode>,
    ),
  );
} else {
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
