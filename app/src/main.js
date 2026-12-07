"use strict";

/* ============================================================
 * Backend bridge (Tauri) — with a demo backend for the browser
 * ============================================================ */
const TAURI = window.__TAURI__;
const DEMO = !TAURI;
const invoke = DEMO ? demoInvoke : TAURI.core.invoke;
const listen = DEMO ? demoListen : TAURI.event.listen;

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
// i18n.js is loaded first and defines window.t; fall back to the key if it is missing
const t = window.t || ((k) => k);

const state = {
  info: null,
  settings: null,
  presets: [],
  presetSource: "",
  custom: loadCustom(),
  curves: [],
  savedCurves: [],
};

/* ============================ UI helpers ============================ */
let toastTimer;
// action = { label, onClick } adds a button (e.g. "Undo"); the toast then stays while hovered or focused
function toast(msg, isErr = false, ms = isErr ? 5000 : 1800, action = null) {
  const el = $("#toast");
  el.replaceChildren(Object.assign(document.createElement("span"), { className: "toast-msg", textContent: msg }));
  if (action) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "toast-action";
    b.textContent = action.label;
    b.onclick = () => {
      hideToast();
      action.onClick();
    };
    el.append(b);
  }
  el.classList.toggle("err", isErr);
  el.classList.toggle("has-action", !!action);
  el.setAttribute("role", isErr ? "alert" : "status");
  el.classList.add("show");
  el.dataset.ms = ms;
  armToast(ms);
}
function armToast(ms) {
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, ms);
}
function hideToast() {
  clearTimeout(toastTimer);
  const el = $("#toast");
  // don't strand keyboard focus on a button that is about to vanish
  if (el.contains(document.activeElement)) document.activeElement.blur();
  el.classList.remove("show");
}
{
  const el = $("#toast");
  const pause = () => el.classList.contains("has-action") && clearTimeout(toastTimer);
  const resume = () => el.classList.contains("show") && el.classList.contains("has-action") && !el.matches(":hover, :focus-within") && armToast(2500);
  el.addEventListener("mouseenter", pause);
  el.addEventListener("focusin", pause);
  el.addEventListener("mouseleave", resume);
  el.addEventListener("focusout", () => setTimeout(resume));
  el.addEventListener("keydown", (e) => e.key === "Escape" && hideToast());
}

// for screen readers: the inline "Saved" indicators are aria-hidden
function announce(msg) {
  const el = $("#sr-status");
  el.textContent = "";
  setTimeout(() => (el.textContent = msg), 50);
}

// "Saving…" (while .sending) → "Saved ✓" for a moment → fades out
const savedTimers = new WeakMap();
function flashSaved(card, what) {
  clearTimeout(savedTimers.get(card));
  card.classList.add("saved", "saved-show");
  savedTimers.set(card, setTimeout(() => {
    card.classList.remove("saved-show");
    savedTimers.set(card, setTimeout(() => card.classList.remove("saved"), 400));
  }, 1500));
  if (what) announce(t("saved.sr", { what }));
}
$$(".sync").forEach((s) => s.insertAdjacentHTML("beforeend", `<span class="sync-done"><span class="sync-check" aria-hidden="true">✓</span> <span data-i18n="saved">Saved</span></span>`));

/* Backend errors → human messages. Strings come from ble.rs, lib.rs and ffb.rs (plus btleplug/OS
   text passed through); anything unknown is shown as-is. */
const ERRORS = [
  [/^usb-not-found$/, "sim.noUsb"],
  [/^No Bluetooth adapter found/i, "err.noAdapter"],
  [/powered off|radio is (off|disabled)|adapter is (off|not powered)|bluetooth is (off|disabled)/i, "err.btOff"],
  [/^Wheel not found/i, "err.notFound"],
  [/^Could not connect/i, "err.connect"],
  [/characteristic \(ffe\d\) not found/i, "err.notW270"],
  [/^The wheel did not answer/i, "err.noAnswer"],
  [/^Wheel not connected/i, "err.notConnected"],
  [/^The connection to the wheel dropped/i, "err.dropped"],
  [/^(Unexpected reply|Invalid state reply)/i, "err.badReply"],
  [/^Simulation is off/i, "err.simOff"],
  [/no free force feedback slots/i, "err.ffbSlots"],
  [/^USB: (.*)$/s, "err.usb"],
  [/timed? ?out/i, "err.timeout"],
  [/permission denied|access (is )?denied|not permitted|unauthori[sz]ed/i, "err.permission"],
];
function errMsg(e) {
  const raw = String(e?.message ?? e);
  for (const [re, key] of ERRORS) {
    const m = raw.match(re);
    if (m) return t(key, { detail: m[1] ?? raw });
  }
  return raw;
}

function dialog({ title, body = "", input = null, placeholder = "", ok = t("common.ok"), danger = false }) {
  const d = $("#dlg");
  $("#dlg-title").textContent = title;
  $("#dlg-body").textContent = body;
  const inp = $("#dlg-input");
  inp.hidden = input === null;
  inp.required = !inp.hidden; // empty names can't be confirmed
  inp.value = input ?? "";
  inp.placeholder = placeholder;
  const okBtn = $("#dlg-ok");
  okBtn.textContent = ok;
  okBtn.classList.toggle("primary", !danger);
  okBtn.classList.toggle("danger", danger);
  // returnValue survives between openings; Esc doesn't reset it, so a previous "ok" would leak through
  d.returnValue = "";
  d.showModal();
  if (!inp.hidden) setTimeout(() => inp.focus(), 30);
  else $("#dlg-cancel").focus(); // safest default for confirmations
  return new Promise((res) => {
    d.addEventListener("close", () => res(d.returnValue === "ok" ? (inp.hidden ? true : inp.value.trim()) : null), { once: true });
  });
}

async function call(cmd, args, okMsg) {
  try {
    const r = await invoke(cmd, args);
    if (okMsg) toast(okMsg);
    return r;
  } catch (e) {
    toast(errMsg(e), true);
    throw e;
  }
}

// Marks an element busy while a (slow, ~0.3–1 s) BLE command runs.
async function withBusy(el, fn, cls = "sending") {
  el.dataset.busy = (+el.dataset.busy || 0) + 1;
  el.classList.add(cls);
  el.setAttribute("aria-busy", "true");
  try {
    return await fn();
  } finally {
    el.dataset.busy = +el.dataset.busy - 1;
    if (+el.dataset.busy <= 0) {
      el.classList.remove(cls);
      el.removeAttribute("aria-busy");
    }
  }
}

