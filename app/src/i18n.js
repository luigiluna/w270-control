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
      "appearance.open": "Appearance and language",
      "appearance.title": "Appearance",
      "appearance.about": "About W270 Control",
      "skin.label": "Skin",
      "skin.lilac": "Lilac",
      "skin.classic": "Classic",
      "theme.label": "Theme",
      "theme.system": "System",
      "theme.dark": "Dark",
      "theme.light": "Light",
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
      "rot.note": "Sets the range the game reads. The wheel doesn't stop at the limit: use the game's soft lock, if it has one.",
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
      "sim.strength": "Intensity",
      "sim.strength.desc": "How hard the simulated game asks. Real games rarely ask for 100%.",
      "sim.strength.warn": "Careful: above 80% the wheel can jerk hard. Keep a firm grip on the rim and your hands clear of the spokes.",
      "sim.vibration": "Vibration",
      "sim.kick": "Push",
      "sim.left": "← Left",
      "sim.right": "Right →",
      "sim.running": "Running. Turn the wheel and change the settings above. Close any game first: their forces add up.",
      "sim.off": "Off. It also stops when you leave this tab.",
      "sim.starting": "Starting…",
      "sim.noUsb": "Wheel not found on USB. Plug in the USB cable (Bluetooth alone carries no force feedback).",
      "sim.error": "Simulation stopped: {err}",
      "sim.reversePaused": "Running. Reverse is on, so spring, damper, friction and inertia are paused: reversed, they would throw the wheel to the end stop. Vibration and push still work.",
      "reverse.title": "Reverse the force?",
      "reverse.body": "This flips every force, centering included: spring, damper, friction and inertia then push the wheel away from center, and it can run to the end stop at full force. Use it only if a game pushes the wheel the wrong way. Keep your hands off the rim when you turn it on.",
      "reverse.ok": "Reverse",

      "sim.approx": "Approximation",
      "sim.active": "Simulating",
      "common.moreInfo": "More information",
      "tip.sim.approx": "The simulation plays generic effects at full strength. Each game sends its own effects, with different strength, mix and rhythm, and many sims compute almost everything as constant force. The feel varies from game to game: use this as a starting point and fine-tune in the game.",
      "tip.sim.effects": "Turns each effect on or off for the simulation only. Nothing is saved to the wheel.",
      "tip.sim.vibration": "A light, steady vibration, like a kerb or the engine. In games it keeps changing strength and rhythm.",
      "tip.sim.kick": "A short jolt, like a bump or the rear stepping out. Good for feeling the overall force and checking the direction is right (see “Reverse force direction”).",
      "tip.fx": "These values scale the effects the game sends. If a game doesn't use one of them, that slider changes nothing in that game. That's why the same settings feel different from game to game.",
      "tip.ffb": "Overall limit on motor force. The force set in the game also counts: the two combine. If it's too strong, lower either one.",
      "tip.reverse": "Use only if the wheel pulls the wrong way in the game. Most games don't need it.",
      "tip.rot": "Rotation only changes the scale of the axis. At 270°, for example, the game sees the wheel fully turned at 135° to each side. The wheel doesn't stop there on its own: the rim keeps turning, but the car won't steer any further. Some games create the stop with force feedback (BeamNG, Assetto Corsa with Content Manager): use the same rotation in the game and turn on its soft lock. Games that rely on the wheel's own software (such as ACC and iRacing) won't stop.",
      "tip.presets": "Values suggested by the manufacturer for each game. They are a starting point: the result also depends on the settings inside the game.",
      "tip.source.online": "Downloaded just now.",
      "tip.source.cache": "The last copy downloaded. The list couldn't be refreshed right now.",
      "tip.source.bundled": "The copy that ships with the app, used without internet.",
      "tip.source.error": "The profiles couldn't be loaded. Check your internet connection and try again.",
      "tip.current": "The wheel's current settings match this profile.",
      "tip.curve.deadzone": "Ignores the first 5% of travel. Useful if the game sees the pedal pressed when you aren't touching it.",
      "tip.curve.progressive": "More control at the start of the travel (good for the brake).",
      "tip.curve.aggressive": "Strong response right from the start.",
      "tip.mode": "Settings apply to the wheel's current mode. If you switch modes on the wheel, check them again.",
      "tip.live": "While this tab is open, the wheel streams the position of its controls to the app.",

      "settings.save": "Save as profile…",
      "settings.reset": "Restore factory defaults",
      "settings.resetting": "Restoring…",
      // ---- ux refinements ----
      "saved": "Saved",
      "saved.sr": "{what}: saved",
      "common.close": "Close",
      "about.open": "About W270 Control",
      "about.title": "About",
      "about.version": "Version {v}",
      "about.demoVersion": "Demo (browser)",
      "about.desc": "Free, open-source configurator for the PCYES W270 and other PXN and Lite Star wheels.",
      "about.source": "Source code",
      "about.releases": "Downloads and updates",
      "about.license": "License",
      "about.disclaimer": "Independent project, with no affiliation to PCYES, PXN or Lite Star. Brand names belong to their owners.",
      "help.summary": "Can't find your wheel?",
      "help.bt": "Your computer's Bluetooth is on.",
      "help.phone": "The phone app is closed (the wheel accepts only one connection).",
      "help.power": "The wheel is powered on and close to the computer.",
      "help.linux": "Linux: the bluetooth service is running (systemctl status bluetooth).",
      "help.windows": "Windows: the computer has a Bluetooth Low Energy (BLE) capable adapter.",
      "last.connect": "Connect to {name}",
      "last.hint": "Last used wheel",
      "last.failed": "Couldn't reach {name} directly. Searching…",
      "profile.chip": "Profile: {name}",
      "profile.chipModified": "Profile: {name} · modified",
      "profile.modifiedHint": "Settings changed since this profile was applied",
      "undo.label": "Undo",
      "undo.working": "Restoring previous settings…",
      "undo.done": "Previous settings restored",
      "menu.more": "More options for “{name}”",
      "menu.rename": "Rename",
      "menu.update": "Update with current settings",
      "menu.delete": "Delete",
      "rename.title": "Rename profile",
      "rename.ok": "Rename",
      "update.title": "Update “{name}”?",
      "update.body": "The profile takes the wheel's current settings: rotation {angle}°, FFB {ffb}%, spring {spring}, damper {damper}, friction {friction}, inertia {inertia}.",
      "update.ok": "Update",
      "update.toast": "Profile “{name}” updated",
      "curve.discard": "Discard",
      "curve.discardLabel": "Discard changes to {pedal}",
      "curve.axisX": "Pedal travel %",
      "curve.axisY": "Output %",
      "curve.unsavedTab": "Unsaved curve changes",
      "err.noAdapter": "No Bluetooth adapter found. Check that your computer has Bluetooth and that it is turned on.",
      "err.btOff": "Bluetooth is turned off. Turn it on and try again.",
      "err.notFound": "The wheel wasn't found. Search again.",
      "err.connect": "Couldn't connect to the wheel. Close the phone app (the wheel accepts only one connection), turn the wheel off and on, and try again.",
      "err.notW270": "This device doesn't look like a supported wheel.",
      "err.noAnswer": "The wheel didn't answer. Move it closer to the computer and try again.",
      "err.notConnected": "The wheel isn't connected. Connect it again.",
      "err.dropped": "The connection to the wheel dropped. Connect it again.",
      "err.badReply": "The wheel sent an unexpected reply. Try again; if it keeps happening, reconnect.",
      "err.simOff": "The simulation is off.",
      "err.ffbSlots": "The wheel has no free force feedback slots. Close any game using it and try again.",
      "err.usb": "USB error: {detail}",
      "err.timeout": "The wheel took too long to answer. Try again.",
      "err.permission": "No permission to use Bluetooth. Allow this app to use Bluetooth in your system settings.",
      // ---- /ux refinements ----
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
      "appearance.open": "Aparência e idioma",
      "appearance.title": "Aparência",
      "appearance.about": "Sobre o W270 Control",
      "skin.label": "Estilo",
      "skin.lilac": "Lilás",
      "skin.classic": "Clássico",
      "theme.label": "Tema",
      "theme.system": "Sistema",
      "theme.dark": "Escuro",
      "theme.light": "Claro",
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
      "rot.note": "Define a faixa que o jogo lê. O volante não trava no limite: use a trava (soft lock) do jogo, se ele tiver.",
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
      "sim.strength": "Intensidade",
      "sim.strength.desc": "Quanto o jogo simulado pede de força. Jogos de verdade raramente pedem 100%.",
      "sim.strength.warn": "Cuidado: acima de 80% o volante pode dar trancos fortes. Segure o aro com firmeza e mantenha as mãos longe dos raios.",
      "sim.vibration": "Vibração",
      "sim.kick": "Empurrão",
      "sim.left": "← Esquerda",
      "sim.right": "Direita →",
      "sim.running": "Ligada. Gire o volante e mude as configurações acima. Feche qualquer jogo antes: as forças se somam.",
      "sim.off": "Desligada. Também desliga ao sair desta aba.",
      "sim.starting": "Ligando…",
      "sim.noUsb": "Volante não encontrado no USB. Conecte o cabo USB (só o Bluetooth não transmite force feedback).",
      "sim.error": "Simulação parada: {err}",
      "sim.reversePaused": "Ligada. Com o inverter ligado, mola, amortecimento, atrito e inércia ficam pausados: invertidos, eles jogariam o volante para o batente. Vibração e empurrão continuam.",
      "reverse.title": "Inverter a força?",
      "reverse.body": "Isso inverte todas as forças, inclusive a de centralizar: mola, amortecimento, atrito e inércia passam a empurrar o volante para longe do centro, e ele pode ir até o batente com força máxima. Use só se um jogo empurrar o volante para o lado errado. Tire as mãos do aro ao ligar.",
      "reverse.ok": "Inverter",

      "sim.approx": "Aproximação",
      "sim.active": "Simulando",
      "common.moreInfo": "Mais informações",
      "tip.sim.approx": "A simulação usa efeitos genéricos em força máxima. Cada jogo envia os seus próprios efeitos, com intensidade, combinação e ritmo diferentes, e vários simuladores calculam quase tudo como força constante. A sensação varia de jogo para jogo: use isto como ponto de partida e faça o ajuste fino no jogo.",
      "tip.sim.effects": "Liga e desliga cada efeito só durante a simulação. Não altera nada gravado no volante.",
      "tip.sim.vibration": "Vibração leve e contínua, parecida com zebra ou motor. Nos jogos ela muda de força e de ritmo o tempo todo.",
      "tip.sim.kick": "Um tranco curto, como uma batida ou a traseira escapando. Bom para sentir a força geral e conferir se a direção está certa (ver “Inverter direção da força”).",
      "tip.fx": "Esses valores ajustam os efeitos que o jogo envia. Se um jogo não usa algum deles, mexer nesse controle não muda nada naquele jogo. Por isso o mesmo ajuste parece diferente de um jogo para outro.",
      "tip.ffb": "Limite geral da força do motor. A força configurada no jogo também conta: as duas se combinam. Se estiver forte demais, baixe em um dos dois.",
      "tip.reverse": "Use só se o volante puxar para o lado errado no jogo. A maioria dos jogos não precisa.",
      "tip.rot": "A rotação só muda a escala do eixo. Em 270°, por exemplo, o jogo vê o volante todo virado a 135° para cada lado. O volante não trava sozinho nesse ponto: o aro continua girando, mas o carro não vira mais. Alguns jogos criam a trava pelo force feedback (BeamNG, Assetto Corsa com Content Manager): use a mesma rotação no jogo e ative a trava (soft lock) dele. Jogos que dependem do software do volante (como ACC e iRacing) não vão travar.",
      "tip.presets": "Valores sugeridos pelo fabricante para cada jogo. São um ponto de partida: o resultado depende também das configurações dentro do jogo.",
      "tip.source.online": "Baixados agora.",
      "tip.source.cache": "Última cópia baixada. Não foi possível atualizar a lista agora.",
      "tip.source.bundled": "Cópia que vem com o app, usada sem internet.",
      "tip.source.error": "Não foi possível carregar os perfis. Confira a internet e tente de novo.",
      "tip.current": "Os ajustes atuais do volante são iguais aos deste perfil.",
      "tip.curve.deadzone": "Ignora os primeiros 5% do curso. Útil se o jogo registra pedal pressionado sem você pisar.",
      "tip.curve.progressive": "Mais controle no começo do curso (bom para freio).",
      "tip.curve.aggressive": "Resposta forte já no começo.",
      "tip.mode": "Os ajustes valem para o modo atual do volante. Se você trocar de modo no volante, confira de novo.",
      "tip.live": "Enquanto esta aba está aberta, o volante transmite a posição dos controles para o app.",

      "settings.save": "Salvar como perfil…",
      "settings.reset": "Restaurar padrão de fábrica",
      "settings.resetting": "Restaurando…",
      // ---- ux refinements ----
      "saved": "Salvo",
      "saved.sr": "{what}: salvo",
      "common.close": "Fechar",
      "about.open": "Sobre o W270 Control",
      "about.title": "Sobre",
      "about.version": "Versão {v}",
      "about.demoVersion": "Demonstração (navegador)",
      "about.desc": "Configurador livre e de código aberto para o PCYES W270 e outros volantes PXN e Lite Star.",
      "about.source": "Código-fonte",
      "about.releases": "Downloads e atualizações",
      "about.license": "Licença",
      "about.disclaimer": "Projeto independente, sem relação com PCYES, PXN ou Lite Star. As marcas pertencem aos seus donos.",
      "help.summary": "Não encontrou o volante?",
      "help.bt": "O Bluetooth do computador está ligado.",
      "help.phone": "O app do celular está fechado (o volante aceita só uma conexão).",
      "help.power": "O volante está ligado e perto do computador.",
      "help.linux": "Linux: o serviço bluetooth está ativo (systemctl status bluetooth).",
      "help.windows": "Windows: o computador tem um adaptador Bluetooth com suporte a BLE (Low Energy).",
      "last.connect": "Conectar ao {name}",
      "last.hint": "Último volante usado",
      "last.failed": "Não foi possível falar direto com o {name}. Procurando…",
      "profile.chip": "Perfil: {name}",
      "profile.chipModified": "Perfil: {name} · modificado",
      "profile.modifiedHint": "Os ajustes mudaram desde que este perfil foi aplicado",
      "undo.label": "Desfazer",
      "undo.working": "Restaurando os ajustes anteriores…",
      "undo.done": "Ajustes anteriores restaurados",
      "menu.more": "Mais opções para “{name}”",
      "menu.rename": "Renomear",
      "menu.update": "Atualizar com os ajustes atuais",
      "menu.delete": "Apagar",
      "rename.title": "Renomear perfil",
      "rename.ok": "Renomear",
      "update.title": "Atualizar “{name}”?",
      "update.body": "O perfil passa a ter os ajustes atuais do volante: rotação {angle}°, FFB {ffb}%, mola {spring}, amortecimento {damper}, atrito {friction}, inércia {inertia}.",
      "update.ok": "Atualizar",
      "update.toast": "Perfil “{name}” atualizado",
      "curve.discard": "Descartar",
      "curve.discardLabel": "Descartar alterações: {pedal}",
      "curve.axisX": "Pisada %",
      "curve.axisY": "Saída %",
      "curve.unsavedTab": "Há curvas não salvas",
      "err.noAdapter": "Nenhum adaptador Bluetooth encontrado. Confira se o computador tem Bluetooth e se ele está ligado.",
      "err.btOff": "O Bluetooth está desligado. Ligue-o e tente de novo.",
      "err.notFound": "O volante não foi encontrado. Procure de novo.",
      "err.connect": "Não foi possível conectar ao volante. Feche o app do celular (o volante aceita só uma conexão), desligue e ligue o volante e tente de novo.",
      "err.notW270": "Este aparelho não parece ser um volante compatível.",
      "err.noAnswer": "O volante não respondeu. Aproxime-o do computador e tente de novo.",
      "err.notConnected": "O volante não está conectado. Conecte de novo.",
      "err.dropped": "A conexão com o volante caiu. Conecte de novo.",
      "err.badReply": "O volante enviou uma resposta inesperada. Tente de novo; se continuar, reconecte.",
      "err.simOff": "A simulação está desligada.",
      "err.ffbSlots": "O volante não tem espaço livre para efeitos de force feedback. Feche qualquer jogo que esteja usando o volante e tente de novo.",
      "err.usb": "Erro de USB: {detail}",
      "err.timeout": "O volante demorou demais para responder. Tente de novo.",
      "err.permission": "Sem permissão para usar o Bluetooth. Permita o uso do Bluetooth por este app nas configurações do sistema.",
      // ---- /ux refinements ----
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
