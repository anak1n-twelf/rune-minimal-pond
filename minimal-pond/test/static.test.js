// Static self-checks for Minimal Pond (run with: node test/static.test.js).
// Covers what can be verified without the host: locales, manifest, preferences, the
// uniform-block layout mirrored by the WGSL, and a CPU simulation of the shader's
// surface classifier on a synthetic window (including hover tints and text).

const fs = require("node:fs");
const path = require("node:path");
const Prefs = require("../prefs");
const Shader = require("../shader");

const ROOT = path.join(__dirname, "..");
let passed = 0;
let failed = 0;

const later = []; // tests that need to wait: they run one after another at the end
function ok(cond, name, extra) {
	if (cond) {
		passed += 1;
	} else {
		failed += 1;
		console.log("FAIL " + name + (extra !== undefined ? "  " + extra : ""));
	}
}

// ---------------------------------------------------------------------------------------
// Manifest, locales, sources
// ---------------------------------------------------------------------------------------

const toml = fs.readFileSync(path.join(ROOT, "plugin.toml"), "utf8");
ok(/^id = "minimal-pond"$/m.test(toml), "plugin.toml id");
ok(/^name = "Minimal Pond"$/m.test(toml), "plugin.toml name");
ok(/^contract = "1.22"$/m.test(toml), "plugin.toml contract 1.22");
ok(/^capabilities = \["shaders"\]$/m.test(toml), "plugin.toml declares only the shaders capability");
ok(!/"(process|network|server-write|terminal|workspace-write|secrets)"/.test(toml), "plugin.toml requests no process/network/write capability");
ok(/^version = "\d+\.\d+\.\d+"$/m.test(toml), "plugin.toml semver version");
ok(/\[\[stores\]\]\s*\nname = "prefs"/.test(toml), "plugin.toml prefs store");

const en = JSON.parse(fs.readFileSync(path.join(ROOT, "locales", "en.json"), "utf8"));
const es = JSON.parse(fs.readFileSync(path.join(ROOT, "locales", "es.json"), "utf8"));
const enKeys = Object.keys(en).sort();
const esKeys = Object.keys(es).sort();
ok(JSON.stringify(enKeys) === JSON.stringify(esKeys), "locales have identical key sets", JSON.stringify({ onlyEn: enKeys.filter((k) => !(k in es)), onlyEs: esKeys.filter((k) => !(k in en)) }));
for (const k of enKeys) {
	ok(typeof en[k] === "string" && en[k].trim() !== "", "en " + k + " non-empty");
	ok(typeof es[k] === "string" && es[k].trim() !== "", "es " + k + " non-empty");
}