function setRangeFill(el) {
  const p = ((el.value - el.min) / (el.max - el.min)) * 100;
  el.style.setProperty("--p", p + "%");
  el.setAttribute("aria-valuetext", el.id === "angle" ? t("rot.valuetext", { v: el.value }) : t("common.percent", { v: el.value }));
}

// name/meta may be plain strings or functions (re-evaluated when the language changes)
let connView = ["", () => t("conn.disconnected"), () => t("conn.none")];
function setConn(kind, name, meta) {
  connView = [kind, name, meta];
  renderConn();
}
function renderConn() {
  const [kind, name, meta] = connView;
  const txt = (v) => (typeof v === "function" ? v() : v);
  $("#conn-dot").className = "dot " + (kind || "");
  $("#conn-name").textContent = txt(name);
  $("#conn-meta").textContent = txt(meta);
  $("#btn-disconnect").hidden = kind !== "on";
  $("#conn-info").hidden = kind !== "on";
}
const setDisconnected = () => setConn("", () => t("conn.disconnected"), () => t("conn.none"));

let scanStatus = ["", false];
function setScanStatus(msg, isErr = false) {
  scanStatus = [msg, isErr];
  const el = $("#scan-status");
  el.textContent = typeof msg === "function" ? msg() : msg;
  el.classList.toggle("err", isErr);
}

/* ============================ Connect ============================ */
$("#btn-scan").addEventListener("click", () => scan());

// last wheel that connected, so the next start can skip the search
const LAST_KEY = "w270.lastWheel";
function loadLast() {
  try {
    const v = JSON.parse(localStorage.getItem(LAST_KEY) || "null");
    return v && v.id ? v : null;
  } catch {
    return null;
  }
}
function saveLast(v) {
  try {
    localStorage.setItem(LAST_KEY, JSON.stringify(v));
  } catch {}
}
const shortName = (n) => String(n || "").replace(/^FFB WHEEL\s*/i, "") || n;
function renderLast() {
  const last = loadLast();
  $("#btn-last").hidden = !last;
  if (last) $("#btn-last-label").textContent = t("last.connect", { name: shortName(last.name) });
  // one primary action at a time
  $("#btn-scan").classList.toggle("primary", !last);
}
$("#btn-last").addEventListener("click", connectLast);

function setConnectBusy(on, btn) {
  for (const b of [$("#btn-last"), $("#btn-scan")]) b.disabled = on;
  btn?.classList.toggle("is-busy", on);
}

// Connect straight to the remembered id. The OS may not know the device until a scan has seen it
// ("Wheel not found — please scan again"), so on failure search and pick that id automatically.
async function connectLast() {
  const last = loadLast();
  if (!last) return;
  const btn = $("#btn-last");
  setConnectBusy(true, btn);
  $("#found").innerHTML = "";
  setScanStatus(() => t("conn.connecting"));
  let ok = false;
  try {
    ok = await connect(last.id, { quiet: true });
  } finally {
    setConnectBusy(false, btn);
  }
  if (!ok) await scan({ preferId: last.id, msg: () => t("last.failed", { name: last.name }) });
}

async function scan({ preferId = null, msg = null } = {}) {
  const btn = $("#btn-scan");
  setConnectBusy(true, btn);
  $("#found").innerHTML = "";
  setScanStatus(msg || (() => t("connect.scanning")));
  setConn("busy", () => t("conn.searching"), "Bluetooth");
  try {
    const list = await invoke("scan");
    if (!list.length) {
      setScanStatus(() => t("connect.none"));
      setDisconnected();
      $("#connect-help").open = true;
      return;
    }
    const preferred = preferId && list.find((d) => d.id === preferId);
    setScanStatus(() => t(list.length === 1 || preferred ? "conn.connecting" : "connect.pick"));
    for (const d of list) {
      const li = document.createElement("li");
      li.innerHTML = `<div><b></b><div class="muted small"></div></div><button type="button" class="btn primary" data-i18n="connect.connect"></button>`;
      li.querySelector("b").textContent = d.name;
      li.querySelector(".small").textContent = d.id + (d.rssi != null ? ` · ${d.rssi} dBm` : "");
      li.querySelector("button").onclick = () => connect(d.id);
      I18N.apply(li);
      $("#found").append(li);
    }
    if (preferred || list.length === 1) await connect((preferred || list[0]).id);
  } catch (e) {
    setScanStatus(() => errMsg(e), true);
    setDisconnected();
    $("#connect-help").open = true;
  } finally {
    setConnectBusy(false, btn);
  }
}

// quiet: the caller handles a failure (no error status/toast); returns whether it connected
async function connect(id, { quiet = false } = {}) {
  setConn("busy", () => t("conn.connecting"), id);
  $$("#found button").forEach((b) => (b.disabled = true));
  try {
    const info = await invoke("connect", { id });
    saveLast({ id, name: shortName(info.name) });
    onConnected(info);
    return true;
  } catch (e) {
    setDisconnected();
    if (!quiet) {
      setScanStatus(() => errMsg(e), true);
      toast(errMsg(e), true);
    }
    return false;
  } finally {
    $$("#found button").forEach((b) => (b.disabled = false));
  }
}

const MODES = [1, 2, 5, 8, 10, 11]; // labels live in i18n.js as mode.<n>
const modeName = (m) => (MODES.includes(m) ? t("mode." + m) : t("conn.mode", { n: m }));

function onConnected(info) {
  state.info = info;
  state.curves = info.curves.map((c) => c.map((p) => [...p]));
  state.savedCurves = info.curves.map((c) => c.map((p) => [...p]));
  const fw = "FW 0x" + info.state.firmware.toString(16).padStart(2, "0");
  setConn("on", info.name.replace(/^FFB WHEEL\s*/i, "") || info.name, () => `${modeName(info.state.mode)} · ${fw}`);
  $("#view-connect").hidden = true;
  $("#view-app").hidden = false;
  showSettings(info.settings);
  renderPedals();
  renderPresets();
}

$("#btn-disconnect").addEventListener("click", async () => {
  await stopLive();
  await stopSim();
  await invoke("disconnect").catch(() => {});
  backToConnect(() => t("conn.byUser"));
});

function backToConnect(msg) {
  state.info = null;
  liveOn = false; // the device is gone; don't send test_mode off later
  stopSim(); // USB is a separate link, so release it explicitly
  selectTab("settings", { silent: true }); // a reconnect must not land on "Live test" with test mode off
  $("#view-app").hidden = true;
  $("#view-connect").hidden = false;
  $("#found").innerHTML = "";
  setScanStatus(msg || "");
  setDisconnected();
  renderLast();
}

listen("disconnected", () => {
  if (!state.info) return;
  backToConnect(() => t("conn.lost"));
  toast(t("conn.lostToast"), true);
});

