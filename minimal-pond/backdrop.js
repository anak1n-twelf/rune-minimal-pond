// The link with Signal: one of the two paints what is behind the page, never both.
//
// While Pond's shader is painting the window it provides the contract "minimal-pond.backdrop".
// Signal then stops painting its light over the page and hands it over in "signal.light" (colours,
// strength, kind); its dots come in KEY and its cards in CARD, which the shader tells apart exactly
// (see mp_key_part and mp_card_fill in shader.js). Pond paints wallpaper and light together.
//
// Order matters, or the key colour would show for a moment:
//   on:  the shader paints first, then the contract appears, then Signal changes colours.
//   off: the contract goes first, Signal changes back, and only then does the shader stop (OFF_SECONDS).

const M = {};

M.PROVIDES = "minimal-pond.backdrop";
M.FOLLOWS = "signal.light";
// How that light is drawn (WGSL, see build in shader.js) and the picture it may use. Signal's own.
M.SCENE = "signal.scene";
M.KEY = "#00FF00";
M.CARD = "#1E2025";
// Two thin strips of these colours at the sides of a small picture of a screen (a settings preview):
// the shader leaves what lies between them exactly as drawn (mp_in_preview).
M.FRAME = ["#181B22", "#181C21"];
M.OFF_SECONDS = 0.15;
// Signal's screens keep their colours a little after the route changes: the last frame is still up.
const LINGER_MS = 700;
const GONE_MS = 1000; // Signal missing for this long has been turned off
const FRAME = 1 / 60;
const RISE_SECONDS = 0.9;

function pack(hex) {
	const m = /^#?([0-9a-f]{6})$/i.exec(String(hex));
	return m === null ? 0 : parseInt(m[1], 16);
}
function num(value, low, high) {
	const n = Number(value);
	return Number.isFinite(n) ? Math.min(Math.max(n, low), high) : low;
}
M.pack = pack;

// What Signal hands over, as plain numbers. null when it is missing or not understood.
M.read = function (value) {
	if (value === null || value === undefined || typeof value !== "object" || value.v !== 2) {
		return null;
	}
	return {
		kind: num(value.kind, 0, 99),
		art: value.art === true,
		// A light may be a scene: where its clock starts when the page opens, and where it stands still.
		from: typeof value.from === "number" ? num(value.from, 0, 1e6) : null,
		rest: typeof value.rest === "number" ? num(value.rest, 0, 1e6) : null,
		strength: num(value.strength, 0, 1),
		mist: num(value.mist, 0, 1),
		ink: pack(value.ink),
		palette: (Array.isArray(value.palette) ? value.palette : []).slice(0, 5).map(pack),
		busy: value.busy === true,
		still: value.still === true,
		preview: value.preview === true,
		// The part of the page it keeps to, as the light itself reads it, or null for all of it.
		area: Array.isArray(value.area) && value.area.length === 4 ? value.area.map((n) => num(n, -4096, 4096)) : null,
	};
};

M.readScene = function (value) {
	if (value === null || value === undefined || typeof value !== "object" || value.v !== 1 || typeof value.wgsl !== "string" || !value.wgsl.includes("fn mp_light(")) {
		return null;
	}
	return { wgsl: value.wgsl, art: typeof value.art === "string" && value.art.startsWith("data:image/") ? value.art : "" };
};

// The clocks of the light. They add up small steps instead of reading the time of day, so a change
// of speed (a session starts working) bends the movement and never makes it jump.
M.clocks = function () {
	return { time: 40, mistTime: 40, speed: 1, rise: 0 };
};
M.advance = function (c, light, seconds) {
	const dt = Math.min(Math.max(seconds, 0), 0.1);
	c.rise = Math.min(c.rise + dt / RISE_SECONDS, 1);
	if (light.still) {
		return c;
	}
	c.speed += ((light.busy ? 2.2 : 1) - c.speed) * Math.min(dt * 1.5, 1);
	c.time += dt * 0.4 * (0.6 + 0.4 * c.speed);
	c.mistTime += dt * 0.6 * c.speed;
	return c;
};

// The numbers for the shader's uniforms (see uniformValues). amount: the user's slider, 0..1.
M.values = function (c, light, amount, shown) {
	const eased = shown ? c.rise * c.rise * (3 - 2 * c.rise) * amount : 0;
	return {
		kind: light.kind,
		amount: light.strength * eased,
		time: light.still && light.rest !== null ? light.rest : c.time,
		mistTime: c.mistTime,
		mist: light.mist * eased,
		ink: light.ink,
		palette: light.palette,
		area: light.area,
	};
};

