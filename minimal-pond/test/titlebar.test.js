// Titlebar button, its preference and the same-path wallpaper refresh, offline:
// node test/titlebar.test.js. Loads init.js with fake host modules through Module._load.

const path = require("node:path");
const assert = require("node:assert/strict");
const Module = require("module");
const Prefs = require("../prefs");

const INIT = path.join(__dirname, "..", "init.js");
let passed = 0;
const ok = (value, label) => {
	assert.ok(value, label);
	passed += 1;
};

function load(opts) {
	const options = opts || {};
	const events = [];
	const effectCalls = [];
	const cacheCalls = [];
	const toggles = [];
	const commands = {};
	const active = [];
	const listeners = [];
	const pending = [];
	let adds = 0;
	let titlebarItemCalls = 0;
	const slots = [];
	let state = Prefs.resolve(options.prefs || {});
	let open = {};

	const prefs = {
		Get: () => state,
		Set: (next) => {
			state = next;
			events.push("set");
			for (const fn of listeners.slice()) {
				fn();
			}
		},
		Changed: { Connect: (fn) => listeners.push(fn) },
	};
	const effect = {
		init() {},
		sync() {
			effectCalls.push("sync");
			events.push("sync");
		},
		retry() {},
		dispose() {},
		setPreview(on) {
			events.push("preview:" + on);
		},
		setSide() {},
		setPage() {},
		setAsking() {},
		setDock() {},
		setReduce() {},
		texturePath: () => "",
		setLogoHere() {},
		setAnimated() {},
		enter() {
			effectCalls.push("enter");
			events.push("enter");
		},
		drawing: () => false,
		supported: () => true,
		status: () => "ready",
		lit: () => false,
		imageStatus: () => "none",
		refresh() {
			effectCalls.push("refresh");
			events.push("refresh");
		},
	};
	const wallCache = {
		ensure() {},
		forget: (p) => {
			cacheCalls.push("forget:" + p);
			events.push("forget:" + p);
		},
		release: (p) => {
			cacheCalls.push("release:" + p);
			events.push("release:" + p);
		},
		load: () => null,
		loadSource: () => null,
		dispose() {},
	};
	const services = {
		I18n: { T: (key) => key, Changed: { Connect() {} } },
		Store: { Value: () => prefs },
		Toast: { Error() {} },
		Popover: {
			Toggle: (spec) => {
				toggles.push(spec);
				events.push("toggle");
				open = open[spec.id] === true ? {} : { [spec.id]: true };
			},
			Close: () => {
				open = {};
			},
			IsOpen: (id) => open[id] === true,
		},
		Layout: { OpenSettings() {} },
		Workspace: {
			PickFileAsync: async () => options.pick || null,
			StatAsync: async () => ({ exists: true, isDir: false, size: 10 }),
		},
		Theme: { Current: () => ({ id: "other", name: "Other" }), IsDark: () => true, Changed: { Connect() {} } },
		App: { Route: () => ({ kind: "home", directory: options.dir || "" }), RouteChanged: { Connect() {} } },
		Dialog: { AnyOpen: () => false },
	};
	const actions = {};
	const ctx = {
		GetService: (name) => services[name],
		CreateSignal: () => ({ Fire() {}, Version: () => 0 }),
		CreateEditor: (text) => ({ Text: () => text, SetText() {}, Changed: { Connect() {} } }),
		Disposing: { Connect() {} },
		AddSlot(spec) {
			if (options.slotThrows && spec.at === "titlebar.end") {
				throw new Error("no titlebar.end slot");
			}
			slots.push(spec);
			if (spec.at === "titlebar.end") {
				adds += 1;
			}
			return {
				Withdraw: () => {
					const at = slots.indexOf(spec);
					if (at >= 0) {
						slots.splice(at, 1);
					}
					if (spec.at === "titlebar.end") {
						adds -= 1;
						events.push("withdraw");
					}
				},
			};
		},
		AddPopover() {},
		AddSettingsPage() {},
		AddTheme() {},
		AddCommand: (spec) => {
			commands[spec.id] = spec;
		},
	};
	ctx.AddTitlebarItem = () => {
		titlebarItemCalls += 1;
		return { Withdraw() {} };
	};

	const pondUi = {
		new: (_ctx, _prefs, _changed, actionMap) => {
			Object.assign(actions, actionMap);
			return { panel: () => null, settings: () => null, entries: () => [] };
		},
	};

	const savedTask = global.task;
	global.task = {
		spawn: (fn) => {
			pending.push(Promise.resolve().then(fn));
		},
		wait: () => new Promise(() => {}),
	};

	const original = Module._load;
	Module._load = function (request, parent) {
		if (request === "@opencode/plugin") {
			return { defineWindow: (fn) => fn };
		}
		if (request === "@opencode/ui") {
			return new Proxy({}, { get: (_t, name) => (props, children) => ({ name: String(name), props: props || {}, children: children || [] }) });
		}
		if (parent && parent.filename === INIT) {
			if (request === "./ui") {
				return pondUi;
			}
			if (request === "./effect") {
				return { create: () => effect };
			}
			if (request === "./wallcache") {
				return { create: () => wallCache };
			}
		}
		return original.call(this, request, parent);
	};
	delete require.cache[INIT];
	let setup = null;
	try {
		setup = require(INIT);
	} finally {
		Module._load = original;
	}
	setup(ctx);
	return {
		actions,
		commands,
		slots,
		active,
		toggles,
		events,
		effectCalls,
		cacheCalls,
		prefs: () => state,
		adds: () => adds,
		titlebarItemCalls: () => titlebarItemCalls,
		pending,
		setPrefs: (values) => {
			state = Prefs.resolve(Object.assign({}, state, values));
			for (const fn of listeners.slice()) {
				fn();
			}
		},
		restore: () => {
			global.task = savedTask;
		},
	};
}

