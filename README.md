<div align="center">

**English** · [Português](README.pt-BR.md)

<img src="app/assets/icon.svg" width="96" alt="">

# W270 Control

**An open configurator for the PCYES W270 racing wheel (and other Lite Star / PXN "FFB WHEEL" models),<br>
plus full force feedback on Linux.**

[Download](#download) · [Linux / FFB](#linux-force-feedback) · [Build](#build) · [Protocol](docs/ble-protocol.md)

</div>

---

## Why this exists

The official app is bad, and the wheel has no official Linux support.
So I fixed both: I made it work on Linux, wrote a patch for the kernel (and left a script
here in the meantime), and made a app that works.

## What it is

The **PCYES W270** is a force feedback wheel from the Lite Star / PXN V10 family. Its settings
(rotation, strength, effects, pedal curves) used to live only in the official phone app, over
Bluetooth. This repo has two things:

1. **W270 Control**, a desktop app for **Linux and Windows** that speaks the same Bluetooth LE
   protocol as the official app, so you can leave the phone alone.
2. **Force feedback on Linux**: a script that binds the wheel to the right kernel driver, so every
   effect works the way it should.

They are independent. Game force feedback works over USB without the app, and the app works
without the script.

| Settings | Profiles |
|---|---|
| ![Settings](docs/screenshots/settings.png) | ![Profiles](docs/screenshots/presets.png) |
| **Pedals** | **Live test** |
| ![Pedals](docs/screenshots/pedals.png) | ![Live test](docs/screenshots/live.png) |

<sub>Screenshots of the app connected to a real W270. The UI also runs in demo mode in a normal browser (`app/src/index.html#demo=<tab>`).</sub>

## Features

- **Rotation** from 90° to 1080°, with shortcuts for 270/360/540/900/1080°
- **Force feedback strength** (0–100%) and reversed direction
- **Firmware effects**: spring, damper, friction and inertia
- **Official per-game profiles** (ETS2, ACC, Assetto Corsa, F1, Forza, WRC, rFactor 2…), updated
  from the internet, with a built-in copy so they work offline
- **Your own profiles**: save the current settings under a name, or duplicate an official profile
  as a starting point
- **Pedal curves** (throttle, brake and clutch), with presets and drag-the-points editing
- **Live test**: wheel, pedals, H-shifter and buttons in real time
- **Simulation**: feel the force settings without opening a game (effects sent over USB, adjustable intensity; an approximation, since every game sends its own effects)
- **Appearance**: Lilac (default) and Classic skins, light/dark/system theme, with explanations on hover for every setting
- **Languages**: English (default) and Brazilian Portuguese, switchable on the fly. Adding another
  one is just a new dictionary in `app/src/i18n.js`
- **Linux**: full FFB with the `hid-universal-pidff` driver, and no axis deadzone

## Download

Installers will live on the **[Releases](https://github.com/luigiluna/w270-control/releases)** page:

| System | File |
|---|---|
| Windows 10/11 (x64, installer) | `-setup.exe` (recommended) or `.msi` |
| Windows 10/11 (x64, no installation) | `W270-Control-windows-x64.exe` (requires WebView2) |
| Debian / Ubuntu | `.deb` |
| Fedora / openSUSE | `.rpm` |
| Any Linux | `.AppImage` |
| Linux (FFB) | `install.sh` + `99-pcyes-w270.rules` |

### How to use

1. Turn the wheel and its Bluetooth on, and **close the phone app**. The wheel only accepts one
   connection at a time.
2. Open W270 Control and click **Search for wheel**.
3. Change whatever you want. Everything is written to the wheel right away and stays saved on it
   (settings apply to the wheel's current mode, usually PC DirectInput).

On Linux the app uses BlueZ, so the `bluetooth` service has to be running. On Windows you need a
Bluetooth LE adapter (Windows 10 or 11).

## Linux force feedback

The wheel uses the standard USB HID PID protocol, which the kernel already supports. But the
firmware only gets **sine** right: square, triangle and sawtooth come out weak. The
`hid-universal-pidff` driver (kernel ≥ ~6.15) has a quirk for exactly that (`PERIODIC_SINE_ONLY`,
the same one the PXN V10/V12 use), and it also removes the deadzone that `hid-generic` applies.
Since the `11ff:2360` ID isn't in the kernel yet, a udev rule makes the binding:

```sh
git clone https://github.com/luigiluna/w270-control.git && cd w270-control/linux
./install.sh --dry-run   # shows what it would do, changes nothing
./install.sh             # installs the rule (asks for sudo) and switches the driver right away
./install.sh --status    # shows which driver each interface is using
./install.sh --uninstall # removes it
```

The script **installs nothing** if your kernel already knows the W270 or doesn't have
`hid-universal-pidff`. It also warns you if `CONFIG_HID_PID` is off. Technical details, what was
tested and what changes once support lands in the mainline kernel are in
[`docs/linux-ffb.md`](docs/linux-ffb.md).

## Build

Requirements: [Rust](https://rustup.rs) (stable) and Node.js 18+.
- **Linux:** `webkit2gtk-4.1`, `libdbus-1-dev`, `librsvg2`, `pkg-config`
  ([full Tauri list](https://v2.tauri.app/start/prerequisites/)).
- **Windows:** WebView2 (already in Windows 11) and the Visual Studio Build Tools.

```sh
cd app
npm install
npm run dev                      # development
npm run build                    # .deb/.rpm/.AppImage on Linux, .msi/.exe on Windows
(cd src-tauri && cargo test)     # protocol tests
```

The UI also opens in a normal browser in **demo mode** (no wheel needed): serve `app/src/`
(e.g. `python3 -m http.server -d app/src`) and open `index.html`, or `index.html#demo=presets`
to jump straight to a tab.

Releases are built by GitHub Actions ([`release.yml`](.github/workflows/release.yml)) for every
`v*` tag, as drafts.

To release, set the same version in `app/package.json`, `app/package-lock.json`,
`app/src-tauri/Cargo.toml`, `app/src-tauri/Cargo.lock` and `app/src-tauri/tauri.conf.json`,
then push a matching tag (for example `v0.1.0`). The workflow tests and builds both systems,
then assembles one draft with the installers, the standalone Windows executable, the Linux
FFB scripts and `SHA256SUMS.txt`. Review the draft and publish it from GitHub Releases.

For a test build, use **Actions → Release → Run workflow** on a branch. Download
`w270-control-windows-x64` or `w270-control-linux-x64` from the run's artifacts (kept for 14 days).
Branch runs do not create a release.

### Layout

| Path | What's in it |
|---|---|
| `app/src-tauri/src/protocol.rs` | Building and parsing BLE packets (with tests) |
| `app/src-tauri/src/ble.rs` | Connection via `btleplug`, command queue, telemetry |
| `app/src-tauri/src/presets.rs` | Official profiles: API → cache → built-in copy |
| `app/src/` | The UI (plain HTML/CSS/JS) |
| `linux/` | `install.sh` and the udev rule |
| `docs/` | BLE protocol, Linux FFB, HID descriptors |

## Protocol

The wheel exposes the BLE service `ffe0`: commands go to `ffe1`, and replies come back as
notifications on `ffe2`, with the opcode byte `| 0x80`. It was reverse engineered from the official
app (`com.star.v10`) and validated on the hardware. Full docs, with every command and response
layout, are in **[`docs/ble-protocol.md`](docs/ble-protocol.md)**. The USB HID descriptors are in
[`docs/descriptors/`](docs/descriptors/).

## Disclaimer

This is an **independent project**, made by users, with **no affiliation with PCYES, PXN or
Lite Star**. Trademarks belong to their owners.

The **official profiles and game images** come from the manufacturer's public API (the same one
the official app uses), and a copy ships with the app for offline use. That data and those images
belong to their owners and are here only to keep the app's profile feature working.


## License

[GPL-3.0-or-later](LICENSE).
