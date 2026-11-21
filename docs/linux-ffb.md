# Force feedback do PCYES W270 no Linux

O W270 (USB `11ff:2360`, firmware 0x48) é um volante da família Lite Star / PXN V10 e usa o padrão
**USB HID PID** pra force feedback. O kernel já sabe falar esse protocolo, então o FFB dos jogos
funciona sem nenhum driver proprietário. O que falta é só o kernel reconhecer o ID do volante no
driver certo. Este documento resume o que foi testado e o que o `linux/install.sh` faz.

## Descritor HID

| Interface | Tamanho | Conteúdo |
|---|---|---|
| 0 | **1351 bytes** | Joystick (volante, pedais, botões) + página **PID** (force feedback) |
| 1 | 117 bytes | Teclado/mouse auxiliar (sem FFB) |

Os arquivos estão em [`descriptors/`](descriptors/): `if0_raw.bin`, `if1_raw.bin` e
`if0_decoded.txt` (saída do `hid-decode`).

> O descritor de 1331 bytes que foi capturado no Windows era uma **reconstrução do hidapi**, não o
> descritor original. O correto é o de 1351 bytes, lido no Linux.

### O que o firmware declara

- **Efeitos:** constante, ramp, periódicos (seno, quadrada, triângulo, dente de serra), mola
  (spring), damper, atrito (friction), inércia e ganho geral (device gain).
- **Não tem:** efeito custom nem autocenter. O kernel avisa
  `device has unknown autocenter control method`, o que é esperado.
- **Até 14 efeitos simultâneos** (Effect Block Index com máximo 14).
- O relatório Set Effect **não tem Start Delay** (usage `0xA7`). O `pidff` do kernel trata isso.

## O problema: só a senoide sai certa

Testando cada forma de onda isoladamente, o firmware só gera **senoide** corretamente. Quadrada,
triângulo e dente de serra saem bem mais fracas e indistinguíveis entre si. É o mesmo comportamento
dos PXN V10/V12, e por isso o kernel tem um quirk pra esses volantes:

- `HID_PIDFF_QUIRK_PERIODIC_SINE_ONLY` (`0x10`): o driver envia **todo efeito periódico como
  senoide**. Pra quem joga, isso é o que dá a sensação certa (vibração de zebra, motor etc.).

Esse quirk só existe no driver **`hid-universal-pidff`** (no kernel desde ~6.15). O `hid-generic`
usa o `pidff` sem quirks e ainda aplica **zona morta** (fuzz/flat) nos eixos do volante e dos pedais.
O `hid-universal-pidff` zera essa zona morta.

| | `hid-generic` (padrão) | `hid-universal-pidff` + quirk `0x10` |
|---|---|---|
| Constante, mola, damper, atrito, inércia | ✔ | ✔ |
| Senoide | ✔ | ✔ |
| Quadrada / triângulo / serra | fracas | ✔ (viram senoide) |
| Zona morta nos eixos | sim | não |

## Testes feitos

Com o `fftest` (pacote `linuxconsoletools`) no `hid-universal-pidff`, passaram: **força constante,
mola, senoide e damper**.

Os testes de "rumble" (strong/weak) do `fftest` **não fazem nada** neste volante. É esperado: o
`fftest` cria esses efeitos com direção 0, que no PID cai no eixo **Y**, e o volante só tem motor no
eixo X. Isso é uma limitação do teste, não dos jogos: jogos de corrida mandam efeitos direcionados
ao eixo do volante.

## Como a regra udev funciona

Enquanto o ID `11ff:2360` não estiver na tabela do `hid-universal-pidff`, o kernel associa o volante
ao `hid-generic`. A regra [`linux/99-pcyes-w270.rules`](../linux/99-pcyes-w270.rules) corrige isso
logo depois:

```udev
ACTION=="bind", SUBSYSTEM=="hid", ENV{HID_ID}=="0003:000011FF:00002360", DRIVER=="hid-generic", \
  RUN+="/bin/sh -c 'modprobe hid-universal-pidff; echo 0003 11FF 2360 10 > /sys/bus/hid/drivers/hid-universal-pidff/new_id 2>/dev/null; echo %k > /sys/bus/hid/drivers/hid-generic/unbind; echo %k > /sys/bus/hid/drivers/hid-universal-pidff/bind'"
```

1. Ela dispara no evento **`bind`**, quando o `hid-generic` acabou de assumir uma interface do volante.
   No evento `add`, o driver ainda não foi escolhido, então `DRIVER=="hid-generic"` não casaria.
2. Carrega o módulo `hid-universal-pidff`.
3. Registra o ID com `new_id`: `0003` (USB), `11FF`, `2360` e **`10`**, que é o `driver_data`, ou
   seja, o quirk `PERIODIC_SINE_ONLY`. Se o ID já tiver sido registrado, o erro é ignorado.
4. Solta a interface do `hid-generic` (`unbind`) e entrega ao `hid-universal-pidff` (`bind`). O novo
   bind gera um evento com `DRIVER=="hid-universal-pidff"`, então a regra não entra em loop.

A interface 1 (teclado/mouse) também passa pro `hid-universal-pidff`. Ela não tem a página PID, e o
driver a trata como um dispositivo comum, sem FFB.

### Instalar

```sh
cd linux
./install.sh --dry-run   # mostra o que vai fazer
./install.sh             # instala (pede sudo) e já troca o driver se o volante estiver conectado
./install.sh --status    # mostra o driver de cada interface
./install.sh --uninstall # remove a regra
```

O script não instala nada se o kernel já suportar o W270 nativamente ou se o `hid-universal-pidff`
não existir. Ele também avisa se o `CONFIG_HID_PID` estiver desligado.

Depois de `--uninstall`, o volante continua no `hid-universal-pidff` até reiniciar o computador (ou
até `sudo modprobe -r hid-universal-pidff`, se nenhum outro volante usar esse driver). O `new_id`
não tem como ser desfeito com o módulo carregado.

## O patch upstream

O suporte definitivo é um patch de 2 linhas no kernel: adicionar
`USB_DEVICE_ID_LITE_STAR_PCYES_W270 = 0x2360` ao `hid-ids.h` e uma entrada com
`HID_PIDFF_QUIRK_PERIODIC_SINE_ONLY` à tabela do `hid-universal-pidff.c`, igual ao que já existe pro
GT987 e pros PXN V10/V12. Quando isso estiver no kernel, o
kernel associa o volante ao driver certo, com o quirk, já no `add`, e **a regra udev deixa de ser
necessária**. O `install.sh --status` mostra isso, e o `install.sh` se recusa a instalar a regra
num kernel que já reconhece o volante.
