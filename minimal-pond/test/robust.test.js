// Robustness checks for effect.js, offline: node test/robust.test.js
// Covers hidden binding, stale small loads, refresh/retry, deferred links and init failures.

const assert = require("node:assert/strict");
const Prefs = require("../prefs");
const Effect = require("../effect");

let passed = 0;
function ok(cond, name, extra) {
	assert.ok(cond, name + (extra !== undefined ? "  " + extra : ""));
	passed += 1;
}

const flush = async (waits) => {
	const now = waits.splice(0);
	now.forEach((go) => go());
	await new Promise((go) => setImmediate(go));
};
const flushN = async (waits, n) => {
	for (let i = 0; i < n; i += 1) {
		await flush(waits);
	}
};

function makeTask() {
	const waits = [];
	const rejects = [];
	const task = {
		spawn: (run) => {
			const p = run();
			if (p && typeof p.catch === "function") {
				p.catch((e) => rejects.push(e));
			}
		},
		wait: () => new Promise((go) => waits.push(go)),
	};
	return { task, waits, rejects };
}

function makeImages(opts) {
	opts = opts || {};
	let next = 0;
	const stat = {};
	const alive = {};
	const loads = [];
	const byKey = {};
	const images = {
		stat: stat,
		alive: alive,
		loads: loads,
		Load: (src, o) => {
			loads.push({ src: src, maxSize: o && o.maxSize });
			if (opts.decide && opts.decide(src, o, loads.length) === null) {
				return null;
			}
			const key = opts.same === true ? String(src) + "@" + String(o && o.maxSize) : "";
			if (opts.same === true && byKey[key] !== undefined) {
				const id = byKey[key];
				stat[id] = opts.auto === true ? "loaded" : "loading";
				alive[id] = true;
				return id;
			}
			next += 1;
			if (opts.same === true) {
				byKey[key] = next;
			}
			stat[next] = opts.auto === true ? "loaded" : "loading";
			alive[next] = true;
			return next;
		},
		LoadWorkspace: (p, o) => images.Load(p, o),
		State: (id) => (stat[id] !== undefined ? { status: stat[id] } : null),
		Release: (id) => {
			if (id !== null && id !== undefined) {
				alive[id] = false;
				return true;
			}
			return false;
		},
	};
	return images;
}

function makeShaders(hooks) {
	hooks = hooks || {};
	const created = [];
	const released = [];
	const bound = [];
	const windowSpecs = [];
	let n = 0;
	const shaders = {
		created: created,
		released: released,
		bound: bound,
		windowSpecs: windowSpecs,
		Create: (src, entry) => {
			if (typeof hooks.create === "function") {
				const got = hooks.create(src, created.length);
				if (got !== undefined) {
					return got;
				}
			}
			n += 1;
			const id = "s" + n;
			created.push(id);
			return id;
		},
		Status: (id) => {
			if (typeof hooks.status === "function") {
				return hooks.status(id);
			}
			return hooks.statusValue || "ready";
		},
		Uniforms: () => (typeof hooks.uniforms === "function" ? hooks.uniforms() : hooks.uniforms !== undefined ? hooks.uniforms : "u"),
		SetUniforms: () => true,
		Release: (id) => {
			released.push(id);
			return true;
		},
		ReleaseUniforms: () => true,
		SetWindowShader: (target, spec) => {
			if (target === "window") {
				bound.push(spec.textures.map((t) => t.image));
				windowSpecs.push(spec);
			}
			return { Withdraw: () => {} };
		},
	};
	return shaders;
}

function makeApp() {
	let visibility = null;
	return {
		service: {
			VisibilityChanged: {
				Connect: (fn) => {
					visibility = fn;
				},
			},
			Route: () => null,
		},
		setVisible: (v) => visibility(v),
	};
}

function makeCtx(images, shaders, extra) {
	const services = { Images: images, Shaders: shaders };
	if (extra) {
		for (const k of Object.keys(extra)) {
			services[k] = extra[k];
		}
	}
	return { GetService: (name) => services[name] };
}

function makePrefs(initial) {
	let current = initial;
	return {
		Get: () => Prefs.resolve(current),
		set: (values) => {
			current = Object.assign({}, current, values);
		},
	};
}

function saveTask(task) {
	const saved = global.task;
	global.task = task;
	return saved;
}

