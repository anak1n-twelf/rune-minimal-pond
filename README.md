<div align="center">

# Minimal Pond

**Your own photo behind the OpenCode Rune window, seen through frosted glass, with text and icons kept crisp.**

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Release](https://img.shields.io/github/v/release/anak1n-twelf/rune-minimal-pond?label=release)](https://github.com/anak1n-twelf/rune-minimal-pond/releases/latest)
[![Checks](https://github.com/anak1n-twelf/rune-minimal-pond/actions/workflows/checks.yml/badge.svg)](https://github.com/anak1n-twelf/rune-minimal-pond/actions/workflows/checks.yml)
[![OpenCode Rune](https://img.shields.io/badge/OpenCode%20Rune-1.22%2B-6f42c1)](https://github.com/anomalyco/opencode-rune)
[![Platform](https://img.shields.io/badge/tested%20on-Windows-2ea44f)](minimal-pond/README.md#compatibility)

[Quick start](#quick-start) · [Feature tour](#feature-tour) · [Install](#install) · [Install with an agent](#install-with-an-agent) · [Updating](#updating) · [Repository](#repository-layout) · [Docs](#project-docs) · [Español](minimal-pond/README.es.md)

</div>

![A new session with a photo wallpaper behind frosted glass](minimal-pond/docs/images/hero.jpg)

Minimal Pond paints a photo of yours behind the whole Rune window. It stays sharp in the sidebar, the title bar and
the gaps between panels, and turns into frosted glass under the chat, the side panel and the composer. A quick panel
in the title bar changes everything live.

- **Text stays crisp.** The photo is blended under the page. Letters and icons keep their own colour.
- **One capability.** It asks for `shaders` and nothing else: no process, no server access, no secrets.
- **Nothing is sent anywhere.** Your photo stays on your computer. See [Privacy](minimal-pond/PRIVACY.md).
- **Works on its own.** [Signal](https://github.com/anak1n-twelf/rune-signal) is optional, and neither needs the other.

Rune has no slot for a background, so Minimal Pond ships a dark theme whose six background colours are unique. A
window shader finds those colours and lets the photo through them. That is why the effect needs the **Minimal Pond**
theme in the dark scheme; with any other theme it stays off and changes nothing.

## Quick start

1. [Install](#install) the plugin, restart Rune and allow the `shaders` capability when it asks.
2. In **Settings › Appearance**, choose the **Minimal Pond** theme and the dark colour scheme.
3. Click the photo icon at the top right of the title bar and choose an image from the open project's folder.

## Feature tour

### A quick panel in the title bar

![The quick panel with the wallpaper preview](minimal-pond/docs/images/panel.jpg)

A plain icon, in the same grey as the app's own, opens the panel (`Ctrl+Alt+Shift+M` does too). Pick a PNG, JPG, WEBP
or GIF, or paste an `https://` image link, for all projects or only for the open one. You can hide the icon in
Settings; the shortcut keeps working.

### Glass, surface by surface

![The Glass tab with its presets and sliders](minimal-pond/docs/images/glass.jpg)

Four presets (Subtle, Balanced, Glass and Solid) and a slider for each surface: sidebar, chat, right panel, web pages
and composer. Frosted and Dim, under the picture, set how the glass looks. The photo also fades while Settings or a dialog is open, as much as
you choose.

### The new-session logo

![The logo recoloured with the Golden style](minimal-pond/docs/images/logo.jpg)

Five styles, or your own colour, opacity and see-through amount for the big "opencode" logo, plus a line of text above
it. **Original** leaves it as Rune draws it.

### Settings › Minimal Pond

![The Minimal Pond settings page](minimal-pond/docs/images/settings.jpg)

Every control is also on a native Settings page, in English and Spanish, and settings search finds each one. The
wallpaper never fades on this page, so you see what you change.

### Together with Signal

With [Signal](https://github.com/anak1n-twelf/rune-signal) 0.7.0 or later, Signal's theme light is painted together
with your photo, and its cards get a little more blur. The **Moving light** slider controls it, and only shows while Signal is running.

## Install

```sh
opencode plugin add github:anak1n-twelf/rune-minimal-pond#main
```

Requires **OpenCode Rune** with plugin contract **1.22** or newer. With `#main`, OpenCode Desktop checks for updates
at startup and every 24 hours, installs them and reloads the plugin. On first start, confirm Minimal Pond when OpenCode
Desktop asks for its capabilities: it asks only for `shaders`. Then in **Settings › Appearance**, choose the
**Minimal Pond** theme and the dark colour scheme.

Remove a zip or manual copy first: the `minimal-pond` folder under `%APPDATA%\rune-opencode\plugins` (and any copy
passed to `--plugin-dir`). If both are present, OpenCode loads the local copy without any error, and the package and its updates
are not used until that copy is removed. Remove the package with
`opencode plugin remove github:anak1n-twelf/rune-minimal-pond#main`.

The package carries `minimal-pond/plugin.toml`, the modules (the WGSL shader is in `minimal-pond/shader.js`), both
locales and the manual images. Your settings, the project wallpaper paths and the cached copies of your wallpapers
live in Rune's plugin stores, outside the package folder, so updates keep them.

### Manual install (zip)

The zip from the [latest release](https://github.com/anak1n-twelf/rune-minimal-pond/releases/latest) is the manual
alternative to the package. This copy must be removed again before installing the package.

1. Download `minimal-pond-*.zip` and its `minimal-pond-*.zip.sha256` file, and check the SHA-256 against the digest
   in the `.sha256` file (`Get-FileHash minimal-pond-<version>.zip -Algorithm SHA256` on Windows).
2. Extract the zip into your Rune plugins folder. The zip already contains the `minimal-pond` folder.
   - Windows: `%APPDATA%\rune-opencode\plugins`, so you end up with `plugins\minimal-pond\plugin.toml`.
   - Or any folder you pass to Rune with `--plugin-dir`.
3. Restart Rune and allow the `shaders` capability when it asks.
4. In **Settings › Appearance**, choose the **Minimal Pond** theme and the dark colour scheme.

Tested on Windows; macOS and Linux are untested. Do not enable the plugin both from the plugins folder and from
`--plugin-dir`.

Read the full guide in [`minimal-pond/README.md`](minimal-pond/README.md): every setting, limits, compatibility and how
it works.

## Install with an agent

Copy this prompt into OpenCode (or any agent with shell access) on the Windows machine. GitHub adds a copy button to
the block.

```text
Install the Minimal Pond plugin for OpenCode Rune on this Windows machine.

1. Check for an old zip or manual copy at %APPDATA%\rune-opencode\plugins\minimal-pond. If it is a junction or
   reparse point, stop and tell me: it is a development checkout. If it is a normal folder, stop and ask me before
   removing it; while both exist, OpenCode loads that folder instead
   of the package.
2. Run: opencode plugin add github:anak1n-twelf/rune-minimal-pond#main
   If opencode is not on PATH, use the opencode CLI shipped with OpenCode Rune.
3. Do not edit other plugins or other entries in ~/.config/opencode. Do not start, restart or reconfigure Rune.
4. Report the installed version and tell me to confirm Minimal Pond when OpenCode Desktop asks for its capabilities
   (only "shaders"), then choose the Minimal Pond theme with the dark scheme in Settings > Appearance. Tell me to
   reload it in Settings > Extensions > Plugins if needed.

If anything fails, stop and show me the error.
```

### Manual install with an agent (zip)

```text
Install the Minimal Pond plugin for OpenCode Rune on this Windows machine from the latest release zip.

Source: https://github.com/anak1n-twelf/rune-minimal-pond (latest release)
Target: %APPDATA%\rune-opencode\plugins\minimal-pond

1. Read the latest release with the GitHub API. Download the asset named minimal-pond-*.zip and its
   minimal-pond-*.zip.sha256 file to a temp folder, and check that the SHA-256 matches.
2. Check that the zip contains minimal-pond/plugin.toml and minimal-pond/init.js, and read the version from
   plugin.toml.
3. If the target exists and is a junction or reparse point, stop and tell me: that is a development checkout and I
   should update it with git pull instead. Do not replace it.
4. If the target exists as a normal folder, copy it to
   %APPDATA%\rune-opencode\plugin-backups\minimal-pond-<timestamp> first.
5. Replace the target with the minimal-pond/ folder from the zip.
6. Do not touch %USERPROFILE%\.config\opencode. Do not start, restart or reconfigure Rune.
7. Report the installed version and tell me to restart Rune, allow the "shaders" capability, and choose the
   Minimal Pond theme with the dark scheme in Settings > Appearance.

If anything fails, stop and show me the error. Do not delete anything outside the target and the backup folder.
```

The agent needs PowerShell and network access; no admin rights. It does not touch your sessions.

## Updating

With `#main`, OpenCode checks for updates at startup and every 24 hours, installs a newer commit and reloads the
plugin. Without `#main`, run `opencode plugin update`. Remove the package with
`opencode plugin remove github:anak1n-twelf/rune-minimal-pond#main`.

Your settings, the project wallpaper paths and the cached copies of your wallpapers live in Rune's plugin stores,
outside the package folder, so updates keep them. See the [changelog](minimal-pond/CHANGELOG.md) for what changed.

### Updating a zip install

`dev/update.ps1` is for zip installs only: it refuses a package install and a junction. Replace the `minimal-pond`
folder with the one from the new release and restart Rune, or run from a checkout of this repository:

```powershell
powershell -ExecutionPolicy Bypass -File dev/update.ps1 -Check
powershell -ExecutionPolicy Bypass -File dev/update.ps1
```

It downloads the latest release zip, backs up the installed folder and replaces it.


## Repository layout

| Path | What it is |
| --- | --- |
| `minimal-pond/` | The plugin, exactly what the release zip carries |
| `minimal-pond/init.js` | Window half: theme, title bar icon, quick panel, settings page and commands |
| `minimal-pond/effect.js` | Life of the shader and the wallpaper texture |
| `minimal-pond/shader.js` | The window shader (WGSL) and its live values |
| `minimal-pond/ui.js` | The quick panel and the Settings page |
| `minimal-pond/prefs.js` | Defaults, validation, presets and theme colours |
| `minimal-pond/wallcache.js` | Copies of the chosen wallpapers, kept in the plugin store |
| `minimal-pond/backdrop.js` | The optional link with Signal |
| `minimal-pond/locales/` | English and Spanish strings; every key goes in both files |
| `minimal-pond/docs/images/` | The screenshots used in this README |
| `minimal-pond/test/` | Offline checks that need only `node` |
| `dev/check.ps1` · `dev/check.sh` | Load the plugin in an isolated Rune instance; manifest, syntax, locale and offline checks |
| `dev/update.ps1` | Zip installs only: downloads the latest release, backs up and replaces the installed plugin; refuses package installs and junctions |
| `package.json` | Root package for `opencode plugin add`: `exports` for the GUI manifest (`./gui-experimental`) and a tight `files` list |
| `plugin.schema.json` | Schema for `plugin.toml` (editor hint) |

## Project docs

- [Manual](minimal-pond/README.md) · [Manual en español](minimal-pond/README.es.md)
- [Privacy](minimal-pond/PRIVACY.md): what is stored on your computer and how to delete it.
- [Security](SECURITY.md): what the plugin can reach and how to report a vulnerability.
- [Contributing](CONTRIBUTING.md): locales, checks and the test plan.
- [Code of conduct](CODE_OF_CONDUCT.md).
- [Changelog](minimal-pond/CHANGELOG.md).

## Development

There is no build step. Edit the JavaScript, reload the plugin in **Settings › Extensions › Plugins**, and look at the
app.

```powershell
sh dev/check.sh                                          # manifest, syntax, locales and offline tests
powershell -ExecutionPolicy Bypass -File dev/check.ps1   # load it in an isolated Rune instance
```

There are no automated UI tests: load the plugin and look at the screens you changed. Add every user-facing string to
both locales.

## License

MIT. See [`LICENSE`](LICENSE). The wallpaper in the screenshots was generated for this project.