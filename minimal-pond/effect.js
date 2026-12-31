// Window shader lifecycle for Minimal Pond: registers the WGSL fragment shader, owns the
// live 64-float uniform block, loads the workspace wallpaper as the shader texture
// (t_tex0, cover fit) and installs it on the "window" target with Shaders.SetWindowShader.
// Needs the "shaders" capability declared in plugin.toml. Without the Shaders service the
// rest of the plugin (theme, popover, settings) still loads and reports it as unsupported.

const Shader = require("./shader");
const Backdrop = require("./backdrop");
const Prefs = require("./prefs");

const M = {};
const WALL_MAX_SIZE = 1600; // px: decoded off the UI thread, downscaled for the texture
const SCENE_TICKS = 10; // x 100 ms: at launch Signal may start a little later than Pond
const ART_SIZE = 1024; // px: the picture of Signal's light (t_tex2)
const ART_SMALL = 128; // px: the copy that is blurred behind cards (t_tex3)
const SMALL_MAX_SIZE = 112; // px: a second, tiny copy (t_tex1) that keeps wide blurs smooth
const LOAD_TICKS = 400; // x 100 ms
const COMPILE_TICKS = 1200; // x 100 ms: slow machines keep the stand-in until then
const ENTER_SECONDS = 0.7; // a little longer than the host's fade into a new session
const KEEP_SECONDS = 1; // how often the bound images are looked at (see keepImages)
const RETRY_SECONDS = 2; // the wallpaper's project may open after the window does

function errText(e) {
	if (e === null || e === undefined) {
		return "unknown error";
	}
	if (typeof e === "string") {
		return e;
	}
	if (typeof e.message === "string") {
		return e.message;
	}
	return String(e);
}

function log(line) {
	try {
		if (typeof console !== "undefined" && console !== null && typeof console.warn === "function") {
			console.warn("minimal-pond: " + line);
		}
	} catch (e) {
		// diagnostics only
	}
}

