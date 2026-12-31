# Changelog

## 0.4.4 - 2026-12-30

- **Marked cards in the sidebar are one piece of glass.** On a tall card, such as a chosen bot in Bots, the middle came out
  as a box of another shade, with dark specks and columns around the picture. The same behind an open dialog.
- **Faces in the sidebar keep their own colours.** The wallpaper came through their rims in patches, such as ears in two tones.

## 0.4.3 - 2026-12-30

- **A panel at full screen is clean.** OpenCode floats the composer and its menus over it on a frosted glass of its own,
  and the wallpaper came through them, their shadows and small letters in ragged patches. There the shader no longer picks
  surfaces by their colours: the wallpaper lies evenly over the whole panel, with the strength of the right panel's slider.
- **The Composer and Adaptive glass sliders work over a full-screen panel too.** The composer keeps its own strength there,
  and its shadow no longer leaves dots on the window's lower edge.
- **Fewer dots around the pills over the composer.** Their shadow was taken for a field of the composer, and the pill for a
  message still to be sent, one pixel yes and the next no.
- **Pictures stay whole.** The wallpaper came through the dark parts of the pictures in Nyx Media's gallery. Any plugin can
  now mark its pictures with the shader this one hands out (`minimal-pond.pictures`), and the shader leaves them alone.
- **No black band while a panel opens to full screen.** OpenCode leaves a strip unpainted as the panel slides in; the
  wallpaper now fills it.
- **An icon of its own**, a drop on the water. It shared the picture icon with Nyx Media.

## 0.4.2 - 2026-12-29

- **Pictures you open are solid.** In the image viewer the wallpaper showed through the dark parts of the picture. It now shows the picture exactly as it is, at any zoom, also while the full shader is still compiling.

## 0.4.1 - 2026-12-29

