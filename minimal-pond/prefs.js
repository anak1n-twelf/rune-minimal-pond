// Minimal Pond preferences, modelled on pond-desktop/src/prefs.ts.
// Values are plain data stored in the plugin's "prefs" store.

const M = {};

// Numbers from storage, ignoring booleans, blank strings and non-finite values.
function toNumber(value) {
	if (typeof value === "number") {
		return Number.isFinite(value) ? value : null;
	}
	if (typeof value === "string" && value.trim() !== "") {
		const n = Number(value);
		return Number.isFinite(n) ? n : null;
	}
	return null;
}

function clamp(value, min, max) {
	return Math.min(Math.max(value, min), max);
}

// Presets from pond-desktop/src/prefs.ts. Each value is "how much background shows
// through", 0-100, and frost is how frosted the glass is, 0-100. Rune paints the chat page and the right panel with the
// same theme token, so the shader tells them apart by the panel's width; presets give both
// the Desktop preset's "chat" value.
M.PRESETS = {
	subtle: { sidebar: 40, chat: 10, side: 10, composer: 20, frost: 30 },
	balanced: { sidebar: 70, chat: 25, side: 25, composer: 45, frost: 45 },
	glass: { sidebar: 90, chat: 45, side: 45, composer: 75, frost: 65 },
	solid: { sidebar: 0, chat: 0, side: 0, composer: 0, frost: 0 },
};
M.PRESET_IDS = ["subtle", "balanced", "glass", "solid"];
M.BLUR_MAX = 40; // logical pt at frost 100
// The cards on the page (Signal's) always get a little more blur than the glass around them, so their text
// stays readable at any Frosted. Not a setting: up to 0.2.0 it was a second blur slider.
M.CARD_BLUR = 24;
M.SECTION_LIMIT = 100;

M.DEFAULTS = Object.assign(
	// reduceSettings / reduceDialogs: how much the wallpaper fades while Settings or a dialog is
	// open, 0-100 (0 = no change, 100 = solid). light: how strong the light
	// Signal hands over (aurora, lava, ink clouds) is over the wallpaper, 0-100. Not part of the presets.
	// pages: wallpaper seen through web pages open in the right panel, 0-100 (0 = solid).
	// adapt: how much the composer's glass evens out bright and dark photos behind it, 0-100 (0 = as up to 0.3.5).
	// wallUrl: https image link used as the default wallpaper when no file is picked.
	// projectWalls: { <project directory>: { path, name, bytes, url } } overrides per project.
	{ on: true, titlebar: true, wallPath: "", wallName: "", wallBytes: 0, wallUrl: "", projectWalls: {}, dim: 30, reduceSettings: 50, reduceDialogs: 50, light: 60, pages: 0, adapt: 60 },
	// Logo recolour and the text above it on the new-session screen. Not part of the presets.
	{
		logoOn: false,
		logoColor: "#202125",
		logoOpacity: 100,
		logoWall: 100,
		logoText: "",
		logoTextSize: 18,
		logoTextY: 45,
		logoTextColor: "#a0a0a0",
		logoTextOpacity: 100,
		logoTextWall: 100,
		logoTextUpper: false,
		logoTextWeight: "medium",
		logoTextTracking: 0,
	},
	M.PRESETS.balanced,
);

// Only https:// links are accepted as an image source; the result is trimmed or "".
function httpsUrl(value) {
	if (typeof value !== "string") {
		return "";
	}
	const s = value.trim();
	if (s === "" || !/^https:\/\/\S+$/i.test(s)) {
		return "";
	}
	return s;
}

// One project wallpaper entry: a workspace path or an https link, never empty.
function cleanWall(raw) {
	if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
		return null;
	}
	const path = typeof raw.path === "string" ? raw.path : "";
	const url = httpsUrl(raw.url);
	if (path === "" && url === "") {
		return null;
	}
	return {
		path: path,
		name: typeof raw.name === "string" ? raw.name : "",
		bytes: Math.max(0, toNumber(raw.bytes) ?? 0),
		url: url,
	};
}

