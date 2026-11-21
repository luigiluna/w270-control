#!/usr/bin/env bash
# W270 Control — suporte a force feedback do PCYES W270 (USB 11ff:2360) no Linux.
#
# Associa o volante ao driver do kernel hid-universal-pidff com o quirk
# HID_PIDFF_QUIRK_PERIODIC_SINE_ONLY (0x10), através de uma regra udev, enquanto o ID
# do volante não estiver no kernel oficial. Veja docs/linux-ffb.md.
#
# Uso: ./install.sh [--install | --uninstall | --status] [--dry-run]
set -euo pipefail

RULE_NAME="99-pcyes-w270.rules"
RULE_DST="/etc/udev/rules.d/$RULE_NAME"
VID="11FF"
PID="2360"
QUIRK="10" # HID_PIDFF_QUIRK_PERIODIC_SINE_ONLY
DRV="hid-universal-pidff"
HID_SYS="/sys/bus/hid"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Cópia embutida da regra (usada quando o script é baixado sozinho, sem o .rules ao lado).
# Mantenha igual a linux/99-pcyes-w270.rules.
RULE_CONTENT='# PCYES W270 (11ff:2360): bind to hid-universal-pidff with HID_PIDFF_QUIRK_PERIODIC_SINE_ONLY (0x10)
# until the device ID lands in the upstream kernel. Remove this file to undo.
ACTION=="bind", SUBSYSTEM=="hid", ENV{HID_ID}=="0003:000011FF:00002360", DRIVER=="hid-generic", \
  RUN+="/bin/sh -c '"'"'modprobe hid-universal-pidff; echo 0003 11FF 2360 10 > /sys/bus/hid/drivers/hid-universal-pidff/new_id 2>/dev/null; echo %k > /sys/bus/hid/drivers/hid-generic/unbind; echo %k > /sys/bus/hid/drivers/hid-universal-pidff/bind'"'"'"'

ACTION="install"
DRY_RUN=0

# ---------------------------------------------------------------- saída
if [ -t 1 ]; then
    B=$'\e[1m' G=$'\e[32m' Y=$'\e[33m' R=$'\e[31m' N=$'\e[0m'
else
    B="" G="" Y="" R="" N=""
fi
info() { printf '%s\n' "$*"; }
ok()   { printf '%s✔%s %s\n' "$G" "$N" "$*"; }
warn() { printf '%s!%s %s\n' "$Y" "$N" "$*" >&2; }
die()  { printf '%s✘%s %s\n' "$R" "$N" "$*" >&2; exit 1; }

usage() {
    cat <<EOF
${B}W270 Control — force feedback do PCYES W270 no Linux${N}

Uso: $0 [ação] [--dry-run]

Ações:
  (nenhuma), --install  instala a regra udev em $RULE_DST, recarrega o udev
                        e, se o volante já estiver conectado, troca o driver na hora
  --uninstall           remove a regra e recarrega o udev
  --status              mostra o driver de cada interface do volante e se a regra está instalada
  -h, --help            mostra esta ajuda

Opções:
  --dry-run             só mostra o que seria feito, sem mudar nada (não precisa de root)

Instalar e desinstalar precisam de root; o script pede a senha via sudo quando necessário.
EOF
}

# ---------------------------------------------------------------- execução
# Executa (ou só mostra, no --dry-run) um comando.
run() {
    if [ "$DRY_RUN" = 1 ]; then
        printf '  [dry-run] %s\n' "$*"
    else
        "$@"
    fi
}

# Escreve um valor num arquivo do sysfs. Retorna o status da escrita.
sysfs_write() {
    local value="$1" file="$2"
    if [ "$DRY_RUN" = 1 ]; then
        printf '  [dry-run] echo %s > %s\n' "$value" "$file"
        return 0
    fi
    { printf '%s' "$value" >"$file"; } 2>/dev/null
}

need_root() {
    [ "$DRY_RUN" = 1 ] && return 0
    [ "$(id -u)" = 0 ] && return 0
    command -v sudo >/dev/null 2>&1 || die "Esta ação precisa de root. Rode como root (sudo não encontrado)."
    info "Esta ação mexe em /etc/udev e em /sys, então precisa de root. Pedindo via sudo…"
    exec sudo -- bash "$SCRIPT_DIR/$(basename "${BASH_SOURCE[0]}")" "--$ACTION"
}

# ---------------------------------------------------------------- checagens
# Interfaces HID do volante conectadas no momento (ex.: 0003:11FF:2360.0001).
interfaces() {
    local d
    for d in "$HID_SYS"/devices/0003:"$VID":"$PID".*; do
        [ -e "$d" ] && basename "$d"
    done
    return 0
}