M.create = function (ctx, prefs, activeFn, onWallpaperChanged, wallCache, routeDirectory) {
	const images = ctx.GetService("Images");
	// The stored copy when there is one (any project), else the workspace file (its project only).
	function loadImage(source, opts) {
		if (wallCache) {
			return wallCache.loadSource(images, source, opts);
		}
		const path = typeof source.path === "string" ? source.path : "";
		return path !== "" ? images.LoadWorkspace(path, opts) : images.Load(source.url, opts);
	}
	// Stable id for a source descriptor: file path or https link.
	function sourceKey(source) {
		const path = source !== null && typeof source === "object" && typeof source.path === "string" ? source.path : "";
		const url = source !== null && typeof source === "object" && typeof source.url === "string" ? source.url : "";
		return path !== "" ? "file:" + path : url !== "" ? "url:" + url : "";
	}
	let shaders = null;
	try {
		shaders = ctx.GetService("Shaders");
	} catch (e) {
		shaders = null;
	}

	const state = {
		disposed: false,
		shaderId: null,
		quickId: null, // small stand-in shader shown while the full one compiles
		warmHandle: null, // the full shader compiling behind the stand-in (see warm)
		warmUniforms: null,
		ready: false, // the full shader has compiled and is the one installed
		light: "", // the light's WGSL inside the two shaders above (see backdrop.scene)
		badLight: null, // one that did not compile: not tried again
		next: null, // { id, light }: the shader with a newer light, compiling (see changeLight)
		begun: false, // the shaders are in use
		uniformId: null,
		handle: null,
		texture: null, // ImageId whose pixels are bound to t_tex0
		small: null, // ImageId of the tiny copy bound to t_tex1
		page: false, // the right panel shows a web page
		side: 0, // width of the open right panel, logical points
		animated: false, // Home or the new-session screen is showing: Signal animates there
		entering: false, // a new-session screen has just opened (see enter)
		enteredAt: 0,
		preview: false, // one of the plugin's menus, with its wallpaper preview, is showing
		dock: 0, // how far the composer's top is from the window's foot, in points (0 = no composer)
		asking: false, // the session on screen waits for an answer (a question or a permission)
		logoHere: false, // the new-session screen is showing: the only place with the logo
		reduce: 0, // 0..1: how much the wallpaper fades while Settings or a dialog is open
		texturePath: "", // workspace path or link of that texture
		reqKey: "\u0000", // last requested wallpaper key (sentinel: first sync binds)
		reqSource: { path: "", url: "" }, // source descriptor of that key
		pending: null, // ImageId still decoding
		imageStatus: "none", // none | loading | loaded | failed
		error: "",
		generation: 0,
		flip: 0, // 0 or 1, taken off the image sizes so that a new copy is a new image
		visible: true, // false while the window is covered or minimised
		hiddenBound: false, // the current texture was bound while hidden (see watchWindow)
		forceRetry: false, // a refresh wants the next retry() to bind a fresh copy
		wasWanted: false,
		art: null, // the light's picture (t_tex2), loaded the first time a light needs it
		artSmall: null,
		artFlip: 0,
		artBusy: false,
		offAt: 0, // until when the shader keeps painting after being turned off
		spare: null, // copies of both images waiting for the window to come back (prepareSpare)
	};

	let backdrop = null;

	function supported() {
		return state.shaderId !== null;
	}

	function errorText() {
		return state.error;
	}

	// "pending" | "ready" | "failed" | "missing". Reads Shaders.Status, so calling it inside
	// a render registers the Shaders dependency and the view redraws when compilation settles.
	function status() {
		if (state.shaderId === null || shaders === null) {
			return "missing";
		}
		try {
			return String(shaders.Status(state.shaderId) || "missing");
		} catch (e) {
			return "missing";
		}
	}

	function retire(id) {
		if (id === null || id === undefined) {
			return;
		}
		try {
			images.Release(id);
		} catch (e) {
			// already gone
		}
	}

	// Installs (or re-installs with a different texture) the window shader. The host resolves
	// the texture refs on every paint, so re-installing after the image lands binds pixels.
	function install() {
		if (state.shaderId === null || shaders === null || !state.begun) {
			return false;
		}
		try {
			if (state.handle !== null && typeof state.handle.Withdraw === "function") {
				try {
					state.handle.Withdraw();
				} catch (e) {
					// already withdrawn
				}
			}
			state.handle = null;
			const textures = [];
			if (state.texture !== null && state.texture !== undefined) {
				textures.push({ image: state.texture, fit: "fill" });
				if (state.small !== null) {
					textures.push({ image: state.small, fit: "fill" });
				}
			}
			// t_tex2 needs the first two filled: at the trace strength of barePrefs nobody sees them.
			if (state.art !== null) {
				while (textures.length < 3) {
					textures.push({ image: state.art, fit: "stretch" });
				}
				textures.push({ image: state.artSmall, fit: "stretch" });
			}
			const spec = {
				shader: state.ready || state.quickId === null ? state.shaderId : state.quickId,
				uniformId: state.uniformId,
				textures: textures,
				clock: false,
				pending: "unshaded",
				order: 0,
			};
			state.handle = shaders.SetWindowShader("window", spec);
			return state.handle !== null && state.handle !== undefined;
		} catch (e) {
			state.error = errText(e);
			return false;
		}
	}

	// A wallpaper, or Signal's light alone: without a picture the light still fills the whole page.
	function wanted() {
		return activeFn() === true && (state.texture !== null || (backdrop !== null && backdrop.lit()));
	}
	// No picture: the surfaces keep their own colour. While the light is on they take a trace of the
	// (black) wallpaper, too little to see, because the stand-in shader skips a surface at 0.
	function barePrefs(on) {
		const k = on ? 0.1 : 0;
		return Object.assign({}, prefs.Get(), { sidebar: k, chat: k, composer: k, side: k, pages: 0, frost: 0, dim: 0 });
	}
	// Turning off: Signal first gets its own colours back, then the shader stops (see backdrop.js).
	function painting() {
		if (wanted()) {
			state.offAt = 0;
			return true;
		}
		if (backdrop !== null && backdrop.hide()) {
			state.offAt = Date.now() + Backdrop.OFF_SECONDS * 1000;
			task.spawn(async () => {
				await task.wait(Backdrop.OFF_SECONDS + 0.02);
				if (!state.disposed) {
					syncUniforms();
				}
			});
		}
		return Date.now() < state.offAt;
	}
	function allValues() {
		const light = backdrop !== null ? backdrop.current() : null;
		if (light !== null) {
			light.art = state.art !== null;
		}
		return Shader.uniformValues(state.texture !== null ? prefs.Get() : barePrefs(light !== null), painting(), state.small !== null, state.side, state.reduce, state.logoHere, state.preview || (backdrop !== null && backdrop.preview()), state.animated, state.entering, state.page, light, state.asking, state.dock);
	}

	function syncUniforms() {
		if (state.uniformId === null || shaders === null) {
			return false;
		}
		try {
			return shaders.SetUniforms(state.uniformId, allValues()) === true;
		} catch (e) {
			return false;
		}
	}

	// The light's picture. again: a new copy, because a covered window loses the old one (see dropSpare).
	function loadArt(again) {
		if (state.artBusy || state.disposed || (state.art !== null && !again) || backdrop === null || backdrop.art() === "") {
			return;
		}
		state.artBusy = true;
		const source = backdrop.art();
		task.spawn(async () => {
			state.artFlip = 1 - state.artFlip;
			const ids = [ART_SIZE, ART_SMALL].map((size) => {
				try {
					return images.Load(source, { maxSize: size - state.artFlip }) || null;
				} catch (e) {
					return null;
				}
			});
			const all = (status) => ids.every((id) => id !== null && imageState(id) === status);
			for (let ticks = 0; ticks < LOAD_TICKS && !state.disposed && !ids.includes(null) && !all("loaded") && !ids.some((id) => imageState(id) === "lost"); ticks += 1) {
				await task.wait(0.1);
			}
			state.artBusy = false;
			if (state.disposed || !all("loaded")) {
				ids.forEach(retire);
				return;
			}
			const old = state.art;
			const oldSmall = state.artSmall;
			state.art = ids[0];
			state.artSmall = ids[1];
			if (old === null) {
				// The scene waits for its picture.
				backdrop.restart();
			}
			install();
			syncUniforms();
			retire(old);
			retire(oldSmall);
		});
	}

	// The full shader is painting the window right now (enabled uniform on): only then may the text
	// above the logo be drawn in the shader's key colour, or it would show as plain magenta.
	function drawing() {
		return state.ready && wanted();
	}

	// One of the two shaders is compiled and on: Signal may hand its light over.
	function compiled() {
		if (state.ready) {
			return true;
		}
		try {
			return state.quickId !== null && String(shaders.Status(state.quickId)) === "ready";
		} catch (e) {
			return false;
		}
	}
	// The light Signal wants drawn. "" while there is none, or when it does not compile.
	function wantedLight() {
		const scene = backdrop !== null ? backdrop.scene() : null;
		return scene !== null ? scene.wgsl : "";
	}
	function linkSignal() {
		backdrop = Backdrop.create(ctx, {
			painting: () => !state.disposed && state.handle !== null && wanted() && compiled() && state.light === wantedLight(),
			scene: changeLight,
			animated: () => state.animated,
			visible: () => state.visible,
			amount: () => (Shader.lightAmount(prefs.Get())),
			signal: () => {
				// The menus show or hide Signal's sliders.
				if (onWallpaperChanged) {
					onWallpaperChanged();
				}
			},
			push: () => {
				syncUniforms();
				loadArt(false);
				// The text above the logo is drawn differently while the shader paints: see drawing().
				const on = wanted();
				if (on !== state.wasWanted) {
					state.wasWanted = on;
					if (onWallpaperChanged) {
						onWallpaperChanged();
					}
				}
			},
			tick: (v) => {
				try {
					shaders.SetUniforms(state.uniformId, [v.kind, v.amount, v.time, v.mistTime, v.mist], 55);
				} catch (e) {
					// the block is gone: the plugin is closing
				}
			},
		});
	}

	function setAnimated(value) {
		const v = value === true;
		if (v !== state.animated) {
			state.animated = v;
			syncUniforms();
		}
	}

	// A new-session screen has just opened: the host fades it in, and until it is done the shader
	// follows the logo and the composer through colours that are neither the page's nor their own.
	function enter() {
		if (state.disposed) {
			return;
		}
		const at = Date.now();
		state.enteredAt = at;
		state.entering = true;
		state.logoHere = true;
		state.animated = true;
		syncUniforms();
		task.spawn(async () => {
			await task.wait(ENTER_SECONDS);
			if (!state.disposed && state.enteredAt === at) {
				state.entering = false;
				syncUniforms();
			}
		});
	}

	// The host compiles a shader only once it is in use. While the stand-in paints the window, the
	// full one is attached to the content area with an all-zero uniform block: off, it hands the
	// picture through untouched, so nothing shows when it becomes ready.
	function warm(id) {
		try {
			state.warmUniforms = shaders.Uniforms([0]);
			if (state.warmUniforms) {
				state.warmHandle = shaders.SetWindowShader("content", { shader: id, uniformId: state.warmUniforms, textures: [], clock: false, pending: "unshaded", order: -1000 });
			}
		} catch (e) {
			state.warmHandle = null;
		}
		return state.warmHandle !== null && state.warmHandle !== undefined;
	}
	function endWarm() {
		try {
			if (state.warmHandle) {
				state.warmHandle.Withdraw();
			}
			if (state.warmUniforms && typeof shaders.ReleaseUniforms === "function") {
				shaders.ReleaseUniforms(state.warmUniforms);
			}
		} catch (e) {
			// reaped by the host
		}
		state.warmHandle = null;
		state.warmUniforms = null;
	}

	function releaseShader(id) {
		try {
			if (id !== null && shaders !== null && typeof shaders.Release === "function") {
				shaders.Release(id);
			}
		} catch (e) {
			// reaped by the host
		}
	}

	function setLogoHere(value) {
		const v = value === true;
		if (v === state.logoHere) {
			return;
		}
		state.logoHere = v;
		syncUniforms();
	}

	// The plugin's own menu with the wallpaper preview is open.
	function setPreview(value) {
		const v = value === true;
		if (v !== state.preview) {
			state.preview = v;
			syncUniforms();
		}
	}

	function setReduce(value) {
		const v = Math.min(Math.max(Number(value) || 0, 0), 1);
		if (v === state.reduce) {
			return;
		}
		state.reduce = v;
		syncUniforms();
	}

	function setSide(width) {
		if (width === state.side) {
			return;
		}
		state.side = width;
		syncUniforms();
	}

	function setPage(value) {
		const v = value === true;
		if (v !== state.page) {
			state.page = v;
			syncUniforms();
		}
	}

	function setDock(value) {
		if (value !== state.dock) {
			state.dock = value;
			syncUniforms();
		}
	}

	function setAsking(value) {
		const v = value === true;
		if (v !== state.asking) {
			state.asking = v;
			syncUniforms();
		}
	}

	function dropSmall() {
		const old = state.small;
		state.small = null;
		if (old !== null) {
			syncUniforms();
		}
		return old;
	}

	// Loads the tiny copy once the wallpaper is bound. Without it the blur still works, less smoothly.
	function loadSmall(source, gen) {
		task.spawn(async () => {
			const flip = state.flip;
			let id = null;
			try {
				id = loadImage(source, { maxSize: SMALL_MAX_SIZE - flip });
			} catch (e) {
				id = null;
			}
			if (id === null || id === undefined || id === state.texture) {
				return;
			}
			for (let ticks = 0; ticks < LOAD_TICKS && !state.disposed && state.generation === gen; ticks += 1) {
				let s = "";
				try {
					s = String((images.State(id) || {}).status || "");
				} catch (e) {
					s = "failed";
				}
				if (s === "loaded") {
					if (flip !== state.flip) {
						break;
					}
					state.small = id;
					install();
					syncUniforms();
					return;
				}
				if (s === "failed" || flip !== state.flip) {
					break;
				}
				await task.wait(0.1);
			}
			retire(id);
		});
	}

	// At launch no project is open yet and LoadWorkspace answers null; the same happens in a
	// project that does not hold the image. Keep asking until the image can be read.
	function retryLater(source, gen) {
		task.spawn(async () => {
			while (!state.disposed && state.generation === gen) {
				await task.wait(RETRY_SECONDS);
				if (state.disposed || state.generation !== gen) {
					return;
				}
				let id = null;
				try {
					id = loadImage(source, { maxSize: WALL_MAX_SIZE - state.flip });
				} catch (e) {
					id = null;
				}
				if (id !== null && id !== undefined) {
					state.pending = id;
					state.imageStatus = "loading";
					poll(id, source, gen);
					return;
				}
			}
		});
	}

	// Starts decoding the wallpaper (workspace path or https link) and binds it once it lands.
	// While a new image decodes the previous one stays bound, so changing it does not flash black.
	function bindSource(source) {
		const path = typeof source.path === "string" ? source.path : "";
		const url = typeof source.url === "string" ? source.url : "";
		// No network for a link while the effect is inactive: sync() binds it once active.
		if (path === "" && url !== "" && activeFn() !== true) {
			state.reqKey = "\u0000";
			return;
		}
		const key = sourceKey(source);
		state.forceRetry = false;
		state.hiddenBound = false;
		dropSpare();
		state.reqKey = key;
		state.reqSource = { path: path, url: url };
		state.generation += 1;
		const gen = state.generation;
		if (state.pending !== null) {
			const stale = state.pending;
			state.pending = null;
			retire(stale);
		}
		if (key === "") {
			const old = state.texture;
			state.texture = null;
			state.texturePath = "";
			state.imageStatus = "none";
			const oldSmall = dropSmall();
			install();
			retire(old);
			retire(oldSmall);
			if (onWallpaperChanged) {
				onWallpaperChanged();
			}
			return;
		}
		if (state.texture !== null && state.texture !== undefined) {
			state.flip = 1 - state.flip;
		}
		let id = null;
		try {
			id = loadImage({ path: path, url: url }, { maxSize: WALL_MAX_SIZE - state.flip });
		} catch (e) {
			id = null;
		}
		if (id === null || id === undefined) {
			const old = state.texture;
			state.texture = null;
			state.texturePath = "";
			state.imageStatus = "failed";
			const oldSmall = dropSmall();
			install();
			retire(old);
			retire(oldSmall);
			syncUniforms();
			if (onWallpaperChanged) {
				onWallpaperChanged();
			}
			if (!(path === "" && url !== "")) {
				retryLater({ path: path, url: url }, gen);
			}
			return;
		}
		state.pending = id;
		state.imageStatus = "loading";
		poll(id, { path: path, url: url }, gen);
	}

	function poll(id, source, gen) {
		const label = source.path !== "" ? source.path : source.url;
		task.spawn(async () => {
			let ticks = 0;
			while (!state.disposed && state.generation === gen && ticks < LOAD_TICKS) {
				let s = "";
				try {
					const st = images.State(id);
					s = st !== null && st !== undefined ? String(st.status || "") : "";
				} catch (e) {
					s = "";
				}
				if (s === "loaded" || s === "failed") {
					if (state.disposed || state.generation !== gen || state.pending !== id) {
						return;
					}
					state.pending = null;
					const old = state.texture;
					if (s === "loaded") {
						state.texture = id;
						state.texturePath = label;
						state.imageStatus = "loaded";
						state.hiddenBound = !state.visible;
						const oldSmall = dropSmall();
						install();
						if (old !== id) {
							retire(old);
						}
						retire(oldSmall);
						syncUniforms();
						loadSmall(source, gen);
					} else {
						state.texture = null;
						state.texturePath = "";
						state.imageStatus = "failed";
						const oldSmall = dropSmall();
						install();
						retire(old);
						retire(oldSmall);
						retire(id);
						syncUniforms();
					}
					if (onWallpaperChanged) {
						onWallpaperChanged();
					}
					return;
				}
				await task.wait(0.1);
				ticks += 1;
			}
			if (state.disposed || state.generation !== gen || state.pending !== id) {
				return;
			}
			state.pending = null;
			state.imageStatus = "failed";
			retire(id);
			if (onWallpaperChanged) {
				onWallpaperChanged();
			}
		});
	}

	// Reads the prefs and the active project directory: rebinds the wallpaper when the effective
	// source changed (file or link) and pushes the live uniform block with zero view rebuilds.
	function sync() {
		if (!supported()) {
			return;
		}
		const p = prefs.Get();
		const dir = typeof routeDirectory === "function" ? routeDirectory() : "";
		const source = Prefs.effectiveWall(p, dir);
		const key = sourceKey(source);
		if (key !== state.reqKey) {
			bindSource({ path: source.path, url: source.url });
		}
		syncUniforms();
	}

	// Rebinds the current source even when its path did not change (same file picked again).
	function refresh() {
		if (!supported() || state.disposed) {
			return;
		}
		const p = prefs.Get();
		const dir = typeof routeDirectory === "function" ? routeDirectory() : "";
		const source = Prefs.effectiveWall(p, dir);
		bindSource({ path: source.path, url: source.url });
		state.forceRetry = true;
	}

	// A copy of the wallpaper just landed in the store: bind it unless the image already shows.
	function retry() {
		if (!supported() || state.disposed || state.reqKey === "\u0000" || state.reqKey === "") {
			return;
		}
		if (state.imageStatus === "loaded" && !state.forceRetry) {
			return;
		}
		state.forceRetry = false;
		bindSource(state.reqSource);
	}

	// "loaded", "loading", "lost" (the host no longer has it) or "" when it cannot be asked.
	function imageState(id) {
		try {
			const st = images.State(id);
			const s = st !== null && st !== undefined ? String(st.status || "") : "";
			return s === "loaded" || s === "loading" ? s : "lost";
		} catch (e) {
			return "";
		}
	}

	// When idle, the host drops the plugin images nobody has asked about for longest once they add
	// up to too much, and a shader texture does not count as asking: the wallpaper went black while
	// its tiny copy, loaded later, stayed. Asking for their state keeps both in use, and one that
	// is gone anyway is loaded again.
	function checkImages() {
		if (state.art !== null && [state.art, state.artSmall].some((id) => imageState(id) === "lost")) {
			loadArt(true);
		}
		if (state.texture === null || state.pending !== null) {
			return;
		}
		if (imageState(state.texture) === "lost") {
			bindSource(state.reqSource);
			return;
		}
		if (state.small !== null && imageState(state.small) === "lost") {
			dropSmall();
			install();
			loadSmall(state.reqSource, state.generation);
		}
	}

	// While the window is covered or minimised, the graphics engine frees the large images that no
	// element draws, a shader's textures included, and never uploads them again: the wallpaper is
	// black when the window comes back, although its state still says "loaded". Installing the
	// shader again does not help; a new image does. So new copies are loaded while the window is
	// hidden and bound when it returns, not before: bound while hidden they are freed as well.
	function dropSpare() {
		const spare = state.spare;
		state.spare = null;
		if (spare !== null) {
			spare.ids.forEach(retire);
		}
	}
	function prepareSpare() {
		if (state.disposed || state.spare !== null || state.texture === null || state.pending !== null) {
			return;
		}
		if (state.reqSource.path === "" && state.reqSource.url !== "" && activeFn() !== true) {
			state.reqKey = "\u0000";
			return;
		}
		const flip = 1 - state.flip;
		const ids = [WALL_MAX_SIZE, SMALL_MAX_SIZE].map((size) => {
			try {
				return loadImage(state.reqSource, { maxSize: size - flip }) || null;
			} catch (e) {
				return null;
			}
		});
		const spare = { ids: ids, flip: flip, gen: state.generation, ready: false };
		state.spare = spare;
		task.spawn(async () => {
			for (let ticks = 0; ticks < LOAD_TICKS && !state.disposed && state.spare === spare && spare.gen === state.generation; ticks += 1) {
				const now = ids.map((id) => (id === null ? "lost" : imageState(id)));
				if (now[0] === "lost") {
					break;
				}
				if (now[0] === "loaded" && now[1] !== "loading" && now[1] !== "") {
					if (now[1] === "lost") {
						retire(ids[1]);
						ids[1] = null;
					}
					spare.ready = true;
					if (state.visible) {
						bindSpare();
					}
					return;
				}
				await task.wait(0.05);
			}
			if (state.spare === spare) {
				dropSpare();
			}
		});
	}
	function bindSpare() {
		const spare = state.spare;
		if (spare === null || !spare.ready) {
			return;
		}
		if (state.disposed || spare.gen !== state.generation) {
			dropSpare();
			return;
		}
		const old = [state.texture, state.small];
		state.spare = null;
		state.hiddenBound = false;
		state.flip = spare.flip;
		state.texture = spare.ids[0];
		state.small = spare.ids[1];
		install();
		syncUniforms();
		old.forEach(retire);
	}
	function watchWindow() {
		try {
			ctx.GetService("App").VisibilityChanged.Connect((visible) => {
				state.visible = visible !== false;
				if (state.visible) {
					const hadSpare = state.spare !== null && state.spare.ready;
					bindSpare();
					if (!hadSpare && state.hiddenBound) {
						state.hiddenBound = false;
						prepareSpare();
					}
					loadArt(true);
				} else {
					prepareSpare();
				}
			});
		} catch (e) {
			// an older host: the wallpaper comes back when the plugin is reloaded
		}
	}

	function keepImages() {
		task.spawn(async () => {
			while (!state.disposed) {
				await task.wait(KEEP_SECONDS);
				if (!state.disposed) {
					if (state.spare !== null && state.spare.ready) {
						state.spare.ids.forEach((id) => id !== null && imageState(id)); // in use too
					}
					checkImages();
				}
			}
		});
	}

	// Creates both shaders with this light. Nothing compiles until they are in use.
	function createShaders(light) {
		releaseShader(state.quickId);
		releaseShader(state.shaderId);
		const source = Shader.build(light);
		state.light = light;
		try {
			state.quickId = shaders.Create(source.quick, "fs_main") || null;
		} catch (e) {
			state.quickId = null;
		}
		try {
			state.shaderId = shaders.Create(source.full, "fs_main") || null;
		} catch (e) {
			state.shaderId = null;
		}
		if (state.shaderId === null) {
			releaseShader(state.quickId);
			state.quickId = null;
			return false;
		}
		return true;
	}
	function begin() {
		state.begun = true;
		// Another plugin on the content area, or an older host: no stand-in, the full one at once.
		if (state.quickId !== null && !warm(state.shaderId)) {
			releaseShader(state.quickId);
			state.quickId = null;
		}
		if (!install()) {
			log("SetWindowShader failed: " + state.error);
		}
	}
	// Starts over while the first compile has not finished, or when it failed because of the light.
	function restartWith(light) {
		endWarm();
		if (createShaders(light)) {
			begin();
			syncUniforms();
		}
	}
	// Signal hands over another way to draw its light (it started later, or was reloaded): the shader on
	// screen stays until the new one has compiled behind it. Until then Signal paints its light itself.
	function changeLight() {
		const light = wantedLight();
		if (state.disposed || state.shaderId === null || light === state.light || light === state.badLight || (state.next !== null && state.next.light === light)) {
			return;
		}
		if (!state.begun) {
			return; // init is waiting for exactly this
		}
		if (!state.ready) {
			restartWith(light);
			return;
		}
		if (state.next !== null) {
			endWarm();
			releaseShader(state.next.id);
			state.next = null;
		}
		const id = shaders.Create(Shader.build(light).full, "fs_main") || null;
		if (id === null) {
			state.badLight = light;
			return;
		}
		const next = { id: id, light: light };
		state.next = next;
		warm(id);
		task.spawn(async () => {
			let s = "pending";
			for (let ticks = 0; ticks < COMPILE_TICKS && !state.disposed && state.next === next && s !== "ready" && s !== "failed"; ticks += 1) {
				await task.wait(0.1);
				try {
					s = String(shaders.Status(id));
				} catch (e) {
					s = "failed";
				}
			}
			if (state.disposed || state.next !== next) {
				return;
			}
			state.next = null;
			if (s === "ready") {
				const old = state.shaderId;
				state.shaderId = id;
				state.light = light;
				install();
				endWarm();
				releaseShader(old);
				syncUniforms();
			} else {
				state.badLight = light;
				endWarm();
				releaseShader(id);
				log("Signal's light did not compile: " + s);
			}
		});
	}

	function watchFirstCompile() {
		task.spawn(async () => {
			let ticks = 0;
			while (!state.disposed) {
				const s = status();
				if (s === "failed" && state.light !== "") {
					log("Signal's light did not compile");
					state.badLight = state.light;
					restartWith("");
					await task.wait(0.1);
					ticks += 1;
					continue;
				}
				if (s === "ready" || s === "failed" || s === "missing") {
					log("window shader " + s);
					if (s === "ready") {
						// From the stand-in to the full shader. Also needed without one: a texture
						// bound while the shader was still compiling can be dropped (seen at launch).
						state.ready = true;
						install();
						endWarm();
						releaseShader(state.quickId);
						state.quickId = null;
						syncUniforms();
					}
					if (s !== "ready") {
						log("window shader detail: " + (state.error !== "" ? state.error : s));
					}
					if (onWallpaperChanged) {
						onWallpaperChanged();
					}
					return;
				}
				// It is never given up: while Pond paints nothing, another plugin may hold the content area,
				// and the host compiles the full shader only once that one leaves.
				ticks += 1;
				if (ticks === COMPILE_TICKS) {
					log("window shader status " + s + " after " + COMPILE_TICKS / 10 + "s");
				}
				await task.wait(ticks < COMPILE_TICKS ? 0.1 : 1);
			}
		});
	}

	function init() {
		if (shaders === null || shaders === undefined) {
			state.error = "Shaders service unavailable";
			log("window shader unavailable: " + state.error);
			return false;
		}
		if (typeof shaders.Create !== "function" || typeof shaders.SetWindowShader !== "function" || typeof shaders.Uniforms !== "function" || typeof shaders.SetUniforms !== "function") {
			state.error = "Shaders.Create / SetWindowShader / Uniforms / SetUniforms unavailable";
			log("window shader unavailable: " + state.error);
			return false;
		}
		try {
			linkSignal();
			if (!createShaders(wantedLight())) {
				state.error = "WGSL source rejected";
				releaseShader(state.quickId);
				releaseShader(state.shaderId);
				state.quickId = null;
				state.shaderId = null;
				log("window shader unavailable: " + state.error);
				return false;
			}
			const uid = shaders.Uniforms(allValues());
			if (uid === null || uid === undefined || uid === "") {
				state.error = "uniform block rejected";
				releaseShader(state.quickId);
				releaseShader(state.shaderId);
				state.quickId = null;
				state.shaderId = null;
				log("window shader unavailable: " + state.error);
				return false;
			}
			state.uniformId = uid;
			if (wantedLight() !== "" || !backdrop.linked()) {
				begin();
				watchFirstCompile();
			} else {
				// Compiling takes seconds: a moment's wait for Signal saves doing it twice.
				task.spawn(async () => {
					for (let ticks = 0; ticks < SCENE_TICKS && !state.disposed && wantedLight() === ""; ticks += 1) {
						await task.wait(0.1);
					}
					if (state.disposed) {
						return;
					}
					try {
						if (wantedLight() !== "") {
							createShaders(wantedLight());
						}
					} catch (e) {
						state.error = errText(e);
					}
					begin();
					syncUniforms();
					watchFirstCompile();
				});
			}
			sync();
			keepImages();
			watchWindow();
			return true;
		} catch (e) {
			state.error = errText(e);
			log("window shader unavailable: " + state.error);
			try {
				if (state.shaderId !== null && shaders !== null && typeof shaders.Release === "function") {
					shaders.Release(state.shaderId);
				}
			} catch (x) {
				// not created
			}
			try {
				if (state.quickId !== null && shaders !== null && typeof shaders.Release === "function") {
					shaders.Release(state.quickId);
				}
			} catch (x) {
				// not created
			}
			state.shaderId = null;
			state.quickId = null;
			state.uniformId = null;
			return false;
		}
	}

	function dispose() {
		if (backdrop !== null) {
			backdrop.dispose();
		}
		state.disposed = true;
		state.generation += 1;
		try {
			if (state.handle !== null && typeof state.handle.Withdraw === "function") {
				state.handle.Withdraw();
			}
		} catch (e) {
			// already withdrawn
		}
		state.handle = null;
		endWarm();
		if (state.next !== null) {
			releaseShader(state.next.id);
			state.next = null;
		}
		releaseShader(state.quickId);
		releaseShader(state.shaderId);
		state.quickId = null;
		state.ready = false;
		try {
			if (state.uniformId !== null && shaders !== null && typeof shaders.ReleaseUniforms === "function") {
				shaders.ReleaseUniforms(state.uniformId);
			}
		} catch (e) {
			// reaped by the host
		}
		dropSpare();
		const pend = state.pending;
		const tex = state.texture;
		const small = state.small;
		state.small = null;
		state.pending = null;
		state.texture = null;
		state.shaderId = null;
		state.uniformId = null;
		retire(state.art);
		retire(state.artSmall);
		state.art = null;
		state.artSmall = null;
		retire(pend);
		retire(tex);
		retire(small);
	}

	return {
		init: init,
		sync: sync,
		refresh: refresh,
		retry: retry,
		setSide: setSide,
		setReduce: setReduce,
		setLogoHere: setLogoHere,
		setPreview: setPreview,
		setAnimated: setAnimated,
		setPage: setPage,
		setAsking: setAsking,
		setDock: setDock,
		enter: enter,
		drawing: drawing,
		dispose: dispose,
		status: status,
		lit: () => backdrop !== null && backdrop.lit(),
		signalHere: () => backdrop !== null && backdrop.here(),
		supported: supported,
		errorText: errorText,
		imageStatus: () => state.imageStatus,
		texturePath: () => state.texturePath,
	};
};

module.exports = M;
