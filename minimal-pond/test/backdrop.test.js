// The link with Signal, offline: node test/backdrop.test.js
// Mirrors mp_key_part / mp_over_deep from shader.js on 8-bit colours, as the window delivers them.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Prefs = require("../prefs");
const Backdrop = require("../backdrop");
const Ours = Backdrop.create;
const hasSignal = fs.existsSync(path.join(__dirname, "..", "..", "signal"));
const Signal = hasSignal ? require("../../signal/backdrop") : null;
const Light = hasSignal ? require("../../signal/light") : null;
const Art = hasSignal ? require("../../signal/art") : null;
let n = 0;
const ok = (value, label) => {
	assert.ok(value, label);
	n += 1;
};

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const T = Object.fromEntries(Prefs.TOKEN_KEYS.map((k) => [k, Prefs.hexToRgb(Prefs.TOKEN_COLORS[k])]));
const base = T.base;
const q = (c) => c.map((v) => Math.round(v * 255) / 255);
const over = (under, top, a) => under.map((v, i) => v + (top[i] - v) * a);
const smooth = (lo, hi, x) => {
	const t = Math.min(Math.max((x - lo) / (hi - lo), 0), 1);
	return t * t * (3 - 2 * t);
};
const axis = [0, 1, 0].map((v, i) => v - base[i]);
function part(c) {
	const d = c.map((v, i) => v - base[i]);
	const e = d[1] - 0.5 * (d[0] + d[2]);
	if (e < 0.001) return 0;
	const a = Math.min(e / (axis[1] - 0.5 * (axis[0] + axis[2])), 1);
	return a * (1 - smooth(0.018, 0.036, Math.abs(d[0] - d[2] - a * (axis[0] - axis[2]))));
}
const still = (c) => {
	const a = part(c);
	return c.map((v, i) => v - axis[i] * a);
};
const far = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

// The page under the dots comes back exactly (mp_near's tolerance), at every strength.
const key = rgb(Backdrop.KEY);
let worst = 0;
let slip = 0;
for (let i = 0; i <= 255; i += 1) {
	const c = q(over(base, key, i / 255));
	worst = Math.max(worst, i < 250 ? far(still(c), base) : 0);
	slip = Math.max(slip, Math.abs(part(c) - i / 255));
}
ok(worst < 0.0025, "the page reads as bare page under the dots (" + worst.toFixed(4) + ")");
ok(slip < 0.006, "the dots' strength is read back to within one level");
// Letters over the dots: what is left is the letter over the bare page.
for (const ink of ["#f1f1f1", "#a0a0a0", "#707070"].map(rgb)) {
	for (const a of [0.1, 0.3, 0.6]) {
		for (const cover of [0.2, 0.5, 0.9]) {
			const c = q(over(over(base, key, a), ink, cover));
			ok(far(still(c), over(base, ink, cover)) < 0.02, "a letter over the dots keeps its shape");
		}
	}
}
// Everything OpenCode and Signal draw in greys, and the greens of status dots, is left alone.
for (const [name, c] of Object.entries(T)) ok(part(c) === 0, name + " holds no key colour");
for (const h of [Backdrop.CARD, "#12161f", "#1c2331", "#202125"]) ok(part(rgb(h)) === 0, h + " holds no key colour");
for (const h of ["#3fb950", "#2dd4bf", "#22d3ee", "#22c55e", "#4ade80", "#a8693f", "#1f7cf2", "#f59e0b"]) {
	ok(far(still(rgb(h)), rgb(h)) < 0.004, h + " keeps its colour");
}
// The card's colour is its own.
for (const [name, c] of Object.entries(T)) ok(far(c, rgb(Backdrop.CARD)) > 0.0045, "cards are not " + name);