/* ============================ Tabs ============================ */
let currentTab = "settings";
async function selectTab(name, { silent = false, focus = false } = {}) {
  if (name === currentTab) return;
  const prev = currentTab;
  currentTab = name;
  $$(".tab").forEach((x) => {
    const on = x.dataset.tab === name;
    x.classList.toggle("active", on);
    x.setAttribute("aria-selected", on);
    x.tabIndex = on ? 0 : -1;
    if (on && focus) x.focus();
  });
  $$(".tabpane").forEach((p) => p.classList.toggle("active", p.id === "tab-" + name));
  if (prev === "settings") stopSim();
  if (silent) return;
  if (prev === "live") await stopLive();
  if (name === "live") await startLive();
  if (name === "presets") renderPresets();
}
$$(".tab").forEach((tb) => tb.addEventListener("click", () => selectTab(tb.dataset.tab)));
$(".tabs").addEventListener("keydown", (e) => {
  const tabs = $$(".tab");
  const i = tabs.findIndex((x) => x.dataset.tab === currentTab);
  const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  selectTab(tabs[(to + tabs.length) % tabs.length].dataset.tab, { focus: true });
});

/* ============================ Settings ============================ */
const GAUGE_LEN = 443; // length of the gauge arc (r=100, ~254°); the 90° ticks in index.html assume it
const gaugeFill = $("#gauge-fill");
gaugeFill.style.strokeDasharray = GAUGE_LEN;

function drawAngle(a) {
  $("#angle-value").textContent = a;
  const f = (a - 90) / (1080 - 90);
  gaugeFill.style.strokeDashoffset = GAUGE_LEN * (1 - Math.max(0.02, f));
  $$("#angle-chips button").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.v === +a));
}

function showSettings(s) {
  state.settings = { ...s };
  const set = (id, v) => {
    const el = $("#" + id);
    el.value = v;
    setRangeFill(el);
    const out = $("#" + id + "-out");
    if (out) out.textContent = v;
  };
  set("angle", s.angle);
  drawAngle(s.angle);
  set("ffb", s.ffb);
  $("#reverse").checked = s.reverse;
  for (const k of ["spring", "damper", "friction", "inertia"]) set(k, s[k]);
  renderProfileChip();
  syncSim(); // reverse may have changed (factory reset, failed write): pause or resume effects
}

// On a failed write the controls snap back to what the wheel still has.
function revertSettings() {
  if (state.settings) showSettings(state.settings);
}

const angleEl = $("#angle");
angleEl.addEventListener("input", () => {
  setRangeFill(angleEl);
  drawAngle(angleEl.value);
});
angleEl.addEventListener("change", () => sendAngle(+angleEl.value));
$$("#angle-chips button").forEach((b) =>
  b.addEventListener("click", () => {
    angleEl.value = b.dataset.v;
    setRangeFill(angleEl);
    drawAngle(b.dataset.v);
    sendAngle(+b.dataset.v);
  })
);

async function sendAngle(a) {
  try {
    await withBusy($("#card-rotation"), () => call("set_angle", { angle: a }));
    state.settings.angle = a;
    flashSaved($("#card-rotation"), t("rot.toast", { v: a }));
    renderProfileChip();
  } catch {
    revertSettings();
  }
}

for (const id of ["ffb", "spring", "damper", "friction", "inertia"]) {
  const el = $("#" + id);
  el.addEventListener("input", () => {
    setRangeFill(el);
    $("#" + id + "-out").textContent = el.value;
  });
  el.addEventListener("change", () => (id === "ffb" ? sendFfb() : sendForces()));
}
// Reverse flips every force, including the ones the wheel computes from its own position
// (spring, damper, friction, inertia). Flipped, those push away from center instead of toward it,
// so the rim runs to the end stop at full force. Confirm first, and keep the simulation from
// playing them while reverse is on.
$("#reverse").addEventListener("change", async (e) => {
  if (e.target.checked) {
    const ok = await dialog({ title: t("reverse.title"), body: t("reverse.body"), ok: t("reverse.ok"), danger: true });
    if (!ok) {
      e.target.checked = false;
      return;
    }
    await syncSim(true); // stop them before the wheel flips them
  }
  await sendFfb();
  await syncSim(); // resume them if reverse ended up off (turned off, or the write failed)
});

async function sendFfb() {
  const ffb = +$("#ffb").value;
  const reverse = $("#reverse").checked;
  try {
    await withBusy($("#card-ffb"), () => call("set_ffb", { ffb, reverse }));
    Object.assign(state.settings, { ffb, reverse });
    flashSaved($("#card-ffb"), t(reverse ? "ffb.toastReversed" : "ffb.toast", { v: ffb }));
    renderProfileChip();
  } catch {
    revertSettings();
  }
}

async function sendForces() {
  const forces = Object.fromEntries(["spring", "damper", "friction", "inertia"].map((k) => [k, +$("#" + k).value]));
  try {
    await withBusy($("#card-forces"), () => call("set_forces", { forces }));
    Object.assign(state.settings, forces);
    flashSaved($("#card-forces"), t("fx.toast"));
    renderProfileChip();
  } catch {
    revertSettings();
  }
}

$("#btn-reset").addEventListener("click", async () => {
  const ok = await dialog({ title: t("reset.title"), body: t("reset.body"), ok: t("reset.ok"), danger: true });
  if (!ok) return;
  const btn = $("#btn-reset");
  btn.disabled = true;
  try {
    const info = await withBusy(btn, () => call("factory_reset", undefined, t("reset.toast")), "is-busy");
    setActiveProfile(null); // factory values aren't a profile
    onConnected(info);
  } catch {
    /* toast already shown */
  } finally {
    btn.disabled = false;
  }
});

$("#btn-save-custom").addEventListener("click", async () => {
  const name = await dialog({ title: t("save.title"), body: t("save.body"), input: "", placeholder: t("save.placeholder"), ok: t("save.ok") });
  if (!name) return;
  const id = "c" + Date.now();
  state.custom.push({ id, name, settings: { ...state.settings } });
  saveCustom();
  setActiveProfile({ id, name, settings: { ...state.settings } });
  toast(t("save.toast", { name }));
  renderPresets(false);
});