// Map of project directory -> entry, with only valid entries kept.
function cleanProjectWalls(raw) {
	const out = {};
	if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
		return out;
	}
	for (const key of Object.keys(raw)) {
		if (key === "") {
			continue;
		}
		const entry = cleanWall(raw[key]);
		if (entry !== null) {
			out[key] = entry;
		}
	}
	return out;
}

// The entry stored for a project directory, or null when it uses the default.
function projectEntry(p, dir) {
	if (typeof p !== "object" || p === null || typeof dir !== "string" || dir === "") {
		return null;
	}
	const walls = typeof p.projectWalls === "object" && p.projectWalls !== null ? p.projectWalls : null;
	if (walls === null) {
		return null;
	}
	return cleanWall(walls[dir]);
}

// The wallpaper that applies in `dir`: its own entry, else the default file, else the link.
function effectiveWall(p, dir) {
	const out = { path: "", name: "", bytes: 0, url: "", project: false };
	const pref = typeof p === "object" && p !== null ? p : M.DEFAULTS;
	const own = projectEntry(pref, dir);
	if (own !== null) {
		out.project = true;
		if (own.path !== "") {
			out.path = own.path;
			out.name = own.name;
			out.bytes = own.bytes;
		} else {
			out.url = own.url;
			out.name = own.name !== "" ? own.name : own.url;
		}
		return out;
	}
	const path = typeof pref.wallPath === "string" ? pref.wallPath : "";
	if (path !== "") {
		out.path = path;
		out.name = typeof pref.wallName === "string" ? pref.wallName : "";
		out.bytes = Math.max(0, toNumber(pref.wallBytes) ?? 0);
		return out;
	}
	const url = httpsUrl(pref.wallUrl);
	if (url !== "") {
		out.url = url;
		out.name = typeof pref.wallName === "string" && pref.wallName !== "" ? pref.wallName : url;
	}
	return out;
}

// "#rrggbb" only: the UI accepts hex text, so reject anything else and fall back to the default.
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
function validHex(value) {
	return typeof value === "string" && HEX_RE.test(value);
}

// How frosted the glass is, 0-100. Up to 0.2.0 this was a blur radius of 0-40 pt, saved as "blur":
// the same radius is kept. Works on raw stored values too.
function frostOf(value) {
	const p = typeof value === "object" && value !== null ? value : {};
	const old = toNumber(p.blur);
	return clamp(toNumber(p.frost) ?? (old !== null ? Math.round((old * 100) / M.BLUR_MAX) : M.DEFAULTS.frost), 0, M.SECTION_LIMIT);
}
// The blur radius of that amount, in logical points.
function blurOf(value) {
	return (frostOf(value) * M.BLUR_MAX) / 100;
}

