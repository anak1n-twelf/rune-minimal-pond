// Wallpaper copy cache and the Signal link loop, offline: node test/copies.test.js
// Uses only files inside minimal-pond and small fakes for the host services and task.
const assert = require("node:assert/strict");
const Wallcache = require("../wallcache");
const Backdrop = require("../backdrop");

let n = 0;
const ok = (value, label) => {
	assert.ok(value, label);
	n += 1;
};
const tick = () => new Promise((go) => setImmediate(go));
const flush = async (times) => {
	for (let i = 0; i < (times || 6); i += 1) {
		await tick();
	}
};

// Fake Store and Workspace for wallcache.
function pond(opts) {
	const state = {
		raw: { entries: opts.entries || {} },
		prefs: opts.prefs || {},
		sets: 0,
		setFail: opts.setFail || 0,
		reads: {},
		pending: {},
	};
	const store = {
		Value: () => ({
			Get: () => state.raw,
			Set: (v) => {
				if (state.setFail > 0) {
					state.setFail -= 1;
					throw new Error("disk busy");
				}
				state.raw = v;
				state.sets += 1;
			},
		}),
	};
	const workspace = {
		ReadBytesAsync: async (path) => {
			state.reads[path] = (state.reads[path] || 0) + 1;
			if (opts.defer === true) {
				return new Promise((go) => {
					(state.pending[path] = state.pending[path] || []).push(go);
				});
			}
			return typeof opts.bytesFor === "function" ? opts.bytesFor(path) : opts.bytesFor[path];
		},
	};
	const ctx = {
		GetService: (name) => (name === "Store" ? store : name === "Workspace" ? workspace : null),
	};
	const prefs = { Get: () => state.prefs };
	return { ctx, prefs, state };
}

// Fake task for the cache: wait(0) yields at once, longer waits stay pending.
function installTask() {
	const waits = [];
	const spawned = [];
	globalThis.task = {
		spawn: (run) => {
			spawned.push(Promise.resolve().then(run));
		},
		wait: (seconds) =>
			new Promise((go) => {
				waits.push({ s: seconds, go });
				if (seconds === 0) {
					setImmediate(go);
				}
			}),
	};
	return { waits, spawned };
}

// Fake task for the backdrop loop: one pending wait at a time, resolved by next().
function installLoopTask() {
	const waits = [];
	globalThis.task = {
		spawn: (run) => {
			Promise.resolve().then(run);
		},
		wait: (seconds) => new Promise((go) => waits.push({ s: seconds, go })),
	};
	return {
		waits,
		async next() {
			await tick();
			const w = waits.shift();
			if (!w) {
				throw new Error("the loop is not waiting");
			}
			w.go();
			await tick();
			return w.s;
		},
	};
}

function makeHost(flags) {
	const state = {
		painting: flags.painting !== false,
		animated: flags.animated !== false,
		visible: flags.visible !== false,
		amount: flags.amount === undefined ? 1 : flags.amount,
		pushes: 0,
		ticks: 0,
	};
	const api = {
		painting: () => state.painting,
		animated: () => state.animated,
		visible: () => state.visible,
		amount: () => state.amount,
		push: () => {
			state.pushes += 1;
		},
		tick: () => {
			state.ticks += 1;
		},
		scene: () => {},
	};
	return { state, api };
}

function contractsBox(opts) {
	const box = {
		provided: 0,
		withdraws: 0,
		values: { "signal.light": opts.light === undefined ? null : opts.light, "signal.scene": null },
		onChanged: {},
	};
	const contracts = {
		Provide: () => {
			box.provided += 1;
			return {
				Withdraw: () => {
					box.provided -= 1;
					box.withdraws += 1;
				},
			};
		},
		Use: (name) => {
			if (opts.useThrows === true) {
				throw new Error("no service");
			}
			return {
				Get: () => box.values[name],
				Changed: {
					Connect: (fn) => {
						box.onChanged[name] = fn;
					},
				},
			};
		},
	};
	const ctx = { GetService: (name) => (name === "Contracts" ? contracts : null) };
	return { box, ctx };
}