/* ============================ Simulation ============================ */
// The settings above are gains for the effects a game sends over USB; without a game there is
// nothing to feel. The backend plays the game's part (HID PID, see ffb.rs) while this is on.
// fx: what the user picked; running: what the wheel is actually playing right now
const sim = { on: false, fx: new Set(["spring", "damper", "friction", "inertia"]), running: new Set(), strength: loadSimStrength() };
function loadSimStrength() {
  const v = parseInt(localStorage.getItem("w270.simStrength"), 10);
  return v >= 10 && v <= 100 ? v : 60; // full strength felt much harsher than games
}
// effects the wheel derives from its own position; unstable when the force is reversed
const POSITIONAL = ["spring", "damper", "friction", "inertia"];
const isReversed = () => !!state.settings?.reverse;
const simWanted = (reversed = isReversed()) => [...sim.fx].filter((fx) => !(reversed && POSITIONAL.includes(fx)));
const simRunningStatus = () => setSimStatus(isReversed() ? "sim.reversePaused" : "sim.running");
let simStatus = ["sim.off", null, false];

function setSimStatus(key, vars = null, isErr = false) {
  simStatus = [key, vars, isErr];
  const el = $("#sim-status");
  el.textContent = t(key, vars || undefined);
  el.classList.toggle("err", isErr);
}

const SIM_TRIED_KEY = "w270.simTried";
function simTried() {
  try {
    return localStorage.getItem(SIM_TRIED_KEY) === "1";
  } catch {
    return true; // no storage: don't nag every time
  }
}
function renderSim() {
  $("#sim-on").checked = sim.on;
  $("#card-sim").classList.toggle("running", sim.on);
  // a soft pulse invites a first try; it stops for good once the simulation has run once
  $("#card-sim").classList.toggle("sim-invite", !sim.on && !simTried());
  $$("#sim-fx button").forEach((b) => {
    b.setAttribute("aria-pressed", sim.fx.has(b.dataset.fx));
    b.disabled = isReversed() && POSITIONAL.includes(b.dataset.fx);
  });
  $$(".sim-kick button").forEach((b) => (b.disabled = !sim.on));
  // "● Simulating" in the card head, plus a dot on the Settings tab (described by the same text)
  $("#sim-live").hidden = !sim.on;
  const tabBtn = $("#tabbtn-settings");
  tabBtn.classList.toggle("sim-on", sim.on);
  if (sim.on) tabBtn.setAttribute("aria-describedby", "sim-live");
  else tabBtn.removeAttribute("aria-describedby");
}

const simErr = errMsg; // maps "usb-not-found" and the other known backend errors

async function startSim() {
  const sw = $("#sim-on");
  sw.disabled = true;
  setSimStatus("sim.starting");
  try {
    const effects = simWanted();
    await invoke("sim_start", { effects, strength: sim.strength });
    sim.on = true;
    try {
      localStorage.setItem(SIM_TRIED_KEY, "1");
    } catch {}
    sim.running = new Set(effects);
    // the user left the tab or disconnected while it was starting
    if (currentTab !== "settings" || !state.info) return stopSim();
    simRunningStatus();
  } catch (e) {
    sim.on = false;
    setSimStatus("sim.error", { err: simErr(e) }, true);
  } finally {
    sw.disabled = false;
    renderSim();
  }
}

async function stopSim() {
  if (!sim.on) return;
  sim.on = false;
  sim.running.clear();
  renderSim();
  setSimStatus("sim.off");
  await invoke("sim_stop").catch(() => {});
}

// a failed USB write (cable pulled, game took over) ends the run instead of leaving a stale switch
async function simFailed(e) {
  await stopSim();
  setSimStatus("sim.error", { err: simErr(e) }, true);
}

$("#sim-on").addEventListener("change", (e) => (e.target.checked ? startSim() : stopSim()));

// Brings what the wheel plays in line with the user's picks and the reverse setting.
async function syncSim(reversed = isReversed()) {
  renderSim();
  if (!sim.on) return;
  const want = new Set(simWanted(reversed));
  try {
    for (const fx of [...POSITIONAL, "vibration"]) {
      if (want.has(fx) === sim.running.has(fx)) continue;
      await invoke("sim_effect", { effect: fx, on: want.has(fx) });
      want.has(fx) ? sim.running.add(fx) : sim.running.delete(fx);
    }
    setSimStatus(reversed ? "sim.reversePaused" : "sim.running");
  } catch (e) {
    await simFailed(e);
  }
}

$$("#sim-fx button").forEach((b) =>
  b.addEventListener("click", () => {
    const fx = b.dataset.fx;
    sim.fx.has(fx) ? sim.fx.delete(fx) : sim.fx.add(fx);
    syncSim(); // when off, the pick is remembered for the next start
  })
);

// Intensity: applied live while dragging, one USB update in flight at a time
const simStrengthEl = $("#sim-strength");
let strengthSending = false, strengthDirty = false;
async function sendSimStrength() {
  if (!sim.on) return;
  if (strengthSending) return void (strengthDirty = true);
  strengthSending = true;
  try {
    do {
      strengthDirty = false;
      await invoke("sim_strength", { strength: sim.strength });
    } while (strengthDirty && sim.on);
  } catch (e) {
    simFailed(e);
  } finally {
    strengthSending = false;
  }
}
const SIM_STRENGTH_WARN = 80; // above this the rim can jerk hard
function showSimStrength() {
  simStrengthEl.value = sim.strength;
  $("#sim-strength-out").textContent = sim.strength;
  setRangeFill(simStrengthEl);
  const hot = sim.strength > SIM_STRENGTH_WARN;
  $("#card-sim").classList.toggle("strength-hot", hot);
  $("#sim-strength-warn").hidden = !hot;
}
simStrengthEl.addEventListener("input", () => {
  sim.strength = +simStrengthEl.value;
  showSimStrength();
  sendSimStrength();
});
simStrengthEl.addEventListener("change", () => {
  try {
    localStorage.setItem("w270.simStrength", sim.strength);
  } catch {}
});
showSimStrength();

$$(".sim-kick button").forEach((b) =>
  b.addEventListener("click", () => invoke("sim_kick", { dir: +b.dataset.dir }).catch(simFailed))
);

renderSim();
setSimStatus(...simStatus);

/* ============================ Presets ============================ */
function loadCustom() {
  try {
    return JSON.parse(localStorage.getItem("w270.custom") || "[]");
  } catch {
    return [];
  }
}
function saveCustom() {
  try {
    localStorage.setItem("w270.custom", JSON.stringify(state.custom));
  } catch {}
}

let presetsLoading = null;
function loadPresets() {
  // boot and the first render may both ask; share one request (the online fetch can take ~10 s)
  presetsLoading ||= (async () => {
    try {
      const r = await invoke("load_presets");
      state.presets = r.presets;
      state.presetSource = r.source;
    } catch (e) {
      state.presets = [];
      state.presetSource = "error";
    } finally {
      presetsLoading = null;
    }
  })();
  return presetsLoading;
}