function resolve(value) {
	const out = Object.assign({}, M.DEFAULTS);
	if (typeof value === "object" && value !== null) {
		for (const key of Object.keys(M.DEFAULTS)) {
			if (value[key] !== undefined && value[key] !== null) {
				out[key] = value[key];
			}
		}
	}
	// Saved before the right panel had its own slider: it keeps following the chat's value.
	if (typeof value === "object" && value !== null && toNumber(value.side) === null) {
		out.side = out.chat;
	}
	out.on = typeof out.on === "boolean" ? out.on : M.DEFAULTS.on;
	out.titlebar = typeof out.titlebar === "boolean" ? out.titlebar : M.DEFAULTS.titlebar;
	out.wallPath = typeof out.wallPath === "string" ? out.wallPath : "";
	out.wallName = typeof out.wallName === "string" ? out.wallName : "";
	out.wallBytes = Math.max(0, toNumber(out.wallBytes) ?? 0);
	out.wallUrl = httpsUrl(out.wallUrl);
	out.projectWalls = cleanProjectWalls(value !== null && typeof value === "object" ? value.projectWalls : undefined);
	for (const key of ["sidebar", "chat", "side", "composer", "dim", "reduceSettings", "reduceDialogs", "light", "pages", "adapt"]) {
		out[key] = clamp(toNumber(out[key]) ?? M.DEFAULTS[key], 0, M.SECTION_LIMIT);
	}
	out.frost = frostOf(value);
	out.logoOn = typeof out.logoOn === "boolean" ? out.logoOn : M.DEFAULTS.logoOn;
	out.logoColor = validHex(out.logoColor) ? out.logoColor.toLowerCase() : M.DEFAULTS.logoColor;
	out.logoTextColor = validHex(out.logoTextColor) ? out.logoTextColor.toLowerCase() : M.DEFAULTS.logoTextColor;
	out.logoText = typeof out.logoText === "string" ? out.logoText : M.DEFAULTS.logoText;
	out.logoOpacity = clamp(toNumber(out.logoOpacity) ?? M.DEFAULTS.logoOpacity, 0, M.SECTION_LIMIT);
	out.logoWall = clamp(toNumber(out.logoWall) ?? M.DEFAULTS.logoWall, 0, M.SECTION_LIMIT);
	out.logoTextSize = clamp(toNumber(out.logoTextSize) ?? M.DEFAULTS.logoTextSize, 10, 64);
	out.logoTextY = clamp(toNumber(out.logoTextY) ?? M.DEFAULTS.logoTextY, 0, M.SECTION_LIMIT);
	out.logoTextOpacity = clamp(toNumber(out.logoTextOpacity) ?? M.DEFAULTS.logoTextOpacity, 0, M.SECTION_LIMIT);
	out.logoTextWall = clamp(toNumber(out.logoTextWall) ?? M.DEFAULTS.logoTextWall, 0, M.SECTION_LIMIT);
	out.logoTextUpper = out.logoTextUpper === true;
	out.logoTextWeight = ["regular", "medium", "semibold", "bold"].includes(out.logoTextWeight) ? out.logoTextWeight : M.DEFAULTS.logoTextWeight;
	out.logoTextTracking = clamp(toNumber(out.logoTextTracking) ?? M.DEFAULTS.logoTextTracking, 0, 20);
	return out;
}

// The preset whose values match every slider exactly, or "" for a custom mix.
function activePreset(value) {
	const prefs = resolve(value);
	for (const id of M.PRESET_IDS) {
		const preset = M.PRESETS[id];
		let same = true;
		for (const key of Object.keys(preset)) {
			if (preset[key] !== prefs[key]) {
				same = false;
				break;
			}
		}
		if (same) {
			return id;
		}
	}
	return "";
}

// ---------------------------------------------------------------------------------------
// Theme. The plugin ships "Minimal Pond" (registered by ctx.AddTheme, listed in
// Settings > Appearance as minimal-pond:minimal). Its dark scheme replaces the six
// background tokens with unique near-black colours; the window shader matches those
// exact sRGB values to know which surface is under every pixel. Everything else is
// inherited from OpenCode's default theme for the matching scheme.
// The light scheme is left untouched (the glass effect is a dark-scheme treatment).
// ---------------------------------------------------------------------------------------

M.THEME_ID = "minimal";
M.THEME_KEY = "minimal-pond:minimal";
M.THEME_PREFIX = "minimal-pond:";

// Order matters: it is the order of the uniform block read by shader.js / the WGSL.
M.TOKEN_KEYS = ["deep", "base", "layer1", "layer2", "layer3", "layer4"];
M.TOKEN_COLORS = {
	deep: "#07080b",
	base: "#0e1014",
	layer1: "#17191f",
	layer2: "#20232b",
	layer3: "#2a2e38",
	layer4: "#343946",
};
M.V2_TOKEN_NAMES = {
	deep: "v2-background-bg-deep",
	base: "v2-background-bg-base",
	layer1: "v2-background-bg-layer-01",
	layer2: "v2-background-bg-layer-02",
	layer3: "v2-background-bg-layer-03",
	layer4: "v2-background-bg-layer-04",
};