async function run() {
	const unhandled = [];
	process.on("unhandledRejection", (e) => unhandled.push(e));

	// (1) A texture bound while hidden is replaced with fresh copies on return.
	{
		const t = makeTask();
		const saved = saveTask(t.task);
		const images = makeImages();
		const shaders = makeShaders();
		const app = makeApp();
		const prefs = makePrefs({ wallUrl: "https://example.com/a.png" });
		const effect = Effect.create(makeCtx(images, shaders, { App: app.service }), prefs, () => true, null, null, () => "");
		effect.init();
		images.stat[1] = "loaded";
		await flush(t.waits);
		images.stat[2] = "loaded";
		await flush(t.waits);
		ok(JSON.stringify(shaders.bound[shaders.bound.length - 1]) === JSON.stringify([1, 2]), "initial wallpaper and small copy are bound", JSON.stringify(shaders.bound));

		app.setVisible(false);
		prefs.set({ wallUrl: "https://example.com/b.png" });
		effect.sync();
		const bigHidden = images.loads[images.loads.length - 1];
		const idBig = images.loads.length;
		images.stat[idBig] = "loaded";
		await flush(t.waits);
		images.stat[idBig + 1] = "loaded";
		await flush(t.waits);
		const hiddenBound = shaders.bound[shaders.bound.length - 1].slice();
		ok(JSON.stringify(hiddenBound) === JSON.stringify([5, 6]), "a wallpaper that lands while hidden is bound while hidden", JSON.stringify({ hiddenBound, loads: images.loads }));
		ok(bigHidden.maxSize === 1599, "a rebind of another source takes the other flip", JSON.stringify(bigHidden));

		app.setVisible(true);
		await flush(t.waits);
		const ids = images.loads.length;
		const spareBig = images.loads[images.loads.length - 2];
		const spareSmall = images.loads[images.loads.length - 1];
		ok(spareBig.maxSize === 1600 && spareSmall.maxSize === 112, "returning loads fresh copies with the other flip", JSON.stringify({ spareBig, spareSmall }));
		images.stat[ids - 1] = "loaded";
		images.stat[ids] = "loaded";
		await flush(t.waits);
		const after = shaders.bound[shaders.bound.length - 1].slice();
		ok(JSON.stringify(after) === JSON.stringify([ids - 1, ids]), "fresh copies are bound on return", JSON.stringify({ after, bound: shaders.bound }));
		ok(hiddenBound.every((id) => images.alive[id] === false), "the copies bound while hidden are released", JSON.stringify(images.alive));
		ok(after.every((id) => images.alive[id] === true), "the new copies stay alive");
		effect.dispose();
		await flush(t.waits);
		saveTask(saved);
	}

	// (2) A small load that finishes after flip changed is retired, not bound.
	{
		const t = makeTask();
		const saved = saveTask(t.task);
		const images = makeImages();
		const shaders = makeShaders();
		const app = makeApp();
		const prefs = makePrefs({ wallUrl: "https://example.com/a.png" });
		const effect = Effect.create(makeCtx(images, shaders, { App: app.service }), prefs, () => true, null, null, () => "");
		effect.init();
		images.stat[1] = "loaded";
		await flush(t.waits); // big lands, small id 2 starts loading
		ok(JSON.stringify(shaders.bound[shaders.bound.length - 1]) === JSON.stringify([1]), "big copy bound, small still decoding", JSON.stringify(shaders.bound));
		app.setVisible(false);
		await flush(t.waits);
		images.stat[3] = "loaded";
		images.stat[4] = "loaded";
		await flush(t.waits);
		app.setVisible(true);
		await flush(t.waits);
		const afterSpare = shaders.bound[shaders.bound.length - 1].slice();
		ok(JSON.stringify(afterSpare) === JSON.stringify([3, 4]), "spare with the other flip is bound", JSON.stringify(afterSpare));
		images.stat[2] = "loaded";
		await flush(t.waits);
		await flush(t.waits);
		const now = shaders.bound[shaders.bound.length - 1].slice();
		ok(JSON.stringify(now) === JSON.stringify([3, 4]), "the stale small copy does not overwrite the new one", JSON.stringify({ now, bound: shaders.bound }));
		ok(images.alive[2] === false, "the stale small copy is retired", JSON.stringify(images.alive));
		effect.dispose();
		await flush(t.waits);
		saveTask(saved);
	}

	// (3) refresh() rebinds the same path from prefs, and retry() binds a fresh cached copy.
	{
		const t = makeTask();
		const saved = saveTask(t.task);
		let cached = "old";
		const wallCache = {
			loadSource: (images, source, opts) => images.Load("img:" + source.url + ":" + cached, opts),
		};
		const images = makeImages();
		const shaders = makeShaders();
		const prefs = makePrefs({ wallUrl: "https://example.com/a.png" });
		const effect = Effect.create(makeCtx(images, shaders), prefs, () => true, null, wallCache, () => "");
		ok(typeof effect.refresh === "function", "effect exports refresh");
		effect.init();
		images.stat[1] = "loaded";
		await flush(t.waits);
		images.stat[2] = "loaded";
		await flush(t.waits);
		ok(JSON.stringify(shaders.bound[shaders.bound.length - 1]) === JSON.stringify([1, 2]), "initial load", JSON.stringify(shaders.bound));

		cached = "workspace";
		effect.refresh();
		const loaded = images.loads[images.loads.length - 1];
		ok(loaded.src === "img:https://example.com/a.png:workspace", "refresh reads the source again from prefs", JSON.stringify(loaded));
		const idA = images.loads.length;
		images.stat[idA] = "loaded";
		await flush(t.waits);
		images.stat[idA + 1] = "loaded";
		await flush(t.waits);
		const boundA = shaders.bound[shaders.bound.length - 1].slice();
		ok(JSON.stringify(boundA) === JSON.stringify([idA, idA + 1]) && idA !== 1, "refresh rebinds even when the path is unchanged", JSON.stringify({ boundA, loads: images.loads }));

		prefs.set({ wallUrl: "https://example.com/b.png" });
		effect.refresh();
		ok(images.loads[images.loads.length - 1].src === "img:https://example.com/b.png:workspace", "refresh picks up a changed source from prefs", images.loads[images.loads.length - 1].src);
		const idB = images.loads.length;
		images.stat[idB] = "loaded";
		await flush(t.waits);
		images.stat[idB + 1] = "loaded";
		await flush(t.waits);

		cached = "fresh";
		const beforeRetry = images.loads.length;
		effect.retry();
		const retryLoad = images.loads[images.loads.length - 1];
		ok(images.loads.length === beforeRetry + 1 && retryLoad.src === "img:https://example.com/b.png:fresh", "retry binds a fresh copy even when imageStatus is loaded", JSON.stringify({ beforeRetry, retryLoad }));
		const idFresh = images.loads.length;
		images.stat[idFresh] = "loaded";
		await flush(t.waits);
		images.stat[idFresh + 1] = "loaded";
		await flush(t.waits);
		const boundFresh = shaders.bound[shaders.bound.length - 1].slice();
		ok(boundFresh[0] === idFresh, "the fresh copy is bound", JSON.stringify(boundFresh));

		const count = images.loads.length;
		effect.retry();
		ok(images.loads.length === count, "a later retry without refresh does not reload a loaded image", String(images.loads.length - count));
		effect.dispose();
		await flush(t.waits);
		saveTask(saved);
	}

	// (4) No network for a link while inactive; no retry loop for a null link.
	{
		const t = makeTask();
		const saved = saveTask(t.task);
		const images = makeImages();
		const shaders = makeShaders();
		const prefs = makePrefs({ wallUrl: "https://example.com/a.png" });
		let active = false;
		const effect = Effect.create(makeCtx(images, shaders), prefs, () => active, null, null, () => "");
		effect.init();
		ok(images.loads.length === 0, "inactive effect does not load an https wallpaper", String(images.loads.length));
		await flushN(t.waits, 3);
		ok(images.loads.length === 0, "still no network while inactive", String(images.loads.length));
		active = true;
		effect.sync();
		ok(images.loads.length === 1 && images.loads[0].src === "https://example.com/a.png", "sync binds the link once active", JSON.stringify(images.loads));
		images.stat[1] = "loaded";
		await flush(t.waits);
		images.stat[2] = "loaded";
		await flush(t.waits);
		ok(JSON.stringify(shaders.bound[shaders.bound.length - 1]) === JSON.stringify([1, 2]), "link wallpaper is bound when active", JSON.stringify(shaders.bound));
		effect.dispose();
		await flush(t.waits);
		saveTask(saved);
	}
	{
		const t = makeTask();
		const saved = saveTask(t.task);
		const images = makeImages({ decide: () => null });
		const shaders = makeShaders();
		const prefs = makePrefs({ wallUrl: "https://example.com/a.png" });
		const effect = Effect.create(makeCtx(images, shaders), prefs, () => true, null, null, () => "");
		effect.init();
		ok(images.loads.length === 1, "a null link result tries once", String(images.loads.length));
		await flushN(t.waits, 6);
		ok(images.loads.length === 1, "a null link result does not start retryLater", String(images.loads.length));
		ok(effect.imageStatus() === "failed", "null link reports failed", effect.imageStatus());
		effect.dispose();
		await flush(t.waits);
		saveTask(saved);
	}

	// (5) init releases quickId and shaderId on failures; spawns never reject.
	{
		const t = makeTask();
		const saved = saveTask(t.task);
		const images = makeImages();
		const shaders = makeShaders({ uniforms: null });
		const prefs = makePrefs({ wallUrl: "https://example.com/a.png" });
		const effect = Effect.create(makeCtx(images, shaders), prefs, () => true, null, null, () => "");
		ok(effect.init() === false, "uniform rejection fails init");
		ok(shaders.created.length === 2 && shaders.created.every((id) => shaders.released.includes(id)), "uniform rejection releases quick and full shaders", JSON.stringify({ created: shaders.created, released: shaders.released }));
		effect.dispose();
		await flush(t.waits);
		saveTask(saved);
	}
	{
		const t = makeTask();
		const saved = saveTask(t.task);
		const images = makeImages();
		let calls = 0;
		const shaders = makeShaders({
			create: () => {
				calls += 1;
				return calls === 2 ? null : undefined;
			},
		});
		const prefs = makePrefs({ wallUrl: "https://example.com/a.png" });
		const effect = Effect.create(makeCtx(images, shaders), prefs, () => true, null, null, () => "");
		ok(effect.init() === false, "rejected full shader fails init");
		ok(shaders.created.length === 1 && shaders.released.includes(shaders.created[0]), "quick shader is released when the full shader fails", JSON.stringify({ created: shaders.created, released: shaders.released }));
		effect.dispose();
		await flush(t.waits);
		saveTask(saved);
	}
	{
		const t = makeTask();
		const saved = saveTask(t.task);
		const images = makeImages();
		const box = { scene: null, light: null };
		const live = {};
		const contracts = {
			Provide: () => ({ Withdraw: () => {} }),
			Use: (name) => ({
				Get: () => (name.indexOf("scene") >= 0 ? box.scene : box.light),
				Changed: {
					Connect: (fn) => {
						live[name] = fn;
					},
				},
			}),
		};
		let throwCreate = false;
		let throwStatus = false;
		const shaders = makeShaders({
			create: () => {
				if (throwCreate) {
					throwCreate = false;
					throw new Error("create failed");
				}
				return undefined;
			},
			status: (id) => {
				if (throwStatus) {
					throw new Error("status failed");
				}
				return "ready";
			},
		});
		const prefs = makePrefs({ wallUrl: "https://example.com/a.png" });
		const effect = Effect.create(makeCtx(images, shaders, { Contracts: contracts }), prefs, () => true, null, null, () => "");
		effect.init();
		images.stat[1] = "loaded";
		await flush(t.waits);
		images.stat[2] = "loaded";
		await flush(t.waits);
		box.scene = { v: 1, wgsl: "// fn mp_light(", art: "" };
		throwCreate = true;
		Object.keys(live).forEach((k) => live[k]());
		await flushN(t.waits, 14);
		ok(t.rejects.length === 0, "a throwing Create after an await rejects no task", JSON.stringify(t.rejects.map(String)));
		ok(shaders.created.length >= 3, "the waited light created shaders", JSON.stringify(shaders.created));
		throwStatus = true;
		box.scene = { v: 1, wgsl: "// fn mp_light( 2", art: "" };
		Object.keys(live).forEach((k) => live[k]());
		await flushN(t.waits, 6);
		ok(t.rejects.length === 0, "a throwing Status after an await rejects no task", JSON.stringify(t.rejects.map(String)));
		effect.dispose();
		await flush(t.waits);
		saveTask(saved);
	}

	// (6) Same-id host: a rebind takes the other flip and a lost image reloads with a new id.
	{
		const t = makeTask();
		const saved = saveTask(t.task);
		const images = makeImages({ same: true });
		const shaders = makeShaders();
		const prefs = makePrefs({ wallUrl: "https://example.com/a.png" });
		const effect = Effect.create(makeCtx(images, shaders), prefs, () => true, null, null, () => "");
		effect.init();
		images.stat[1] = "loaded";
		await flush(t.waits);
		images.stat[2] = "loaded";
		await flush(t.waits);
		ok(JSON.stringify(shaders.bound[shaders.bound.length - 1]) === JSON.stringify([1, 2]), "same-id host: initial copy bound", JSON.stringify(shaders.bound));

		effect.refresh();
		const big = images.loads[images.loads.length - 1];
		ok(big.maxSize === 1599, "refresh takes the other flip", JSON.stringify(big));
		images.stat[3] = "loaded";
		await flush(t.waits);
		images.stat[4] = "loaded";
		await flush(t.waits);
		const boundAfter = shaders.bound[shaders.bound.length - 1].slice();
		ok(JSON.stringify(boundAfter) === JSON.stringify([3, 4]), "refresh binds a new image from the same source", JSON.stringify(boundAfter));

		const beforeLost = images.loads.length;
		images.stat[3] = "lost";
		images.stat[4] = "lost";
		await flush(t.waits);
		const lostLoad = images.loads[beforeLost];
		ok(lostLoad !== undefined && lostLoad.maxSize === 1600, "a lost image is reloaded with the other flip", JSON.stringify(images.loads));
		images.stat[1] = "loaded";
		await flush(t.waits);
		images.stat[2] = "loaded";
		await flush(t.waits);
		const boundLost = shaders.bound[shaders.bound.length - 1].slice();
		ok(boundLost[0] === 1 && boundLost[0] !== 3, "a lost image binds a new id", JSON.stringify(boundLost));
		effect.dispose();
		await flush(t.waits);
		saveTask(saved);
	}
	// (7) A poll that lands on the old texture id does not retire it.
	{
		const t = makeTask();
		const saved = saveTask(t.task);
		const images = makeImages({ same: true });
		const shaders = makeShaders();
		const prefs = makePrefs({ wallUrl: "https://example.com/a.png" });
		const effect = Effect.create(makeCtx(images, shaders), prefs, () => true, null, null, () => "");
		effect.init();
		images.stat[1] = "loaded";
		await flush(t.waits);
		images.stat[2] = "loaded";
		await flush(t.waits);
		effect.refresh();
		effect.refresh();
		const lastLoad = images.loads[images.loads.length - 1];
		ok(lastLoad.maxSize === 1600, "two refreshes return to the old size", JSON.stringify(lastLoad));
		images.stat[1] = "loaded";
		await flush(t.waits);
		const bound = shaders.bound[shaders.bound.length - 1].slice();
		ok(bound[0] === 1 && images.alive[1] === true, "the old texture with the same id stays alive", JSON.stringify({ bound, alive: images.alive }));
		effect.dispose();
		await flush(t.waits);
		saveTask(saved);
	}
	// (8) An inactive link sets the sentinel, so sync binds again after the old image was lost.
	{
		const t = makeTask();
		const saved = saveTask(t.task);
		const images = makeImages({ same: true });
		const shaders = makeShaders();
		const prefs = makePrefs({ wallUrl: "https://example.com/a.png" });
		let active = true;
		const effect = Effect.create(makeCtx(images, shaders), prefs, () => active, null, null, () => "");
		effect.init();
		images.stat[1] = "loaded";
		await flush(t.waits);
		images.stat[2] = "loaded";
		await flush(t.waits);
		active = false;
		images.stat[1] = "lost";
		images.stat[2] = "lost";
		await flush(t.waits);
		const count = images.loads.length;
		ok(count === 2, "no link load while inactive after a loss", String(count));
		active = true;
		effect.sync();
		ok(images.loads.length === count + 1 && images.loads[count].src === "https://example.com/a.png", "sync binds the link after activation", JSON.stringify(images.loads));
		ok(images.loads[count].maxSize === 1599, "the rebind takes the other flip", JSON.stringify(images.loads[count]));
		effect.dispose();
		await flush(t.waits);
		saveTask(saved);
	}
	// (9) prepareSpare loads no link while inactive, sets the sentinel, and retry does nothing.
	{
		const t = makeTask();
		const saved = saveTask(t.task);
		const images = makeImages({ same: true });
		const shaders = makeShaders();
		const app = makeApp();
		const prefs = makePrefs({ wallUrl: "https://example.com/a.png" });
		let active = true;
		const effect = Effect.create(makeCtx(images, shaders, { App: app.service }), prefs, () => active, null, null, () => "");
		effect.init();
		images.stat[1] = "loaded";
		await flush(t.waits);
		images.stat[2] = "loaded";
		await flush(t.waits);
		active = false;
		const count = images.loads.length;
		app.setVisible(false);
		ok(images.loads.length === count, "prepareSpare loads no link while inactive", String(images.loads.length - count));
		effect.retry();
		ok(images.loads.length === count, "retry with the sentinel does nothing", String(images.loads.length - count));
		active = true;
		effect.sync();
		ok(images.loads.length === count + 1 && images.loads[count].src === "https://example.com/a.png", "sync binds the link after activation", JSON.stringify(images.loads));
		effect.dispose();
		await flush(t.waits);
		saveTask(saved);
	}

	ok(unhandled.length === 0, "no unhandled rejections", JSON.stringify(unhandled.map(String)));
	console.log("robust.test.js: " + passed + " checks passed");
}

run().catch((e) => {
	console.error(e);
	process.exit(1);
});