const SAME_KEYS = ["angle", "ffb", "reverse", "spring", "damper", "friction", "inertia"];
const sameSettings = (a, b) => a && b && SAME_KEYS.every((k) => a[k] === b[k]);

// Card = container > [apply button covering the card] + [delete/duplicate button] (no nested interactive elements)
function presetCard(p, custom) {
  const card = document.createElement("div");
  card.className = "preset" + (custom ? " custom" : "");
  if (p.image) card.style.backgroundImage = `url("${p.image}")`;
  const s = p.settings;
  const apply = document.createElement("button");
  apply.type = "button";
  apply.className = "preset-apply";
  apply.setAttribute("aria-label", t("presets.applyLabel", { name: p.name }));
  apply.innerHTML = `<div class="name"></div><div class="vals"></div>`;
  apply.querySelector(".name").textContent = p.name;
  const vals = [`${s.angle}°`, `FFB ${s.ffb}`, `${t("fx.spring.short")} ${s.spring}`, `${t("fx.damper.short")} ${s.damper}`,
    `${t("fx.friction.short")} ${s.friction}`, `${t("fx.inertia.short")} ${s.inertia}`];
  if (s.reverse) vals.push(t("presets.reversed"));
  for (const v of vals) apply.querySelector(".vals").append(Object.assign(document.createElement("span"), { textContent: v }));
  // keep the values readable by screen readers too
  apply.setAttribute("aria-description", vals.join(", "));
  apply.onclick = () => applyPreset(p, card);
  card.append(apply);
  if (sameSettings(s, state.settings)) card.insertAdjacentHTML("beforeend", `<button type="button" class="current" data-tip="tip.current">${escapeHtml(t("presets.current"))}</button>`);
  card.insertAdjacentHTML("beforeend", `<span class="busy-chip"><span class="spinner"></span>${escapeHtml(t("presets.applying"))}</span>`);
  if (custom) {
    // "⋯" opens the shared #card-menu (outside the card): Rename · Update with current settings · Delete
    const more = document.createElement("button");
    more.type = "button";
    more.className = "del more";
    more.textContent = "⋯";
    more.dataset.id = p.id;
    more.title = t("menu.more", { name: p.name });
    more.setAttribute("aria-label", more.title);
    more.setAttribute("aria-haspopup", "menu");
    more.setAttribute("aria-expanded", "false");
    more.setAttribute("aria-controls", "card-menu");
    more.onclick = () => openCardMenu(more, p);
    card.append(more);
  } else {
    const dup = document.createElement("button");
    dup.type = "button";
    dup.className = "del dup";
    dup.innerHTML = `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 3.5v-.5a1.5 1.5 0 0 0-1.5-1.5H4A1.5 1.5 0 0 0 2.5 3v5A1.5 1.5 0 0 0 4 9.5h.5"/></svg>`;
    dup.title = t("presets.duplicate", { name: p.name });
    dup.setAttribute("aria-label", dup.title);
    dup.onclick = () => duplicatePreset(p);
    card.append(dup);
  }
  return card;
}

// Copies an official profile into "My profiles" (photo included); nothing is sent to the wheel
async function duplicatePreset(p) {
  const name = await dialog({
    title: t("duplicate.title"), body: t("duplicate.body"), input: t("duplicate.defaultName", { name: p.name }),
    placeholder: t("save.placeholder"), ok: t("duplicate.ok"),
  });
  if (!name) return;
  const copy = { id: "c" + Date.now(), name, settings: { ...p.settings } };
  if (p.image) copy.image = p.image;
  state.custom.push(copy);
  saveCustom();
  toast(t("duplicate.toast", { name }), false, 4500);
  renderPresets(false);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// Applies at once (no confirmation); the toast offers "Undo", which re-applies what the wheel had before.
async function applyPreset(p, card) {
  if (card.classList.contains("is-busy")) return;
  const prev = state.settings ? { ...state.settings } : null;
  const prevProfile = activeProfile;
  try {
    const r = await withBusy(card, () => call("apply_settings", { settings: p.settings }), "is-busy");
    setActiveProfile({ id: p.id, name: p.name, settings: { ...r } });
    showSettings(r);
    const action = prev && !sameSettings(prev, r) ? { label: t("undo.label"), onClick: () => undoApply(prev, prevProfile) } : null;
    toast(t("apply.toast", { name: p.name }), false, action ? 6000 : 1800, action);
  } catch {
    /* toast already shown */
  }
  renderPresets(false);
}

async function undoApply(prev, prevProfile) {
  toast(t("undo.working"), false, 15000);
  try {
    const r = await call("apply_settings", { settings: prev });
    setActiveProfile(prevProfile);
    showSettings(r);
    toast(t("undo.done"));
  } catch {
    /* toast already shown */
  }
  renderPresets(false);
}

/* ---- active profile: last profile applied/saved, shown as a chip in Settings ---- */
const PROFILE_KEY = "w270.profile";
let activeProfile = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null");
    return v && v.name && v.settings ? v : null;
  } catch {
    return null;
  }
})();
function setActiveProfile(p) {
  activeProfile = p ? { id: p.id, name: p.name, settings: { ...p.settings } } : null;
  try {
    if (activeProfile) localStorage.setItem(PROFILE_KEY, JSON.stringify(activeProfile));
    else localStorage.removeItem(PROFILE_KEY);
  } catch {}
  renderProfileChip();
}
function renderProfileChip() {
  const bar = $("#profile-bar");
  if (!bar) return;
  const p = activeProfile;
  bar.hidden = !p || !state.settings;
  if (bar.hidden) return;
  const modified = !sameSettings(p.settings, state.settings);
  const chip = $("#profile-chip");
  chip.textContent = t(modified ? "profile.chipModified" : "profile.chip", { name: p.name });
  chip.classList.toggle("modified", modified);
  chip.title = modified ? t("profile.modifiedHint") : "";
}

