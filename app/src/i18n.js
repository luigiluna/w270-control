"use strict";

/* ============================================================
 * i18n — tiny dictionary-based translations, no build step.
 *
 * To add a language (e.g. Spanish):
 *   1. add { code: "es", label: "ES", name: "Español" } to LANGS
 *   2. add an "es" entry to DICTS with the same keys as "en"
 *      (missing keys fall back to English automatically)
 *
 * Markup:  data-i18n="key"            → textContent
 *          data-i18n-title="key"      → title
 *          data-i18n-placeholder="key"→ placeholder
 *          data-i18n-aria-label="key" → aria-label
 *          data-i18n-vars='{"n":3}'   → variables for the keys above
 * Script:  t("key", { var: value })   → string with {var} replaced
 * ============================================================ */
(function () {
  const STORAGE_KEY = "w270.lang";
  const DEFAULT_LANG = "en";

  const LANGS = [
    { code: "en", label: "EN", name: "English" },
    { code: "pt-BR", label: "PT", name: "Português (Brasil)" },
  ];

  const DICTS = {
    en: {
      "app.tagline": "Open configurator for PXN and Lite Star wheels",
      "app.demo": "Demo mode: no wheel connected, values are simulated",
      "lang.group": "Language",

      "conn.disconnected": "Not connected",
      "conn.none": "No wheel",
      "conn.searching": "Searching…",
      "conn.connecting": "Connecting…",
      "conn.disconnect": "Disconnect",
      "conn.mode": "Mode {n}",
      "conn.lost": "The connection to the wheel dropped. Search again to reconnect.",
      "conn.lostToast": "Wheel disconnected",
      "conn.byUser": "Disconnected.",

      "mode.1": "PC DirectInput",
      "mode.2": "PC XInput",
      "mode.5": "PS4",
      "mode.8": "Xbox One",
      "mode.10": "Android",
      "mode.11": "Switch",

      "connect.title": "Connect your wheel",
      "connect.lead": "Make sure your computer's Bluetooth is on and close the phone app first. The wheel accepts only one connection at a time.",
      "connect.scan": "Search for wheel",
      "connect.scanning": "Searching… (up to 8 s)",
      "connect.none": "No wheel found. Check that the wheel is powered on, your computer's Bluetooth is on and the phone app is closed, then search again.",
      "connect.pick": "Choose a wheel:",
      "connect.connect": "Connect",
      "connect.devices": "Wheels found",

      "tabs.label": "Sections",
      "tabs.settings": "Settings",
      "tabs.presets": "Profiles",
      "tabs.pedals": "Pedals",
      "tabs.live": "Live test",

      "common.saving": "Saving…",
      "common.cancel": "Cancel",
      "common.ok": "OK",
      "common.retry": "Try again",
      "common.percent": "{v} percent",

      "rot.title": "Rotation",
      "rot.desc": "Lock-to-lock range. Use the same value you set in the game.",
      "rot.slider": "Rotation in degrees",
      "rot.valuetext": "{v} degrees",
      "rot.presets": "Common rotations",
      "rot.toast": "Rotation: {v}°",

      "ffb.title": "Force feedback",
      "ffb.desc": "Overall limit on how much force the game can ask from the motor.",
      "ffb.slider": "Force feedback strength",
      "ffb.reverse": "Reverse force direction",
      "ffb.toast": "Force feedback: {v}%",
      "ffb.toastReversed": "Force feedback: {v}% (reversed)",

      "fx.title": "Game effects",
      "fx.desc": "How strongly the wheel plays each type of effect the game sends.",
      "fx.spring": "Spring",
      "fx.spring.desc": "Pulls the wheel back to center",
      "fx.spring.short": "Spring",
      "fx.damper": "Damper",
      "fx.damper.desc": "Resistance that grows with turning speed",
      "fx.damper.short": "Damper",
      "fx.friction": "Friction",
      "fx.friction.desc": "Steady resistance to turning",
      "fx.friction.short": "Friction",
      "fx.inertia": "Inertia",
      "fx.inertia.desc": "Simulated rim weight",
      "fx.inertia.short": "Inertia",
      "fx.toast": "Effects updated",

      "sim.title": "Simulation",
      "sim.desc": "Sends effects over USB the way a game does, so you can feel the settings above without opening a game. Change them while it runs. Needs the USB cable plugged in.",
      "sim.toggle": "Simulate",
      "sim.effects": "Effects",
      "sim.vibration": "Vibration",
      "sim.kick": "Push",
      "sim.left": "← Left",
      "sim.right": "Right →",
      "sim.running": "Running. Turn the wheel and change the settings above. Close any game first: their forces add up.",
      "sim.off": "Off. It also stops when you leave this tab.",
      "sim.starting": "Starting…",
      "sim.noUsb": "Wheel not found on USB. Plug in the USB cable (Bluetooth alone carries no force feedback).",
      "sim.error": "Simulation stopped: {err}",

      "settings.save": "Save as profile…",
      "settings.reset": "Restore factory defaults",
      "settings.resetting": "Restoring…",
      "settings.reverted": "The wheel kept its previous value.",

      "reset.title": "Restore factory defaults?",
      "reset.body": "Rotation, force and effects go back to the wheel's defaults. Profiles saved in this app are kept.",
      "reset.ok": "Restore",
      "reset.toast": "Factory defaults restored",

      "save.title": "Save profile",
      "save.body": "Name the current settings.",
      "save.placeholder": "e.g. Rally, 540°",
      "save.ok": "Save",
      "save.toast": "Profile “{name}” saved",

      "presets.mine": "My profiles",
      "presets.official": "Official profiles",
      "presets.empty": "No profiles yet. In Settings, choose “Save as profile…”.",
      "presets.loadError": "Couldn't load the official profiles.",
      "presets.current": "Current",
      "presets.reversed": "reversed",
      "presets.delete": "Delete profile “{name}”",
      "presets.duplicate": "Duplicate profile “{name}”",
      "presets.applyLabel": "Apply profile “{name}”",
      "presets.applying": "Applying…",
      "source.online": "Up to date",
      "source.cache": "Offline · cached",
      "source.bundled": "Offline · built-in",
      "source.error": "Unavailable",

      "apply.title": "Apply “{name}”?",
      "apply.body": "Rotation {angle}°, FFB {ffb}%, spring {spring}, damper {damper}, friction {friction}, inertia {inertia}.",
      "apply.ok": "Apply",
      "apply.toast": "Profile “{name}” applied",

      "delete.title": "Delete “{name}”?",
      "delete.body": "This removes the profile from this app. The wheel's current settings don't change.",
      "delete.ok": "Delete",
      "duplicate.title": "Duplicate profile",
      "duplicate.body": "The copy goes to My profiles. Nothing is sent to the wheel.",
      "duplicate.defaultName": "{name} (copy)",
      "duplicate.ok": "Duplicate",
      "duplicate.toast": "Profile “{name}” created in My profiles. To tweak it, apply it, adjust in Settings and use “Save as profile…”.",

      "pedals.lead": "Drag the points to shape each pedal's response. Horizontal: how far you press. Vertical: what the game receives. Points can also be moved with the arrow keys.",
      "pedal.throttle": "Throttle",
      "pedal.brake": "Brake",
      "pedal.clutch": "Clutch",
      "curve.linear": "Linear",
      "curve.progressive": "Progressive",
      "curve.aggressive": "Aggressive",
      "curve.deadzone": "5% dead zone",
      "curve.save": "Save to wheel",
      "curve.saved": "Curve saved: {pedal}",
      "curve.unsaved": "Not saved",
      "curve.label": "{pedal} response curve",
      "curve.point": "{pedal}, point {k}: input {x}%, output {y}%",

      "live.pedals": "Pedals",
      "live.shifter": "Shifter",
      "live.buttons": "Buttons",
      "live.gear": "Gear",
      "live.neutral": "N",
      "live.reverse": "R",
      "live.angle": "{deg}° · raw {raw}",
      "live.waiting": "Waiting for data…",
      "live.note": "Test mode stays on only while this tab is open.",
      "live.error": "Couldn't turn on test mode: {err}",
    },

    "pt-BR": {
      "app.tagline": "Configurador aberto para volantes PXN e Lite Star",
      "app.demo": "Modo demonstração: nenhum volante conectado, valores simulados",
      "lang.group": "Idioma",

      "conn.disconnected": "Desconectado",
      "conn.none": "Nenhum volante",
      "conn.searching": "Procurando…",
      "conn.connecting": "Conectando…",
      "conn.disconnect": "Desconectar",
      "conn.mode": "Modo {n}",
      "conn.lost": "A conexão com o volante caiu. Procure de novo para reconectar.",
      "conn.lostToast": "Volante desconectado",
      "conn.byUser": "Desconectado.",

      "mode.1": "PC DirectInput",
      "mode.2": "PC XInput",
      "mode.5": "PS4",
      "mode.8": "Xbox One",
      "mode.10": "Android",
      "mode.11": "Switch",

      "connect.title": "Conecte o seu volante",
      "connect.lead": "Confira se o Bluetooth do computador está ligado e feche antes o app do celular. O volante aceita só uma conexão por vez.",
      "connect.scan": "Procurar volante",
      "connect.scanning": "Procurando… (até 8 s)",
      "connect.none": "Nenhum volante encontrado. Confira se o volante está ligado, o Bluetooth do computador ativo e o app do celular fechado, e procure de novo.",
      "connect.pick": "Escolha o volante:",
      "connect.connect": "Conectar",
      "connect.devices": "Volantes encontrados",

      "tabs.label": "Seções",
      "tabs.settings": "Ajustes",
      "tabs.presets": "Perfis",
      "tabs.pedals": "Pedais",
      "tabs.live": "Teste ao vivo",

      "common.saving": "Salvando…",
      "common.cancel": "Cancelar",
      "common.ok": "OK",
      "common.retry": "Tentar de novo",
      "common.percent": "{v} por cento",

      "rot.title": "Rotação",
      "rot.desc": "Giro de batente a batente. Use o mesmo valor configurado no jogo.",
      "rot.slider": "Rotação em graus",
      "rot.valuetext": "{v} graus",
      "rot.presets": "Rotações comuns",
      "rot.toast": "Rotação: {v}°",

      "ffb.title": "Force feedback",
      "ffb.desc": "Limite geral da força que o jogo pode pedir ao motor.",
      "ffb.slider": "Intensidade do force feedback",
      "ffb.reverse": "Inverter direção da força",
      "ffb.toast": "Force feedback: {v}%",
      "ffb.toastReversed": "Force feedback: {v}% (invertido)",

      "fx.title": "Efeitos do jogo",
      "fx.desc": "Intensidade com que o volante aplica cada tipo de efeito enviado pelo jogo.",
      "fx.spring": "Mola",
      "fx.spring.desc": "Puxa o volante de volta ao centro",
      "fx.spring.short": "Mola",
      "fx.damper": "Amortecimento",
      "fx.damper.desc": "Resistência que cresce com a velocidade do giro",
      "fx.damper.short": "Amort.",
      "fx.friction": "Atrito",
      "fx.friction.desc": "Resistência constante ao girar",
      "fx.friction.short": "Atrito",
      "fx.inertia": "Inércia",
      "fx.inertia.desc": "Peso simulado do aro",
      "fx.inertia.short": "Inércia",
      "fx.toast": "Efeitos atualizados",

      "sim.title": "Simulação",
      "sim.desc": "Envia efeitos pelo USB como um jogo faria, para você sentir as configurações acima sem abrir nenhum jogo. Pode mudá-las com a simulação ligada. Precisa do cabo USB conectado.",
      "sim.toggle": "Simular",
      "sim.effects": "Efeitos",
      "sim.vibration": "Vibração",
      "sim.kick": "Empurrão",
      "sim.left": "← Esquerda",
      "sim.right": "Direita →",
      "sim.running": "Ligada. Gire o volante e mude as configurações acima. Feche qualquer jogo antes: as forças se somam.",
      "sim.off": "Desligada. Também desliga ao sair desta aba.",
      "sim.starting": "Ligando…",
      "sim.noUsb": "Volante não encontrado no USB. Conecte o cabo USB (só o Bluetooth não transmite force feedback).",
      "sim.error": "Simulação parada: {err}",

      "settings.save": "Salvar como perfil…",
      "settings.reset": "Restaurar padrão de fábrica",
      "settings.resetting": "Restaurando…",
      "settings.reverted": "O volante manteve o valor anterior.",

      "reset.title": "Restaurar padrão de fábrica?",
      "reset.body": "Rotação, força e efeitos voltam ao padrão do volante. Os perfis salvos neste app são mantidos.",
      "reset.ok": "Restaurar",
      "reset.toast": "Padrão de fábrica restaurado",

      "save.title": "Salvar perfil",
      "save.body": "Dê um nome para os ajustes atuais.",
      "save.placeholder": "ex.: Rali, 540°",
      "save.ok": "Salvar",
      "save.toast": "Perfil “{name}” salvo",

      "presets.mine": "Meus perfis",
      "presets.official": "Perfis oficiais",
      "presets.empty": "Nenhum perfil seu ainda. Em Ajustes, use “Salvar como perfil…”.",
      "presets.loadError": "Não foi possível carregar os perfis oficiais.",
      "presets.current": "Em uso",
      "presets.reversed": "invertido",
      "presets.delete": "Apagar perfil “{name}”",
      "presets.duplicate": "Duplicar perfil “{name}”",
      "presets.applyLabel": "Aplicar perfil “{name}”",
      "presets.applying": "Aplicando…",
      "source.online": "Atualizado",
      "source.cache": "Offline · cache",
      "source.bundled": "Offline · embutido",
      "source.error": "Indisponível",

      "apply.title": "Aplicar “{name}”?",
      "apply.body": "Rotação {angle}°, FFB {ffb}%, mola {spring}, amortecimento {damper}, atrito {friction}, inércia {inertia}.",
      "apply.ok": "Aplicar",
      "apply.toast": "Perfil “{name}” aplicado",

      "delete.title": "Apagar “{name}”?",
      "delete.body": "O perfil sai deste app. Os ajustes atuais do volante não mudam.",
      "delete.ok": "Apagar",
      "duplicate.title": "Duplicar perfil",
      "duplicate.body": "A cópia vai para Meus perfis. Nada é enviado ao volante.",
      "duplicate.defaultName": "{name} (cópia)",
      "duplicate.ok": "Duplicar",
      "duplicate.toast": "Perfil “{name}” criado em Meus perfis. Para ajustar, aplique-o, mude em Ajustes e use “Salvar como perfil…”.",

      "pedals.lead": "Arraste os pontos para mudar a resposta de cada pedal. Horizontal: quanto você pisa. Vertical: o que o jogo recebe. Os pontos também se movem com as setas do teclado.",
      "pedal.throttle": "Acelerador",
      "pedal.brake": "Freio",
      "pedal.clutch": "Embreagem",
      "curve.linear": "Linear",
      "curve.progressive": "Progressiva",
      "curve.aggressive": "Agressiva",
      "curve.deadzone": "Zona morta 5%",
      "curve.save": "Salvar no volante",
      "curve.saved": "Curva salva: {pedal}",
      "curve.unsaved": "Não salvo",
      "curve.label": "Curva de resposta: {pedal}",
      "curve.point": "{pedal}, ponto {k}: entrada {x}%, saída {y}%",

      "live.pedals": "Pedais",
      "live.shifter": "Câmbio",
      "live.buttons": "Botões",
      "live.gear": "Marcha",
      "live.neutral": "N",
      "live.reverse": "R",
      "live.angle": "{deg}° · bruto {raw}",
      "live.waiting": "Aguardando dados…",
      "live.note": "O modo de teste fica ativo só enquanto esta aba está aberta.",
      "live.error": "Não foi possível ativar o modo de teste: {err}",
    },
  };

  const listeners = [];
  let lang = DEFAULT_LANG;

  function supported(code) {
    return LANGS.some((l) => l.code === code);
  }

  function t(key, vars) {
    let s = DICTS[lang]?.[key] ?? DICTS[DEFAULT_LANG][key] ?? key;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m));
    return s;
  }

  function apply(root = document) {
    const els = root.querySelectorAll
      ? [root, ...root.querySelectorAll("[data-i18n],[data-i18n-title],[data-i18n-placeholder],[data-i18n-aria-label]")]
      : [];
    for (const el of els) {
      if (!el.dataset) continue;
      let vars;
      if (el.dataset.i18nVars) {
        try { vars = JSON.parse(el.dataset.i18nVars); } catch { vars = undefined; }
      }
      if (el.dataset.i18n) el.textContent = t(el.dataset.i18n, vars);
      if (el.dataset.i18nTitle) el.title = t(el.dataset.i18nTitle, vars);
      if (el.dataset.i18nPlaceholder) el.placeholder = t(el.dataset.i18nPlaceholder, vars);
      if (el.dataset.i18nAriaLabel) el.setAttribute("aria-label", t(el.dataset.i18nAriaLabel, vars));
    }
  }

  function setLang(code, { persist = true } = {}) {
    if (!supported(code)) code = DEFAULT_LANG;
    lang = code;
    document.documentElement.lang = code;
    if (persist) {
      try { localStorage.setItem(STORAGE_KEY, code); } catch {}
    }
    apply(document);
    for (const fn of listeners) {
      try { fn(code); } catch (e) { console.error(e); }
    }
  }

  function onChange(fn) {
    listeners.push(fn);
  }

  // initial language: saved choice, otherwise English
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && supported(saved)) lang = saved;
  } catch {}
  document.documentElement.lang = lang;

  window.I18N = { LANGS, DICTS, t, apply, setLang, onChange, get lang() { return lang; } };
  window.t = t;

  // Language switcher: fills any element with id="lang-switch" with one button per language
  function buildSwitch() {
    const box = document.getElementById("lang-switch");
    if (!box) return;
    box.innerHTML = "";
    for (const l of LANGS) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = l.label;
      b.title = l.name;
      b.lang = l.code;
      b.setAttribute("aria-label", l.name);
      b.setAttribute("aria-pressed", String(l.code === lang));
      b.addEventListener("click", () => setLang(l.code));
      box.append(b);
    }
  }
  onChange(() => {
    for (const b of document.querySelectorAll("#lang-switch button")) b.setAttribute("aria-pressed", String(b.lang === lang));
  });

  // translate the static markup as soon as it exists
  function init() {
    buildSwitch();
    apply(document);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