// Preference validation.
ok(Prefs.resolve(undefined).titlebar === true, "titlebar defaults to true");
ok(Prefs.resolve({ titlebar: "yes" }).titlebar === true, "titlebar rejects non-booleans");
ok(Prefs.resolve({ titlebar: false }).titlebar === false, "titlebar accepts false");
ok(Prefs.activePreset(Prefs.resolve({ titlebar: false })) === "balanced", "titlebar is not part of presets");

// Default host: slot registered at titlebar.end, plain icon button, click opens the panel.
const host = load({});
const barSlots = () => host.slots.filter((s) => s.at === "titlebar.end");
ok(barSlots().length === 1 && host.adds() === 1 && host.active.length === 0, "titlebar slot registered once by default");
ok(host.titlebarItemCalls() === 0, "AddTitlebarItem is never called");
const slot = barSlots()[0];
ok(slot.id === "titlebar-button" && slot.at === "titlebar.end" && slot.order === 20, "titlebar slot id, at and order");
const holder = slot.render();
ok(holder.name === "row" && holder.props.key === undefined, "the button sits in a row, so it keeps its own key");
const button = holder.children[0];
ok(button.name === "iconButton", "titlebar slot renders an iconButton");
const spec = button.props;
ok(spec.key === "mp-titlebar-button", "titlebar icon key");
ok(spec.icon === "pond" && spec.variant === "ghost", "titlebar icon is a plain ghost button with the plugin's icon");
ok(spec.color === "icon-weak" && spec.pressed === undefined && spec.expanded === undefined && spec.border === undefined && spec.fill === undefined, "titlebar icon has the quiet icon color and no pressed, expanded, border or fill");
ok(spec.label === "plugin.title" && spec.help === "plugin.title", "titlebar icon label and help");
ok(spec.keybind === "minimal-pond.toggle", "titlebar icon keybind is the toggle command id");
spec.onPress();
const click = host.toggles[host.toggles.length - 1];
ok(
	click.id === "panel" &&
		click.anchorKey === "mp-titlebar-button" &&
		click.triggerKey === "mp-titlebar-button" &&
		click.side === "bottom" &&
		click.align === "end" &&
		click.gap === 8,
	"press opens the quick panel anchored to mp-titlebar-button",
);

// Command keeps the existing bottom anchor.
host.commands.toggle.run();
const cmd = host.toggles[host.toggles.length - 1];
ok(cmd.id === "panel" && cmd.anchorKey === "mp-anchor" && cmd.side === "top" && cmd.triggerKey === undefined, "command keeps the bottom anchor");

// Preference off withdraws, on adds again once.
host.actions.set("titlebar", false);
ok(host.adds() === 0 && barSlots().length === 0 && host.events.includes("withdraw"), "titlebar slot withdrawn when off");
host.setPrefs({ titlebar: false });
ok(barSlots().length === 0 && host.adds() === 0, "off stays withdrawn");
host.actions.set("titlebar", true);
ok(host.adds() === 1 && barSlots().length === 1, "titlebar slot added once when on again");
host.setPrefs({ titlebar: true });
host.setPrefs({ titlebar: true });
ok(host.adds() === 1 && barSlots().length === 1, "syncTitlebar is idempotent");
ok(host.titlebarItemCalls() === 0, "AddTitlebarItem is never called after toggles");
host.restore();

// Host whose AddSlot throws for titlebar.end still loads.
const old = load({ slotThrows: true });
ok(typeof old.commands.toggle === "object" && typeof old.actions.set === "function", "host whose titlebar.end slot throws still loads");
ok(old.adds() === 0 && old.slots.filter((s) => s.at === "titlebar.end").length === 0, "no titlebar slot when AddSlot throws");
old.actions.set("titlebar", false);
old.actions.set("titlebar", true);
ok(old.commands.toggle !== undefined && old.adds() === 0, "throwing titlebar.end slot leaves the plugin working");
old.restore();

// The shader hears of the quick panel before Rune opens it, or the wallpaper shows through it for a moment.
{
	const seen = load({ prefs: {} });
	seen.events.length = 0;
	seen.commands.toggle.run();
	ok(seen.events.indexOf("preview:true") === 0 && seen.events.indexOf("toggle") === 1, "the shader is told before the panel opens", seen.events.join(","));
	seen.events.length = 0;
	seen.commands.toggle.run();
	ok(seen.events.join(",") === "toggle", "closing leaves it to the poll", seen.events.join(","));
	seen.restore();
}

// Picking the same wallpaper path again forgets, patches and refreshes.
(async () => {
	const same = load({ prefs: { wallPath: "/p/a.png", wallName: "a.png", wallBytes: 10 }, pick: ["/p/a.png"] });
	same.events.length = 0;
	same.cacheCalls.length = 0;
	same.effectCalls.length = 0;
	same.actions.chooseWallpaper();
	await same.pending[same.pending.length - 1];
	const ev = same.events;
	const atForget = ev.indexOf("forget:/p/a.png");
	const atSet = ev.indexOf("set");
	const atRefresh = ev.indexOf("refresh");
	ok(atForget >= 0 && atSet > atForget && atRefresh > atSet, "same path: forget, patch, then refresh", ev.join(","));
	ok(same.effectCalls.includes("refresh"), "same path calls effect.refresh");
	ok(!same.cacheCalls.some((c) => c === "forget:" || c === "release:"), "forget is never called with an empty path");
	ok(same.prefs().wallPath === "/p/a.png", "same path stays selected");
	same.restore();
	console.log(passed + " passed, 0 failed");
})().catch((err) => {
	console.log("FAIL " + err.message);
	console.log(passed + " passed, 1 failed");
	process.exitCode = 1;
});
