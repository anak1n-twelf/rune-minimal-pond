# Security

Minimal Pond is local code. It runs inside OpenCode Rune and only uses the services the host hands a plugin.

## What it can reach

- **`shaders` capability.** The only privileged capability it declares. It lets the plugin run its own GPU shader over
  the window. The shader reads the drawn window on the GPU to tell surfaces apart and draws the result on screen.
- **Image files you pick.** The host's file picker, limited to the open project's folder. The plugin reads the chosen
  file and keeps a copy (up to 12 MB) in its own plugin store.
- **An image link, if you set one.** Only `https://` links are accepted. The host downloads the image, up to 8 MB, and
  only while the effect is on.
- **Host state.** The theme and colour scheme, the open route and project folder, whether a dialog or Settings is open,
  and the window's visibility.
- **Signal, if it is installed.** The two plugins exchange how Signal's light is drawn: shader code, a picture and
  colours. The code Signal hands over becomes part of Minimal Pond's shader.

## What it does not do

It runs no process, writes no files outside its plugin store, reads no sessions or prompts, and makes no request to the
OpenCode server or to a model provider. It sends no data anywhere; the site of an image link you set sees a normal
image request from your computer.

Review the source before you install it. Do not install it into the application directory, and do not enable it both
from the plugins folder and from `--plugin-dir`.

## Reporting a vulnerability

Report vulnerabilities privately with a
[GitHub Security Advisory](https://github.com/anak1n-twelf/rune-minimal-pond/security/advisories/new). Please do not
file a public issue for a problem that is still unfixed.

Include the plugin version, the Rune version, and a minimal way to reproduce the issue. Do not include session
transcripts, session ids, or credentials.