M.themeSpec = function () {
	const overrides = {};
	for (const key of M.TOKEN_KEYS) {
		// The page is one step short of opaque: invisible, but it tells soft shadows over the
		// page from solid pictures.
		overrides[M.V2_TOKEN_NAMES[key]] = M.TOKEN_COLORS[key] + (key === "base" ? "fe" : "");
	}
	return {
		id: M.THEME_ID,
		name: "Minimal Pond",
		light: {},
		dark: { v2Overrides: overrides },
	};
};

// "#rrggbb" -> [r, g, b] in 0..1 straight sRGB, without relying on hex parsers.
M.hexToRgb = function (hex) {
	const h = String(hex || "").replace("#", "").toLowerCase();
	const digits = "0123456789abcdef";
	const pair = (at) => {
		const hi = digits.indexOf(h.charAt(at));
		const lo = digits.indexOf(h.charAt(at + 1));
		return hi < 0 || lo < 0 ? 0 : (hi * 16 + lo) / 255;
	};
	return [pair(0), pair(2), pair(4)];
};

M.toNumber = toNumber;
M.clamp = clamp;
M.validHex = validHex;
M.resolve = resolve;
M.frostOf = frostOf;
M.blurOf = blurOf;
M.activePreset = activePreset;

// One-click looks for the logo and the text above it. Each only sets colours, opacities, wallpaper,
// weight and spacing; capital letters stay the user's own choice. Every value stays editable.
M.LOGO_STYLE_IDS = ["original", "golden", "terminal", "ink", "ghost"];
M.LOGO_STYLES = Object.freeze({
	// The logo exactly as OpenCode draws it: the recolour is simply off.
	original: { logoOn: false },
	golden: { logoOn: true, logoColor: "#ffd166", logoOpacity: 100, logoWall: 60, logoTextColor: "#ffe7a8", logoTextOpacity: 100, logoTextWall: 40, logoTextWeight: "semibold", logoTextTracking: 4 },
	terminal: { logoOn: true, logoColor: "#3ddc84", logoOpacity: 90, logoWall: 30, logoTextColor: "#3ddc84", logoTextOpacity: 100, logoTextWall: 20, logoTextWeight: "regular", logoTextTracking: 1 },
	ink: { logoOn: true, logoColor: "#e6e6e6", logoOpacity: 85, logoWall: 100, logoTextColor: "#ffffff", logoTextOpacity: 90, logoTextWall: 60, logoTextWeight: "bold", logoTextTracking: 0 },
	ghost: { logoOn: true, logoColor: "#ffffff", logoOpacity: 18, logoWall: 100, logoTextColor: "#ffffff", logoTextOpacity: 55, logoTextWall: 100, logoTextWeight: "regular", logoTextTracking: 4 },
});
// The style whose every value matches the current prefs, or "" when they were changed by hand.
M.activeLogoStyle = function (prefs) {
	const p = resolve(prefs);
	for (const id of M.LOGO_STYLE_IDS) {
		const style = M.LOGO_STYLES[id];
		if (Object.keys(style).every((key) => style[key] === p[key])) {
			return id;
		}
	}
	return "";
};
// A mix of the user's own exists: the colours match no style and are not the untouched defaults.
M.hasCustomLogo = function (prefs) {
	const p = resolve(prefs);
	return M.activeLogoStyle(Object.assign({}, p, { logoOn: true })) === "" && (p.logoOn || p.logoColor !== M.DEFAULTS.logoColor);
};
M.httpsUrl = httpsUrl;
M.cleanProjectWalls = cleanProjectWalls;
M.projectEntry = projectEntry;
M.effectiveWall = effectiveWall;

module.exports = M;
