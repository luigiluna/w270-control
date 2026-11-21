# PCYES W270 — Protocolo BLE de configuração

Engenharia reversa (estática) do app oficial. Nada foi instalado/executado.

> Os caminhos `re/…`, `tools/…` e `docs/linux-tests/…` citados abaixo são do repositório de pesquisa
> e não estão publicados aqui (o APK descompilado não é redistribuível). A implementação usada
> pelo app está em `app/src-tauri/src/protocol.rs`.

- APK: `re/apk/RacingWheel_release.apk` (de `https://appgame.app/RacingWheel_release.apk`)
- SHA-256: `bf82528dabd806d2371f7d96038c60a1d51ff687326b4f127b440efb91c7f7f4`
- Pacote `com.star.v10`, versão 1.0.25 (code 26). Kotlin nativo; libs `.so` são só o Huawei HMS Scan Kit (QR code).
- Código relevante: `re/jadx/sources/com/star/v10/device/Device_FFB.java`, `DeviceProfile.java`,
  `DeviceState.java`, `TestData.java`; UI em `ui/activity/MainActivity.java`, `ui/bean/ParamItem.java`.
- Backend do app: `https://api.e-pxn.com.cn/` (lista de jogos/perfis; não é necessário pra configurar o volante).

> O app é o mesmo da linha PXN V10/Lite Star. A lista de nomes BLE "ângulo grande" (até 1080°)
> inclui literalmente `FFB WHEEL PCYES W270`, junto com GT987, V980..V987, Vortex, Vantage, X5 etc.

## Transporte

| Item | Valor |
|---|---|
| Nome anunciado | começa com `FFB WHEEL` (W270: `FFB WHEEL PCYES W270`) |
| Serviço | `0000ffe0-0000-1000-8000-00805f9b34fb` |
| Escrita (comandos) | característica `ffe1` (write) |
| Notificação (respostas) | característica `ffe2` (habilitar CCCD `2902`) |

Fluxo do app: um comando por vez, numa fila. Depois de escrever, espera a notificação de resposta
(timeout 500 ms, até 3 reenvios com 2 s; depois desconecta). Ocioso: checa a fila a cada 100 ms.

**Resposta = comando | 0x80** no byte 0 (0x50→0xD0, 0x51→0xD1, 0x53→0xD3, 0x54→0xD4).
Todos os inteiros multi-byte são **little-endian**.

## Comandos (app → volante, em `ffe1`)

| Bytes | Função | Resposta |
|---|---|---|
| `50 01` | Ler estado | `D0` (ver DeviceState) |
| `51 <modo> <n>` | Ler bloco de perfil `n` = 0..5 do modo | `D1` (ver DeviceProfile) |
| `52 <modo> <n> <dados…>` | Gravar bloco de perfil (20 bytes no total) | `D2` |
| `53 01 <modo>` | Trocar modo (app só permite 1=DInput, 2=XInput) | `D3 01` |
| `53 02 <modo> <alvo> <novo>` | Remapear botão `alvo` → `novo` | `D3 02 … <alvo> <novo>` |
| `53 03 <modo> <ffb> <rev>` | Força do FFB (0..100) e inverter FFB (0/1) | `D3 03` |
| `53 04 01 01 <ang lo> <ang hi>` | Ângulo de rotação em graus (uint16 LE) | `D3 04` |
| `53 08 <modo>` | Reset de fábrica do modo | `D3 08` |
| `53 09 01 <spring> <damper> <friction> <inertia>` | Forças "ambiente" do firmware, 0..100 cada | `D3 09` |
| `54 01` / `54 02` | Liga / desliga modo de teste (telemetria) | `D4 …`, `D4 03 …` contínuo |

### Faixas usadas pela UI
| Parâmetro | Faixa | Passo | Nome no app |
|---|---|---|---|
| Ângulo | 90..1080° (W270 é "bigger angle"; outros 90..900) | 10° | ANGLE |
| FFB | 0..100 | 10 | FORCE FEEDBACK (+ REVERSE) |
| Spring | 0..100 | 10 | "SUSPENSION FORCE" |
| Damper | 0..100 | 10 | "BRAKING FORCE" |
| Friction | 0..100 | 10 | "POWER OF THE ENVIRONMENT" |
| Inertia | 0..100 | 10 | "POWER OF CONTROL" |

(O passo de 10 é só da UI; o firmware recebe o valor inteiro, então provavelmente aceita qualquer valor.)

### Modos (`com.star.v10.extension.Mode`)
`0` esperando · `1` PC DInput · `2` PC XInput · `3` PS3 HID · `4` PS3 Sony · `5` PS4 volante ·
`6` PS4 gamepad · `7` Xbox 360 · `8` Xbox One volante · `9` Xbox One gamepad · `10` Android · `11` Switch Pro

