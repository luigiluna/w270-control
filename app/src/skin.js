"use strict";

/* Skin + theme bootstrap. Loaded synchronously in <head> (the CSP forbids inline scripts)
 * so the saved look is on <html> before the first paint.
 *   data-skin  = "lilac" (default) | "classic"
 *   data-theme = "dark" | "light"; absent = follow the system (prefers-color-scheme)
 * appearance.js changes them through window.W270Skin. */
(function () {
  const SKIN_KEY = "w270.skin";
  const THEME_KEY = "w270.theme";
  const SKINS = ["lilac", "classic"];
  const THEMES = ["system", "dark", "light"];
  const root = document.documentElement;

  function read(key, allowed, fallback) {
    try {
      const v = localStorage.getItem(key);
      if (allowed.includes(v)) return v;
    } catch {}
    return fallback;
  }
  function write(key, v) {
    try { localStorage.setItem(key, v); } catch {}
  }

  function applySkin(skin) {
    root.dataset.skin = SKINS.includes(skin) ? skin : SKINS[0];
  }
  function applyTheme(theme) {
    if (theme === "dark" || theme === "light") root.dataset.theme = theme;
    else delete root.dataset.theme;
  }

  applySkin(read(SKIN_KEY, SKINS, SKINS[0]));
  applyTheme(read(THEME_KEY, THEMES, "system"));

  window.W270Skin = {
    SKINS,
    THEMES,
    get skin() { return root.dataset.skin; },
    get theme() { return root.dataset.theme || "system"; },
    setSkin(skin, { persist = true } = {}) {
      applySkin(skin);
      if (persist) write(SKIN_KEY, root.dataset.skin);
    },
    setTheme(theme, { persist = true } = {}) {
      if (!THEMES.includes(theme)) theme = "system";
      applyTheme(theme);
      if (persist) write(THEME_KEY, theme);
    },
  };
})();
