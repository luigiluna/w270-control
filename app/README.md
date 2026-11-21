# W270 Control

Configurador aberto (Linux e Windows) para o volante **PCYES W270** e outros volantes da família
Lite Star / PXN que aparecem no Bluetooth como `FFB WHEEL …`. Substitui o app de celular oficial.

*Open-source desktop configurator (Linux & Windows) for the PCYES W270 and other Lite Star/PXN
"FFB WHEEL" racing wheels. Talks to the wheel over Bluetooth LE.*

## O que faz
- **Rotação** de 90° a 1080°
- **Força do force feedback** e inversão da direção
- **Efeitos do jogo**: mola, amortecimento, atrito e inércia
- **Perfis oficiais** por jogo (ETS2, ACC, Assetto Corsa, F1, Forza, WRC, rFactor 2…), atualizados
  da internet e com cópia embutida pra funcionar offline
- **Perfis próprios**: salve os ajustes atuais com um nome
- **Curvas dos pedais** (acelerador, freio, embreagem), com predefinições e edição arrastando os pontos
- **Teste ao vivo**: volante, pedais, câmbio H e botões em tempo real

> O force feedback dos jogos funciona via USB e não depende deste app. No Linux o volante usa o
> driver `hid-universal-pidff` (veja `linux/install.sh` e `docs/linux-ffb.md` na raiz do repositório).

## Usar
1. Ligue o volante, confira se o Bluetooth do computador está ativo e **feche o app do celular** (o volante aceita uma conexão por vez).
2. Abra o W270 Control → **Procurar volante**.

## Compilar
Requisitos: Rust (stable), Node.js; no Linux, `webkit2gtk-4.1` e BlueZ.

```sh
npm install
npm run dev      # desenvolvimento
npm run build    # gera .deb/.rpm/AppImage no Linux, .msi/.exe no Windows
cd src-tauri && cargo test   # testes do protocolo
```

A interface também abre num navegador comum, em **modo demonstração** (sem volante):
sirva a pasta `src/` e abra `index.html` (ou `index.html#demo=presets` pra ir direto a uma aba).

## Estrutura
| Caminho | Conteúdo |
|---|---|
| `src-tauri/src/protocol.rs` | Montagem e leitura dos pacotes BLE (com testes) |
| `src-tauri/src/ble.rs` | Conexão via `btleplug`, fila de comandos, telemetria |
| `src-tauri/src/presets.rs` | Perfis oficiais: API → cache → cópia embutida |
| `src/` | Interface (HTML/CSS/JS puro) |
| `src/presets/` | Cópia embutida dos perfis oficiais e imagens |

## Protocolo
Serviço BLE `ffe0`; comandos em `ffe1`, respostas por notificação em `ffe2` (opcode | 0x80).
Detalhes completos em [`docs/ble-protocol.md`](../docs/ble-protocol.md).

## Aviso
Projeto independente, sem relação com PCYES, PXN ou Lite Star. Os perfis oficiais vêm da API pública
usada pelo app do fabricante; as imagens dos jogos pertencem aos respectivos donos.
Use por sua conta e risco.
