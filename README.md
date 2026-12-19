![Veyra — Access and Sound for Windows](docs/veyra.svg)

[Türkçe](README.tr.md) · [Build](#build-on-windows) · [Engine integration](#engine-integration) · [Contribute](CONTRIBUTING.md)

Veyra is a Windows tray app for people who switch between music, movies and games. Shape a sound profile with ten EQ bands, manage a local proxy, and choose what happens when you sign in to Windows.

> **Source build** — This repository contains the Rust desktop app, WebView2 interface, translations and 35 sound presets. The separate Access executable and system audio engine are **not included**. You can build and explore the UI without either engine. Connecting and applying audio effects require compatible components.

## Interface

| Access | Sound studio |
| :---: | :---: |
| [![Access connection status and activity counters](docs/access.png)](docs/access.png) | [![Everyday music preset and ten-band equalizer](docs/sound.png)](docs/sound.png) |

These screenshots use sample connection and engine data. Click either image to view it at full size.

## A typical session

1. Open **Sound** and start with a preset. Adjust individual bands, intensity and volume, then save the result under a new name. With an audio engine connected, hold the comparison button to hear the difference.
2. In **Automation**, choose whether to launch at sign-in, connect Access automatically or open Discord after connecting. Each switch works independently.
3. Close the window to release the WebView and keep Veyra in the tray. Right-click the tray icon to disconnect or quit.

The UI follows Windows region and locale settings. You can override the choice in Settings or switch back to automatic detection. Available languages include Türkçe, English, 简体中文, Español, हिन्दी, Português, বাংলা, Русский, 日本語 and Tiếng Việt.

## Build on Windows

Use a 64-bit Windows machine with [stable Rust](https://rustup.rs/), the Visual Studio C++ build tools and a Windows SDK for the MSVC toolchain, and the [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). Run these commands in PowerShell from the repository root.

```powershell
cargo build --locked --release
Copy-Item .\Veyra.ico .\target\release\
Copy-Item .\resources .\target\release\ -Recurse -Force
.\target\release\veyra.exe
```

The app looks for presets next to the executable first, then falls back to the source checkout. Cargo embeds `index.html` and `languages.json` at compile time, so rebuild after editing either file. No Node.js build step is required.

## Engine integration

| Component | What the desktop app expects |
| --- | --- |
| Access | A compatible `resources/access/VeyraAccess.exe` that accepts the run and restore commands and reports JSON events over stdout. See [access.rs](src/access.rs). |
| Sound | A compatible GZL Sound Audio installation. The optional installer also expects `resources/sound/install-engine.ps1`, its manifest and vendor files. See [setup.rs](src/setup.rs) and [sound.rs](src/sound.rs). |
| Tray | Keep `Veyra.ico` next to the executable. |

Only use trusted components. Audio installation requests administrator privileges. The Access integration uses Windows proxy settings. Apps that ignore those settings can connect directly. Veyra does not provide a system-wide VPN.

## Local data

Preferences and custom profiles live in `%APPDATA%\Veyra`. Access state lives in `%LOCALAPPDATA%\Veyra-Access`. A development build shares these locations with an installed copy. Quit the installed copy from the tray before testing a different build.

## Inside the project

| Area | Start here |
| --- | --- |
| Window lifecycle and UI messages | [main.rs](src/main.rs) · [tray.rs](src/tray.rs) |
| Interface and animations | [index.html](index.html) |
| Audio presets | [modes.json](resources/sound/modes.json) |
| Language detection and strings | [language.rs](src/language.rs) · [languages.json](languages.json) |

## License

Veyra is available under the [MIT License](LICENSE). Third-party dependencies and external engines retain their own licenses.
