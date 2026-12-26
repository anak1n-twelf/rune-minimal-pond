// The wallpaper preview reuses one host image per source and releases it when it leaves the cache or the plugin goes.
const Module = require("node:module");
const Prefs = require("../prefs");
const en = require("../locales/en.json");

let passed = 0;
let failed = 0;
function ok(cond, name, extra) {
	if (cond) passed += 1;
	else {
		failed += 1;
		console.log("FAIL " + name + (extra !== undefined ? "  " + extra : ""));
	}
}

const load = Module._load;
const node = (kind) => (props, children) => ({ kind: kind, props: props || {}, children: Array.isArray(children) ? children : children ? [children] : [] });
const stubUi = new Proxy({}, {
	get: (_o, kind) =>
		kind === "hex"
			? (v) => v
			: kind === "text" || kind === "icon"
				? (value, props) => ({ kind: kind, value: value, props: props || {}, children: [] })
				: node(kind),
});
Module._load = function (name, ...rest) {
	return name === "@opencode/ui" ? stubUi : load.call(this, name, ...rest);
};
const PondUi = require("../ui");
Module._load = load;

let loads = 0;
let releases = 0;
let nextId = 0;
const alive = new Set();
const services = {
	I18n: { T: (k) => (k in en ? en[k] : k) },
	Layout: { OpenSettings: () => {} },
	Images: {
		LoadWorkspace: () => {
			loads += 1;
			nextId += 1;
			alive.add(nextId);
			return nextId;
		},
		Load: () => {
			loads += 1;
			nextId += 1;
			alive.add(nextId);
			return nextId;
		},
		State: (id) => (alive.has(id) ? { status: "loaded" } : null),
		Release: (id) => {
			releases += 1;
			alive.delete(id);
		},
	},
	Popover: { Close: () => {} },
};
let dispose = null;
const ctx = {
	GetService: (n) => services[n],
	CreateEditor: (text) => ({ Text: () => text, SetText: (v) => (text = v), Changed: { Connect: () => {} } }),
	Disposing: { Connect: (fn) => (dispose = fn) },
};
let state = Prefs.resolve({ wallPath: "/a/b.png", wallName: "b.png" });
const actions = { set: (k, v) => (state = Prefs.resolve(Object.assign({}, state, { [k]: v }))), setColor: (k, v) => (state = Prefs.resolve(Object.assign({}, state, { [k]: v }))), applyLogoStyle: (id) => (state = Prefs.resolve(Object.assign({}, state, Prefs.LOGO_STYLES[id]))), canUseDarkScheme: () => true };
const view = PondUi.new(ctx, { Get: () => state }, { Fire: () => {} }, actions, {
	effect: { supported: () => true, status: () => "ready", lit: () => false, signalHere: () => true, imageStatus: () => "loaded" },
	themeState: () => ({ ours: true, dark: true }),
	routeDirectory: () => "",
});

for (let i = 0; i < 50; i++) view.panel(null, {});
ok(loads === 1, "50 panel renders load the preview once", loads);
ok(releases === 0, "and release nothing while it is still shown", releases);

for (let i = 0; i < 50; i++) view.settings(null, {});
ok(loads === 1, "the settings page shares the same preview image", loads);

state = Prefs.resolve(Object.assign({}, state, { wallPath: "/a/c.png", wallName: "c.png" }));
for (let i = 0; i < 10; i++) view.panel(null, {});
ok(loads === 2, "a new wallpaper loads once", loads);
ok(releases === 0, "and the old one stays in the small cache", releases);

for (const name of ["d", "e", "f", "g"]) {
	state = Prefs.resolve(Object.assign({}, state, { wallPath: "/a/" + name + ".png", wallName: name + ".png" }));
	view.panel(null, {});
}
ok(releases >= 1, "the cache is bounded and releases what it drops", releases);

const before = releases;
if (dispose) dispose();
ok(releases > before, "disposing releases the cached previews", releases);

console.log("preview.test.js: " + passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