- **The wallpaper is back.** 0.4.0 painted nothing: its shader used a word that WGSL reserves, so it did not compile (`window shader failed` in the plugin's log).

## 0.4.0 - 2026-12-28

- **The composer's glass adapts to the photo behind it.** Over a bright area it lets less through, so the text you
  type stays readable; over a dark one it lets more through, so it still looks like glass. The new **Adaptive glass**
  slider (0-100, 60 to start with) sets how much; 0 is the look of 0.3.5. Queued messages and the composer's popups follow it.
- **No more specks along the top of the composer:** single pixels of its own shadow took the composer's glass.
- **Tables are one piece:** their header and frame took the composer's glass, as a light band. So did messages still to be sent. A table going under the
  chat's top edge no longer has a black line across it.
- **Menus and popovers over a message:** their soft shadow came out with a ragged dark edge, thin lines crossed the message, and the popover itself could take the chat's glass.
- **Menus look right from the first second:** while the full shader was still compiling, the search box, the chosen row and the pressed button of the model picker showed the photo at the chat's strength.
- **The right panel keeps its glass beside a menu:** a menu reaching over the gap between the chat and the panel gave the panel the chat's strength at that height, in a band.

## 0.3.5 - 2026-12-27

- **No more bars on queued messages.** In a narrow window, with a card at the foot of the sidebar (go-usage's quota), the tray above the composer came out in vertical bars: the search for its edge took steps longer than the strip beside it.
- **No more lines on the search box of Home.** The softened edge of the box has, for one pixel, the colour that marks a picture's frame, and some columns passed for part of a picture.
- **Cards keep one surface:** the lower edge of a sidebar card came out as a comb, tall hovered rows had an opaque middle, and a sidebar card changed strength halfway up with the terminal open.
- **Dots and dashes along the chat's edges are gone:** on its top edge with a menu open, and beside a selected session.
- **While the full shader is still compiling,** cards in the right panel no longer show a brick pattern.
- With the right panel very wide, a narrow chat keeps the chat's strength instead of a sidebar card's. The wallpaper preview has no stripes at a scale of 125 %.

## 0.3.4 - 2026-12-27

- **Questions follow the composer:** the card of a question takes the Composer slider and fill, all of it. The wallpaper showed through it in a brick pattern, because the search for the tray of queued messages met only parts of the card.
- **The active tab is glass all over:** a dark band crossed its middle, where the wallpaper did not show.

## 0.3.3 - 2026-12-27

- **Much less work for the graphics card.** Every letter of the chat searched its whole row for a picture's frame, and pictures and BetterUI's board went through every search. With a short chat at rest in a 1500 x 1180 window, OpenCode went from 5.0 % to 3.0 % of an RTX 5080; the bigger the window and the more text, the more it saves. BetterUI's board draws more smoothly, and it looks the same.
- **BetterUI's board is solid from the first second.** While the full shader was still compiling, the board was taken for the tray of queued messages and the photo showed through it in stripes.

## 0.3.2 - 2026-12-26

- **Minimal Pond recognises its own settings page again.** Current OpenCode versions name it `minimal-pond.minimal-pond`, so **Fade the wallpaper → In Settings** also faded the page where you adjust it.
- **Install with one command:** `opencode plugin add github:anak1n-twelf/rune-minimal-pond#main`, which also keeps it up to date. `dev/update.ps1` is now only for zip installs and stops when that package is installed.

## 0.3.1 - 2026-12-25

- **Queued messages follow the composer:** the tray above the message box takes the Composer slider and fill instead of the chat's, so its text stays as readable as the box below it.
- **Videos and pictures stay opaque:** a dark video frame or photo could match a theme tint or drop shadow and let the wallpaper show through it. Tints and shadows now count only beside real theme tokens, and BetterUI pictures and the video player carry an opaque matte the shader never blends.
- **The wallpaper preview in the menus** is loaded once and released, instead of again at every move of a slider.

## 0.3.0 - 2026-12-24

- **Frosted** slider (0-100) replaces Blur (0-40): one control for the blur, the milky veil, the fine grain and the light rim. Saved blur values are converted and give the same radius; presets stay the same presets. Going back to 0.2.0 resets the blur to its default.
- Satin finish: the veil, grain and rim belong to the glass, not to the photo, so they also show on panels that let little of it through. The top edge catches more light.
- **Readable sidebar and title bar on bright photos:** bright areas of the wallpaper level off there. Dark photos look the same.
- **About half the GPU work per frame**, with the same look: plain areas skip the far probes and the soft blur takes 16 samples instead of 36. Measured at 3456 x 2234 on an RTX 5080: Balanced 14.8 to 7.5 ms, Subtle 21.2 to 12.2 ms. Not measured on a Mac.
- The quick panel no longer shows the wallpaper through it for a moment when it opens.
- With the quick panel open on Home, the search box keeps its glass; it turned solid, with bits of its letters repeated.
- The start-up shader draws the same edges as the full one, so they no longer appear late.
- **Fewer sliders, none repeated:** Cards was a second blur and is gone (cards keep its default). **Moving light** only shows while Signal is running.
- **Quick panel:** Wallpaper has the picture, Frosted and Dim; Glass has the presets and a slider for each area, plus Moving light with Signal. The fades for Settings and dialogs are on the Settings page.

## 0.2.0 - 2026-12-23

First public release.

### Wallpaper
- **Per-project wallpapers:** with a project open, "All projects / This project" above the preview gives it an image or link of its own; Settings lists the projects with their own wallpaper.
- **https image link** as a wallpaper: paste an `https://` link and press Apply (max 8 MB, applied by the host). Links are loaded again at each launch, never stored as bytes, and are not contacted while the effect is off.
- A copy of every file wallpaper (the default and each project's, up to 12 MB each) is kept in the plugin store, so the wallpaper shows at launch, on a new session and in every project. Changing one project's wallpaper no longer loses the copies of other projects; picking the same file again refreshes its copy; large pictures are not read again on every change.
- The wallpaper returns after you minimise the window while it is still loading.
- **Web pages** slider: let the wallpaper show through web pages in the right panel. At 0 they stay solid.
- The wallpaper preview is a plain photo, without the real wallpaper behind its dark areas.

### Glass and panels
- **Cards** slider (0-100, default 24): a blur of its own behind Signal's cards, on top of the general blur. At 0, cards use the general blur.
- Blur looks like frosted glass: 36 taps over a small copy of the photo, with a soft veil, fine grain and a light rim.
- **Right panel** has its own slider, separate from the chat, and its frosted area follows the panel while you drag it.
- Cards in the left sidebar sit a step above the sidebar instead of taking the chat's strength.
- Pictures, avatars and filled buttons stay opaque; faint grey text and coloured avatars keep their colour.
- Menus and popover shadows blend with the surface under them, and dialog and pill edges stay clean.
- **Settings and dialogs** sliders: the wallpaper fades while Settings is open (this page never fades) and behind an open dialog.
- The logo, the text above it and the composer fade in smoothly on a new session instead of flashing.

### Signal (optional)
- **Moving light** slider (0-100, default 60), which replaces Overlays: Signal's light is painted together with the wallpaper, behind the page's text and cards. It follows Signal's **Full page** switch.
- Signal describes how its light is drawn, and hands over its picture and colours; Pond paints them. Nothing about Signal's themes is built into Pond.
- Signal's themes fill the page even without a wallpaper.
- **Signal 0.7.0 or later** is needed. Old versions such as 0.6.0 are not supported (no link between them).
- Without Signal, Cards and Moving light do nothing; everything else works.

### Logo and menus
- **Logo** section: recolour the big blocky "opencode" logo on the new-session screen (five styles, or ten quick colours with the full palette and colour code behind "More colours"; opacity; wallpaper through it) and add centred text above it (text, size, height, colour, opacity, wallpaper through it, capital letters, weight and spacing).
- **Redesigned quick panel:** three tabs (Wallpaper, Glass, Logo), a preview, sliders of equal length and the effect switch in its title bar. It hides the wallpaper and moving light behind it, and no longer asks for a wallpaper while a Signal theme fills the page.
- **Title bar icon:** a plain neutral photo icon at the top right opens the quick panel. Hide it in Settings › Minimal Pond › Show button in the title bar; `Ctrl+Alt+Shift+M` always works.
- The Settings page uses the app's own settings rows, so settings search jumps to each control. Text fields take typing in the quick panel while Settings is open too.

### Start-up and performance
- Faster start: a small shader paints the wallpaper, logo and frosted cards while the full one compiles behind it.
- The wallpaper is restored after the window is covered or minimised.

## 0.1.0 - 2026-12-21

- First version of **Minimal Pond**: a photo wallpaper behind the OpenCode Rune window with frosted-glass panels.
- Adds the **Minimal Pond** dark theme (`minimal-pond:minimal`): six background tokens use unique near-black colours so the shader can tell surfaces apart; the rest is inherited from OpenCode's default theme.
- Window shader (`Shaders.SetWindowShader("window")`, WGSL, capability `shaders`): keeps the wallpaper sharp on the sidebar and title bar, blurs and dims it under the chat, panels, cards and composer, and screen-blends it so text stays crisp.
- Live 64-float uniform block for strengths, blur, dim and the on/off switch.
- Workspace wallpaper picker (PNG/JPG/WEBP/GIF, up to 32 MB), Pond Desktop presets (Subtle, Balanced, Glass, Solid), quick panel, Settings page and commands.
- Status notices for a missing Shaders service, another theme, the light scheme, compiling, failure, effect off and no wallpaper.
- English and Spanish locales; MIT license.