driver_of() {
    local link="$HID_SYS/devices/$1/driver"
    if [ -L "$link" ]; then basename "$(readlink -f "$link")"; else echo "(nenhum)"; fi
}

module_exists() { modinfo "$DRV" >/dev/null 2>&1; }

# O kernel já traz o W270 na tabela do hid-universal-pidff (patch aceito upstream)?
kernel_has_w270() {
    modinfo -F alias "$DRV" 2>/dev/null | grep -qi "v0000${VID}p0000${PID}"
}

# Imprime y / m / n / ? para CONFIG_HID_PID do kernel em execução.
hid_pid_config() {
    local cfg line kver
    kver="$(uname -r)"
    for cfg in /proc/config.gz "/boot/config-$kver" "/lib/modules/$kver/build/.config" "/usr/lib/modules/$kver/config"; do
        [ -r "$cfg" ] || continue
        if [ "${cfg%.gz}" != "$cfg" ]; then
            line="$(zcat "$cfg" 2>/dev/null | grep -E '^(# )?CONFIG_HID_PID[= ]' || true)"
        else
            line="$(grep -E '^(# )?CONFIG_HID_PID[= ]' "$cfg" || true)"
        fi
        case "$line" in
            CONFIG_HID_PID=y) echo y; return ;;
            CONFIG_HID_PID=m) echo m; return ;;
            *"is not set"*) echo n; return ;;
        esac
    done
    echo "?"
}

check_hid_pid() {
    case "$(hid_pid_config)" in
        y | m) ok "CONFIG_HID_PID ativado no kernel" ;;
        n) warn "CONFIG_HID_PID está DESLIGADO neste kernel: nenhum driver vai oferecer force feedback USB."
           warn "O hid-universal-pidff ainda tira a zona morta, mas o FFB só funciona com um kernel com HID_PID." ;;
        *) warn "Não consegui ler a configuração do kernel para conferir o CONFIG_HID_PID (seguindo mesmo assim)." ;;
    esac
}

# Retorna 0 se faz sentido instalar a regra; senão explica e retorna 1.
preflight() {
    if ! command -v modinfo >/dev/null 2>&1; then
        die "Comando 'modinfo' não encontrado (pacote kmod)."
    fi
    if kernel_has_w270; then
        ok "Seu kernel ($(uname -r)) já reconhece o W270 no $DRV — a regra não é necessária."
        [ -e "$RULE_DST" ] && info "  A regra antiga ainda está em $RULE_DST; pode removê-la com: $0 --uninstall"
        return 1
    fi
    if ! module_exists; then
        warn "O módulo $DRV não existe neste kernel ($(uname -r)); ele entrou no Linux por volta da versão 6.15."
        warn "O force feedback continua funcionando pelo driver genérico (hid-generic + usbhid),"
        warn "mas sem o quirk de senoide (quadrada/triângulo/serra saem fracas) e com zona morta nos eixos."
        warn "Nada foi instalado. Atualize o kernel para usar este script."
        return 1
    fi
    ok "Módulo $DRV disponível"
    check_hid_pid
    return 0
}

# ---------------------------------------------------------------- ações
rule_source() {
    if [ -r "$SCRIPT_DIR/$RULE_NAME" ]; then
        echo "$SCRIPT_DIR/$RULE_NAME"
    fi
}

install_rule() {
    local src
    src="$(rule_source)"
    if [ "$DRY_RUN" = 1 ]; then
        printf '  [dry-run] instalar %s em %s (modo 644)\n' "${src:-regra embutida}" "$RULE_DST"
    elif [ -n "$src" ]; then
        install -D -m 0644 "$src" "$RULE_DST"
    else
        mkdir -p "$(dirname "$RULE_DST")"
        printf '%s\n' "$RULE_CONTENT" >"$RULE_DST"
        chmod 0644 "$RULE_DST"
    fi
    ok "Regra instalada em $RULE_DST"
    run udevadm control --reload
    ok "Regras do udev recarregadas"
}

