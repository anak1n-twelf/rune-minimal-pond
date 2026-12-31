// Minimal Pond for OpenCode Rune (Psychoscript). A photo wallpaper behind the window:
// Shaders.SetWindowShader("window") keeps the wallpaper sharp in the gaps, blurs and dims it
// under panels and the composer, and screen-blends everything so text and icons stay crisp.
// The plugin ships the dark theme "Minimal Pond" whose six background tokens are unique
// near-black colours the shader recognises pixel by pixel (see shader.js and README.md).
// Nothing is uploaded anywhere; the wallpaper is picked inside a project and a copy is kept in
// the plugin store so it shows in every project (wallcache.js).

const plugin = require("@opencode/plugin");
const ui = require("@opencode/ui");
const Prefs = require("./prefs");
const Effect = require("./effect");
const WallCache = require("./wallcache");
const PondUi = require("./ui");

const WALLPAPER_EXTENSIONS = ["png", "jpg", "jpeg", "webp", "gif"];
const MAX_WALLPAPER_BYTES = 32 * 1024 * 1024;
const SETTINGS_PAGE = "minimal-pond";
// Newer hosts put the plugin id before the page id: "minimal-pond.minimal-pond".
const isOwnPage = (page) => page === SETTINGS_PAGE || page === "minimal-pond." + SETTINGS_PAGE;
const POPOVER_ID = "panel";
const ANCHOR_KEY = "mp-anchor";
const TITLEBAR_KEY = "mp-titlebar-button";

