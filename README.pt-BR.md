<div align="center">

[English](README.md) · **Português**

<img src="app/assets/icon.svg" width="96" alt="">

# W270 Control

**Configurador aberto para o volante PCYES W270 (e outros Lite Star / PXN “FFB WHEEL”)<br>
e suporte completo a force feedback no Linux.**

[Download](#download) · [Linux / FFB](#linux-force-feedback) · [Compilar](#compilar) · [Protocolo](docs/ble-protocol.md)

</div>

---

## Por que existe

O app oficial do volante é muito ruim, e o volante não tem suporte oficial no Linux.
Então resolvi as duas coisas: fiz ele funcionar no Linux, escrevi um patch para o kernel
(e deixei aqui um script que resolve enquanto isso) e fiz um app bom. Fim.

## O que é

O **PCYES W270** é um volante com force feedback da família Lite Star / PXN V10. A configuração dele
(rotação, força, efeitos, curvas dos pedais) só existia no app oficial de celular, via Bluetooth.
Este repositório tem duas coisas:

1. **W270 Control**, um app de desktop para **Linux e Windows** que fala o mesmo protocolo
   Bluetooth LE do app oficial e substitui o celular.
2. **Suporte a force feedback no Linux**: um script que associa o volante ao driver certo do
   kernel, para todos os efeitos funcionarem como deveriam.

As duas partes são independentes: o FFB dos jogos funciona via USB sem o app, e o app funciona
sem o script.

| Ajustes | Perfis |
|---|---|
| ![Ajustes](docs/screenshots/settings.png) | ![Perfis](docs/screenshots/presets.png) |
| **Pedais** | **Teste ao vivo** |
| ![Pedais](docs/screenshots/pedals.png) | ![Teste ao vivo](docs/screenshots/live.png) |

<sub>Capturas do app conectado a um W270 de verdade. A interface também roda em modo demonstração num navegador comum (`app/src/index.html#demo=<aba>`).</sub>

## Funcionalidades

- **Rotação** de 90° a 1080°, com atalhos para 270/360/540/900/1080°
- **Força do force feedback** (0–100 %) e inversão da direção
- **Efeitos do firmware**: mola, amortecimento, atrito e inércia
- **Perfis oficiais por jogo** (ETS2, ACC, Assetto Corsa, F1, Forza, WRC, rFactor 2…), atualizados
  pela internet e com uma cópia embutida para funcionar offline
- **Perfis próprios**: salve os ajustes atuais com um nome, ou duplique um perfil oficial para usar como ponto de partida
- **Curvas dos pedais** (acelerador, freio e embreagem), com predefinições e edição arrastando os pontos
- **Teste ao vivo**: volante, pedais, câmbio H e botões em tempo real
- **Simulação**: sinta os ajustes de força sem abrir um jogo (efeitos enviados pelo USB, com intensidade ajustável; é uma aproximação, já que cada jogo manda os seus próprios efeitos)
- **Aparência**: skins Lilás (padrão) e Clássico, tema claro/escuro/sistema e explicações ao passar o mouse em cada ajuste
- **Idiomas**: inglês (padrão) e português, com troca na hora; adicionar outro idioma é só criar um dicionário em `app/src/i18n.js`
- **Linux**: FFB completo com o driver `hid-universal-pidff` e sem zona morta nos eixos

## Download

Os instaladores ficam na página de **[Releases](https://github.com/luigiluna/w270-control/releases)**:

| Sistema | Arquivo |
|---|---|
| Windows 10/11 (x64, instalador) | `-setup.exe` (recomendado) ou `.msi` |
| Windows 10/11 (x64, sem instalação) | `W270-Control-windows-x64.exe` (requer WebView2) |
| Debian / Ubuntu | `.deb` |
| Fedora / openSUSE | `.rpm` |
| Qualquer Linux | `.AppImage` |
| Linux (FFB) | `install.sh` + `99-pcyes-w270.rules` |

### Como usar
1. Ligue o volante e o Bluetooth dele, e **feche o app do celular**. O volante aceita só uma conexão
   por vez.
2. Abra o W270 Control e clique em **Procurar volante**.
3. Ajuste o que quiser. Tudo é gravado no volante na hora e fica salvo nele (os ajustes valem para o
   modo atual do volante, normalmente PC DirectInput).

No Linux o app usa o BlueZ, então o serviço `bluetooth` precisa estar ativo. No Windows é preciso
um adaptador com Bluetooth LE (Windows 10 ou 11).

## Linux: force feedback

O volante usa o padrão USB HID PID, que o kernel já suporta. Mas o firmware só gera **senoide**
corretamente: quadrada, triângulo e dente de serra saem fracas. O driver `hid-universal-pidff`
(kernel ≥ ~6.15) tem um quirk para isso (`PERIODIC_SINE_ONLY`, o mesmo dos PXN V10/V12) e ainda
tira a zona morta que o `hid-generic` aplica. Como o ID `11ff:2360` ainda não está no kernel, uma
regra udev faz essa associação:

```sh
git clone https://github.com/luigiluna/w270-control.git && cd w270-control/linux
./install.sh --dry-run   # mostra o que vai fazer, sem mudar nada
./install.sh             # instala a regra (pede sudo) e troca o driver na hora
./install.sh --status    # mostra qual driver está em cada interface
./install.sh --uninstall # remove
```

O script **não instala nada** se o seu kernel já reconhecer o W270 ou se não tiver o
`hid-universal-pidff`. Ele também avisa se o `CONFIG_HID_PID` estiver desligado. Detalhes técnicos,
testes feitos e o que muda quando o suporte entrar no kernel oficial estão em
[`docs/linux-ffb.md`](docs/linux-ffb.md).

## Compilar

Requisitos: [Rust](https://rustup.rs) (stable) e Node.js 18+.
- **Linux:** `webkit2gtk-4.1`, `libdbus-1-dev`, `librsvg2`, `pkg-config`
  ([lista completa do Tauri](https://v2.tauri.app/start/prerequisites/)).
- **Windows:** WebView2 (já vem no Windows 11) e as Build Tools do Visual Studio.

```sh
cd app
npm install
npm run dev                      # desenvolvimento
npm run build                    # gera .deb/.rpm/.AppImage no Linux, .msi/.exe no Windows
(cd src-tauri && cargo test)     # testes do protocolo
```

A interface também abre num navegador comum, em **modo demonstração** (sem volante): sirva a pasta
`app/src/` (ex.: `python3 -m http.server -d app/src`) e abra `index.html`, ou
`index.html#demo=presets` para ir direto a uma aba.

Releases são geradas pelo GitHub Actions ([`release.yml`](.github/workflows/release.yml)) a cada tag
`v*`, como rascunho.

Para lançar uma versão, mantenha a mesma versão em `app/package.json`, `app/package-lock.json`,
`app/src-tauri/Cargo.toml`, `app/src-tauri/Cargo.lock` e `app/src-tauri/tauri.conf.json`,
depois envie uma tag correspondente (por exemplo `v0.1.0`). O workflow testa e compila os dois
sistemas e reúne em um único rascunho os instaladores, o executável direto do Windows,
os scripts de FFB do Linux e `SHA256SUMS.txt`. Revise o rascunho e publique pelo GitHub Releases.

Para gerar um build de teste, use **Actions → Release → Run workflow** em uma branch. Baixe
`w270-control-windows-x64` ou `w270-control-linux-x64` nos artefatos da execução (disponíveis por
14 dias). Execuções em branches não criam uma release.

### Estrutura

| Caminho | Conteúdo |
|---|---|
| `app/src-tauri/src/protocol.rs` | Montagem e leitura dos pacotes BLE (com testes) |
| `app/src-tauri/src/ble.rs` | Conexão via `btleplug`, fila de comandos, telemetria |
| `app/src-tauri/src/presets.rs` | Perfis oficiais: API → cache → cópia embutida |
| `app/src/` | Interface (HTML/CSS/JS puro) |
| `linux/` | `install.sh` e a regra udev |
| `docs/` | Protocolo BLE, FFB no Linux, descritores HID |

## Protocolo

O volante expõe o serviço BLE `ffe0`: os comandos vão em `ffe1`, e as respostas voltam por
notificação em `ffe2`, com o byte de opcode `| 0x80`. Ele foi obtido por engenharia reversa do app
oficial (`com.star.v10`) e validado no hardware. A documentação completa, com cada comando e os
layouts de resposta, está em **[`docs/ble-protocol.md`](docs/ble-protocol.md)**. Os descritores
HID USB estão em [`docs/descriptors/`](docs/descriptors/).

## Aviso

Este é um **projeto independente**, feito por usuários, **sem nenhuma relação com PCYES, PXN ou
Lite Star**. As marcas citadas pertencem aos seus donos.

Os **perfis oficiais e as imagens dos jogos** vêm da API pública do fabricante (a mesma usada pelo
app oficial), e uma cópia acompanha o app para uso offline. Esses dados e as imagens pertencem aos
respectivos donos e estão aqui só para manter a função de perfis do app.

O software é fornecido **sem garantia**: use por sua conta e risco.

## Licença

[GPL-3.0-or-later](LICENSE).