const initSrc = fs.readFileSync(path.join(ROOT, "init.js"), "utf8");
const uiSrc = fs.readFileSync(path.join(ROOT, "ui.js"), "utf8");
const effectSrc = fs.readFileSync(path.join(ROOT, "effect.js"), "utf8");
const sourceText = initSrc + "\n" + uiSrc;
const literalKeys = new Set();
for (const m of sourceText.matchAll(/\bt\("([a-z0-9_.]+)"/g)) {
	if (!m[1].endsWith(".")) {
		literalKeys.add(m[1]);
	}
}
let missingKeys = [];
for (const k of literalKeys) {
	if (!(k in en) || !(k in es)) {
		missingKeys.push(k);
	}
}
ok(missingKeys.length === 0, "every literal i18n key exists in en and es", missingKeys.join(", "));
// Dynamic families used in the UI: preset.*, status.*, slider.*
const families = {
	preset: Prefs.PRESET_IDS,
	status: ["active", "off", "pending", "failed", "unsupported", "theme", "light", "noWallpaper", "waiting"],
	sliders: ["sidebar", "chat", "side", "composer", "adapt", "frost", "dim"],
};
for (const id of families.preset) ok("preset." + id in en && "preset." + id in es, "preset locale " + id);
for (const id of families.status) ok("status." + id in en && "status." + id in es, "status locale " + id);
for (const id of families.sliders) {
	ok("slider." + id + ".title" in en && "slider." + id + ".description" in en, "slider locale en " + id);
	ok("slider." + id + ".title" in es && "slider." + id + ".description" in es, "slider locale es " + id);
}
// The quick panel and the shader agree on its two colours, or the page would show through it.
const panelMarks = /PANEL_MARKS = \["#(\w{6})", "#(\w{6})"\]/.exec(uiSrc).slice(1);
const inPanel = fs.readFileSync(path.join(ROOT, "shader.js"), "utf8").split("fn mp_in_panel")[1];
const shaderMarks = [...inPanel.matchAll(/let (?:fill|edge) = vec3<f32>\(([\d., ]+)\)/g)].slice(0, 2).map((m) => m[1].split(",").map((v) => Math.round(Number(v) * 255).toString(16).padStart(2, "0")).join(""));
ok(panelMarks.join() === shaderMarks.join(), "panel colours match the shader", panelMarks + " / " + shaderMarks);
const panelBody = inPanel.split("\nfn ")[0];
ok(panelBody.includes("14.0 * uvPt.y") && panelBody.includes("mp_mark_at(at + step") && panelBody.includes("mp_mark_at(at - step"), "mp_in_panel checks 14 pt above and below the fill for the corner");
ok((panelBody.match(/for \(var i: i32 = 0; i < 37; i = i \+ 1\)/g) || []).length === 1 && panelBody.includes("i = -1") && panelBody.includes("again"), "mp_in_panel restarts the same probe loop once for the corner");
// The UI code references every slider/status/preset/theme variant it needs.
for (const id of families.preset) ok(uiSrc.includes("preset." + id) || sourceText.includes("t(\"preset.\" + id)"), "ui uses preset." + id);
for (const id of families.sliders) ok(uiSrc.includes('slider(view, "' + id + '"'), "ui has slider " + id);
ok(effectSrc.includes("Shaders") || effectSrc.includes('GetService("Shaders")'), "effect uses the Shaders service");
ok(!/GetService\("(Process|Http|Secrets|Server|Browser)"\)/.test(sourceText + effectSrc), "no privileged services requested");

// Official icon names only (OpenCode/Rune theme + host extras), and the plugin's own drop.
const officialIcons = new Set(["pond", "photo", "close", "trash", "link", "settings-gear"]);
const usedIcons = new Set();
for (const m of sourceText.matchAll(/\bicon: "([a-z0-9-]+)"/g)) usedIcons.add(m[1]);
for (const m of sourceText.matchAll(/ui\.icon\("([a-z0-9-]+)"/g)) usedIcons.add(m[1]);
for (const name of usedIcons) ok(officialIcons.has(name), "official icon " + name);
ok(fs.readdirSync(path.join(ROOT, "icons")).join() === "pond.svg", "the plugin ships its own icon and no copied ones");

// ---------------------------------------------------------------------------------------
// Preferences and presets
// ---------------------------------------------------------------------------------------

const d = Prefs.resolve(undefined);
ok(d.on === true && d.wallPath === "" && d.dim === 30, "defaults resolve");
ok(Prefs.activePreset(d) === "balanced", "defaults are the balanced preset");
for (const id of Prefs.PRESET_IDS) {
	const r = Prefs.resolve(Object.assign({}, Prefs.PRESETS[id]));
	ok(Prefs.activePreset(r) === id, "preset " + id + " round-trips as active");
}
ok(Prefs.activePreset(Object.assign({}, d, { sidebar: 71 })) === "", "custom mix has no active preset");
ok(Prefs.resolve({ frost: 199 }).frost === 100 && Prefs.resolve({ frost: -3 }).frost === 0, "frost clamps to 0..100");
ok(Prefs.blurOf({ frost: 100 }) === Prefs.BLUR_MAX && Prefs.blurOf({ frost: 0 }) === 0, "frost spans the whole blur radius");
for (const [old, now] of [[0, 0], [12, 30], [18, 45], [26, 65], [40, 100], [99, 100]]) {
	ok(Prefs.resolve({ blur: old }).frost === now, "blur " + old + " saved by 0.2.0 becomes frost " + now);
}
ok(Prefs.resolve({ blur: 40, frost: 10 }).frost === 10 && !("blur" in Prefs.resolve({ blur: 40 })), "frost wins over an old blur, which is dropped");
ok(Prefs.activePreset({ sidebar: 90, chat: 45, side: 45, composer: 75, blur: 26 }) === "glass", "a preset saved by 0.2.0 is still that preset");
ok(Prefs.resolve({ sidebar: 500 }).sidebar === 100, "sidebar clamps to 100");
ok(Prefs.resolve({ chat: "x", composer: null, dim: NaN }).chat === 25, "bad values fall back to defaults");
ok(Prefs.resolve({ chat: 60 }).side === 60 && Prefs.resolve({ chat: 60, side: 10 }).side === 10, "right panel follows the chat until it is set");
ok(Shader.uniformValues(Prefs.resolve({ side: 40 }), true, true, 500)[7] === 500 && Shader.uniformValues(Prefs.resolve({ side: 40 }), true)[11] === 0.4, "right panel width 7 and strength 11");
ok(Prefs.resolve({ on: "yes" }).on === true, "non-boolean on falls back to default");
ok(Prefs.resolve({ wallPath: 42, wallBytes: -5 }).wallPath === "" && Prefs.resolve({ wallBytes: -5 }).wallBytes === 0, "wallpaper fields sanitize");
ok(Prefs.resolve({ wallUrl: "  https://example.com/a.png  " }).wallUrl === "https://example.com/a.png", "wallUrl trims an https link");
for (const bad of ["http://example.com/a.png", "javascript:alert(1)", "data:image/png;base64,AA", "https://", "ftp://x", "  ", 42, null]) {
	ok(Prefs.resolve({ wallUrl: bad }).wallUrl === "", "wallUrl rejects " + JSON.stringify(bad));
}
const walls = Prefs.resolve({
	projectWalls: {
		"/a": { path: "/a/x.png", name: "x.png", bytes: 5, url: "" },
		"/b": { url: "https://example.com/b.png" },
		"/c": { url: "http://example.com/c.png" },
		"/d": null,
		"": { path: "/e.png" },
	},
}).projectWalls;
ok(Object.keys(walls).sort().join(",") === "/a,/b", "projectWalls keeps only valid entries");
ok(walls["/a"].path === "/a/x.png" && walls["/a"].bytes === 5 && walls["/b"].url === "https://example.com/b.png", "projectWalls entry shape");
ok(Prefs.resolve({ projectWalls: "bad" }).projectWalls && Object.keys(Prefs.resolve({ projectWalls: "bad" }).projectWalls).length === 0, "projectWalls non-object falls back to empty");
const pDef = Prefs.resolve({ wallPath: "/p/file.png", wallName: "file.png", wallBytes: 10, wallUrl: "https://example.com/d.png" });
const eDef = Prefs.effectiveWall(pDef, "/a");
ok(eDef.path === "/p/file.png" && eDef.url === "" && eDef.project === false, "default file wins over wallUrl");
const eUrl = Prefs.effectiveWall(Prefs.resolve({ wallUrl: "https://example.com/d.png" }), "/a");
ok(eUrl.path === "" && eUrl.url === "https://example.com/d.png" && eUrl.name === "https://example.com/d.png", "wallUrl is the default when no file is set");
const pProj = Prefs.resolve({ wallUrl: "https://example.com/d.png", projectWalls: { "/a": { path: "/a/x.png", name: "x.png", bytes: 5, url: "" } } });
const eProj = Prefs.effectiveWall(pProj, "/a");
ok(eProj.path === "/a/x.png" && eProj.project === true && Prefs.effectiveWall(pProj, "/other").url === "https://example.com/d.png", "project entry overrides the default for its folder only");
const cacheOld = require("../wallcache").entriesOf({ path: "/p/a.png", data: "data:image/png;base64,AA" });
ok(cacheOld.migrated === true && cacheOld.entries["/p/a.png"] === "data:image/png;base64,AA", "wallcache migrates the old {path, data} shape");
const cacheNew = require("../wallcache").entriesOf({ entries: { "/p/a.png": "data:image/png;base64,AA", "/p/b.png": "nope" } });
ok(cacheNew.migrated === false && Object.keys(cacheNew.entries).join(",") === "/p/a.png", "wallcache keeps only data URL entries");
ok(Prefs.hexToRgb("#07080b").join(",") === [7 / 255, 8 / 255, 11 / 255].join(","), "hexToRgb");
// Logo preferences: defaults, validation and clamping.
ok(d.logoOn === false && d.logoColor === "#202125" && d.logoOpacity === 100 && d.logoWall === 100, "logo defaults (colour)");
ok(d.logoText === "" && d.logoTextSize === 18 && d.logoTextY === 45 && d.logoTextColor === "#a0a0a0", "logo defaults (text)");
ok(Prefs.resolve({ logoOn: "yes" }).logoOn === false, "logoOn rejects non-booleans");
ok(Prefs.resolve({ logoOn: true }).logoOn === true, "logoOn accepts true");
ok(Prefs.resolve({ logoColor: "#ABCDEF" }).logoColor === "#abcdef", "logoColor normalises hex");
ok(Prefs.resolve({ logoColor: "red" }).logoColor === "#202125", "logoColor rejects bad hex");
ok(Prefs.resolve({ logoTextColor: "#12345" }).logoTextColor === "#a0a0a0", "logoTextColor rejects short hex");
ok(Prefs.resolve({ logoColor: 42, logoTextColor: null }).logoColor === "#202125" && Prefs.resolve({ logoTextColor: null }).logoTextColor === "#a0a0a0", "logo colours sanitize non-strings");
ok(Prefs.resolve({ logoOpacity: 150 }).logoOpacity === 100 && Prefs.resolve({ logoOpacity: -5 }).logoOpacity === 0, "logoOpacity clamps 0..100");
ok(Prefs.resolve({ logoWall: 150 }).logoWall === 100 && Prefs.resolve({ logoWall: "x" }).logoWall === 100, "logoWall clamps 0..100");
ok(Prefs.resolve({ logoTextSize: 1 }).logoTextSize === 10 && Prefs.resolve({ logoTextSize: 99 }).logoTextSize === 64, "logoTextSize clamps 10..64");
ok(Prefs.resolve({ logoTextY: -4 }).logoTextY === 0 && Prefs.resolve({ logoTextY: 250 }).logoTextY === 100, "logoTextY clamps 0..100");
ok(Prefs.resolve({ logoText: "Hello" }).logoText === "Hello" && Prefs.resolve({ logoText: 5 }).logoText === "", "logoText sanitizes");
ok(Prefs.activePreset(Prefs.resolve({ logoOn: true, logoColor: "#4ea1ff" })) === "balanced", "logo prefs are not part of presets");
ok(Prefs.THEME_KEY === "minimal-pond:minimal", "theme key format");

const spec = Prefs.themeSpec();
ok(spec.id === "minimal" && spec.name === "Minimal Pond", "theme spec id/name");
ok(Object.keys(spec.light).length === 0, "light variant left untouched");
const ov = spec.dark.v2Overrides;
ok(ov["v2-background-bg-deep"] === "#07080b" && ov["v2-background-bg-base"] === "#0e1014fe" && ov["v2-background-bg-layer-01"] === "#17191f", "theme overrides deep/base/layer-01");
ok(Object.keys(ov).length === 6, "theme overrides six tokens");
// Tokens must be distinct and spaced so ring-probe tolerance (0.0065) never confuses two.
const tokenRgb = Prefs.TOKEN_KEYS.map((k) => Prefs.hexToRgb(Prefs.TOKEN_COLORS[k]).map((v) => Math.round(v * 255)));
for (let i = 0; i < tokenRgb.length; i += 1) {
	for (let j = i + 1; j < tokenRgb.length; j += 1) {
		const gap = Math.max(Math.abs(tokenRgb[i][0] - tokenRgb[j][0]), Math.abs(tokenRgb[i][1] - tokenRgb[j][1]), Math.abs(tokenRgb[i][2] - tokenRgb[j][2]));
		ok(gap >= 6, "tokens " + i + "/" + j + " spaced (" + gap + " LSB)");
	}
}

// ---------------------------------------------------------------------------------------
// Uniform block and WGSL source
// ---------------------------------------------------------------------------------------

const uOn = Shader.uniformValues(d, true);
const uOff = Shader.uniformValues(d, false);
ok(Array.isArray(uOn) && uOn.length === 64 && Shader.UNIFORM_FLOATS === 64, "uniform block has 64 floats");
ok(uOn.every((v) => typeof v === "number" && Number.isFinite(v)), "uniform floats are finite numbers");
ok(uOn[0] === 1 && uOff[0] === 0, "uniform 0 is the enabled flag");
ok(Math.abs(uOn[1] - 0.7) < 1e-9 && Math.abs(uOn[2] - 0.25) < 1e-9 && Math.abs(uOn[3] - 0.45) < 1e-9, "strengths 1..3");
// Logo uniforms 36..41: off by default, colour as straight sRGB, opacity and wall 0..1.
ok(uOn[36] === 0, "logo enabled 36 is off by default");
ok(Math.abs(uOn[40] - 1) < 1e-9 && Math.abs(uOn[41] - 1) < 1e-9, "logo opacity 40 and wall 41 default to 1");
const uLogo = Shader.uniformValues(Prefs.resolve({ logoOn: true, logoColor: "#336699", logoOpacity: 50, logoWall: 25 }), true);
const logoRgb = Prefs.hexToRgb("#336699");
ok(uLogo[36] === 1, "logo enabled 36");
ok(uLogo[37] === logoRgb[0] && uLogo[38] === logoRgb[1] && uLogo[39] === logoRgb[2], "logo colour 37..39");
ok(Math.abs(uLogo[40] - 0.5) < 1e-9 && Math.abs(uLogo[41] - 0.25) < 1e-9, "logo opacity 40 and wall 41");
ok(uOn[4] === 18 && Math.abs(uOn[5] - 0.3) < 1e-9, "blur 4 and dim 5");
for (let i = 0; i < Prefs.TOKEN_KEYS.length; i += 1) {
	const rgb = Prefs.hexToRgb(Prefs.TOKEN_COLORS[Prefs.TOKEN_KEYS[i]]);
	const at = 8 + i * 4;
	ok(uOn[at] === rgb[0] && uOn[at + 1] === rgb[1] && uOn[at + 2] === rgb[2], "token " + Prefs.TOKEN_KEYS[i] + " at float " + at);
}

// The shader as it runs: Pond's own, plus the light Signal hands over when that folder is here.
const hasSignal = fs.existsSync(path.join(__dirname, "..", "..", "signal"));
const Light = hasSignal ? require("../../signal/light") : null;
const Built = Shader.build(Light !== null ? Light.WGSL : "");
if (!hasSignal) {
	console.log("SKIPPED: checks that need ../../signal were skipped (no signal folder here)");
}
const wgsl = Built.full;
function stripComments(s) {
	return s.replace(/\/\/[^\n]*/g, "");
}
const code = stripComments(wgsl);
{
	const theme = /\b(mp_)?(aurora|lava|blood|jump|stars|ship\w*)\b/i;
	ok([Shader.build("").full, effectSrc, fs.readFileSync(path.join(ROOT, "backdrop.js"), "utf8")].every((src) => !theme.test(stripComments(src))) && !fs.existsSync(path.join(ROOT, "art")), "Pond itself knows nothing about Signal's themes");
}
ok(wgsl.length < 65536, "WGSL under 64 KiB (" + wgsl.length + ")");
ok(/@fragment\s+fn fs_main\(in: RuneShaderIn\) -> @location\(0\) vec4<f32>/.test(wgsl), "WGSL entry point signature");
ok(code.includes("rune_sample_srgb(") && code.includes("rune_tex0_srgb(") && code.includes("rune_from_srgb("), "WGSL uses only prelude sampling helpers");
ok(!code.includes("textureSample") && !code.includes("textureLoad") && !code.includes("t_src") && !code.includes("t_tex0 "), "WGSL does not touch raw textures or samplers");
ok(!code.includes("loop {") && !code.includes("while "), "WGSL has no unbounded loops");
ok(!/\bepsilon\b/.test(code), "WGSL avoids reserved names");
// The words WGSL keeps for itself (its specification, "Reserved Words"): one of them as a name and nothing compiles.
const RESERVED = new Set(("NULL Self abstract active alignas alignof as asm asm_fragment async attribute auto await become cast " +
	"catch class co_await co_return co_yield coherent column_major common compile compile_fragment " +
	"concept const_cast consteval constexpr constinit crate debugger decltype delete demote " +
	"demote_to_helper do dynamic_cast enum explicit export extends extern external fallthrough filter " +
	"final finally friend from fxgroup get goto groupshared highp impl implements import inline " +
	"instanceof interface layout lowp macro macro_rules match mediump meta mod module move mut mutable " +
	"namespace new nil noexcept noinline nointerpolation non_coherent noncoherent noperspective null " +
	"nullptr of operator package packoffset pass patch pixelfragment precise precision premerge priv " +
	"protected pub public readonly ref regardless register reinterpret_cast require resource restrict " +
	"self set shared sizeof smooth snorm static static_assert static_cast std subroutine super target " +
	"template this thread_local throw trait try type typedef typeid typename typeof union unless unorm " +
	"unsafe unsized use using varying virtual volatile wgsl where with writeonly " +
	"yield").split(" "));
const reservedIn = (src) => [...new Set([...stripComments(src).matchAll(/\b(?:let|var(?:<[^>]*>)?|const|fn|struct|override|alias)\s+(\w+)|\b(\w+)\s*:(?!:)/g)].map((m) => m[1] || m[2]))].filter((name) => RESERVED.has(name));
ok(reservedIn("fn f(a: f32) { var from = a; }").join() === "from" && reservedIn("fn f(of: f32) {}").join() === "of", "the reserved-word check finds them");
for (const [name, src] of [["full", Built.full], ["quick", Built.quick]]) {
	ok(reservedIn(src).length === 0, "no reserved WGSL word is a name in the " + name + " shader", reservedIn(src).join());
}
for (const [name, src] of [["full", Built.full], ["quick", Built.quick]]) {
	// The image viewer is told by its zoom bar; with it open the picture goes out untouched, before any glass.
	const main = stripComments(src.slice(src.indexOf("fn fs_main")));
	const out = main.indexOf("if (viewer > 0.99) {");
	ok(src.includes("fn mp_viewer(") && main.includes("let viewer = mp_viewer("), "the " + name + " shader looks for the image viewer");
	ok(out > 0 && out < main.indexOf("mp_wall("), "a picture in the viewer never gets the wallpaper in the " + name + " shader");
}
let depth = 0;
let balanced = true;
for (const ch of code) {
	if (ch === "{") depth += 1;
	if (ch === "}") depth -= 1;
	if (depth < 0) balanced = false;
}
ok(balanced && depth === 0, "WGSL braces balanced");
const parens = (code.match(/\(/g) || []).length - (code.match(/\)/g) || []).length;
ok(parens === 0, "WGSL parentheses balanced");
{
	// Both shaders share the edge light and the cap on bright photos, or the window jumps at launch.
	const mains = [Built.full, Built.quick].map((s) => stripComments(s.slice(s.indexOf("fn fs_main"))));
	ok(mains.every((s) => /mp_rim\(edgeAll, edgeUp,/.test(s) && /mp_satin\(frost, rim, k,/.test(s) && /back = mp_calm\(back\)/.test(s)), "full and start-up shader light edges and cap bright photos alike");
	ok(!/layer/.test(/fn mp_edge[\s\S]*?\n}/.exec(code)[0]), "buttons and cards inside a pane are not its edge");
	// Same formula as mp_calm: normal text over a white photo keeps 4.5:1 on every preset's sidebar.
	const cap = Number(/pow\(lum \/ ([\d.]+), 4\.0\)/.exec(code)[1]);
	const calm = (v) => v * Math.pow(1 + Math.pow(v / cap, 4), -0.25);
	const lin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
	const screen = (c, b) => c + (1 - c) * b;
	for (const id of Prefs.PRESET_IDS) {
		const b = calm(Prefs.PRESETS[id].sidebar / 100);
		const ratio = (lin(screen(160 / 255, b)) + 0.05) / (lin(screen(8 / 255, b)) + 0.05);
		ok(ratio >= 4.5, "sidebar text is readable over a white photo: " + id, ratio.toFixed(2));
	}
	ok(calm(0.12) > 0.118, "dark and middle tones of the photo are left alone");
}
{
	// The panel's two marks: the same in ui.js and in the shader, and never a see-through raised box of
	// OpenCode's (page colour towards layer 02, as its search box on Home), which would pass for the panel.
	const marks = JSON.parse(/PANEL_MARKS = (\[.*?\])/.exec(uiSrc)[1]);
	const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
	const wgsl = (hex) => "vec3<f32>(" + rgbOf(hex).map((v) => (v / 255).toFixed(7)).join(", ") + ")";
	ok(code.includes("let fill = " + wgsl(marks[0])) && code.includes("let edge = " + wgsl(marks[1])), "the shader looks for the panel's own marks");
	const box = (k) => [[14, 32], [16, 35], [20, 43]].map((c) => Math.round(c[0] + (c[1] - c[0]) * k));
	let clash = false;
	for (let k = 0; k <= 1; k += 0.005) clash = clash || box(k).join() === rgbOf(marks[1]).join();
	ok(!clash, "the panel's strip is not a colour of OpenCode's boxes");
}
{
	// The tray of queued messages: told from the page by its alpha, and in both shaders alike.
	ok(Prefs.themeSpec().dark.v2Overrides["v2-background-bg-base"].endsWith("fe"), "the page stays one step short of opaque, which the tray search needs");
	ok([Built.full, Built.quick].every((x) => (x.match(/mp_in_tray\(/g) || []).length === 2 && (x.match(/mp_tray_fill\(/g) || []).length === 2), "both shaders give queued messages the composer's glass");
	// A question's card: the same search with short steps, and only while the session waits for an answer.
	const asks = (v) => Shader.uniformValues(Prefs.resolve({}), true, true, 0, 0, false, false, false, false, false, null, v)[62];
	ok(asks(true) === 1 && asks(false) === 0 && asks(undefined) === 0, "uniform 62 says that a question is open");
	ok(/let surfaceNear = [^;]*\|\| tintAround \|\| tintFlat;/.test(Built.full), "the middle of the active tab counts as a surface");
	ok([Built.full, Built.quick].every((x) => x.includes("rune_param(62u)") && x.includes("select(10.0, 5.0, asking)")), "both shaders search a question's card in short steps");
	// Every search steps shorter than what it looks for, and one softened pixel never decides: else stripes, combs and dots.
	ok([Built.full, Built.quick].every((y) => y.includes("let left = wide / 6.0;") && !y.includes("select(wide, wide / 6.0")), "the tray search cannot jump over the 12 pt strip beside it");
	ok([Built.full, Built.quick].every((y) => (y.match(/mp_is_matte\(c\) && mp_matte_on\(/g) || []).length === 1 && y.includes("mp_is_matte(c0) && mp_matte_on(")), "a one-pixel edge in the matte's colour is no picture frame");
	ok(Built.full.includes("(mp_bare_page(p - near, lo, hi) || mp_bare_page(p + near, lo, hi))"), "bare page beside the tray is seen at two points");
	ok(Built.full.includes("if (cls == 2 && side == 0 && !solid && keep > 0.999 && mp_same(c0, mp_base(), 0.009)"), "a page pixel rounded a step off under a faint shadow is never composer");
	ok([Built.full, Built.quick].every((y) => (y.match(/mp_in_table\(/g) || []).length === 2) && Built.full.includes("cls == 1 && !table && !onMessage && side != 2"), "both shaders give a table's frame and header the chat's glass");
	// A menu lying on a message: its shadow passes through the composer's colour, and the message ends below like a table.
	ok(Built.full.includes("if (onMessage) { cls = 1; lit = 1.0; solid = false; }"), "the shadow of a menu on a message keeps the message's glass");
	ok([Built.full, Built.quick].every((y) => y.includes("if (message) { return false; }")), "a menu on a message is no table");
	ok(Built.full.includes("mp_texel(uv + vec2<f32>(0.0, far * uvPt.y), lo, hi)"), "the search around a field reads whole pixels, never a blend of two surfaces");
	ok([Built.full, Built.quick].every((y) => y.includes("mp_matte_on(at, lo, hi, both) && mp_matte_on(at, lo, hi, both * 0.5)")), "one row in the matte's colour is no picture frame");
	ok([Built.full, Built.quick].every((y) => (y.match(/mp_in_field\(/g) || []).length === 2), "both shaders give a menu's fields and pressed buttons the menu's glass");
	ok(Built.full.includes("{ return 3; }") && Built.full.includes("side == 1 || (side == 3 && cls != 2)"), "the right panel keeps its strength beside a menu that covers its gap, and the menu its own");
	ok([Built.full, Built.quick].every((y) => (y.match(/mp_open\(/g) || []).length === 2 && y.lastIndexOf("mp_stamped(") < y.lastIndexOf("mp_open(")), "over a full-screen panel both shaders lay the wallpaper evenly, pictures apart");
	ok(Built.quick.includes("pageNear && !inSide"), "the stand-in shader sees no tray in the right panel");
	// The composer's glass adapts to the photo (mp_adapt, mirrored here on a grey of luminance l).
	const adapt = (l, k, a) => {
		const t = Math.min(Math.max(l / 0.32, 0), 1);
		const lift = 1 + a * (1 - t * t * (3 - 2 * t));
		return l * lift * k * (1 + a * (Math.pow(1 + Math.pow((l * lift * k) / 0.16, 4), -0.25) - 1));
	};
	const curve = (k, a) => Array.from({ length: 201 }, (_, i) => adapt(i / 200, k, a));
	ok([0.1, 0.45, 0.75, 1].every((k) => curve(k, 0).every((v, i) => Math.abs(v - (k * i) / 200) < 1e-9)), "Composer adapts at 0 changes nothing");
	ok([0.1, 0.45, 0.75, 1].every((k) => [0.3, 0.6, 1].every((a) => curve(k, a).every((v, i, all) => i === 0 || v >= all[i - 1] - 1e-9))), "a brighter photo never comes out darker");
	ok([0.1, 0.45, 0.75, 1].every((k) => curve(k, 1).every((v) => v <= 0.1601)) && adapt(0.05, 0.45, 1) > 0.05 * 0.45 * 1.8, "bright photos level off and dark ones come through more");
	ok(Shader.uniformValues(Prefs.resolve({}), true)[63] === 0.6 && Shader.uniformValues(Prefs.resolve({ adapt: 0 }), true)[63] === 0, "uniform 63 is the amount");
	const dockOf = (asking, dock) => Shader.uniformValues(Prefs.resolve({}), true, false, 900, 0, false, false, false, false, false, null, asking, dock)[62];
	ok(dockOf(false, 110.5) === -110.5 && dockOf(true, 110.5) === 1 && Math.abs(dockOf(false)) === 0, "uniform 62 holds the composer's height while nothing waits for an answer");
	ok([Built.full, Built.quick].every((y) => y.includes("mix(rune_param(11u), rune_param(3u), mp_dock(uv * size, size))")), "over a full-screen panel the composer keeps its own strength");
	ok([Built.full, Built.quick].every((y) => (y.match(/mp_adapt\(/g) || []).length === 3 && /mp_adapt\(wp, k, rune_param\(63u\) \* mp_dock\(/.test(y) && y.includes("wp * (lift * k * mix(1.0, pow(1.0 + pow(lum / 0.16, 4.0), -0.25), a))")), "both shaders adapt the composer with the same curve");
	ok([Built.full, Built.quick].every((y) => (y.match(/mp_stamped\(/g) || []).length === 2) && Shader.STAMP.includes("at.x + 2 * at.y") && Built.quick.includes("own.b + d.x + 2 * d.y") && fs.readFileSync(path.join(ROOT, "init.js"), "utf8").includes('"minimal-pond.pictures"'), "both shaders leave alone what carries the mark, and the plugin hands it out");
	ok(Built.full.length < 60000, "room left for Signal's light (" + Built.full.length + ")");
}
{
	// BetterUI media: pictures stay opaque. Tints and shadows only count beside a real token, and
	// both shaders know BetterUI's media matte colour from components.js.
	// In Pond's own repository BetterUI is not next door: the colour it is known to use stands in.
	const theirs = path.join(ROOT, "..", "gptui", "components.js");
	const components = fs.existsSync(theirs) ? fs.readFileSync(theirs, "utf8") : 'const MEDIA_MATTE = "#13151b"';
	const m = /const MEDIA_MATTE = "#([0-9a-f]{6})"/i.exec(components);
	const rgb = m ? [1, 3, 5].map((i) => parseInt(m[1].slice(i - 1, i + 1), 16)) : null;
	const want = rgb ? "vec3<f32>(" + rgb.map((v) => (v / 255).toFixed(7)).join(", ") + ")" : "";
	const names = [...code.matchAll(/^\s*fn (\w+)\(/gm)].map((f) => f[1]);
	ok(new Set(names).size === names.length, "no shader function is declared twice", names.filter((n, i) => names.indexOf(n) !== i).join(", "));
	ok(!!m && code.includes("fn mp_media_matte() -> vec3<f32> { return " + want + "; }"), "the shader and BetterUI agree on the media matte colour");
	ok([[Built.full, 4], [Built.quick, 2]].every(([x, n]) => (x.match(/mp_media_guard\(/g) || []).length === n && x.includes("mp_is_matte(c0)")), "both shaders keep the media matte and framed pictures opaque");
	ok(Built.full.includes("let surfaceNear =") && Built.full.includes("select(1.0, mp_shadow(c0), surfaceNear)") && Built.full.includes("let plate = surfaceNear &&"), "tints and drop shadows need a real surface nearby, so dark pictures stay opaque");
}
const paramRefs = new Set();
for (const m of code.matchAll(/rune_param\((\d+)u\)/g)) paramRefs.add(Number(m[1]));
ok([...paramRefs].every((n) => n >= 0 && n <= 63), "WGSL rune_param indices within 0..63");
{
	const at = (prefs) => Shader.uniformValues(prefs, true, true, 0, 0)[49];
	ok(at(Prefs.resolve({})) === 24 && at(Prefs.resolve({ cards: 80 })) === 24 && !("cards" in Prefs.resolve({ cards: 80 })), "card blur is fixed, and the old setting is dropped");
	ok(Shader.build("").quick.length < Shader.build("").full.length * 0.75 && (Built.quick.match(/fn fs_main/g) || []).length === 1 && !/mp_in_side|mp_text_cov\(c0/.test(Built.quick), "start-up shader is small and has one entry point");
	if (hasSignal) {
		ok(/mp_near\(c0, mp_card_fill\(\)\)/.test(Built.quick) && /mp_light\(uv\)/.test(Built.quick) && /mp_key_part/.test(Built.quick), "start-up shader also knows Signal's cards, dots and light");
	}
	{
		const body = Built.quick.slice(Built.quick.indexOf("fn fs_main"));
		ok([36, 37, 38, 39, 40, 41].every((n) => body.includes("rune_param(" + n + "u)")) && body.includes("mp_shadow(c0)"), "start-up shader paints the logo with the user's colour, opacity and wallpaper, and the drop shadows");
	}
	const flush = async (waits) => {
		const now = waits.splice(0);
		now.forEach((go) => go());
		await new Promise((go) => setImmediate(go));
	};
	ok(Shader.uniformValues(Prefs.resolve({}), true, false, 0, 0, true, false, true, true)[51] === 1 && Shader.uniformValues(Prefs.resolve({}), true, false, 0, 0, true, false, true)[51] === 0, "the fade into a new session is off unless one has just opened");
	const pageU = (value, page, reduce) => Shader.uniformValues(Prefs.resolve(value), true, false, 500, reduce || 0, false, false, false, false, page);
	ok(!/mp_veil|mp_glass|mp_soft|mp_scan|mp_in_card/.test(Built.full), "nothing about Signal is guessed from colours or edges any more");
	ok(Prefs.resolve({}).pages === 0 && pageU({}, true)[52] === 1 && pageU({}, true)[53] === 0 && pageU({}, false)[52] === 0, "web pages are solid by default");
	ok(pageU({ pages: 40 }, true)[53] === 0.4 && pageU({ pages: 40 }, true, 0.5)[53] === 0.2, "web page amount follows its slider and fades with the rest");
	ok(["mp_side_edge", "mp_side_at"].every((f) => (Built.full.match(new RegExp(f + "\\(", "g")) || []).length === 2), "the panel's edge is searched from a single place");
	ok(!/mp_gap\([^;]*uv\.y/.test(Built.full.slice(Built.full.indexOf("fn mp_side_edge"), Built.full.indexOf("fn mp_side_at"))), "the panel's edge never depends on the pixel's own row");
	ok((Built.full.match(/mp_fading\(/g) || []).length === 2, "mp_fading is called from a single place");
	later.push(async () => {
		// Opening a new session follows the host's fade for a moment, then stops by itself.
		const sent = [];
		const waits = [];
		const saved = global.task;
		global.task = { spawn: (run) => run(), wait: () => new Promise((go) => waits.push(go)) };
		const services = {
			Images: { Load: () => 1, LoadWorkspace: () => 1, State: () => ({ status: "loaded" }), Release: () => {} },
			Shaders: { Create: () => "s", Status: () => "ready", Uniforms: () => "u", SetUniforms: (id, values) => { sent.push([values[50], values[51]].join()); return true; }, Release: () => true, ReleaseUniforms: () => true, SetWindowShader: () => ({ Withdraw: () => {} }) },
		};
		const effect = require("../effect").create({ GetService: (name) => services[name] }, { Get: () => Prefs.resolve({ wallUrl: "https://example.com/a.png" }) }, () => true, null, null, () => "");
		effect.init();
		effect.enter();
		const during = sent[sent.length - 1];
		await flush(waits);
		await flush(waits);
		ok(during === "1,1" && sent[sent.length - 1] === "1,0", "a new session is followed while it fades in, then no more", during + " / " + sent[sent.length - 1]);
		effect.dispose();
		await flush(waits);
		global.task = saved;
	});
	later.push(async () => {
		// The host drops images nobody asks about: the effect must notice and load them again.
		let next = 0;
		const alive = {};
		const bound = [];
		const services = {
			Images: { Load: () => { next += 1; alive[next] = true; return next; }, LoadWorkspace: () => 0, State: (id) => (alive[id] ? { status: "loaded" } : null), Release: (id) => { delete alive[id]; } },
			Shaders: { Create: () => "s", Status: () => "ready", Uniforms: () => "u", SetUniforms: () => true, Release: () => true, ReleaseUniforms: () => true, SetWindowShader: (target, spec) => { if (target === "window") { bound.push(spec.textures.map((x) => x.image)); } return { Withdraw: () => {} }; } },
		};
		let visibility = () => {};
		services.App = { VisibilityChanged: { Connect: (fn) => { visibility = fn; } } };
		const waits = [];
		const saved = global.task;
		global.task = { spawn: (run) => run(), wait: () => new Promise((go) => waits.push(go)) };
		const effect = require("../effect").create({ GetService: (name) => services[name] }, { Get: () => Prefs.resolve({ wallUrl: "https://example.com/a.png" }) }, () => true, null, null, () => "");
		effect.init();
		for (let lost = 0; lost < 2; lost += 1) {
			await flush(waits);
			const before = bound[bound.length - 1].slice();
			delete alive[before[lost]];
			for (let i = 0; i < 4; i += 1) {
				await flush(waits);
			}
			const after = bound[bound.length - 1];
			ok(before.length === 2 && after.length === 2 && after[lost] !== before[lost] && after.every((id) => alive[id] === true) && effect.imageStatus() === "loaded", "an image the host dropped is loaded again: " + ["wallpaper", "small copy"][lost], JSON.stringify({ before, after }));
		}
		const count = next;
		for (let i = 0; i < 4; i += 1) {
			await flush(waits);
		}
		ok(next === count, "images still there are not loaded again", String(next - count));
		// Covered or minimised, the engine frees them although their state still says "loaded".
		for (const [name, slow] of [["for a while", true], ["for an instant", false]]) {
			const before = bound[bound.length - 1].slice();
			const installs = bound.length;
			visibility(false);
			for (let i = 0; slow && i < 4; i += 1) {
				await flush(waits);
			}
			ok(!slow || (bound.length === installs && before.every((id) => alive[id])), "nothing is bound while the window is hidden");
			visibility(true);
			for (let i = 0; !slow && i < 4; i += 1) {
				await flush(waits);
			}
			const after = bound[bound.length - 1];
			ok(after.length === 2 && after.every((id) => alive[id] === true && !before.includes(id)) && before.every((id) => !alive[id]), "window hidden " + name + ": new copies bound on return, old ones released", JSON.stringify({ before, after }));
		}
		visibility(false);
		await flush(waits);
		effect.dispose();
		await flush(waits);
		ok(Object.keys(alive).length === 0, "turning the plugin off releases every image", JSON.stringify(alive));
		global.task = saved;
	});
	later.push(async () => {
		// The key colour (magenta) may only be used once the full shader is the one painting.
		let status = "pending";
		const set = [];
		const services = {
			Images: { Load: () => 1, LoadWorkspace: () => 1, State: () => ({ status: "loaded" }), Release: () => {} },
			Shaders: { Create: (src) => (src === Shader.build("").full ? "full" : "quick"), Status: (id) => (id === "full" ? status : "ready"), Uniforms: () => "u" + set.length, SetUniforms: () => true, Release: () => true, ReleaseUniforms: () => true, SetWindowShader: (target, spec) => (set.push(target + ":" + spec.shader), { Withdraw: () => {} }) },
		};
		const jobs = [];
		const waits = [];
		const before = global.task;
		global.task = { spawn: (run) => jobs.push(run()), wait: () => new Promise((go) => waits.push(go)) };
		const effect = require("../effect").create({ GetService: (name) => services[name] }, { Get: () => Prefs.resolve({ wallUrl: "https://example.com/a.png" }) }, () => true, null, null, () => "");
		effect.init();
		const early = effect.drawing();
		ok(early === false && effect.imageStatus() === "loaded" && set.includes("content:full") && set[set.length - 1] === "window:quick", "while compiling: stand-in on the window, full one behind it, no key colour", set.join(" "));
		status = "ready";
		for (let i = 0; i < 5; i += 1) {
			await flush(waits);
		}
		ok(effect.drawing() === true && set[set.length - 1] === "window:full", "the full shader takes over once compiled", set.join(" "));
		effect.dispose();
		await flush(waits);
		global.task = before;
	});
	if (hasSignal) {
		later.push(async () => {
			const made = {};
			const live = {};
			const box = { "signal.scene": null, "signal.light": null };
			const provided = new Set();
			let bad = false;
			let win = "";
			let n = 0;
			const services = {
				Images: { Load: () => 1, LoadWorkspace: () => 1, State: () => ({ status: "loaded" }), Release: () => {} },
				Shaders: { Create: (src) => ((made["s" + (n += 1)] = src), "s" + n), Status: (id) => (bad && made[id].includes("LATER") ? "failed" : "ready"), Uniforms: () => "u", SetUniforms: () => true, Release: (id) => delete made[id], ReleaseUniforms: () => true, SetWindowShader: (target, spec) => ((win = target === "window" ? made[spec.shader] : win), { Withdraw: () => {} }) },
				Contracts: { Provide: (name) => (provided.add(name), { Withdraw: () => provided.delete(name) }), Use: (name) => ({ Get: () => box[name], Changed: { Connect: (f) => (live[name] = f) } }) },
			};
			const waits = [];
			const before = global.task;
			global.task = { spawn: (run) => run(), wait: () => new Promise((go) => waits.push(go)) };
			const run = async (times) => { for (let i = 0; i < times; i += 1) await flush(waits); };
			const effect = require("../effect").create({ GetService: (name) => services[name] }, { Get: () => Prefs.resolve({ wallUrl: "https://example.com/a.png" }) }, () => true, null, null, () => "");
			effect.init();
			ok(win === "", "at launch Pond waits a moment for Signal before it compiles");
			await run(20);
			ok(win === Shader.build("").full, "without Signal the page has no light");
			box["signal.scene"] = { v: 1, wgsl: Light.WGSL, art: "" };
			live["signal.scene"]();
			await run(4);
			ok(win === Built.full && Object.keys(made).length === 1, "Signal's light joins the shader when it arrives, and the old one is released");
			bad = true;
			box["signal.scene"] = { v: 1, wgsl: Light.WGSL + "// LATER", art: "" };
			live["signal.scene"]();
			await run(4);
			ok(win === Built.full && Object.keys(made).length === 1, "a light that does not compile leaves the page as it was");
			effect.dispose();
			await run(3);
			ok(Object.keys(made).length === 0, "every shader is released at the end");
			global.task = before;
		});
		ok((stripComments(Built.full).match(/mp_light\(/g) || []).length === 2, "the light has a single call site (it loops)");
	}
}
if (hasSignal) {
	ok([...paramRefs].sort((a, b) => a - b).join(",") === "0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63", "WGSL reads exactly the documented uniform floats", [...paramRefs].sort((a, b) => a - b).join(","));
}
ok(effectSrc.includes('"window"') && effectSrc.includes("SetWindowShader") && effectSrc.includes("SetUniforms") && effectSrc.includes("Uniforms(") && effectSrc.includes("Shaders") && effectSrc.includes("Status("), "effect installs the window target, live uniforms and status");
ok(effectSrc.includes("clock: false"), "shader clock left off so a static window stays idle");
ok(effectSrc.includes("pending: \"unshaded\""), "pending compile falls back to the unshaded window");
ok(effectSrc.includes('fit: "fill"'), "wallpaper texture uses cover fit");
ok(!/[A-Za-z]:\\Users\\/.test(initSrc + uiSrc + effectSrc + Built.full), "no personal absolute paths in sources");

// ---------------------------------------------------------------------------------------
// CPU simulation of the classifier in shader.js (mirrors mp_vote / mp_ring / fs_main).
// ---------------------------------------------------------------------------------------

const EPS = 0.0065;
const TOK = Prefs.TOKEN_KEYS.map((k) => Prefs.hexToRgb(Prefs.TOKEN_COLORS[k]));
ok(TOK.length === 6, "six shader tokens");

function near(c, t) {
	return Math.abs(c[0] - t[0]) < EPS && Math.abs(c[1] - t[1]) < EPS && Math.abs(c[2] - t[2]) < EPS;
}
function vote(c) {
	if (near(c, TOK[0])) return [1, 0, 0];
	if (near(c, TOK[1])) return [0, 1, 0];
	if (near(c, TOK[2])) return [0, 0, 1];
	if (near(c, TOK[3])) return [0, 1, 0];
	if (near(c, TOK[4])) return [0, 1, 0];
	if (near(c, TOK[5])) return [0, 1, 0];
	return [0, 0, 0];
}
function pick(v) {
	if (v[0] + v[1] + v[2] <= 0.0001) return -1;
	if (v[0] >= v[1] && v[0] >= v[2]) return 0;
	if (v[1] >= v[2]) return 1;
	return 2;
}
function weight(v, cls) {
	return cls === 0 ? v[0] : cls === 1 ? v[1] : cls === 2 ? v[2] : 0;
}
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];

function makeClassifier(buffer, W, H, scale) {
	const lo = [0.5 / W, 0.5 / H];
	const hi = [1 - lo[0], 1 - lo[1]];
	// Straight alpha composited over the deep token (mp_over_deep): unfilled layer pixels
	// (alpha 0) belong to the deep ground, exactly as the host leaves the gaps unfilled.
	function sample(ux, uy) {
		const cx = Math.min(Math.max(ux, lo[0]), hi[0]);
		const cy = Math.min(Math.max(uy, lo[1]), hi[1]);
		const px = Math.min(W - 1, Math.max(0, Math.floor(cx * W)));
		const py = Math.min(H - 1, Math.max(0, Math.floor(cy * H)));
		const i = (py * W + px) * 4;
		const a = buffer[i + 3] / 255;
		return [
			(buffer[i] / 255) * a + TOK[0][0] * (1 - a),
			(buffer[i + 1] / 255) * a + TOK[0][1] * (1 - a),
			(buffer[i + 2] / 255) * a + TOK[0][2] * (1 - a),
		];
	}
	function probe(ux, uy) {
		return vote(sample(ux, uy));
	}
	function ring(ux, uy, rPt, w) {
		const rx = (rPt * scale) / W;
		const ry = (rPt * scale) / H;
		const d = [rx * 0.70710678, ry * 0.70710678];
		let acc = [0, 0, 0];
		acc = add(acc, mul(probe(ux + rx, uy), w));
		acc = add(acc, mul(probe(ux - rx, uy), w));
		acc = add(acc, mul(probe(ux, uy + ry), w));
		acc = add(acc, mul(probe(ux, uy - ry), w));
		acc = add(acc, mul(probe(ux + d[0], uy + d[1]), w));
		acc = add(acc, mul(probe(ux - d[0], uy + d[1]), w));
		acc = add(acc, mul(probe(ux + d[0], uy - d[1]), w));
		acc = add(acc, mul(probe(ux - d[0], uy - d[1]), w));
		return acc;
	}
	return function classify(ux, uy) {
		const center = vote(sample(ux, uy));
		const cCls = pick(center);
		const v1 = ring(ux, uy, 3.5, 1.0);
		let cls = -1;
		if (cCls >= 0) {
			const agree = weight(v1, cCls);
			const all1 = v1[0] + v1[1] + v1[2];
			if (agree >= 2.0 && agree >= all1 - 0.0001) cls = cCls;
			if (cls < 0) {
				const total = add(add(add(mul(center, 3.0), v1), ring(ux, uy, 9.0, 1.25)), ring(ux, uy, 20.0, 1.25));
				const w = pick(total);
				cls = w >= 0 ? w : cCls;
			}
		} else {
			const total = add(add(v1, ring(ux, uy, 9.0, 1.25)), ring(ux, uy, 20.0, 1.25));
			const w = pick(total);
			cls = w >= 0 ? w : 1;
		}
		return cls;
	};
}

// Hover / pressed tints (white alpha 6%, 10%, 20%) over every token must not look like
// another token: the classifier must never mistake a lifted colour for a different surface.
const tinted = (rgb8, a) => [Math.round(rgb8[0] * (1 - a) + 255 * a), Math.round(rgb8[1] * (1 - a) + 255 * a), Math.round(rgb8[2] * (1 - a) + 255 * a)];
const blur = (a, b, t) => [Math.round(a[0] * (1 - t) + b[0] * t), Math.round(a[1] * (1 - t) + b[1] * t), Math.round(a[2] * (1 - t) + b[2] * t)];
let collisions = [];
for (let ti = 0; ti < TOK.length; ti += 1) {
	for (let k = 4; k <= 40; k += 1) {
		const a = k / 100;
		const c = tinted(tokenRgb[ti], a).map((v) => v / 255);
		if (pick(vote(c)) >= 0) collisions.push("tint " + a + " over token " + ti);
		// Text (grey ramp) over each token: antialiased edges must not collide either... they
		// are resolved by the ring vote, so only fully opaque grays are checked for no crash.
	}
}
ok(collisions.length === 0, "no hover/pressed tint collides with a token colour", collisions.slice(0, 3).join("; "));

// Synthetic window: 450 x 280 logical pt at 2 device px per pt (900 x 560 px).
const SCALE = 2;
const PTS_W = 450;
const PTS_H = 280;
const W = PTS_W * SCALE;
const H = PTS_H * SCALE;
const buf = new Uint8Array(W * H * 4);
function fillPt(x0, y0, x1, y1, rgb) {
	for (let y = Math.round(y0 * SCALE); y < Math.round(y1 * SCALE); y += 1) {
		for (let x = Math.round(x0 * SCALE); x < Math.round(x1 * SCALE); x += 1) {
			if (x < 0 || y < 0 || x >= W || y >= H) continue;
			const i = (y * W + x) * 4;
			buf[i] = rgb[0];
			buf[i + 1] = rgb[1];
			buf[i + 2] = rgb[2];
			buf[i + 3] = 255;
		}
	}
}
const text8 = [237, 237, 237];
fillPt(0, 0, PTS_W, PTS_H, tokenRgb[0]); // deep ground
fillPt(30, 30, 420, 230, tokenRgb[1]); // chat page frame (base)
fillPt(300, 60, 400, 120, tokenRgb[3]); // raised card (layer-02 -> base class)
fillPt(40, 90, 110, 150, tokenRgb[4]); // nested card (layer-03 -> base class)
fillPt(40, 46, 200, 48, text8); // crisp text on the chat page
fillPt(44, 52, 196, 53, blur(tokenRgb[1], text8, 0.4)); // antialiased text edge on base
fillPt(60, 186, 400, 228, tokenRgb[2]); // composer (layer-01)
fillPt(80, 200, 200, 202, text8); // text inside the composer
fillPt(360, 196, 390, 226, tinted(tokenRgb[2], 0.06)); // hovered composer pill
fillPt(60, 55, 130, 56, blur(tokenRgb[1], text8, 0.3)); // soft AA line on base
fillPt(60, 160, 200, 164, text8); // text on composer edge? no: on base below nested card
fillPt(0, 250, PTS_W, 278, tinted(tokenRgb[0], 0.06)); // hovered sidebar row (28 pt)
fillPt(20, 258, 120, 259.5, text8); // text inside the hovered row
fillPt(0, 0, PTS_W, 12, tokenRgb[0]); // title bar band (deep)
fillPt(410, 3, 430, 9, text8); // title bar glyph
const classifier = makeClassifier(buf, W, H, SCALE);
const pt = (x, y) => classifier(x / PTS_W, y / PTS_H);
const cases = [
	["sidebar ground", 10, 240, 0],
	["title bar band", 60, 6, 0],
	["title bar glyph (text over deep)", 420, 6, 0],
	["chat page frame", 250, 170, 1],
	["crisp text over chat page", 100, 47, 1],
	["antialiased text edge over chat page", 100, 52.5, 1],
	["soft AA line over chat page", 90, 55.5, 1],
	["raised card layer-02", 350, 90, 1],
	["nested card layer-03", 75, 120, 1],
	["composer background", 250, 206, 2],
	["text inside composer", 140, 201, 2],
	["hovered composer pill centre", 375, 211, 2],
	["hovered composer pill near edge", 362, 198, 2],
	["text on chat page near composer", 130, 162, 1],
	["hovered sidebar row centre", 225, 264, 0],
	["hovered sidebar row right", 420, 270, 0],
	["hovered sidebar row text", 70, 258.7, 0],
];
const caseFails = [];
for (const [name, x, y, want] of cases) {
	const got = pt(x, y);
	if (got !== want) caseFails.push(name + " got " + got + " want " + want);
}
ok(caseFails.length === 0, "classifier simulation on synthetic window", caseFails.join("; "));

// Transparent layer (alpha 0) in the gaps, as when the opaque deep ground is painted by the
// window root behind an unfilled window element. Gaps and panels must still classify right.
const buf2 = new Uint8Array(W * H * 4);
const fill2 = (x0, y0, x1, y1, rgb) => {
	for (let y = Math.round(y0 * SCALE); y < Math.round(y1 * SCALE); y += 1) {
		for (let x = Math.round(x0 * SCALE); x < Math.round(x1 * SCALE); x += 1) {
			if (x < 0 || y < 0 || x >= W || y >= H) continue;
			const i = (y * W + x) * 4;
			buf2[i] = rgb[0];
			buf2[i + 1] = rgb[1];
			buf2[i + 2] = rgb[2];
			buf2[i + 3] = 255;
		}
	}
};
fill2(30, 30, 420, 230, tokenRgb[1]); // opaque chat page frame; everything else transparent
fill2(70, 120, 380, 160, tokenRgb[2]); // opaque composer inside it
const classifier2 = makeClassifier(buf2, W, H, SCALE);
const pt2 = (x, y) => classifier2(x / PTS_W, y / PTS_H);
const cases2 = [
	["transparent gap far from panels", 220, 260, 0],
	["transparent gap 8 pt left of the page frame", 26, 120, 0],
	["page frame edge inside", 33, 80, 1],
	["page frame centre", 200, 60, 1],
	["composer inside transparent page", 200, 140, 2],
	["composer edge inside", 73, 140, 2],
];
const caseFails2 = [];
for (const [name, x, y, want] of cases2) {
	const got = pt2(x, y);
	if (got !== want) caseFails2.push(name + " got " + got + " want " + want);
}
ok(caseFails2.length === 0, "classifier simulation with a transparent window layer", caseFails2.join("; "));

// Logo styles: every style survives resolve and is recognised as active once applied.
for (const id of Prefs.LOGO_STYLE_IDS) {
	const applied = Prefs.resolve(Object.assign({}, Prefs.DEFAULTS, Prefs.LOGO_STYLES[id]));
	ok(Prefs.activeLogoStyle(applied) === id, "logo style " + id + " is active once applied");
	ok("logo.style." + id in en && "logo.style." + id in es, "logo style strings " + id);
}
ok(Prefs.activeLogoStyle(Prefs.DEFAULTS) === "original", "defaults read as the original logo");
// ---------------------------------------------------------------------------------------
// The quick panel and the Settings page, drawn with stand-in host controls
// ---------------------------------------------------------------------------------------
{
	const Module = require("module");
	const load = Module._load;
	const node = (kind) => (props, children) => ({ kind: kind, props: props || {}, children: Array.isArray(children) ? children : children ? [children] : [] });
	const stubUi = new Proxy({}, { get: (_o, kind) => (kind === "hex" ? (v) => v : kind === "text" || kind === "icon" ? (value, props) => ({ kind: kind, value: value, props: props || {}, children: [] }) : node(kind)) });
	Module._load = function (name, ...rest) {
		return name === "@opencode/ui" ? stubUi : load.call(this, name, ...rest);
	};
	const PondUi = require("../ui");
	Module._load = load;
	const all = (tree) => (tree === null || tree === undefined || typeof tree !== "object" ? [] : [tree].concat(...tree.children.map(all)));
	const make = (value, dir, extra) => {
		let state = Prefs.resolve(value);
		const services = {
			I18n: { T: (k) => (k in en ? en[k] : "MISSING " + k) },
			Layout: { OpenSettings: () => { if (extra && extra.log) extra.log.push("settings"); } },
			Images: { LoadWorkspace: () => 1, Load: () => 1, State: () => ({ status: "loaded" }) },
			Popover: { Close: () => { if (extra && extra.log) extra.log.push("close"); } },
		};
		const ctx = { GetService: (n) => services[n], CreateEditor: (text) => ({ Text: () => text, SetText: (v) => (text = v), Changed: { Connect: () => {} } }) };
		const patch = (v) => (state = Prefs.resolve(Object.assign({}, state, v)));
		const actions = { set: (k, v) => patch({ [k]: v }), setColor: (k, v) => patch({ [k]: v }), applyLogoStyle: (id) => patch(Prefs.LOGO_STYLES[id]), canUseDarkScheme: () => true };
		const view = PondUi.new(ctx, { Get: () => state }, { Fire: () => {} }, actions, {
			effect: { supported: () => true, status: () => "ready", lit: () => false, signalHere: () => !extra || extra.signal !== false, imageStatus: () => "loaded" },
			themeState: () => (extra && extra.theme ? extra.theme : { ours: true, dark: true }),
			routeDirectory: () => dir,
		});
		return { panel: view.panel, settings: view.settings, entries: view.entries() };
	};
	const cases = [{}, { wallPath: "/a/b.png", wallName: "b.png", logoText: "Hi", logoOn: true, logoColor: "#123456" }, { logoColor: "#123456", wallUrl: "https://example.com/a.png", projectWalls: { "/p": { url: "https://example.com/p.png" } } }];
	for (const [i, value] of cases.entries()) {
		for (const dir of ["", "/p", "/q"]) {
			const app = make(value, dir);
			const page = all(app.settings(null, {}));
			ok(page.length > 40 && !page.some((n) => String(n.value).startsWith("MISSING")), "settings page draws, case " + i + " dir " + dir);
			for (const id of ["wallpaper", "glass", "logo"]) {
				all(app.panel(null, {})).find((n) => n.props.key === "mp-tabs").props.onChange({ value: id });
				const drawn = all(app.panel(null, {}));
				ok(drawn.length > 12 && !drawn.some((n) => String(n.value).startsWith("MISSING")), "panel tab " + id + " draws, case " + i + " dir " + dir);
				const keys = drawn.map((n) => n.props.key).filter(Boolean);
				ok(new Set(keys).size === keys.length, "panel tab " + id + " has unique keys, case " + i + " dir " + dir);
			}
		}
	}
	const app = make({}, "");
	for (const entry of app.entries) {
		const ids = all(app.settings(null, { target: entry.id })).map((n) => n.props.id);
		ok(ids.includes(entry.id), "settings search reveals " + entry.id);
	}
	// What each menu offers, with and without Signal.
	{
		const photo = { wallPath: "/a/b.png", wallName: "b.png" };
		const ids = (tree) => all(tree).map((n) => String(n.props.key)).filter((k) => k.startsWith("mp-slider-")).map((k) => k.slice(10));
		const tab = (view, id) => {
			all(view.panel(null, {})).find((n) => n.props.key === "mp-tabs").props.onChange({ value: id });
			return ids(view.panel(null, {})).join();
		};
		const withSignal = make(photo, "");
		const alone = make(photo, "", { signal: false });
		const areas = "sidebar,chat,side,pages,composer,adapt";
		ok(tab(withSignal, "wallpaper") === "frost,dim", "wallpaper tab: one blur and one dim", tab(withSignal, "wallpaper"));
		ok(tab(alone, "wallpaper") === "frost,dim", "wallpaper tab without Signal", tab(alone, "wallpaper"));
		ok(tab(withSignal, "glass") === areas + ",light" && tab(alone, "glass") === areas, "glass tab has every area, and the light only with Signal", tab(alone, "glass"));
		const page = ids(alone.settings(null, {}));
		ok(!page.includes("light") && page.join() === "frost,dim," + areas + ",reduceSettings,reduceDialogs" , "the settings page has each slider once, and no light without Signal", page.join());
		ok(ids(withSignal.settings(null, {})).includes("light"), "and shows them with it");
		ok(ids(alone.settings(null, { target: "mp-light" })).includes("light"), "the settings search still leads to them");
		ok(tab(make({}, ""), "wallpaper") === "", "without a photo there is nothing to frost or dim");
		tab(withSignal, "wallpaper");
	}
	// The notice's open-settings button closes the quick panel before it opens Settings.
	const log = [];
	const themed = make({}, "", { log: log, theme: { ours: false, dark: true } });
	const noticeButton = all(themed.panel(null, {})).find((n) => n.props && n.props.key === "mp-theme-settings");
	ok(noticeButton !== undefined && typeof noticeButton.props.onPress === "function", "theme notice has an open-settings button");
	if (noticeButton) {
		noticeButton.props.onPress();
	}
	ok(log.join() === "close,settings", "openSettingsPage closes the popover before opening settings", log.join());
}
(async () => {
	for (const run of later) {
		await run();
	}
	console.log(passed + " passed, " + failed + " failed");
	process.exit(failed === 0 ? 0 : 1);
})();
