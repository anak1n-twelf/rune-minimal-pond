# Minimal Pond for OpenCode Rune

A photo wallpaper behind the OpenCode Rune window, seen through frosted glass. The wallpaper stays
sharp in the gaps between panels. Under the chat, the side panel and the composer it shows blurred
and dimmed. The sidebar and title bar get a darker tint with the image faintly visible. Text and
icons stay crisp.

Minimal Pond is a native JavaScript plugin for OpenCode Rune.

![Wallpaper behind the window with the quick panel open](docs/images/panel.jpg)

![Minimal Pond settings page](docs/images/settings.jpg)

## What it is

Minimal Pond puts your own photo behind the Rune window. It ships the **Minimal Pond** dark theme,
a window shader that paints the wallpaper through the app surfaces, a quick panel, a Settings page
and commands that change everything live.

It works on its own. Signal is optional and neither plugin needs the other.

## Quick start

1. Install the plugin (see [Install](#install)) and approve the `shaders` capability when Rune asks
   for it. It is a high-impact capability: Rune lets plugins run custom GPU shaders with it.
2. Open **Settings › Appearance**, pick the theme **Minimal Pond** and use the dark colour scheme.
   Other themes are never changed; the shader stays off while another theme or the light scheme is
   active.
3. Click the photo icon at the top right of the title bar (or press `Ctrl+Alt+Shift+M`), choose a
   wallpaper image from the active project folder, and try the presets.
4. Reload the plugin or the window if needed.

## Features

- **Wallpaper picker.** Pick an image from the active project folder (PNG, JPG, WEBP, GIF, up to
  32 MB). The path, name and size are saved in the plugin store. The image fills the window, cropped
  to cover.
- **Per-project wallpapers.** With a project open, **All projects / This project** above the preview
  gives the project its own image or link. Settings lists the projects with their own wallpaper.
- **https image link.** Paste an `https://` link in the Wallpaper section and press Apply. Only
  `https://` links are accepted. The host applies a limit of 8 MB. A picked file still takes
  precedence, and the link is not stored as bytes.
- **Transparency sliders, 0-100** ("how much background shows through"):
  - **Sidebar** — sidebar, title bar and the gaps between panels. 0 leaves them solid; 100 shows
    the sharp photo. Its bright areas level off here, so text stays readable over a light photo.
  - **Chat** — chat page, its cards and the bottom panel. 0 is solid; 100 is the full frosted
    photo.
  - **Right panel** — the session's side panel, separate from the chat.
  - **Web pages** — wallpaper seen through web pages open in the right panel. 0 (default) keeps
    them solid, as their site draws them.
  - **Composer** — the message box and its own popups, in dark mode.
  - **Adaptive glass** — evens out the photo behind the message box: calmer over bright areas so text
    reads well, clearer over dark ones. 0 turns it off.
- **Frosted** (0-100): how frosted the glass is. It blurs the photo and adds a satin finish (a milky
  veil, fine grain and a thin light rim). 0 is clear glass.
- **Dim** (0-100): darkens the wallpaper under the panels only, not in the gaps.
- **Moving light** (0-100, default 60): the light of Signal's theme, painted together with the
  wallpaper, behind the page's text and cards. Only shown while Signal is running.
- **Logo** section: recolour the big blocky "opencode" logo on the new-session screen (five
  one-click styles, or ten quick colours with the full palette and colour code behind "More
  colours"; opacity; wallpaper seen through it) and add centred text above it (text, size, height,
  colour, opacity, wallpaper through it, capital letters, weight and spacing). The Original style
  leaves the logo unchanged.
- **Fade the wallpaper** (0-100 each, default 50): how much the wallpaper fades while a Settings
  page is open (this page never fades, so changes stay visible) and behind an open dialog. 0 leaves
  it untouched; 100 makes the window solid. Menus, popovers and dialogs are drawn above the shader
  and stay solid.
- **Presets:** Subtle, Balanced (default), Glass and Solid (table below).
- **On/off switch**, and a notice only when something keeps the effect from showing (theme
  missing, light scheme, compiling, failed, no wallpaper).
- **Settings page** (Settings › Minimal Pond), **quick panel** with Wallpaper, Glass and Logo tabs
  (`Ctrl+Alt+Shift+M` or the command palette), and **commands**: toggle panel
  `Ctrl+Alt+Shift+M`, toggle effect `Ctrl+Alt+Shift+E`, open settings.
- **Theme and scheme helper.** When the Minimal Pond theme is active in the light scheme, one
  button switches the scheme to dark.
- **English and Spanish** interface.

## Title bar button

A small plain photo icon at the top right of the title bar opens the quick panel. It has the
same neutral style as the app's own title bar icons. It is on by default.

To hide or show it, open **Settings › Minimal Pond** and turn **Show button in the title bar** on
or off. The shortcut `Ctrl+Alt+Shift+M` always works, also when the button is hidden. The command
palette can open the quick panel too.

## Using it with Signal (optional)

Signal is another plugin for OpenCode Rune. Minimal Pond works without it, and Signal does not need
Minimal Pond.

With **Signal 0.7.0 or later**, Minimal Pond adds one slider, shown only while Signal is running:

- **Moving light** paints Signal's light together with the wallpaper, behind the page's text and
  cards. It follows Signal's **Full page** switch.

Signal's cards also get a little more blur than the glass around them, so their text stays readable.

Signal describes how its light is drawn and hands over its picture and colours; Pond paints them.
Pond knows nothing about Signal's themes.

Old Signal versions such as 0.6.0 are not
supported: there is no link between them.

## Install

```sh
opencode plugin add github:anak1n-twelf/rune-minimal-pond#main
```

Requires OpenCode Rune with plugin contract **1.22**. With `#main`, OpenCode Desktop checks for updates at startup
and every 24 hours, installs them and reloads the plugin. On first start, approve the `shaders` capability when Rune
asks for it. The package carries `minimal-pond/plugin.toml`, the modules (the WGSL shader is in
`minimal-pond/shader.js`), both locales and the manual images.

Remove a zip or manual copy first: `%APPDATA%\rune-opencode\plugins\minimal-pond` (or the folder you pass to
`--plugin-dir`). If both are present, OpenCode loads the local copy without any error, and the package and its updates
are not used until that copy is removed. Remove the package with
`opencode plugin remove github:anak1n-twelf/rune-minimal-pond#main`.

### Manual install (zip)

1. Download `minimal-pond-*.zip` and its `minimal-pond-*.zip.sha256` file from the
   [latest release](https://github.com/anak1n-twelf/rune-minimal-pond/releases/latest), and check the SHA-256 against
   the digest in the `.sha256` file. Extract the zip into your Rune plugins folder (Windows:
   `%APPDATA%\rune-opencode\plugins`). The zip already contains the `minimal-pond` folder, so you end up with
   `plugins\minimal-pond\plugin.toml`.
2. Restart Rune. At the first start it asks for permission for the capabilities declared in `plugin.toml`. Minimal Pond
   asks only for `shaders`. Approve it.
3. Follow [Quick start](#quick-start).

You can also start Rune with `--plugin-dir` pointing at the folder that contains `minimal-pond`. Do not use both ways
at once: the plugin would load twice.

To disable the plugin without uninstalling it, use the switch in **Settings › Extensions › Plugins**. **Reload** on the
same page loads it again after a failure.

## Update

With `#main`, OpenCode checks for updates at startup and every 24 hours, installs a newer commit and reloads the
plugin. Without `#main`, run `opencode plugin update`. Remove the package with
`opencode plugin remove github:anak1n-twelf/rune-minimal-pond#main`. Your preferences, the project wallpaper paths and
the cached copies of your wallpapers live in Rune's plugin stores, outside the package folder, so updates keep them.

`dev/update.ps1` is the updater for zip installs only: it refuses a package install and a junction. For a zip install,
replace the `minimal-pond` folder with the one from the new release and restart Rune, or run from a checkout of the
[repository](https://github.com/anak1n-twelf/rune-minimal-pond):

```powershell
powershell -ExecutionPolicy Bypass -File dev/update.ps1 -Check
powershell -ExecutionPolicy Bypass -File dev/update.ps1
```

It downloads the latest release zip, backs up the installed folder and replaces it.

## Uninstall

Close Rune and delete the `minimal-pond` folder. The plugin store is left untouched; to delete the
stored data too, see [Privacy](#privacy).

## Compatibility

| Build | What loads | Notes |
| --- | --- | --- |
| OpenCode Rune (contract 1.22) and later | `init.js` and the `.js` modules | Plugin contract 1.22; the runtime is JavaScript (Psychoscript, CommonJS) |

Tested on Windows. Nothing in it is specific to one system, but macOS and Linux are untested. The frosted effect needs a Rune build that provides the
`Shaders` service and the `shaders` capability. Without it the plugin still loads the theme and its
controls, and shows the message from the locale string `status.unsupported`: "This Rune build does
not provide the Shaders service (needs contract 1.22 or later)".

## How it works

Rune has no "background behind the app" slot: the window is opaque. Minimal Pond therefore uses the
host's window shader (`Shaders.SetWindowShader("window")`, WGSL) plus a colour theme it ships
(`AddTheme`):

1. **Unique near-black tokens.** The plugin's dark theme, **Minimal Pond**, replaces six background
   tokens with unique near-black colours:

   | Token | Colour | Surfaces that use it in Rune |
   | --- | --- | --- |
   | `background-bg-deep` | `#07080b` | sidebar, title bar (window buttons included), window ground and the gaps between panels |
   | `background-bg-base` | `#0e1014` | chat page frame, side panel / bottom panel cards, settings page |
   | `background-bg-layer-01` | `#17191f` | composer (dark mode) and composer popups |
   | `background-bg-layer-02` | `#20232b` | raised cards, user bubble |
   | `background-bg-layer-03` | `#2a2e38` | nested cards |
   | `background-bg-layer-04` | `#343946` | deepest nested cards |

   Everything else (text, borders, accents, icons) is inherited from OpenCode's default theme. The
   light scheme is left untouched, and the shader stays off there.

2. **Window shader.** The shader reads the drawn window with `rune_sample_srgb` and the wallpaper
   from `t_tex0` (loaded from the workspace and fitted with `fill` = cover). It classifies every
   pixel: pixels painted with one of the six tokens belong to a surface; anything else (text, icons,
   hover tints, custom-coloured cards) is content, and up to 32 probe samples per pixel away from
   flat areas vote for the surface under it. Content keeps its own colour, and the wallpaper is
   added with a **screen blend** (`out = content + (1 - content) * wallpaper * strength`), so the
   image shows through the dark surfaces while light text and icons stay readable.

   - Sidebar, title bar and gaps (`bg-deep`): sharp wallpaper, deep near-black tint.
   - Chat, side panel, bottom panel and cards (`bg-base`, layers 02-04): the blurred wallpaper
     (16-tap Gaussian over a small copy of the photo, with a frosted veil, grain and rim; `frost`
     slider, 0-100 for a radius of 0-40 pt) dimmed by the `dim` slider.
   - Composer and its popups (`layer-01`): the same blurred, dimmed wallpaper at the composer
     strength.

3. **Live updates.** Slider drags call `Shaders.SetUniforms` on the live 64-float uniform block, so
   strengths, frost, dim and the on/off flag change with no view rebuilds. The shader is compiled
   asynchronously (`Shaders.Status`): a small stand-in shader paints the wallpaper, logo and frosted
   cards while the full shader compiles behind it. Text inside the shader layer is rendered to an
   offscreen window texture at full resolution and sampled 1:1 at texel centres, so it stays crisp.

The wallpaper texture is downscaled to at most 1600 px on the longest side and never leaves the
machine. You pick it inside a project. The first time that project is open, the plugin keeps a copy
(up to 12 MB) in its own store, so the wallpaper shows at launch, on a new session with no project
and in every other project.

## Limits

- **Needs `Shaders`.** On a Rune build without the `Shaders` service, the plugin loads but shows
  the message from `status.unsupported`.
- **Workspace images only.** Rune gives plugins no access to arbitrary local files, so the
  wallpaper is picked from the active project folder. The plugin does not request `process`.
- **Copies up to 12 MB each.** The plugin keeps one copy of each file wallpaper (the default and
  each project) once its project has been open, and uses it in every project. Images over 12 MB are
  not copied; they show only while their project is open.
- **https links.** The host applies a limit of 8 MB. A link is loaded again at each launch, is not
  stored as bytes, needs a network connection, and is not contacted while the effect is off.
- **Some surfaces cannot have separate sliders.** Rune draws several surfaces with the same theme
  token, and the shader tells surfaces apart by colour, not by rectangle masks. The right panel
  shares `bg-base` with the chat and is told apart by its width. Nested cards follow the Chat
  slider.
  Menus, popovers, dialogs and toasts are drawn above the shader and stay solid.

- **GPU cost.** While the window repaints, each pixel samples the window about 18 to 34 times, and blurred areas
  take 16 wallpaper taps (52 at a low Frosted, as in Subtle, where two copies of the photo are mixed). A static window is idle.
- **Fonts and icons are the host's.** Inter and OpenMono only; official icon names only (`photo`,
  `close`, `link`, `trash`, `settings-gear`); semantic colour tokens only.
- **One diagnostic line** is logged per window at startup (`minimal-pond: window shader ready`, or
  `failed` / `unavailable` with the reason). The menus show a notice when the effect cannot run.

### Presets

| Preset | Sidebar & title bar | Chat, bottom & right panel | Composer | Frosted |
| --- | --- | --- | --- | --- |
| Subtle | 40 | 10 | 20 | 30 |
| Balanced (default) | 70 | 25 | 45 | 45 |
| Glass | 90 | 45 | 75 | 65 |
| Solid | 0 | 0 | 0 | 0 |

`dim` defaults to 30 and is not changed by presets.

## Privacy

Minimal Pond stores your preferences, the project folder paths used as keys and a copy of each
chosen wallpaper (up to 12 MB each) in the plugin store on this computer. It sends nothing
anywhere. An `https://` link contacts that site from your computer, and only while the effect is
on. See [PRIVACY.md](PRIVACY.md) for what is stored and how to delete it.

## Files

```text
plugin.toml            id, version, contract 1.22, shaders capability, prefs and wallcache stores
init.js                window half: theme, window shader, popover anchor, title bar button, settings page, commands
prefs.js               stored preferences, presets, theme token palette, uniform layout helpers
shader.js              WGSL source and the live uniform block packing
backdrop.js            the link with Signal: its light, painted with the wallpaper
effect.js              shader lifecycle: Shaders.Create/Uniforms/SetWindowShader, wallpaper texture load, SetUniforms
ui.js                  quick panel and Settings page (native ui.* controls)
wallcache.js           copies of chosen wallpaper files kept in the plugin store
locales/en.json        English strings
locales/es.json        Spanish strings
test/static.test.js    node self-check (locales parity, uniforms, shader parameters, presets, UI)
test/backdrop.test.js  node self-check of the link with Signal (colour separation, clocks)
test/robust.test.js    node self-check of loading, copies and recovery of the wallpaper
test/copies.test.js    node self-check of the copy cache and the Signal link loop
test/titlebar.test.js  node self-check of the title bar button
README.md              this manual
README.es.md           Spanish manual
CHANGELOG.md           version history
PRIVACY.md             what is stored and how to delete it
LICENSE                MIT license
```

## Development

The plugin is plain JavaScript CommonJS. There is no build step.

Run the self-checks from this folder with node:

```sh
node test/static.test.js
node test/backdrop.test.js
node test/robust.test.js
node test/copies.test.js
node test/titlebar.test.js
```

The checks that need the Signal source folder (`../../signal`) run only when that folder exists.
Otherwise the test prints a line that says those checks were skipped, and all other checks still
run. The tests need no host.

To try a local copy in Rune, start it with `--plugin-dir` pointing at the folder that contains
`minimal-pond`. Reload it from **Settings › Extensions › Plugins › Reload** after a change.

## License

MIT. See `LICENSE`.
