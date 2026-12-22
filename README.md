![Veyra — Access and Sound for Windows](docs/veyra.svg)

[Türkçe](README.tr.md) · [Build](#build-on-windows) · [Engine integration](#engine-integration) · [Contribute](CONTRIBUTING.md)

Veyra is a Windows tray app for people who switch between music, movies and games. Shape a sound profile with ten EQ bands, manage a local proxy, and choose what happens when you sign in to Windows.

[Download for Windows x64](https://github.com/thommybabaprs/Veyra/releases/latest)

## Install on Windows x64

Open [Releases](https://github.com/thommybabaprs/Veyra/releases) and choose the asset ending in **Windows-x64-Setup.exe**. Exit any earlier copy from the tray. Setup installs for the current user. WebView2 Runtime is required.

- **Access** includes a loopback proxy and leaves existing Windows proxy configurations alone.
- **4.2.1** routes GİB and its subdomains directly through the Windows proxy configuration. Discord voice and streams can use additional TLS ports on `*.discord.media`. Quick Join can restart a hidden Roblox tray process stuck downloading settings.
- **Roblox Quick Join** requires Roblox Player and a connected Access session. Veyra reads the last experience from local Player logs and tries the open public server with the lowest reported ping. Region and actual latency may vary. Roblox rate limits trigger regular matchmaking.
- **Sound → Install engine** downloads the official [Equalizer APO 1.4.2 installer](https://sourceforge.net/projects/equalizerapo/files/1.4.2/) and checks its SHA-256 digest. Approve the installer, use the default folder and select your playback device. Defer restarting until Veyra has linked its profile. Restart Windows, then enable effects.
- If you already use Equalizer APO, back up your configuration first. Veyra appends `Include: veyra.txt` to the default `config.txt`. Disable effects before uninstalling. Equalizer APO remains installed separately.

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
New-Item -ItemType Directory -Force .\target\release\resources\access | Out-Null
Copy-Item .\target\release\veyra-access.exe .\target\release\resources\access\VeyraAccess.exe
Copy-Item .\Veyra.ico .\target\release\
Copy-Item .\resources\sound .\target\release\resources\ -Recurse -Force
.\target\release\veyra.exe
```

After editing the React interface, rebuild the embedded page before compiling Rust.

```powershell
cd ui
npm ci
npm run typecheck
npm run build
cd ..
```

Release builds use the resources next to the executable. For a dynamically linked WebView2 build, copy the x64 WebView2Loader.dll from the matching WebView2 SDK alongside the executable. Cargo embeds `index.html` and `languages.json` at compile time. Rebuild after editing either file.

For the installer, copy the three release executables and the x64 WebView2Loader.dll into `packaging/stage`, then compile `packaging/installer.iss` with Inno Setup 6.7.3. The installer adds **Roblox (Veyra)** to Start. Connect Access before using this shortcut. It checks the installed player's signature and passes proxy settings to that process only.

## Engine integration

[Access](src/bin/veyra-access.rs) runs on loopback and uses the Windows automatic proxy setting for HTTPS on port 443. Public HTTPS hostnames are sent to Google DNS over HTTPS with system DNS as a fallback. Access tries to reuse its previous local port when available. Plain HTTP, UDP and clients that ignore the proxy are outside its scope. Reachability depends on the network.

[Sound](src/sound.rs) writes standard Equalizer APO filters. The legacy GZL DSP effects are unavailable. The configuration folder must be writable. If you switch outputs, use Equalizer APO Device Selector to select the new device.

## Local data

Preferences and custom profiles live in `%APPDATA%\Veyra`. A development build shares these locations with an installed copy. Quit the installed copy from the tray before testing a different build.

## Inside the project

| Area | Start here |
| --- | --- |
| Window lifecycle and UI messages | [main.rs](src/main.rs) · [tray.rs](src/tray.rs) |
| Interface and animations | [React + TypeScript](ui/src) |
| Audio presets | [modes.json](resources/sound/modes.json) |
| Language detection and strings | [language.rs](src/language.rs) · [languages.json](languages.json) |

## License

Veyra is available under the [MIT License](LICENSE). Third-party dependencies and external engines retain their own licenses.
