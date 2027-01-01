import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { applyFlags } from "./ui/flags";
import { applyHudText } from "./ui/hudText";
import { applyPlatform } from "./input/platform";
import { caught, crashed, installDiagnostics } from "./diag/install";
import { installVoice } from "./voice/install";
import "@fontsource/cinzel/latin-500.css";
import "@fontsource/cinzel/latin-700.css";
import "@fontsource/alegreya-sans/latin-400.css";
import "@fontsource/alegreya-sans/latin-400-italic.css";
import "@fontsource/alegreya-sans/latin-700.css";
import "./styles.css";
import "./ui/phoneHud.css";
import "./ui/xbox.css";

// first, so that what goes wrong while starting is recorded too
installDiagnostics();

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
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      /* offline play is a nicety; the game runs without it */
    });
  });
}

applyFlags();
applyHudText();
applyPlatform();
installVoice();
const root = createRoot(document.getElementById("root")!, {
  // React only logs these; without this a television would be left with a blank screen
  onUncaughtError: (error) => crashed(error),
  onCaughtError: (error) => caught(error),
});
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
