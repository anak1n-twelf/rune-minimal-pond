#!/bin/sh
# Dependency-free check for the Minimal Pond plugin (nothing but node): validate the manifest, parse every JavaScript
# module, compare the locale keys and run the offline tests. It never launches Rune and
# reads nothing outside the plugin folder.
#
#   sh dev/check.sh               # check the local minimal-pond/ folder
#   sh dev/check.sh path/to/minimal-pond
set -eu

script_dir=$(CDPATH= cd "$(dirname "$0")" && pwd)
repo_dir=$(dirname "$script_dir")
plugin_dir=${1:-"$repo_dir/minimal-pond"}

if [ ! -f "$plugin_dir/plugin.toml" ]; then
	echo "dev/check.sh: no plugin.toml under $plugin_dir" >&2
	exit 1
fi

fail() {
	echo "dev/check.sh: $*" >&2
	exit 1
}

command -v node >/dev/null 2>&1 || fail "node is required"

manifest=$plugin_dir/plugin.toml

# 1. Manifest: id, semantic version, contract.
id=$(sed -n 's/^[[:space:]]*id[[:space:]]*=[[:space:]]*"\([^"]*\)".*$/\1/p' "$manifest" | head -n 1)
[ "$id" = "minimal-pond" ] || fail "plugin.toml id must be \"minimal-pond\" (found \"${id:-none}\")"

version=$(sed -n 's/^[[:space:]]*version[[:space:]]*=[[:space:]]*"\([^"]*\)".*$/\1/p' "$manifest" | head -n 1)
[ -n "$version" ] || fail "plugin.toml has no version"
printf '%s\n' "$version" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$' ||
	fail "plugin.toml version is not semver: $version"

contract=$(sed -n 's/^[[:space:]]*contract[[:space:]]*=[[:space:]]*"\([^"]*\)".*$/\1/p' "$manifest" | head -n 1)
printf '%s\n' "$contract" | grep -Eq '^[0-9]+\.[0-9]+' ||
	fail "plugin.toml contract is missing or invalid: ${contract:-none}"

# 2. Every JavaScript module parses.
for file in "$plugin_dir"/*.js; do
	[ -f "$file" ] || fail "no .js modules under $plugin_dir"
	node --check "$file" || fail "node --check failed: $file"
done

# 3. The locales carry the same keys.
EN="$plugin_dir/locales/en.json" ES="$plugin_dir/locales/es.json" node -e '
const fs = require("fs");
function keys(file) {
  const walk = (value, prefix) =>
    Object.entries(value).flatMap(([key, child]) =>
      child && typeof child === "object" && !Array.isArray(child) ? walk(child, prefix + key + ".") : [prefix + key],
    );
  return walk(JSON.parse(fs.readFileSync(file, "utf8")), "").sort();
}
const en = keys(process.env.EN);
const es = keys(process.env.ES);
const missing = en.filter((key) => !es.includes(key));
const extra = es.filter((key) => !en.includes(key));
if (missing.length || extra.length) {
  for (const key of missing) console.error("en.json only: " + key);
  for (const key of extra) console.error("es.json only: " + key);
  process.exit(1);
}
console.log("dev/check.sh: locales match (" + en.length + " keys)");
' || fail "en.json and es.json do not have the same keys"

# 4. Root package.json for `opencode plugin add`: name, version, export target and files list.
node - "$repo_dir" <<'NODE'
const fs = require("fs"), path = require("path");
const root = process.argv[2];
const fail = (m) => { console.error("dev/check.sh: " + m); process.exit(1); };
let pkg;
try { pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")); } catch (e) { fail("package.json: " + e.message); }
const toml = fs.readFileSync(path.join(root, "minimal-pond", "plugin.toml"), "utf8");
const ver = (/^version = "([^"]+)"/m.exec(toml) || [])[1];
if (pkg.name !== "rune-minimal-pond") fail("package.json name must be rune-minimal-pond (found " + pkg.name + ")");
if (pkg.version !== ver) fail("package.json version " + pkg.version + " differs from plugin.toml " + ver);
if (pkg.type === "module") fail("package.json must not set type: module (the GUI modules are CommonJS)");
const exp = pkg.exports || {};
const target = exp["./gui-experimental"];
if (typeof target !== "string" || !target) fail("package.json exports[\"./gui-experimental\"] is missing");
if (path.basename(target) !== "plugin.toml") fail("package.json ./gui-experimental does not point to plugin.toml");
if (!fs.existsSync(path.resolve(root, target))) fail("package.json ./gui-experimental target is missing: " + target);
if (!Array.isArray(pkg.files) || pkg.files.length === 0) fail("package.json has no files list");
function walk(dir, out) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === ".git" || ent.name === "node_modules") continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full, out);
    else out.push(path.relative(root, full).replace(/\\/g, "/"));
  }
  return out;
}
const all = walk(root, []);
const glob = (p) => new RegExp("^" + p.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*").replace(/\?/g, "[^/]") + "$");
const covered = new Set();
for (const entry of pkg.files) {
  const clean = String(entry).replace(/^\.\//, "").replace(/\/$/, "");
  const re = glob(clean);
  const hits = all.filter((f) => f === clean || f.startsWith(clean + "/") || re.test(f));
  if (hits.length === 0) fail("package.json files entry matches nothing: " + entry);
  for (const f of hits) covered.add(f);
}
for (const f of all) {
  if (f.startsWith("minimal-pond/") && !f.startsWith("minimal-pond/test/") && !covered.has(f)) fail("plugin file not in package.json files: " + f);
}
NODE

# 5. Offline tests.
for file in "$plugin_dir"/test/*.test.js; do
	node "$file" || fail "test failed: $file"
done

echo "dev/check.sh: OK ($plugin_dir)"