const lightV2 = { v: 2, kind: 1, strength: 1, mist: 0, still: false, palette: [], ink: "#ffffff" };

async function main() {
	// (6) Too large or empty files are marked and not read again until forgotten.
	{
		const big = new Uint8Array(Wallcache.MAX_CACHE_BYTES + 1);
		const empty = new Uint8Array(0);
		const p = pond({
			prefs: { wallPath: "/big.png", projectWalls: { "/p": { path: "/empty.png" } } },
			bytesFor: { "/big.png": big, "/empty.png": empty },
		});
		installTask();
		const cache = Wallcache.create(p.ctx, p.prefs);
		cache.ensure();
		await flush();
		ok(p.state.reads["/big.png"] === 1 && p.state.reads["/empty.png"] === 1, "too large and empty files are read once");
		ok(cache.src("/big.png") === "" && cache.src("/empty.png") === "", "skipped files have no copy");
		cache.ensure();
		cache.ensure();
		await flush();
		ok(p.state.reads["/big.png"] === 1 && p.state.reads["/empty.png"] === 1, "slider changes do not read skipped files again");
		cache.forget("/big.png");
		cache.ensure();
		await flush();
		ok(p.state.reads["/big.png"] === 2, "forget clears the skipped mark");
		cache.forget("/empty.png");
		cache.ensure();
		await flush();
		ok(p.state.reads["/empty.png"] === 2, "forget clears the skipped mark for an empty file too");
		cache.dispose();
	}

	// (7) empty forget does nothing; release keeps referenced copies and drops the rest.
	{
		const prefs = { wallPath: "/a.png", projectWalls: { "/p": { path: "/b.png" } } };
		const p = pond({
			prefs: prefs,
			bytesFor: { "/a.png": Uint8Array.from([1, 2, 3]), "/b.png": Uint8Array.from([4, 5, 6]) },
		});
		installTask();
		const cache = Wallcache.create(p.ctx, p.prefs);
		cache.ensure();
		await flush();
		ok(cache.src("/a.png") !== "" && cache.src("/b.png") !== "", "both copies are saved");
		cache.forget(undefined);
		cache.forget("");
		ok(cache.src("/a.png") !== "" && cache.src("/b.png") !== "", "forget with an empty or undefined path does nothing");
		cache.release("/a.png");
		ok(cache.src("/a.png") !== "", "release keeps a referenced copy");
		prefs.projectWalls = {};
		cache.release("/b.png");
		ok(cache.src("/b.png") === "" && cache.src("/a.png") !== "", "release drops a copy no longer referenced");
		cache.forget("/a.png");
		ok(cache.src("/a.png") === "", "forget still drops a referenced copy");
		cache.dispose();
	}

	// (8) synchronous base64, yielding async base64, fresh reads before Set, safe reader wrapper.
	{
		const sync = Wallcache.base64(Uint8Array.from([65, 66, 67, 68]));
		ok(sync === "QUJDRA==", "M.base64 is still synchronous");

		const t = installTask();
		const big = new Uint8Array(700 * 1024);
		for (let i = 0; i < big.length; i += 1) {
			big[i] = i & 255;
		}
		const asyncOut = await Wallcache.base64Async(big);
		ok(asyncOut === Wallcache.base64(big), "async base64 gives the same text");
		ok(t.waits.filter((w) => w.s === 0).length >= 2, "base64 yields about every 256 KB");

		const bytesA = new Uint8Array(400 * 1024).fill(7);
		const bytesB = new Uint8Array(400 * 1024).fill(9);
		const p2 = pond({
			prefs: { wallPath: "/a.png", projectWalls: { "/p": { path: "/b.png" } } },
			bytesFor: { "/a.png": bytesA, "/b.png": bytesB },
		});
		const t2 = installTask();
		const c2 = Wallcache.create(p2.ctx, p2.prefs);
		c2.ensure();
		await flush(16);
		ok(c2.src("/a.png") !== "" && c2.src("/b.png") !== "", "two yielding reads keep both copies");
		ok(p2.state.reads["/a.png"] === 1 && p2.state.reads["/b.png"] === 1, "each large file is read once");
		ok(t2.waits.filter((w) => w.s === 0).length >= 2, "the reader yields during base64");
		c2.dispose();

		const p3 = pond({
			prefs: { wallPath: "/c.png" },
			bytesFor: { "/c.png": Uint8Array.from([1, 2, 3]) },
			setFail: 1,
		});
		const t3 = installTask();
		const c3 = Wallcache.create(p3.ctx, p3.prefs);
		c3.ensure();
		await flush();
		ok(c3.src("/c.png") === "", "a failed store write leaves no copy");
		c3.ensure();
		await flush();
		ok(c3.src("/c.png") !== "" && p3.state.reads["/c.png"] === 2, "the reader runs again after a failed write");
		const settled = await Promise.allSettled(t3.spawned);
		ok(settled.length >= 2 && settled.every((r) => r.status === "fulfilled"), "the reader never rejects");
		c3.dispose();
	}

	// (11) Same file picked again while its copy is read or encoded: the old reader stores nothing
	// and does not clear the running mark of the new reader.
	{
		const oldBytes = Uint8Array.from([1, 2, 3]);
		const newBytes = Uint8Array.from([9, 9, 9]);
		let bytes = oldBytes;
		const p = pond({ prefs: { wallPath: "/x.png" }, bytesFor: () => bytes, defer: true });
		installTask();
		let cached = 0;
		const cache = Wallcache.create(p.ctx, p.prefs, () => {
			cached += 1;
		});
		cache.ensure();
		await flush();
		ok(p.state.pending["/x.png"].length === 1, "the first reader waits on the read");
		bytes = newBytes;
		cache.forget("/x.png");
		cache.ensure();
		await flush();
		ok(p.state.reads["/x.png"] === 2 && p.state.pending["/x.png"].length === 2, "picking the same file again starts a second reader");
		p.state.pending["/x.png"][0](oldBytes);
		await flush();
		ok(cache.src("/x.png") === "", "the old reader stores nothing after forget");
		cache.ensure();
		await flush();
		ok(p.state.reads["/x.png"] === 2, "the old reader does not clear the running mark of the new reader");
		p.state.pending["/x.png"][1](newBytes);
		await flush();
		const expected = "data:image/png;base64," + Wallcache.base64(newBytes);
		ok(cache.src("/x.png") === expected, "the new reader stores its copy");
		ok(cached === 1, "onCached runs once for the reader that stored");
		cache.dispose();
	}
	{
		const oldBytes = new Uint8Array(300 * 1024).fill(3);
		const newBytes = Uint8Array.from([7, 7, 7]);
		let bytes = oldBytes;
		const p = pond({ prefs: { wallPath: "/y.png" }, bytesFor: () => bytes, defer: true });
		installTask();
		let cached = 0;
		const cache = Wallcache.create(p.ctx, p.prefs, () => {
			cached += 1;
		});
		cache.ensure();
		await flush();
		p.state.pending["/y.png"][0](oldBytes);
		await tick();
		bytes = newBytes;
		cache.forget("/y.png");
		cache.ensure();
		await Promise.resolve();
		p.state.pending["/y.png"][1](newBytes);
		await flush(16);
		const expected = "data:image/png;base64," + Wallcache.base64(newBytes);
		ok(cache.src("/y.png") === expected, "the old encoding reader does not overwrite the new copy");
		ok(cached === 1, "onCached runs only for the new reader");
		cache.dispose();
	}

	// (9) The loop moves only while painting with amount above 0; idle waits 0.25 s.
	{
		const noSignal = contractsBox({ useThrows: true });
		const t0 = installLoopTask();
		const h0 = makeHost({ amount: 0 });
		const l0 = Backdrop.create(noSignal.ctx, h0.api);
		const d0 = await t0.next();
		ok(d0 === 0.25 && h0.state.ticks === 0, "no light waits 0.25 s and does not tick");
		l0.dispose();

		const c = contractsBox({ light: lightV2 });
		const t = installLoopTask();
		const h = makeHost({ amount: 0 });
		const link = Backdrop.create(c.ctx, h.api);
		await t.next();
		ok(h.state.ticks === 0, "amount 0 does not tick even with painting on");
		ok(t.waits[t.waits.length - 1].s === 0.1, "with light and painting, idle waits 0.1 s");
		h.state.amount = 1;
		for (let i = 0; i < 3; i += 1) {
			await t.next();
		}
		ok(h.state.ticks === 3, "amount above 0 ticks once per frame");
		ok(t.waits[t.waits.length - 1].s === 1 / 60, "moving waits one frame");
		h.state.painting = false;
		await t.next();
		ok(t.waits[t.waits.length - 1].s === 0.25, "painting off waits 0.25 s");
		const ticksBefore = h.state.ticks;
		const pushesBefore = h.state.pushes;
		for (let i = 0; i < 4; i += 1) {
			await t.next();
		}
		ok(h.state.ticks === ticksBefore && h.state.pushes === pushesBefore, "nothing is pushed or ticked while painting is off");
		ok(t.waits[t.waits.length - 1].s === 0.25, "the idle wait stays at 0.25 s");
		link.dispose();
	}

	// (10) signal.light v 1 blocks Provide and withdraws; v 2 provides; no Signal provides.
	{
		const c = contractsBox({ light: { v: 1, kind: 1, strength: 1, mist: 0, palette: [], ink: "#ffffff" } });
		const t = installLoopTask();
		const h = makeHost({ amount: 1, painting: true });
		const link = Backdrop.create(c.ctx, h.api);
		await t.next();
		ok(c.box.provided === 0 && link.shown() === false, "signal.light v 1 blocks Provide");
		c.box.values["signal.light"] = lightV2;
		c.box.onChanged["signal.light"]();
		await t.next();
		ok(c.box.provided === 1 && link.shown() === true, "signal.light v 2 allows Provide");
		c.box.values["signal.light"] = { v: 1, kind: 1, strength: 1, mist: 0, palette: [], ink: "#ffffff" };
		c.box.onChanged["signal.light"]();
		ok(c.box.provided === 0 && c.box.withdraws === 1 && link.shown() === false, "signal.light v 1 appearing withdraws the contract");
		c.box.values["signal.light"] = null;
		c.box.onChanged["signal.light"]();
		await t.next();
		ok(c.box.provided === 1 && link.shown() === true, "no light value in Signal provides as before");
		link.dispose();

		const noSignal = contractsBox({ useThrows: true });
		const t2 = installLoopTask();
		const h2 = makeHost({ amount: 1, painting: true });
		const l2 = Backdrop.create(noSignal.ctx, h2.api);
		await t2.next();
		ok(noSignal.box.provided === 1 && l2.shown() === true, "without Signal the contract is provided as before");
		l2.dispose();
	}

	// (11) Signal comes and goes; a swap of its value is not an absence.
	{
		const real = Date.now;
		let clock = 1000000;
		Date.now = () => clock;
		try {
			const scene = { v: 1, wgsl: "fn mp_light() {}", art: "" };
			const c = contractsBox({});
			const t = installLoopTask();
			const h = makeHost({});
			let told = 0;
			h.api.signal = () => (told += 1);
			const link = Backdrop.create(c.ctx, h.api);
			await t.next();
			ok(link.here() === false && told === 0, "no Signal at the start");
			c.box.values["signal.scene"] = scene;
			await t.next();
			ok(link.here() === true && told === 1, "Signal is noticed when it starts");
			c.box.values["signal.scene"] = null;
			await t.next();
			clock += 300;
			await t.next();
			c.box.values["signal.scene"] = scene;
			await t.next();
			ok(link.here() === true && told === 1, "a swapped value is not an absence");
			c.box.values["signal.scene"] = null;
			await t.next();
			clock += 1100;
			await t.next();
			ok(link.here() === false && told === 2, "Signal is noticed when it goes");
			link.dispose();
		} finally {
			Date.now = real;
		}
	}

	console.log(n + " checks passed");
}

main().catch((err) => {
	console.error(err);
	process.exitCode = 1;
});