# Faz agora o mesmo que a regra faz no próximo "bind": hid-generic -> hid-universal-pidff.
rebind_now() {
    local ifaces=() i rebound=0
    mapfile -t ifaces < <(interfaces)
    if [ "${#ifaces[@]}" -eq 0 ]; then
        info "Volante não está conectado via USB agora; a regra vale a partir da próxima conexão."
        return 0
    fi
    run modprobe "$DRV"
    # Falha com "File exists" se o ID já foi adicionado antes — tudo bem.
    sysfs_write "0003 $VID $PID $QUIRK" "$HID_SYS/drivers/$DRV/new_id" || true
    for i in "${ifaces[@]}"; do
        if [ "$(driver_of "$i")" != "hid-generic" ]; then
            info "  $i já está em $(driver_of "$i"), mantendo"
            continue
        fi
        sysfs_write "$i" "$HID_SYS/drivers/hid-generic/unbind" || { warn "Não consegui soltar $i do hid-generic"; continue; }
        if sysfs_write "$i" "$HID_SYS/drivers/$DRV/bind"; then
            ok "$i → $DRV"
            rebound=1
        else
            warn "Falha ao associar $i ao $DRV; devolvendo ao hid-generic"
            sysfs_write "$i" "$HID_SYS/drivers/hid-generic/bind" || warn "  $i ficou sem driver: reconecte o cabo USB"
        fi
    done
    [ "$rebound" = 1 ] && info "Pronto. Jogos/apps que já estavam abertos precisam ser reabertos para ver o novo dispositivo."
    return 0
}

do_install() {
    preflight || exit 0
    need_root
    install_rule
    rebind_now
    info
    info "Confira com: $0 --status"
}

do_uninstall() {
    need_root
    if [ -e "$RULE_DST" ] || [ "$DRY_RUN" = 1 ]; then
        run rm -f "$RULE_DST"
        ok "Regra removida de $RULE_DST"
        run udevadm control --reload
        ok "Regras do udev recarregadas"
    else
        info "A regra não está instalada ($RULE_DST não existe)."
    fi
    local i bound=()
    mapfile -t bound < <(for i in $(interfaces); do [ "$(driver_of "$i")" = "$DRV" ] && echo "$i"; done)
    if [ "${#bound[@]}" -gt 0 ] && ! kernel_has_w270; then
        info "O volante continua no $DRV até você reiniciar o computador"
        info "(o ID adicionado em new_id só some quando o módulo é descarregado)."
        info "Se nenhum outro volante usa o $DRV, dá pra voltar agora com: sudo modprobe -r $DRV"
    fi
}

do_status() {
    local i any=0 drv
    info "${B}Kernel:${N} $(uname -r)"
    if ! module_exists; then
        info "  módulo $DRV: ${R}não existe${N} (kernel anterior ao ~6.15)"
    elif kernel_has_w270; then
        info "  módulo $DRV: ${G}presente, já suporta o W270 nativamente${N}"
    else
        info "  módulo $DRV: presente (W270 ainda não está na tabela do kernel)"
    fi
    info "  CONFIG_HID_PID: $(hid_pid_config)"
    if [ -e "$RULE_DST" ]; then
        info "${B}Regra udev:${N} ${G}instalada${N} ($RULE_DST)"
        if ! printf '%s\n' "$RULE_CONTENT" | cmp -s - "$RULE_DST"; then
            info "  (o conteúdo é diferente da versão deste script; reinstale para atualizar)"
        fi
    else
        info "${B}Regra udev:${N} não instalada"
    fi
    info "${B}Interfaces USB do volante (0003:$VID:$PID.*):${N}"
    for i in $(interfaces); do
        any=1
        drv="$(driver_of "$i")"
        case "$drv" in
            "$DRV") info "  $i  ${G}$drv${N}" ;;
            hid-generic) info "  $i  ${Y}$drv${N}" ;;
            *) info "  $i  $drv" ;;
        esac
    done
    [ "$any" = 0 ] && info "  (volante não conectado)"
    info
    info "A interface com force feedback é a primeira (.0001 na maioria dos casos). A outra"
    info "(teclado/mouse) não tem a página PID e funciona igual em qualquer um dos dois drivers."
}

# ---------------------------------------------------------------- main
while [ $# -gt 0 ]; do
    case "$1" in
        --install) ACTION="install" ;;
        --uninstall) ACTION="uninstall" ;;
        --status) ACTION="status" ;;
        --dry-run | -n) DRY_RUN=1 ;;
        -h | --help) usage; exit 0 ;;
        *) usage >&2; die "Opção desconhecida: $1" ;;
    esac
    shift
done

[ "$DRY_RUN" = 1 ] && [ "$ACTION" != status ] && info "${Y}Modo --dry-run: nada será alterado.${N}"
case "$ACTION" in
    install) do_install ;;
    uninstall) do_uninstall ;;
    status) do_status ;;
esac
