# Contributing

Minimal Pond is licensed under the MIT License in `LICENSE`. By submitting a contribution you agree that it may be
distributed under that license, and that you have the rights needed to submit it.

## Changes

- Keep the diff small.
- Plugins are JS only (`init.js`, Psychoscript runtime); there is no `.luau` tree.
- Add every user-facing string to both `minimal-pond/locales/en.json` and `minimal-pond/locales/es.json`, with the same keys in
  both files.
- There is no automated UI test. Load the plugin and look at the screen you changed.
- Before a pull request, run `sh dev/check.sh` from the repository root. It needs nothing but `node`: it validates
  `minimal-pond/plugin.toml` (id, semantic version, contract), runs `node --check` on every `.js` module, verifies that each
  module parses, checks that `en.json` and `es.json` carry the same keys, and verifies the root `package.json`
  (version, export target and files list). Pass a plugin folder as the first argument to check a different checkout, e.g.
  `sh dev/check.sh path/to/minimal-pond`. On Windows, `dev/check.ps1` still loads the plugin in an isolated Rune instance,
  and `dev/update.ps1` installs or updates zip installs from the releases (it refuses package installs and junctions).
- Do not commit credentials, session ids, real session data, or personal absolute paths.
- Do not edit `minimal-pond/LICENSE`.

## Reports

Use the issue templates for bugs and features. Report vulnerabilities through GitHub Security Advisories, as described
in `SECURITY.md`.
