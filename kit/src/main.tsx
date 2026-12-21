import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/jetbrains-mono";
import "@fontsource-variable/noto-sans";
import "./styles/tokens.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { bootPreferences } from "./state/preferences";
import { isExtensionRuntime, resolveAssetUrl } from "./utils/assets";

import { getToolBySlug } from "./tools/registry";
if (location.pathname === "/" && /^#[a-z0-9-]+$/.test(location.hash)) {
  const key = location.hash.slice(1);
  const path = getToolBySlug(key)
    ? "/tools/" + key + "/"
    : key === "home"
      ? "/"
      : key === "all"
        ? "/tools/"
        : [
              "recent",
              "favorites",
              "about",
              "images",
              "pdf",
              "data",
              "text",
              "design",
              "developer",
              "media",
              "utilities",
              "business",
              "social",
              "security",
              "files",
            ].includes(key)
          ? "/" + key + "/"
          : "/classic/#" + key;
  if (path.startsWith("/classic/")) location.replace(path);
  else history.replaceState(null, "", path);
}
bootPreferences();

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