module.exports = plugin.defineWindow((ctx) => {
	const i18n = ctx.GetService("I18n");
	const store = ctx.GetService("Store");
	const toast = ctx.GetService("Toast");
	const popover = ctx.GetService("Popover");
	const layout = ctx.GetService("Layout");
	const workspace = ctx.GetService("Workspace");
	let theme = null;
	try {
		theme = ctx.GetService("Theme");
	} catch (e) {
		theme = null;
	}

	function t(key, args) {
		return i18n.T(key, args);
	}

	const prefs = store.Value("prefs", Prefs.DEFAULTS);
	const changed = ctx.CreateSignal();
	let disposed = false;

	// Theme info read from the host. Called inside renders it registers the theme reads; the
	// Theme.Changed connection below also fires `changed` when the user switches theme/scheme.
	function themeState() {
		let id = "";
		let name = "";
		let dark = false;
		if (theme !== null && theme !== undefined) {
			try {
				const cur = theme.Current();
				if (cur !== null && cur !== undefined) {
					id = String(cur.id ?? "");
					name = String(cur.name ?? "");
				}
			} catch (e) {
				id = "";
			}
			try {
				dark = theme.IsDark() === true;
			} catch (e) {
				dark = false;
			}
		}
		return {
			id: id,
			name: name,
			dark: dark,
			ours: id === Prefs.THEME_KEY || id.indexOf(Prefs.THEME_PREFIX) === 0,
		};
	}

	// The shader only acts while the effect is on, Minimal Pond is the active theme and
	// the dark scheme is in use (the light variant of the theme leaves OpenCode untouched).
	function effectActive() {
		const p = prefs.Get();
		if (p.on === false) {
			return false;
		}
		const ts = themeState();
		return ts.ours === true && ts.dark === true;
	}

	// The active project directory, read from App.Route(). Kept at hand early so the effect can
	// pick the per-project wallpaper whenever it syncs.
	let app = null;
	let dialog = null;
	try {
		app = ctx.GetService("App");
	} catch (e) {
		app = null;
	}
	try {
		dialog = ctx.GetService("Dialog");
	} catch (e) {
		dialog = null;
	}
	function routeDirectory() {
		try {
			const route = app !== null && typeof app.Route === "function" ? app.Route() : null;
			return route !== null && route !== undefined && typeof route.directory === "string" ? route.directory : "";
		} catch (e) {
			return "";
		}
	}

	// Filled right below: the cache tells the effect to retry once a fresh copy lands.
	let effect = null;
	let titlebarHandle = null;
	let titlebarAdded = false;
	const wallCache = WallCache.create(ctx, prefs, () => {
		if (effect !== null) {
			effect.retry();
		}
		changed.Fire();
	});
	effect = Effect.create(ctx, prefs, effectActive, () => {
		changed.Fire();
	}, wallCache, routeDirectory);

	ctx.Disposing.Connect(() => {
		disposed = true;
		wallCache.dispose();
		try {
			effect.dispose();
		} catch (e) {
			// the host reaps window shaders on reload, disable and window close anyway
		}
	});

	function patch(values) {
		const next = Object.assign({}, prefs.Get());
		for (const key of Object.keys(values)) {
			next[key] = values[key];
		}
		prefs.Set(Prefs.resolve(next));
		syncTitlebar();
		changed.Fire();
		wallCache.ensure();
		// Live GPU update: slot strengths, frost, dim, enabled and tokens go straight to the
		// uniform block; a changed wallpaper path starts decoding and binds when it lands.
		effect.sync();
	}

	// Drops a stored copy once no preference uses its path any more. Never called with "".
	function releasePath(path) {
		if (typeof path !== "string" || path === "") {
			return;
		}
		try {
			if (typeof wallCache.release === "function") {
				wallCache.release(path);
			} else if (typeof wallCache.forget === "function") {
				wallCache.forget(path);
			}
		} catch (e) {
			// older wall cache: the next ensure() still clears unreferenced copies
		}
	}

	// Rebinds the picture even when its path did not change.
	function refreshEffect() {
		if (typeof effect.refresh === "function") {
			try {
				effect.refresh();
			} catch (e) {
				// older effect: sync() below still runs
			}
		}
	}

	function set(key, value) {
		const values = {};
		values[key] = value;
		patch(values);
	}

	// Another window (or the host store) changing the same prefs redraws this one too.
	prefs.Changed.Connect(() => {
		syncTitlebar();
		changed.Fire();
		wallCache.ensure();
		effect.sync();
	});

	if (theme !== null && theme !== undefined && theme.Changed) {
		try {
			theme.Changed.Connect(() => {
				changed.Fire();
				effect.sync();
			});
		} catch (e) {
			// no theme signal: switching theme still redraws through the Theme reads
		}
	}

	i18n.Changed.Connect(() => {
		changed.Fire();
	});

	// Picks an image for the default wallpaper (dir "") or for one project directory.
	function pickWallpaper(dir) {
		const project = typeof dir === "string" && dir !== "";
		task.spawn(async () => {
			let picked = null;
			try {
				picked = await workspace.PickFileAsync({ title: t("wallpaper.choose"), extensions: WALLPAPER_EXTENSIONS });
			} catch (e) {
				picked = null;
			}
			if (disposed || picked === null || picked === undefined || picked.length === 0) {
				return;
			}
			const path = String(picked[0] ?? "");
			if (path === "") {
				return;
			}
			// Workspace-confined images only: StatAsync answers exists=false outside the active
			// project folder, so the limitation is reported at pick time.
			let stat = null;
			try {
				stat = await workspace.StatAsync(path);
			} catch (e) {
				stat = null;
			}
			if (disposed) {
				return;
			}
			if (stat === null || stat === undefined || stat.exists !== true || stat.isDir === true) {
				toast.Error(t("wallpaper.errorTitle"), t("wallpaper.outsideWorkspace"));
				return;
			}
			if (Prefs.toNumber(stat.size) !== null && stat.size > MAX_WALLPAPER_BYTES) {
				toast.Error(t("wallpaper.errorTitle"), t("wallpaper.tooBig"));
				return;
			}
			const found = /([^/\\]+)$/.exec(path);
			const name = found !== null ? found[1] : "wallpaper";
			const bytes = Math.max(0, Prefs.toNumber(stat.size) ?? 0);
			if (!project) {
				const oldPath = String(prefs.Get().wallPath || "");
				if (oldPath !== "" && oldPath === path) {
					wallCache.forget(path);
					patch({ wallPath: path, wallName: name, wallBytes: bytes });
					refreshEffect();
					return;
				}
				patch({ wallPath: path, wallName: name, wallBytes: bytes });
				releasePath(oldPath);
				return;
			}
			const old = Prefs.projectEntry(prefs.Get(), dir);
			const oldPath = old !== null ? old.path : "";
			const walls = Object.assign({}, prefs.Get().projectWalls);
			walls[dir] = { path: path, name: name, bytes: bytes, url: "" };
			if (oldPath !== "" && oldPath === path) {
				wallCache.forget(path);
				patch({ projectWalls: walls });
				refreshEffect();
				return;
			}
			patch({ projectWalls: walls });
			releasePath(oldPath);
		});
	}

	function chooseWallpaper() {
		pickWallpaper("");
	}

	function chooseProjectWallpaper(dir) {
		if (typeof dir === "string" && dir !== "") {
			pickWallpaper(dir);
		}
	}

	function removeWallpaper() {
		const oldPath = String(prefs.Get().wallPath || "");
		patch({ wallPath: "", wallName: "", wallBytes: 0, wallUrl: "" });
		releasePath(oldPath);
	}

	function removeProjectWallpaper(dir) {
		if (typeof dir !== "string" || dir === "") {
			return;
		}
		const old = Prefs.projectEntry(prefs.Get(), dir);
		const oldPath = old !== null ? old.path : "";
		const walls = Object.assign({}, prefs.Get().projectWalls);
		delete walls[dir];
		patch({ projectWalls: walls });
		releasePath(oldPath);
	}

	// Applies an https link as the default wallpaper (dir "") or for one project directory. An empty
	// value clears the link. Returns false when the link was refused, so the field stays open.
	function applyWallUrl(text, dir) {
		const raw = typeof text === "string" ? text.trim() : "";
		const clean = Prefs.httpsUrl(raw);
		if (raw !== "" && clean === "") {
			return false;
		}
		if (typeof dir === "string" && dir !== "") {
			const old = Prefs.projectEntry(prefs.Get(), dir);
			if (clean === "") {
				if (old !== null && old.url !== "") {
					removeProjectWallpaper(dir);
				}
				return true;
			}
			const oldPath = old !== null ? old.path : "";
			const walls = Object.assign({}, prefs.Get().projectWalls);
			walls[dir] = { path: "", name: "", bytes: 0, url: clean };
			patch({ projectWalls: walls });
			releasePath(oldPath);
			return true;
		}
		if (clean === "") {
			patch({ wallUrl: "" });
			return true;
		}
		const oldPath = String(prefs.Get().wallPath || "");
		patch({ wallUrl: clean, wallPath: "", wallName: "", wallBytes: 0 });
		releasePath(oldPath);
		return true;
	}

	function applyPreset(id) {
		const preset = Prefs.PRESETS[id];
		if (preset === undefined || preset === null) {
			return;
		}
		patch(Object.assign({}, preset));
	}

	function applyLogoStyle(id) {
		const style = Prefs.LOGO_STYLES[id];
		if (style !== undefined && style !== null) {
			patch(Object.assign({}, style));
		}
	}

	// Picking a logo colour is asking for a recoloured logo.
	function setColor(key, hex) {
		const values = {};
		values[key] = hex;
		if (key === "logoColor") {
			values.logoOn = true;
		}
		patch(values);
	}

	function setOn(on) {
		patch({ on: on === true });
	}

	function toggleEffect() {
		patch({ on: prefs.Get().on === false });
	}

	function useDarkScheme() {
		if (theme === null || theme === undefined || typeof theme.SetScheme !== "function") {
			return;
		}
		try {
			theme.SetScheme("dark");
		} catch (e) {
			// scheme stays as the user left it; the status line keeps explaining
		}
		changed.Fire();
		effect.sync();
	}

	function canUseDarkScheme() {
		return theme !== null && theme !== undefined && typeof theme.SetScheme === "function";
	}

	// The shader hears of the panel before it opens: Rune still answers "closed" right after Toggle, and until
	// the next poll the wallpaper would show through the panel. When it closes, the poll tells.
	let panelAskedAt = 0;
	function announcePanel() {
		if (popover.IsOpen(POPOVER_ID) !== true) {
			panelAskedAt = Date.now();
			effect.setPreview(true);
		}
	}
	function panelOpen() {
		return popover.IsOpen(POPOVER_ID) === true || Date.now() - panelAskedAt < 500;
	}

	function togglePanel() {
		announcePanel();
		popover.Toggle({
			id: POPOVER_ID,
			anchorKey: ANCHOR_KEY,
			side: "top",
			align: "end",
			gap: 8,
		});
	}

	// The titlebar button opens the same quick panel, anchored to itself.
	function toggleTitlebarPanel() {
		announcePanel();
		popover.Toggle({
			id: POPOVER_ID,
			anchorKey: TITLEBAR_KEY,
			triggerKey: TITLEBAR_KEY,
			side: "bottom",
			align: "end",
			gap: 8,
		});
	}

	// Adds or withdraws the titlebar icon with the `titlebar` preference. Idempotent and guarded
	// so a host without the titlebar.end slot still loads the plugin.
	function syncTitlebar() {
		if (disposed) {
			return;
		}
		const want = prefs.Get().titlebar !== false;
		if (!want) {
			if (!titlebarAdded) {
				return;
			}
			titlebarAdded = false;
			const handle = titlebarHandle;
			titlebarHandle = null;
			try {
				if (handle !== null && handle !== undefined && typeof handle.Withdraw === "function") {
					handle.Withdraw();
				}
			} catch (e) {
				// the host reaps slots on reload anyway
			}
			return;
		}
		if (titlebarAdded || typeof ctx.AddSlot !== "function") {
			return;
		}
		try {
			titlebarHandle = ctx.AddSlot({
				id: "titlebar-button",
				at: "titlebar.end",
				order: 20,
				// In a row: the host gives a slot's root node a key of its own, and the panel needs ours.
				render: () =>
					ui.row({ align: "center" }, [
						ui.iconButton({
							key: TITLEBAR_KEY,
							icon: "pond",
							variant: "ghost",
							color: "icon-weak",
							label: t("plugin.title"),
							help: t("plugin.title"),
							keybind: "minimal-pond.toggle",
							onPress: toggleTitlebarPanel,
						}),
					]),
			});
			titlebarAdded = true;
		} catch (e) {
			titlebarHandle = null;
		}
	}

	function openSettings() {
		popover.Close();
		layout.OpenSettings(SETTINGS_PAGE);
	}

	const mpUi = PondUi.new(
		ctx,
		prefs,
		changed,
		{
			chooseWallpaper: chooseWallpaper,
			removeWallpaper: removeWallpaper,
			chooseProjectWallpaper: chooseProjectWallpaper,
			removeProjectWallpaper: removeProjectWallpaper,
			applyWallUrl: applyWallUrl,
			applyPreset: applyPreset,
			applyLogoStyle: applyLogoStyle,
			set: set,
			setColor: setColor,
			setOn: setOn,
			toggleEffect: toggleEffect,
			useDarkScheme: useDarkScheme,
			canUseDarkScheme: canUseDarkScheme,
			openSettings: openSettings,
		},
		{ effect: effect, themeState: themeState, wallCache: wallCache, routeDirectory: routeDirectory },
	);

	// 1. Colour theme: dark scheme swaps the six background tokens for unique near-black
	// values; everything else (text, borders, accents, light scheme) is OpenCode's default.
	try {
		if (typeof ctx.AddTheme === "function") {
			ctx.AddTheme(Prefs.themeSpec());
		}
	} catch (e) {
		// without AddTheme the effect stays idle and the status row says which theme to pick
	}

	// Width of the right panel on screen, 0 when there is none. The host answers for the session
	// behind Settings and Home too, where no panel is drawn.
	function sideWidth() {
		try {
			const route = app !== null && typeof app.Route === "function" ? app.Route() : null;
			const kind = route ? route.kind : "";
			if (kind === "settings" || kind === "home") {
				return 0;
			}
			return layout.RegionOpen() ? layout.SideWidth() : 0;
		} catch (e) {
			return 0;
		}
	}
	// The panel shows a page of the built-in browser (tab keys "browser:<n>").
	function pageShown(side) {
		try {
			return side > 0 && (layout.StoredPanels() || []).some((key) => String(key).startsWith("browser:") && layout.PanelState(key) === "visible");
		} catch (e) {
			return false; // older host: pages are read by their colours, as before
		}
	}

	// 2. Window shader, quick popover anchor, settings page and commands. The title bar icon
	// opens the quick panel too, as do Ctrl+Alt+Shift+M, the command palette and Settings.
	ctx.AddSlot({
		id: "anchor",
		at: "window.bottom",
		render: () => {
			// Reading the layout here redraws this slot when the right panel opens or resizes.
			const side = sideWidth();
			const page = pageShown(side);
			// Hint for the shader's search; it finds the real edge from the pixels each frame.
			// Pushed right away (one less frame of lag); deferred only if the host refuses it here.
			effect.setSide(side);
			effect.setPage(page);
			return ui.row({ w: "full", justify: "end", h: 1 }, [ui.box({ key: ANCHOR_KEY, w: 1, h: 1 })]);
		},
	});

	// For any plugin that shows pictures: the mark that tells the shader to leave them alone.
	try {
		ctx.GetService("Contracts").Provide("minimal-pond.pictures", { v: 1, wgsl: require("./shader").STAMP });
	} catch (_e) {
		// An older host: pictures are told by their colours alone.
	}

	ctx.AddPopover({ id: POPOVER_ID, width: 348, render: mpUi.panel });

	ctx.AddSettingsPage({
		id: SETTINGS_PAGE,
		title: t("plugin.title"),
		description: t("plugin.description"),
		icon: "pond",
		entries: mpUi.entries(),
		render: mpUi.settings,
	});

	ctx.AddCommand({
		id: "toggle",
		title: t("command.toggle"),
		description: t("command.description"),
		group: t("group.appearance"),
		section: "general",
		bind: "mod+alt+shift+m",
		run: togglePanel,
	});
	ctx.AddCommand({
		id: "toggle-effect",
		title: t("command.toggleEffect"),
		description: t("command.toggleEffectDescription"),
		group: t("group.appearance"),
		section: "general",
		bind: "mod+alt+shift+e",
		run: toggleEffect,
	});
	ctx.AddCommand({
		id: "settings",
		title: t("command.settings"),
		group: t("group.appearance"),
		section: "general",
		run: openSettings,
	});

	syncTitlebar();

	// 3. Settings and dialogs: the wallpaper fades by the user's Settings / Dialogs amounts while
	// Settings (App.Route) or a modal dialog (Dialog.AnyOpen) is open. Our own Settings page is
	// left alone so slider changes stay visible there. Neither has a reliable change signal for
	// every case, so a light poll (4 Hz, two cheap reads) keeps it current; RouteChanged only
	// makes navigation react at once.
	// 3b. Text above the logo on the new-session screen (composer.before, draft route only).
	let logoEntered = false;
	ctx.AddSlot({
		id: "logo-text",
		at: "composer.before",
		render: (view, props) => {
			if (props === null || props === undefined || props.draft !== true) {
				logoEntered = false;
				return null;
			}
			// Once per opening of the new-session screen: later redraws do not restart the fade.
			if (!logoEntered) {
				logoEntered = true;
				effect.enter();
			}
			changed.Version(); // redraw when the wallpaper lands or the effect turns on or off
			return PondUi.overlayText(Prefs.resolve(prefs.Get()), effect.drawing());
		},
	});

	function reduceNow() {
		const p = Prefs.resolve(prefs.Get());
		let reduce = 0;
		try {
			const route = app !== null && typeof app.Route === "function" ? app.Route() : null;
			if (route && route.kind === "settings" && !isOwnPage(route.settingsPage)) {
				reduce = Math.max(reduce, (Prefs.toNumber(p.reduceSettings) ?? 0) / 100);
			}
		} catch (e) {
			// older host: no route
		}
		try {
			if (dialog !== null && typeof dialog.AnyOpen === "function" && dialog.AnyOpen() === true) {
				reduce = Math.max(reduce, (Prefs.toNumber(p.reduceDialogs) ?? 0) / 100);
			}
		} catch (e) {
			// older host: no dialog state
		}
		return reduce;
	}
	function applyReduce() {
		if (!disposed) {
			effect.setReduce(reduceNow());
		}
	}
	// Navigation also changes the active project: rebind the wallpaper when its directory changes.
	let lastDir = routeDirectory();
	let lastKind = "";
	function routeChanged(event) {
		applyReduce();
		let kind = "";
		let menu = false;
		try {
			menu = panelOpen();
			const route = app !== null && typeof app.Route === "function" ? app.Route() : null;
			kind = route !== null && route !== undefined && typeof route.kind === "string" ? route.kind : "";
			menu = menu || (kind === "settings" && isOwnPage(route.settingsPage));
		} catch (e) {
			kind = "";
		}
		if (!disposed) {
			// From one new session to another the kind stays the same: then only the event tells.
			if (kind === "draft" && (kind !== lastKind || event !== undefined)) {
				effect.enter();
				logoEntered = true;
			}
			if (kind !== "draft") {
				logoEntered = false;
			}
			lastKind = kind;
			effect.setLogoHere(kind === "draft");
			effect.setAnimated(kind === "draft" || kind === "home");
			effect.setPreview(menu);
			const side = sideWidth();
			effect.setSide(side);
			effect.setPage(pageShown(side));
		}
		const dir = routeDirectory();
		if (dir !== lastDir) {
			lastDir = dir;
			effect.sync();
			changed.Fire();
		}
	}
	if (app !== null && app.RouteChanged) {
		try {
			app.RouteChanged.Connect(routeChanged);
		} catch (e) {
			// the poll below still catches navigation
		}
	}
	// A question or a permission of the session on screen: its card takes the composer's glass.
	let sessions = null;
	function applyAsking() {
		if (disposed || sessions === null) {
			return;
		}
		let status = null;
		try {
			const session = sessions.Routed();
			status = session !== null && session !== undefined ? session.status : null;
		} catch (e) {
			// older host: no session state
		}
		effect.setAsking(status === "waiting-question" || status === "waiting-permission");
	}
	try {
		sessions = ctx.GetService("Sessions");
		sessions.Changed.Connect(applyAsking);
		sessions.RoutedChanged.Connect(applyAsking);
	} catch (e) {
		// the poll below still asks, when the host has sessions at all
	}
	// How high the composer reaches over a panel at full screen, for its own strength there. OpenCode does not tell: it
	// is 87.5 pt and 23 more for each line, and a line holds about 100 letters.
	let composer = null;
	function applyDock() {
		if (disposed) {
			return;
		}
		let dock = 0;
		try {
			if (composer !== null && composer.Active() === true) {
				const lines = String(composer.Text() || "").split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / 100)), 0);
				dock = 87.5 + 23 * Math.min(7, lines);
			}
		} catch (e) {
			dock = 0;
		}
		effect.setDock(dock);
	}
	try {
		composer = ctx.GetService("Composer") || null;
		composer.TextChanged.Connect(applyDock);
	} catch (e) {
		// the poll below still asks, when the host has a composer at all
	}
	prefs.Changed.Connect(applyReduce);
	task.spawn(async () => {
		while (!disposed) {
			routeChanged();
			applyAsking();
			applyDock();
			await task.wait(0.25);
		}
	});

	// 4. Register the WGSL shader, allocate the live uniform block and install it on the
	// window target. sync() binds the stored wallpaper (if any) and pushes the uniforms.
	effect.init();
	wallCache.ensure();
});