// Clocks: a change of speed never jumps, a pause of the app does not either.
const c = Backdrop.clocks();
const L = Backdrop.read({ v: 2, kind: 1, palette: ["#A78BFA", "#22D3EE", "#2DD4BF"], strength: 0.3, mist: 0, ink: "#ffffff", busy: false, still: false });
let was = c.time;
let most = 0;
for (let i = 0; i < 600; i += 1) {
	L.busy = i > 200 && i < 400;
	Backdrop.advance(c, L, i === 300 ? 30 : 1 / 60);
	most = Math.max(most, c.time - was);
	was = c.time;
}
ok(most < 0.1, "the light never jumps");
ok(L.kind === 1 && L.palette[0] === 0xa78bfa && L.palette.length === 3, "Signal's light is understood");
ok(Backdrop.read(null) === null && Backdrop.read({ v: 3 }) === null, "an unknown light is ignored");
ok(Backdrop.values(c, L, 0, true).amount === 0 && Backdrop.values(c, L, 1, true).amount === 0.3, "the slider scales the light");

// A scene with less motion stands at the moment Signal says; the others keep their clock.
if (hasSignal) {
	const sky = Backdrop.read({ v: 2, kind: Light.KINDS.stars, art: true, from: Light.SCENE.from, rest: Light.SCENE.rest, palette: [], strength: 1, still: true });
	ok(Backdrop.values(c, sky, 1, true).time === Light.SCENE.rest && Backdrop.values(c, { ...sky, still: false }, 1, true).time === c.time, "a still sky keeps its ship");
}

// Both halves speak the same language.
if (hasSignal) {
	ok(Signal.FOLLOWS === Backdrop.PROVIDES && Signal.PROVIDES === Backdrop.FOLLOWS, "the contract names match");
	const got = Signal.read({ v: 1, key: Backdrop.KEY, card: Backdrop.CARD, frame: Backdrop.FRAME });
	ok(got.frame.join() === Backdrop.FRAME.join() && Signal.read({ v: 1, key: Backdrop.KEY, card: Backdrop.CARD }).frame === null, "the preview's frame arrives");
	ok(Signal.SCENE === Backdrop.SCENE && Backdrop.readScene({ v: 1, wgsl: Light.WGSL, art: Art.SHIP }).art === Art.SHIP && Backdrop.readScene({ v: 1, wgsl: "" }) === null, "Signal hands over how its light is drawn, and its picture");
	ok(got.key.join() === "0,255,0" && got.card === Backdrop.CARD, "Signal reads what Pond provides");
	ok(Signal.fade(0) === 0 && Signal.fade(500) === 0 && Signal.fade(5000) === 1, "the dots wait for Pond, then come up");
} else {
	console.log("SKIPPED: checks that need ../../signal were skipped (no signal folder here)");
}

// Provide and withdraw through a fake host.
const live = {};
const box = { value: null, provided: 0 };
globalThis.task = { spawn: () => {}, wait: () => new Promise(() => {}) };
const ctx = {
	GetService: () => ({
		Provide: () => {
			box.provided += 1;
			return { Withdraw: () => (box.provided -= 1) };
		},
		Use: () => Object.assign(live, { Get: () => box.value, Changed: { Connect: () => {} } }),
	}),
};
const link = Ours(ctx, { painting: () => true, animated: () => true, visible: () => true, amount: () => 1, push: () => {}, tick: () => {} });
ok(link.current() === null, "without Signal there is no light");
ok(link.hide() === false, "nothing to take back before it is shown");
link.dispose();
if (hasSignal) {
	const themes = JSON.parse(/M\.THEMES = (\[.*?\]);/.exec(fs.readFileSync(path.join(__dirname, "../../signal/prefs.js"), "utf8"))[1]);
	for (const kind of themes.filter((name) => name !== "ink")) {
		ok(Light.KINDS[kind] > 0 && Backdrop.read({ v: 2, kind: Light.KINDS[kind] }).kind === Light.KINDS[kind], "Signal says how to paint " + kind);
	}
}
console.log(n + " checks passed");
