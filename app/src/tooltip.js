"use strict";

/* ============================================================
 * Tooltips — one shared floating bubble, driven by event delegation.
 *
 * Markup:  <button type="button" class="info" data-tip="tip.key"
 *                  data-i18n-aria-label="common.moreInfo"></button>
 *          (the "i" icon is added automatically to empty .info buttons)
 *
 * Any element with data-tip="i18n.key" is a trigger, including ones that
 * main.js builds later. Opens on hover (after a short delay) or keyboard focus;
 * a click pins/unpins it (touch, touchpad), unless the element has
 * data-tip-mode="hover" because clicking it already does something else.
 * Esc, a click outside, scroll, resize and tab changes close it.
 *
 * No Popover API / CSS anchor positioning: older WebKitGTK lacks them.
 * ============================================================ */
(function () {
  const tr = (k) => (window.t ? window.t(k) : k);
  const OPEN_DELAY = 250;
  const GAP = 8; // between trigger and bubble
  const MARGIN = 8; // from the window edge
  const ICON =
    '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">' +
    '<circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="1.4"/>' +
    '<circle cx="8" cy="4.9" r="1" fill="currentColor"/>' +
    '<path d="M8 7.2v4.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

  let tip = null;
  let current = null; // trigger the bubble belongs to
  let pinned = false;
  let openTimer = 0;

  function ensureTip() {
    if (tip) return tip;
    tip = document.createElement("div");
    tip.id = "tip";
    tip.setAttribute("role", "tooltip");
    tip.hidden = true;
    document.body.append(tip);
    return tip;
  }

  // Adds the "i" icon (and a translated label) to empty .info buttons under root.
  function decorate(root = document) {
    const els = root.querySelectorAll ? root.querySelectorAll("button.info:not([data-tip-ready])") : [];
    for (const b of els) {
      b.dataset.tipReady = "";
      if (!b.firstElementChild) b.insertAdjacentHTML("afterbegin", ICON);
      if (!b.hasAttribute("aria-label") && !b.dataset.i18nAriaLabel) {
        b.dataset.i18nAriaLabel = "common.moreInfo";
        b.setAttribute("aria-label", tr("common.moreInfo"));
      }
    }
  }

  const triggerOf = (el) => (el && el.closest ? el.closest("[data-tip]") : null);
  const clickPins = (el) => el.dataset.tipMode !== "hover";

  function place() {
    if (!current || !current.isConnected) return hide();
    const r = current.getBoundingClientRect();
    if (!r.width && !r.height) return hide(); // trigger got hidden (tab switch, re-render)
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    tip.style.left = "0px";
    tip.style.top = "0px";
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    let side = "below";
    let top = r.bottom + GAP;
    if (top + h > vh - MARGIN && r.top - GAP - h >= MARGIN) {
      side = "above";
      top = r.top - GAP - h;
    }
    top = Math.max(MARGIN, Math.min(top, vh - h - MARGIN));
    const cx = r.left + r.width / 2;
    const left = Math.max(MARGIN, Math.min(cx - w / 2, vw - w - MARGIN));
    tip.style.left = Math.round(left) + "px";
    tip.style.top = Math.round(top) + "px";
    tip.dataset.side = side;
    // arrow follows the trigger even when the bubble is clamped to the edge
    tip.style.setProperty("--arrow-x", Math.round(Math.max(12, Math.min(cx - left, w - 12))) + "px");
  }

  function show(el, { pin = false } = {}) {
    clearTimeout(openTimer);
    ensureTip();
    if (current && current !== el) current.removeAttribute("aria-describedby");
    current = el;
    pinned = pin;
    tip.textContent = tr(el.dataset.tip);
    tip.hidden = false;
    tip.classList.remove("show");
    place();
    if (!current) return;
    el.setAttribute("aria-describedby", "tip");
    if (pin) el.setAttribute("aria-expanded", "true");
    // next frame so the fade-in transition runs
    requestAnimationFrame(() => tip && !tip.hidden && tip.classList.add("show"));
  }

  function hide() {
    clearTimeout(openTimer);
    if (current) {
      current.removeAttribute("aria-describedby");
      if (current.hasAttribute("aria-expanded")) current.setAttribute("aria-expanded", "false");
    }
    current = null;
    pinned = false;
    if (tip) {
      tip.classList.remove("show");
      tip.hidden = true;
    }
  }

  function schedule(el) {
    clearTimeout(openTimer);
    openTimer = setTimeout(() => el.isConnected && show(el), OPEN_DELAY);
  }

  /* ---------- hover ---------- */
  document.addEventListener("pointerover", (e) => {
    if (e.pointerType && e.pointerType !== "mouse") return; // touch uses click-to-pin
    const el = triggerOf(e.target);
    if (!el || pinned) return;
    if (el === current) return clearTimeout(openTimer);
    if (current) show(el); // moving between triggers: switch without waiting
    else schedule(el);
  });
  document.addEventListener("pointerout", (e) => {
    if (e.pointerType && e.pointerType !== "mouse") return;
    const el = triggerOf(e.target);
    if (!el || el.contains(e.relatedTarget)) return;
    clearTimeout(openTimer);
    if (!pinned && el === current && document.activeElement !== el) hide();
  });

  /* ---------- keyboard focus ---------- */
  document.addEventListener("focusin", (e) => {
    const el = triggerOf(e.target);
    if (!el || el !== e.target) return;
    let kb = true;
    try { kb = el.matches(":focus-visible"); } catch {}
    if (kb && !(pinned && current === el)) show(el);
  });
  document.addEventListener("focusout", (e) => {
    if (current && e.target === current) hide();
  });

  /* ---------- click: pin / unpin, close outside ---------- */
  document.addEventListener("click", (e) => {
    const el = triggerOf(e.target);
    if (el && clickPins(el)) {
      if (pinned && current === el) hide();
      else show(el, { pin: true });
      return;
    }
    if (e.target.closest && e.target.closest('[role="tab"]')) return hide();
    if (current && !(el && el === current)) {
      if (pinned || !el) hide();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (!current) return;
    if (e.key === "Escape") {
      hide();
    } else if (e.target.closest && e.target.closest('[role="tablist"]')) {
      hide();
    }
  }, true);

  window.addEventListener("scroll", () => current && hide(), true);
  window.addEventListener("resize", () => current && hide());
  window.addEventListener("blur", () => current && !pinned && hide());

  /* ---------- language ---------- */
  function retranslate() {
    decorate(document);
    if (!current) return;
    if (!current.isConnected) return hide();
    tip.textContent = tr(current.dataset.tip);
    place();
  }
  if (window.I18N) {
    // run after main.js's own listener has re-rendered its markup
    I18N.onChange(() => requestAnimationFrame(retranslate));
  }

  // decorate .info buttons that main.js creates later
  function watch() {
    decorate(document);
    new MutationObserver((muts) => {
      for (const m of muts) for (const n of m.addedNodes) if (n.nodeType === 1) decorate(n.parentNode || n);
      if (current && !current.isConnected) hide();
    }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch);
  else watch();

  window.Tooltip = { show, hide, decorate };
})();