## Respostas (volante → app, em `ffe2`)

### `D0` — DeviceState
| Offset | Tipo | Campo |
|---|---|---|
| 2 | u8 | modo atual |
| 3 | u16 (app usa só o byte baixo) | versão do firmware |
| 5 | u8 | estado dos pedais |
| 6 | u8 | estado do câmbio |
| 7 | u8 | angleMode |

### `D1` — DeviceProfile (bloco `n` em data[2], dados a partir de data[3])
| n | Conteúdo |
|---|---|
| 0 | keymap: 16 bytes, um por botão, na ordem `0,1,2,…,13,17,16` |
| 1 | keymap: 17 bytes, ordem `14,15,47,20,21,…,33` |
| 2 | keymap `34,35` (2 bytes) · **ângulo u16** · ffb u8 · spring u8 · damper u8 · friction u8 · inertia u8 · ffbReverse u8 |
| 3 | curva do acelerador: 4 pontos × (u16 x, u16 y) |
| 4 | curva do freio: 4 pontos × (u16, u16) |
| 5 | curva da embreagem: 4 pontos × (u16, u16) |

Gravar (`52`) usa exatamente o mesmo layout, com buffer de 20 bytes. Valor de keymap = código do botão
substituto (igual ao próprio código = sem remapeamento).

### `D4 03` — Telemetria do modo de teste
| Offset | Conteúdo |
|---|---|
| 2 | bits → botões 0..7 |
| 3 | bits → botões 8..15 |
| 4 | bits 0..1 → botões 16, 17 |
| 6 | ângulo do volante (u8, escala reduzida) |
| 8 / 9 / 10 | acelerador / freio / embreagem (u8) |
| 12 | bits 0..3 → botões 25, 26, 23, 24 |
| 13 | câmbio: 1..6 = marcha, 255 = ré, 0 = neutro |

## Exemplos
```
50 01                      ler estado
51 01 02                   ler bloco 2 (ângulo/forças) do modo DInput
53 04 01 01 38 04          ângulo = 0x0438 = 1080°
53 04 01 01 84 03          ângulo = 900°
53 03 01 64 00             FFB 100%, sem inverter (modo DInput)
53 09 01 00 00 00 00       zera spring/damper/friction/inertia do firmware
```

## Observações
- **spring/damper/friction/inertia do firmware** são forças aplicadas pelo próprio volante, *somadas* ao
  FFB do jogo. Pra sim no PC o normal é deixar em 0 e deixar o jogo mandar os efeitos.
- O Set Effect via USB não altera nada disso; essas configurações só existem via BLE (e ficam salvas no volante).
- Existe um segundo protocolo (`Device_Test.java`, notificação em `ffe4`, comando extra `C2 01 00 00 00`)
  e outro pra família V12/direct drive (`Array_V12`); não se aplicam ao W270.

## A validar no hardware
1. Nome BLE real e se `ffe0/ffe1/ffe2` existem (os `tools/ble_*.py`).
2. `50 01` → layout do `D0` (modo, versão).
3. `51 01 00..05` → perfis; conferir o ângulo atual no bloco 2.
4. Só depois: escritas (`53 04` ângulo, `53 03` FFB), conferindo pelo `evtest` (faixa do ABS_X muda com o ângulo).

## Validação no hardware (2026-11-21, Linux + bleak, somente leitura)
Log: `docs/linux-tests/ble_read1.log`. Ferramenta: `tools/w270ble.py`.

- Nome `FFB WHEEL PCYES W270`, endereço `9C:7F:64:xx:xx:xx` (omitido). Serviço `ffe0` presente.
  Propriedades reais: `ffe1` read/write/notify, `ffe2` write/notify. Escrever em `ffe1` + notificar `ffe2` funciona (como no app).
- `50 01` → `d0 01 01 48 00 02 1a 14 53 04 01 01 84 03 02 01 84 03 00 00`
  - modo 1 (PC DInput), **versão 0x48 = bcdDevice 0.48 do USB** ✔, pedais 2, câmbio 0x1a, angleMode 0x14.
  - Bytes 8..17 (`53 04 01 01 84 03 02 01 84 03`) não são lidos pelo app. Parece eco de um comando de ângulo de 900° (0x0384) — a investigar.
- `51 01 02` → ângulo **1080°**, FFB 100, mola/damper/atrito/inércia **80/80/80/80**, sem inverter.
- Curvas dos 3 pedais: lineares, `(0,0) (1365,21845) (2730,43690) (4095,65535)` (entrada 12 bits → saída 16 bits).
- Keymaps: identidade (nenhum botão remapeado).