/* ---- "⋯" menu of custom profile cards ---- */
let menuFor = null; // { btn, p }
function openCardMenu(btn, p) {
  if (menuFor?.btn === btn) return closeCardMenu(true);
  closeCardMenu(false);
  const m = $("#card-menu");
  menuFor = { btn, p };
  m.setAttribute("aria-label", btn.title);
  m.hidden = false;
  const r = btn.getBoundingClientRect();
  const w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + "px";
  m.style.top = (r.bottom + 6 + h > innerHeight - 8 ? Math.max(8, r.top - h - 6) : r.bottom + 6) + "px";
  btn.setAttribute("aria-expanded", "true");
  btn.closest(".preset")?.classList.add("menu-open");
  m.querySelector("[role=menuitem]").focus();
}
function closeCardMenu(refocus = true) {
  if (!menuFor) return;
  const { btn } = menuFor;
  menuFor = null;
  $("#card-menu").hidden = true;
  btn.setAttribute("aria-expanded", "false");
  btn.closest(".preset")?.classList.remove("menu-open");
  if (refocus && btn.isConnected) btn.focus();
}
{
  const m = $("#card-menu");
  m.addEventListener("keydown", (e) => {
    const items = [...m.querySelectorAll("[role=menuitem]")];
    const i = items.indexOf(document.activeElement);
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[e.key];
    if (to !== undefined) {
      e.preventDefault();
      items[(to + items.length) % items.length].focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeCardMenu(true);
    } else if (e.key === "Tab") {
      closeCardMenu(false);
    }
  });
  m.addEventListener("click", (e) => {
    const item = e.target.closest("[role=menuitem]");
    if (!item || !menuFor) return;
    const { p } = menuFor;
    closeCardMenu(true);
    ({ rename: renameCustom, update: updateCustom, delete: deleteCustom })[item.dataset.act]?.(p);
  });
  document.addEventListener("pointerdown", (e) => menuFor && !m.contains(e.target) && !menuFor.btn.contains(e.target) && closeCardMenu(false));
  addEventListener("resize", () => closeCardMenu(false));
  addEventListener("scroll", () => closeCardMenu(false), true);
}

async function renameCustom(p) {
  const name = await dialog({ title: t("rename.title"), input: p.name, placeholder: t("save.placeholder"), ok: t("rename.ok") });
  if (!name || name === p.name) return;
  p.name = name;
  saveCustom();
  if (activeProfile?.id === p.id) setActiveProfile({ ...activeProfile, name });
  renderPresets(false);
}

async function updateCustom(p) {
  if (!state.settings) return;
  const ok = await dialog({ title: t("update.title", { name: p.name }), body: t("update.body", state.settings), ok: t("update.ok") });
  if (!ok) return;
  p.settings = { ...state.settings };
  saveCustom();
  setActiveProfile(p);
  toast(t("update.toast", { name: p.name }));
  renderPresets(false);
}

async function deleteCustom(p) {
  if (!(await dialog({ title: t("delete.title", { name: p.name }), body: t("delete.body"), ok: t("delete.ok"), danger: true }))) return;
  state.custom = state.custom.filter((c) => c.id !== p.id);
  saveCustom();
  renderPresets(false);
}

const SOURCE_KEYS = { online: "source.online", cache: "source.cache", bundled: "source.bundled", error: "source.error" };

// load=false only re-renders (language change, after save/delete) without asking the backend again
async function renderPresets(load = true) {
  const cg = $("#custom-grid");
  cg.innerHTML = "";
  if (!state.custom.length) cg.innerHTML = `<div class="empty">${escapeHtml(t("presets.empty"))}</div>`;
  state.custom.forEach((p) => cg.append(presetCard(p, true)));
  if (load && !state.presets.length) await loadPresets();
  const g = $("#preset-grid");
  g.innerHTML = "";
  state.presets.forEach((p) => g.append(presetCard(p, false)));
  if (!state.presets.length && state.presetSource) {
    g.innerHTML = `<div class="empty"><span>${escapeHtml(t("presets.loadError"))}</span><button type="button" class="btn">${escapeHtml(t("common.retry"))}</button></div>`;
    g.querySelector("button").onclick = () => renderPresets(true);
  }
  $("#preset-source").textContent = SOURCE_KEYS[state.presetSource] ? t(SOURCE_KEYS[state.presetSource]) : state.presetSource;
  if (SOURCE_KEYS[state.presetSource]) $("#preset-source").dataset.tip = "tip." + SOURCE_KEYS[state.presetSource];
  else delete $("#preset-source").dataset.tip;
}

/* ============================ Pedal curves ============================ */
const PEDALS = [
  { key: "pedal.throttle", color: "var(--gas)" },
  { key: "pedal.brake", color: "var(--brake)" },
  { key: "pedal.clutch", color: "var(--clutch)" },
];
const XMAX = 4095, YMAX = 65535;
const CURVE_PRESETS = {
  "curve.linear": [[0, 0], [1365, 21845], [2730, 43690], [4095, 65535]],
  "curve.progressive": [[0, 0], [1365, 9000], [2730, 30000], [4095, 65535]],
  "curve.aggressive": [[0, 0], [1365, 36000], [2730, 56000], [4095, 65535]],
  "curve.deadzone": [[205, 0], [1433, 21845], [2730, 43690], [4095, 65535]],
};
// plot is 0..100 in SVG units; the extra room on the left/bottom holds the axis labels
const CURVE_VB = [-13, -4, 117, 117]; // x, y, w, h (square: the SVG has aspect-ratio 1)
const curveDirty = (i) => JSON.stringify(state.curves[i]) !== JSON.stringify(state.savedCurves[i]);
// dot on the Pedals tab while any curve has unsaved changes
function updatePedalsDot() {
  const tab = $("#tabbtn-pedals");
  const dirty = state.curves.some((_, i) => curveDirty(i));
  tab.classList.toggle("pending", dirty);
  if (dirty) tab.setAttribute("aria-description", t("curve.unsavedTab"));
  else tab.removeAttribute("aria-description");
}