// host: { painting() shader compiled and on, animated() a Signal screen is up, visible(), amount(),
// push(values|null) writes every uniform, tick(values) only the ones that move, scene() the light is drawn
// in another way, signal() Signal came or went (see here) }
M.create = function (ctx, host) {
	let contracts = null;
	try {
		contracts = ctx.GetService("Contracts");
	} catch (e) {
		contracts = null;
	}
	let handle = null;
	let live = null;
	let light = null;
	let compatible = true; // false while signal.light has a value that is not v 2
	let scene = null; // the last one seen: Signal may be reloading
	let sceneLive = null;
	let disposed = false;
	let seenAt = 0;
	let last = Date.now();
	const clocks = M.clocks();

	// Whether Signal is running: it describes its light for as long as it does. It swaps that value for a
	// new one now and then, so only an absence that lasts counts.
	let present = false;
	let goneAt = 0;
	function describes() {
		try {
			return sceneLive !== null && M.readScene(sceneLive.Get()) !== null;
		} catch (e) {
			return false;
		}
	}
	function lookForSignal(now) {
		const here = describes();
		if (here || !present) {
			goneAt = 0;
		} else if (goneAt === 0) {
			goneAt = now;
		}
		if (here !== present && (here || now - goneAt >= GONE_MS)) {
			present = here;
			if (typeof host.signal === "function") {
				host.signal();
			}
		}
	}

	function follow() {
		let raw = null;
		try {
			raw = live !== null ? live.Get() : null;
		} catch (e) {
			raw = null;
		}
		compatible = raw === null || raw === undefined || (typeof raw === "object" && raw.v === 2);
		light = live !== null && compatible ? M.read(raw) : null;
	}
	function show() {
		if (handle !== null || contracts === null || disposed || !compatible) {
			return;
		}
		try {
			handle = contracts.Provide(M.PROVIDES, { v: 1, key: M.KEY, card: M.CARD, frame: M.FRAME }) || null;
		} catch (e) {
			handle = null;
		}
	}
	// true when something was on show: the caller waits OFF_SECONDS before the shader stops.
	function hide() {
		if (handle === null) {
			return false;
		}
		try {
			handle.Withdraw();
		} catch (e) {
			// already withdrawn
		}
		handle = null;
		return true;
	}
	function restart() {
		if (light !== null && light.from !== null) {
			clocks.time = light.from;
		}
	}
	function followScene() {
		let next = null;
		try {
			next = sceneLive !== null ? M.readScene(sceneLive.Get()) : null;
		} catch (e) {
			next = null;
		}
		if (next !== null && (scene === null || next.wgsl !== scene.wgsl || next.art !== scene.art)) {
			scene = next;
			return true;
		}
		return false;
	}
	// The light for this moment, or null while Signal does not hand one over.
	function current() {
		if (light === null) {
			return null;
		}
		const now = Date.now();
		const up = host.animated();
		if (up) {
			if (now - seenAt > LINGER_MS) {
				clocks.rise = 0;
				restart();
			}
			seenAt = now;
		}
		return up || now - seenAt < LINGER_MS ? M.values(clocks, light, host.amount(), up) : null;
	}

	if (contracts !== null) {
		try {
			sceneLive = contracts.Use(M.SCENE);
			followScene();
			present = scene !== null;
			sceneLive.Changed.Connect(() => {
				if (!disposed && followScene()) {
					host.scene();
				}
			});
		} catch (e) {
			sceneLive = null;
		}
		try {
			live = contracts.Use(M.FOLLOWS);
			follow();
			live.Changed.Connect(() => {
				const before = light;
				follow();
				if (!compatible) {
					hide();
				} else if (light === null && before !== null) {
					// Signal swaps the value for a new one: between the two there is nothing. Keep the old one.
					light = before;
					task.spawn(async () => {
						await task.wait(0.3);
						if (!disposed) {
							follow();
							host.push();
						}
					});
				}
				if (!disposed) {
					host.push();
				}
			});
		} catch (e) {
			live = null;
		}
		task.spawn(async () => {
			let was = false;
			while (!disposed) {
				const painting = host.painting();
				if (painting && compatible) {
					show();
				}
				const now = Date.now();
				lookForSignal(now);
				const values = current();
				const moving = values !== null && painting && host.amount() > 0 && host.animated() && host.visible() && (values.kind > 0 || light.mist > 0) && !(light.still && clocks.rise >= 1);
				if (moving) {
					M.advance(clocks, light, (now - last) / 1000);
					host.tick(M.values(clocks, light, host.amount(), true));
				} else if (was !== (values !== null)) {
					host.push();
				}
				was = values !== null;
				last = now;
				const idle = !painting || values === null ? 0.25 : 0.1;
				await task.wait(moving ? FRAME : idle);
			}
		});
	}

	return {
		current: current,
		hide: hide,
		preview: () => light !== null && light.preview,
		restart: restart,
		scene: () => scene,
		linked: () => sceneLive !== null,
		// Signal is running now. scene() keeps the last one seen, this does not.
		here: () => present,
		// The picture the light needs now, or "".
		art: () => (light !== null && light.art && scene !== null ? scene.art : ""),
		// Signal has a light to paint: reason enough to paint the page without a wallpaper.
		lit: () => light !== null && (light.kind > 0 || light.mist > 0),
		shown: () => handle !== null,
		dispose: () => {
			hide();
			disposed = true;
		},
	};
};

module.exports = M;
