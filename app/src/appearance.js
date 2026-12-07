"use strict";

/* Appearance popover in the top bar: skin, theme, language and the About entry.
 * Disclosure pattern: the trigger has aria-expanded; Esc, a click outside or tabbing
 * out closes it; Esc returns focus to the trigger. Inside each option group the
 * arrow keys move between choices. Skin/theme state lives in skin.js (window.W270Skin);
 * the language buttons are built by i18n.js into #lang-switch. #btn-about is wired elsewhere. */
(function () {
  function init() {
    const trigger = document.getElementById("btn-appearance");
    const pop = document.getElementById("appearance-menu");
    if (!trigger || !pop || !window.W270Skin) return;
    const S = window.W270Skin;

    function sync() {
      for (const b of pop.querySelectorAll("[data-skin-choice]")) b.setAttribute("aria-pressed", String(b.dataset.skinChoice === S.skin));
      for (const b of pop.querySelectorAll("[data-theme-choice]")) b.setAttribute("aria-pressed", String(b.dataset.themeChoice === S.theme));
    }

    const isOpen = () => !pop.hidden;
    function open() {
      sync();
      pop.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
      const first = pop.querySelector('[aria-pressed="true"]') || pop.querySelector("button");
      if (first) first.focus();
    }
    function close({ focus = false } = {}) {
      if (!isOpen()) return;
      pop.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
      if (focus) trigger.focus();
    }

    trigger.addEventListener("click", () => (isOpen() ? close() : open()));

    pop.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.skinChoice) { S.setSkin(b.dataset.skinChoice); sync(); }
      else if (b.dataset.themeChoice) { S.setTheme(b.dataset.themeChoice); sync(); }
      else if (b.id === "btn-about") close({ focus: true }); // the About dialog then returns focus to the trigger
    });

    // arrow keys within a group (skin / theme / language)
    pop.addEventListener("keydown", (e) => {
      const keys = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1, Home: "first", End: "last" };
      const step = keys[e.key];
      const group = e.target.closest('[role="group"]');
      if (step === undefined || !group) return;
      const items = [...group.querySelectorAll("button")];
      const i = items.indexOf(e.target);
      if (i < 0) return;
      e.preventDefault();
      const to = step === "first" ? 0 : step === "last" ? items.length - 1 : (i + step + items.length) % items.length;
      items[to].focus();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && isOpen()) {
        e.preventDefault();
        close({ focus: true });
      }
    });
    document.addEventListener("pointerdown", (e) => {
      if (isOpen() && !pop.contains(e.target) && !trigger.contains(e.target)) close();
    });
    pop.addEventListener("focusout", (e) => {
      if (e.relatedTarget && !pop.contains(e.relatedTarget) && e.relatedTarget !== trigger) close();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