function renderPedals() {
  const grid = $("#pedal-grid");
  grid.innerHTML = "";
  PEDALS.forEach((ped, i) => {
    const pedName = t(ped.key);
    const card = document.createElement("div");
    card.className = "card pedal-card";
    card.innerHTML = `<div class="card-head"><h2></h2><span class="unsaved" hidden></span></div>
      <svg class="curve" viewBox="${CURVE_VB.join(" ")}" role="group"></svg><div class="pedal-actions"></div>`;
    card.querySelector("h2").textContent = pedName;
    card.querySelector(".unsaved").textContent = t("curve.unsaved");
    const svg = card.querySelector("svg");
    svg.setAttribute("aria-label", t("curve.label", { pedal: pedName }));
    const actions = card.querySelector(".pedal-actions");
    for (const [key, pts] of Object.entries(CURVE_PRESETS)) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn ghost";
      b.textContent = t(key);
      // hover/focus description; clicking still applies the curve
      if (key !== "curve.linear") Object.assign(b.dataset, { tip: "tip." + key, tipMode: "hover" });
      b.onclick = () => {
        state.curves[i] = pts.map((p) => [...p]);
        draw();
      };
      actions.append(b);
    }
    const discard = document.createElement("button");
    discard.type = "button";
    discard.className = "btn ghost discard";
    discard.hidden = true;
    discard.textContent = t("curve.discard");
    discard.setAttribute("aria-label", t("curve.discardLabel", { pedal: pedName }));
    discard.onclick = () => {
      state.curves[i] = state.savedCurves[i].map((p) => [...p]);
      draw();
      save.focus(); // the button hides itself; keep focus in this card
    };
    actions.append(discard);
    const save = document.createElement("button");
    save.type = "button";
    save.className = "btn primary";
    save.innerHTML = `<span class="spinner" aria-hidden="true"></span><span></span>`;
    save.lastChild.textContent = t("curve.save");
    save.onclick = async () => {
      const curve = state.curves[i].map((p) => [...p]);
      save.disabled = true;
      try {
        await withBusy(save, () => call("set_curve", { pedal: i, curve }, t("curve.saved", { pedal: pedName })), "is-busy");
        state.savedCurves[i] = curve;
        draw();
      } catch {
        /* toast already shown */
      } finally {
        save.disabled = false;
      }
    };
    actions.append(save);

    const toSvg = ([x, y]) => [(x / XMAX) * 100, 100 - (y / YMAX) * 100];
    const pct = (v, max) => Math.round((v / max) * 100);
    function draw() {
      const c = state.curves[i];
      const focusedK = svg.contains(document.activeElement) ? document.activeElement.dataset.k : undefined;
      let html = "";
      for (let g = 0; g <= 100; g += 25) html += `<path class="grid" d="M${g} 0V100M0 ${g}H100"/>`;
      html += `<g class="axis" aria-hidden="true">
        <text x="0" y="104.5" dominant-baseline="hanging">0</text>
        <text x="100" y="104.5" text-anchor="end" dominant-baseline="hanging">100</text>
        <text x="50" y="104.5" text-anchor="middle" dominant-baseline="hanging" class="axis-title">${escapeHtml(t("curve.axisX"))}</text>
        <text x="-4.5" y="100" text-anchor="end">0</text>
        <text x="-4.5" y="0" text-anchor="end" dominant-baseline="hanging">100</text>
        <text transform="translate(-9.5 50) rotate(-90)" text-anchor="middle" class="axis-title">${escapeHtml(t("curve.axisY"))}</text>
      </g>`;
      html += `<polyline class="line" stroke="${ped.color}" points="0,100 ${c.map((p) => toSvg(p).join(",")).join(" ")} 100,${toSvg(c[3])[1]}"/>`;
      c.forEach((p, k) => {
        const [x, y] = toSvg(p);
        const label = t("curve.point", { pedal: pedName, k: k + 1, x: pct(p[0], XMAX), y: pct(p[1], YMAX) });
        html += `<circle class="pt" data-k="${k}" cx="${x}" cy="${y}" r="3.6" fill="${ped.color}" tabindex="0" role="slider"
          aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct(p[1], YMAX)}" aria-valuetext="${escapeHtml(label)}" aria-label="${escapeHtml(label)}"/>`;
      });
      svg.innerHTML = html;
      if (focusedK !== undefined) svg.querySelector(`[data-k="${focusedK}"]`)?.focus();
      const dirty = curveDirty(i);
      card.querySelector(".unsaved").hidden = !dirty;
      discard.hidden = !dirty;
      updatePedalsDot();
    }
    // move point k to (x, y) in 0..100 SVG units, keeping x order between neighbours
    function movePoint(k, x, y) {
      const c = state.curves[i];
      const minX = k === 0 ? 0 : (c[k - 1][0] / XMAX) * 100 + 1;
      const maxX = k === 3 ? 100 : (c[k + 1][0] / XMAX) * 100 - 1;
      x = Math.min(maxX, Math.max(minX, x));
      y = Math.min(100, Math.max(0, y));
      c[k] = [Math.round((x / 100) * XMAX), Math.round(((100 - y) / 100) * YMAX)];
      draw();
    }
    let drag = null;
    svg.addEventListener("pointerdown", (e) => {
      const k = e.target.dataset?.k;
      if (k === undefined) return;
      drag = +k;
      svg.setPointerCapture(e.pointerId);
    });
    svg.addEventListener("pointermove", (e) => {
      if (drag === null) return;
      const r = svg.getBoundingClientRect();
      const [vx, vy, vw, vh] = CURVE_VB;
      movePoint(drag, ((e.clientX - r.left) / r.width) * vw + vx, ((e.clientY - r.top) / r.height) * vh + vy);
    });
    const endDrag = () => (drag = null);
    svg.addEventListener("pointerup", endDrag);
    svg.addEventListener("pointercancel", endDrag);
    svg.addEventListener("lostpointercapture", endDrag);
    svg.addEventListener("keydown", (e) => {
      const k = e.target.dataset?.k;
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (k === undefined || !d) return;
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      const [x, y] = toSvg(state.curves[i][+k]);
      movePoint(+k, x + d[0] * step, y + d[1] * step);
    });
    draw();
    grid.append(card);
  });
}

/* ============================ Live test ============================ */
const GEAR_POS = { 1: [20, 20], 2: [20, 100], 3: [60, 20], 4: [60, 100], 5: [100, 20], 6: [100, 100], [-1]: [140, 100] };
(function buildShifter() {
  const g = $("#gears");
  for (const [gear, [x, y]] of Object.entries(GEAR_POS)) {
    g.insertAdjacentHTML("beforeend", `<g class="g" data-g="${gear}"><circle cx="${x}" cy="${y}" r="13"/><text x="${x}" y="${y}">${gear === "-1" ? "R" : gear}</text></g>`);
  }
})();
const LIVE_BUTTONS = [...Array(18).keys(), 23, 24, 25, 26];
(function buildButtons() {
  const b = $("#live-buttons");
  for (const n of LIVE_BUTTONS) b.insertAdjacentHTML("beforeend", `<div data-b="${n}">${n + 1}</div>`);
})();

let liveOn = false;
async function startLive() {
  try {
    await invoke("test_mode", { on: true });
    liveOn = true;
    // user left the tab (or the wheel disconnected) while we were waiting for the reply
    if (currentTab !== "live" || !state.info) await stopLive();
  } catch (e) {
    toast(t("live.error", { err: errMsg(e) }), true);
  }
}
async function stopLive() {
  if (!liveOn) return;
  liveOn = false;
  await invoke("test_mode", { on: false }).catch(() => {});
}

