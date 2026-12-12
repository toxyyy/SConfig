# SConfig

Switch between game settings profiles in one click. A local Windows app for sensitivity, graphics and keybinds.

**[Download the latest version](https://github.com/toxyyy/SConfig/releases/latest)**

![Game library](docs/library.png)

## Profiles per game

Keep separate setups for ranked, scrims or a friend who borrows your PC. Sensitivity is shown first on every card.

![Profiles for one game](docs/profiles.png)

## Online games too

For games that keep settings on their servers, save your sensitivity, DPI and crosshair code and copy them when needed.

![Profile for an online game](docs/online.png)

## Features

- Finds installed games from Steam, Epic, GOG, Ubisoft, EA, Xbox and Prism Launcher, and detects many config files
- Saves the changes a game makes into the active profile
- Keeps recovery points, so a switch can be undone
- Imports and exports profiles as ZIP files
- Stays in the tray, can start with Windows and updates itself

## How to use

1. Open a game and choose **Set up game**, or use **Add game**.
2. Create a configuration for each setup.
3. Close the game, then switch profiles.

Your data stays on your PC, in `%LOCALAPPDATA%\local.sconfig.configmanager`. Run with `--portable` to keep it next to the app.

*The games in these screenshots are made up.*

## Development

Needs Node.js 22.12+, stable Rust (MSVC) and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```powershell
npm ci
npm run tauri dev
```

```powershell
npm run tauri build
```

```powershell
cargo test --manifest-path src-tauri/Cargo.toml
```

To release, raise the version in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`, update `CHANGELOG.md`, then push a tag such as `v0.4.1`. GitHub Actions publishes it.