const gearLabel = (g) => (g === -1 ? t("live.reverse") : g > 0 ? String(g) : t("live.neutral"));
let lastGear = 0;
listen("telemetry", (ev) => {
  const tm = ev.payload;
  const half = (state.settings?.angle || 900) / 2;
  const deg = ((tm.angle - 128) / 127) * half;
  $("#live-wheel-rot").style.transform = `rotate(${deg}deg)`;
  const angleTxt = $("#live-angle");
  delete angleTxt.dataset.i18n; // real data replaces the "waiting" placeholder
  angleTxt.textContent = t("live.angle", { deg: Math.round(deg), raw: tm.angle });
  $("#bar-throttle").style.height = (tm.throttle / 255) * 100 + "%";
  $("#bar-brake").style.height = (tm.brake / 255) * 100 + "%";
  $("#bar-clutch").style.height = (tm.clutch / 255) * 100 + "%";
  $$("#gears .g").forEach((g) => g.classList.toggle("on", +g.dataset.g === tm.gear));
  lastGear = tm.gear;
  $("#gear-now").textContent = gearLabel(tm.gear);
  const on = new Set(tm.buttons);
  $$("#live-buttons div").forEach((d) => d.classList.toggle("on", on.has(+d.dataset.b)));
});

/* ============================ Language ============================ */
// Re-render everything built in JS; static markup is handled by I18N.apply().
I18N.onChange(() => {
  renderConn();
  setScanStatus(...scanStatus);
  $$("input[type=range]").forEach(setRangeFill);
  $("#gear-now").textContent = gearLabel(lastGear);
  setSimStatus(...simStatus);
  renderLast();
  renderProfileChip();
  if (state.info) {
    renderPedals();
    renderPresets(false);
  }
});

/* ============================ About ============================ */
// #btn-about lives in the Appearance menu, which may be built later: delegate from document
document.addEventListener("click", (e) => e.target.closest?.("#btn-about") && openAbout());
async function openAbout() {
  const d = $("#dlg-about");
  const ver = $("#about-version");
  ver.textContent = DEMO ? t("about.demoVersion") : "";
  if (!d.open) d.showModal();
  $("#about-close").focus();
  if (!DEMO) {
    try {
      ver.textContent = t("about.version", { v: await TAURI.app.getVersion() });
    } catch {
      ver.textContent = "";
    }
  }
}

/* ============================ Boot ============================ */
renderConn();
renderLast();
loadPresets();
if (DEMO) {
  // e.g. index.html#demo=presets&lang=pt-BR&theme=light → auto-connect and open that tab (handy for screenshots)
  const m = location.hash.match(/demo=(\w+)/);
  const lang = location.hash.match(/[#&]lang=([\w-]+)/);
  const theme = location.hash.match(/[#&]theme=(dark|light)/);
  const skin = location.hash.match(/[#&]skin=(classic|lilac)/);
  if (lang) I18N.setLang(lang[1], { persist: false });
  if (theme) document.documentElement.dataset.theme = theme[1];
  if (skin) document.documentElement.dataset.skin = skin[1];
  if (m || lang || theme || skin) document.documentElement.classList.add("no-anim");
  if (m) {
    // headless screenshots fire at the load event: start the preset photos now so the load event waits for them
    invoke("load_presets").then((r) => r.presets.forEach((p) => p.image && (new Image().src = p.image)));
    invoke("connect", { id: "demo" }).then(async (info) => {
      onConnected(info);
      await selectTab(m[1]);
    });
  } else {
    setTimeout(() => toast(t("app.demo")), 400);
  }
}

/* ============================================================
 * Demo backend — lets the UI run in a normal browser
 * ============================================================ */
function demoListeners() {
  return (window.__demoL ||= {});
}
async function demoListen(evt, cb) {
  (demoListeners()[evt] ||= []).push(cb);
  return () => {};
}
function demoEmit(evt, payload) {
  (demoListeners()[evt] || []).forEach((cb) => cb({ payload }));
}
async function demoInvoke(cmd, args = {}) {
  const wait = (ms) => new Promise((r) => setTimeout(r, location.hash ? 0 : ms));
  const lin = [[0, 0], [1365, 21845], [2730, 43690], [4095, 65535]];
  window.__demo ||= { angle: 1080, ffb: 100, reverse: false, spring: 80, damper: 80, friction: 80, inertia: 80 };
  const d = window.__demo;
  switch (cmd) {
    case "scan":
      await wait(900);
      if (/[#&]noscan/.test(location.hash)) return []; // e.g. index.html#noscan → "can't find your wheel?" flow
      window.__demoSeen = true;
      return [{ id: "9C:7F:64:12:34:56", name: "FFB WHEEL PCYES W270", rssi: -52 }];
    case "connect":
      await wait(600);
      // like the real backend on a fresh start: a remembered id is unknown until a scan has seen it
      if (args.id && args.id !== "demo" && !window.__demoSeen) throw "Wheel not found — please scan again";
      return { name: "FFB WHEEL PCYES W270", state: { mode: 1, firmware: 0x48, pedals: 2, shifter: 26, angle_mode: 20 }, settings: { ...d }, curves: [lin, lin, lin] };
    case "set_angle": await wait(400); d.angle = args.angle; return;
    case "set_ffb": await wait(400); Object.assign(d, args); return;
    case "set_forces": await wait(700); Object.assign(d, args.forces); return;
    case "set_curve": await wait(500); return;
    case "apply_settings": await wait(1200); Object.assign(d, args.settings); return { ...d };
    case "factory_reset": await wait(800); Object.assign(d, { angle: 1080, ffb: 100, reverse: false, spring: 80, damper: 80, friction: 80, inertia: 80 }); return demoInvoke("connect");
    case "load_presets": {
      // synchronous on purpose: headless screenshots don't wait for async fetches
      const x = new XMLHttpRequest();
      x.open("GET", "presets/bundled.json", false);
      try { x.send(); } catch {}
      return { presets: x.status === 200 ? JSON.parse(x.responseText) : [], source: "bundled" };
    }
    case "sim_start": await wait(300); return;
    case "sim_effect": case "sim_kick": case "sim_strength": case "sim_stop": return;
    case "test_mode":
      clearInterval(window.__demoT);
      if (args.on) {
        let k = 0;
        window.__demoT = setInterval(() => {
          k++;
          const s = Math.sin(k / 20);
          demoEmit("telemetry", {
            angle: Math.round(128 + 100 * s), throttle: Math.max(0, Math.round(255 * Math.sin(k / 13))),
            brake: Math.max(0, Math.round(255 * -Math.sin(k / 13))), clutch: (k % 80) < 20 ? 255 : 0,
            gear: [1, 2, 3, 4, 5, 6, -1, 0][Math.floor(k / 25) % 8], buttons: [Math.floor(k / 6) % 18],
          });
        }, 40);
      }
      return;
    default:
      return;
  }
}
