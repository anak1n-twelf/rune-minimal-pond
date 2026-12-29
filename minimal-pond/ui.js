// Minimal Pond's quick panel and Settings page. Both are built from the same rows and native
// Rune controls: the panel shows one tab at a time (Wallpaper, Glass, Logo), the page shows
// everything as the app's own settings cards. `mode` is "panel" or "page" throughout.

const ui = require("@opencode/ui");
const Prefs = require("./prefs");

const M = {};

// Rune's own type scale: 13 pt labels, 12 pt secondary lines.
const LABEL = Object.freeze({ size: 13, color: "text-base", noWrap: true, truncate: true });
const NOTE = Object.freeze({ size: 12, color: "text-weak", wrap: true, lineHeight: 17 });
const VALUE = Object.freeze({ size: 12, color: "text-weak", noWrap: true, mono: true });
// Thin strips beside the wallpaper preview: the window shader keeps what lies between them as a
// plain photo instead of letting the real wallpaper through its dark areas (shader.js mp_in_preview).
const PREVIEW_MARKS = ["#181b22", "#181c21"];
// The quick panel's fill and its right edge: the shader leaves the panel as drawn (mp_in_panel).
const PANEL_MARKS = ["#181b21", "#191b20"];
const LABEL_W = 112;
const CONTROL_W = 240;

// Colour dots. Ten everyday colours are in view; "More colours" opens twelve hues in three
// shades, a grey row and the code field, for whoever wants an exact one.
function hslHex(h, sat, light) {
	const k = (n) => (n + h / 30) % 12;
	const a = sat * Math.min(light, 1 - light);
	const f = (n) => light - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
	const hex = (x) => Math.round(x * 255).toString(16).padStart(2, "0");
	return "#" + hex(f(0)) + hex(f(8)) + hex(f(4));
}
const COLORS = ["#ffffff", "#a0a0a0", "#ffd166", "#ff9f5a", "#ff6b6b", "#ff7ac6", "#b18cff", "#5aa9ff", "#4fd8d0", "#3ddc84"];
const PALETTE = (() => {
	const rows = [];
	for (const light of [0.78, 0.62, 0.45]) {
		rows.push([0, 20, 40, 55, 90, 140, 170, 195, 215, 250, 285, 320].map((hue) => hslHex(hue, 0.85, light)));
	}
	rows.push(["#ffffff", "#e6e6e6", "#cccccc", "#b3b3b3", "#a0a0a0", "#8a8a8a", "#707070", "#5a5a5a", "#454545", "#34363b", "#2a2b30", "#1c1d21"]);
	return rows;
})();

function create(ctx, prefs, changed, actions, options) {
	const i18n = ctx.GetService("I18n");
	const layout = ctx.GetService("Layout");
	const images = ctx.GetService("Images");
	const effect = options.effect;


	// The preview picture: one host image per source, reused across renders and released when it
	// leaves the small cache or the plugin is disposed. Without this every slider tick asked the
	// host to load the wallpaper again and never gave the old handle back.
	const previewImages = new Map();
	function releasePreview(id) {
		if (id !== null && id !== undefined && images && typeof images.Release === "function") {
			try {
				images.Release(id);
			} catch (e) {
				// the host may already have evicted it
			}
		}
	}
	function previewImage(source) {
		const key = source.path !== "" ? "p:" + source.path : "u:" + source.url;
		if (previewImages.has(key)) {
			const kept = previewImages.get(key);
			previewImages.delete(key);
			previewImages.set(key, kept);
			return kept;
		}
		const loaded = loadSource(source, { maxSize: 768 });
		previewImages.set(key, loaded);
		while (previewImages.size > 4) {
			const oldest = previewImages.keys().next().value;
			releasePreview(previewImages.get(oldest));
			previewImages.delete(oldest);
		}
		return loaded;
	}
	try {
		if (ctx.Disposing && typeof ctx.Disposing.Connect === "function") {
			ctx.Disposing.Connect(() => {
				for (const id of previewImages.values()) {
					releasePreview(id);
				}
				previewImages.clear();
			});
		}
	} catch (e) {
		// older host: the window's images go with the plugin
	}

	// A source descriptor {path} or {url}: links load directly with Images.Load.
	function loadSource(source, opts) {
		const cache = options && options.wallCache;
		if (cache) {
			return cache.loadSource(images, source, opts);
		}
		const path = typeof source.path === "string" ? source.path : "";
		return path !== "" ? images.LoadWorkspace(path, opts) : images.Load(source.url, opts);
	}

	// The active project directory, from App.Route() via init.js.
	function currentDir() {
		return options && typeof options.routeDirectory === "function" ? options.routeDirectory() : "";
	}

	// The wallpaper that applies now: this project's own entry, else the default.
	function effective() {
		return Prefs.effectiveWall(prefs.Get(), currentDir());
	}

	// A host text field per menu: one editor drawn in the panel and on the page at once takes no
	// typing in either. Created once so typing survives redraws; set() keeps the two alike.
	function editorPair(text) {
		const pair = { panel: ctx.CreateEditor(text), page: ctx.CreateEditor(text) };
		pair.set = (value) => {
			for (const mode of ["panel", "page"]) {
				if (pair[mode].Text() !== value) {
					pair[mode].SetText(value);
				}
			}
		};
		pair.onChange = (run) => {
			pair.panel.Changed.Connect(run);
			pair.page.Changed.Connect(run);
		};
		return pair;
	}
	const urlEditor = editorPair(String(prefs.Get().wallUrl || ""));

	function folderName(dir) {
		const found = /([^/\\]+)[/\\]*$/.exec(String(dir));
		return found !== null ? found[1] : String(dir);
	}

	function t(key, args) {
		return i18n.T(key, args);
	}

	// Host-owned text fields for the logo colour and the logo text. Changed fires after each
	// edit; the prefs are only written once the value is usable (valid hex, any text).
	const initial = Prefs.resolve(prefs.Get());
	const logoColorEditor = editorPair(initial.logoColor);
	const logoTextColorEditor = editorPair(initial.logoTextColor);
	const logoTextEditor = editorPair(initial.logoText);
	function hexChanged(key, editor) {
		editor.onChange((value) => {
			const text = String(value ?? "").trim();
			if (!Prefs.validHex(text)) {
				return;
			}
			const next = text.toLowerCase();
			if (Prefs.resolve(prefs.Get())[key] !== next) {
				editor.set(text);
				actions.setColor(key, next);
			}
		});
	}
	hexChanged("logoColor", logoColorEditor);
	hexChanged("logoTextColor", logoTextColorEditor);
	logoTextEditor.onChange((value) => {
		const text = String(value ?? "");
		if (Prefs.resolve(prefs.Get()).logoText !== text) {
			actions.set("logoText", text);
			logoTextEditor.set(text);
		}
	});

	// Native slider. onChange fires while dragging; actions.set persists the value, redraws
	// the views and pushes the live uniform block to the window shader (zero rebuilds).
	function slider(view, key, min, max) {
		// A key saved before it existed falls back to its default, not to the minimum.
		const stored = key === "frost" ? Prefs.frostOf(prefs.Get()) : Prefs.toNumber(prefs.Get()[key]) ?? Prefs.toNumber(Prefs.DEFAULTS[key]);
		const value = Prefs.clamp(stored === null ? min : stored, min, max);
		const track = ui.slider({
			key: "mp-slider-" + key,
			grow: 1,
			value: value,
			min: min,
			max: max,
			step: 1,
			size: "small",
			onChange: (event) => {
				const next = Prefs.toNumber(event.numberValue);
				if (next === null) {
					return;
				}
				const snapped = Prefs.clamp(next, min, max);
				const current = Prefs.toNumber(prefs.Get()[key]);
				if (current === null || Math.abs(snapped - current) > 1e-6) {
					actions.set(key, snapped);
				}
			},
		});
		// The value has its own column, so every track in a list is the same length.
		return ui.row({ grow: 1, shrink: true, minW: 0, gap: 6, align: "center" }, [track, ui.row({ w: 28, justify: "end" }, [ui.text(String(Math.round(value)), VALUE)])]);
	}

	// Labelled segmented control: the host's ui.segmented with showLabels draws each label.
	function textSegmented(view, key, choices, current, onPick) {
		const items = [];
		for (const option of choices) {
			items.push({ id: option[0], label: option[1], key: key + "-" + option[0] });
		}
		return ui.segmented({
			key: key,
			w: "full",
			items: items,
			value: current,
			showLabels: true,
			onChange: (event) => {
				const id = event.value;
				if (typeof id === "string") {
					onPick(id);
				}
			},
		});
	}

	// One control on one line. The page uses the app's settings row (its id is what settings search
	// reveals); the panel puts a fixed label column beside the control and the text in a tooltip.
	function line(mode, id, title, description, control) {
		if (mode === "page") {
			return ui.settingsRow({ key: id, id: id, title: title, description: description || undefined }, ui.row({ w: CONTROL_W, justify: "end", align: "center" }, [control]));
		}
		return ui.row({ key: id, w: "full", h: 32, gap: 10, align: "center", help: description || undefined, helpSide: "left" }, [
			ui.row({ w: LABEL_W }, [ui.text(title, LABEL)]),
			ui.row({ grow: 1, shrink: true, minW: 0, justify: "end", align: "center" }, [control]),
		]);
	}

	// A control that needs the full width, under its title.
	function wide(mode, id, title, description, content, action) {
		if (mode === "page") {
			return ui.col({ key: id + "-wide", w: "full", pb: 14 }, [ui.settingsRow({ key: id, id: id, title: title, description: description || undefined }, action), content]);
		}
		return ui.col({ key: id, w: "full", gap: 8, py: 4 }, [
			action ? ui.row({ w: "full", h: 20, align: "center" }, [ui.row({ grow: 1 }, [ui.text(title, LABEL)]), action]) : ui.text(title, LABEL),
			content,
		]);
	}

	function toggle(key, label, checked, onPick) {
		return ui.switch({
			key: key,
			checked: checked,
			label: label,
			onChange: (event) => {
				if (typeof event.checked === "boolean") {
					onPick(event.checked);
				}
			},
		});
	}

	// Cards on the page, plain groups split by a hairline in the panel.
	function groups(mode, list) {
		const shown = list.filter(Boolean).map((g) => ({ title: g.title, rows: g.rows.filter(Boolean) })).filter((g) => g.rows.length > 0);
		if (mode === "page") {
			return shown.map((g) => ui.settingsList({ title: g.title }, g.rows));
		}
		const out = [];
		shown.forEach((g, i) => {
			if (i > 0) {
				out.push(ui.divider());
			}
			out.push(ui.col({ w: "full", gap: 2 }, g.rows));
		});
		return out;
	}

	// ----- state helpers (call inside render so theme and Shaders reads register) -----

	function statusKey() {
		const ts = options.themeState();
		if (!effect.supported()) {
			return "unsupported";
		}
		const shader = effect.status();
		if (shader === "missing") {
			return "unsupported";
		}
		if (shader === "failed") {
			return "failed";
		}
		if (!ts.ours) {
			return "theme";
		}
		if (!ts.dark) {
			return "light";
		}
		if (prefs.Get().on === false) {
			return "off";
		}
		if (shader === "pending") {
			return "pending";
		}
		const src = effective();
		if (src.path === "" && src.url === "") {
			// A theme of Signal already fills the page: nothing is missing.
			return effect.lit() ? "active" : "noWallpaper";
		}
		const image = effect.imageStatus();
		if (src.path === "" && src.url !== "" && image === "failed") {
			return "linkFailed";
		}
		if (image !== "loaded") {
			return "waiting";
		}
		return "active";
	}

	function statusColor(key) {
		if (key === "active") {
			return "status-success";
		}
		if (key === "failed" || key === "unsupported") {
			return "status-danger";
		}
		if (key === "linkFailed") {
			return "status-warning";
		}
		if (key === "pending" || key === "off") {
			return "text-weak";
		}
		return "status-warning";
	}

	// The one line that says why the effect is not showing, with its fix when there is one.
	function notice() {
		const key = statusKey();
		if (key === "active" || key === "off") {
			return null;
		}
		const ts = options.themeState();
		const fix = key === "light" && ts.ours && actions.canUseDarkScheme();
		const openSettingsPage = () => {
			try {
				ctx.GetService("Popover").Close();
			} catch (e) {
				// older host: no popover to close
			}
			try {
				layout.OpenSettings();
			} catch (e) {
				// older host: no settings page without an id
			}
		};
		return ui.row({ key: "mp-notice", w: "full", gap: 10, px: 10, py: 8, radius: 8, fill: "surface-2", align: "center" }, [
			ui.text(t("status." + key), { size: 12, color: statusColor(key), wrap: true, lineHeight: 17, grow: 1, shrink: true, minW: 0 }),
			fix ? ui.button({ key: "mp-use-dark", text: t("theme.useDark"), variant: "neutral", size: "small", onPress: actions.useDarkScheme }) : null,
			key === "theme" ? ui.button({ key: "mp-theme-settings", text: t("theme.openSettings"), variant: "neutral", size: "small", onPress: openSettingsPage }) : null,
		]);
	}

	// ----- wallpaper -----

	// Which picture is being edited: the one for every project or this project's own. Local.
	let scopeOwn = false;
	let linkOpen = false;
	let linkBad = false; // the last link was refused: said under the field

	function closeLink() {
		linkBad = false;
		linkOpen = false;
		changed.Fire();
	}

	function preview(source, h, mode) {
		const has = source.path !== "" || source.url !== "";
		const image = has ? previewImage(source) : null;
		const state = image !== null && image !== undefined ? images.State(image) : null;
		const status = !has ? "empty" : image === null || image === undefined ? "failed" : state != null ? String(state.status ?? "") : "";
		if (status === "empty" || status === "failed" || status === "loading") {
			const inside =
				status === "loading"
					? [ui.loader({ size: 16 })]
					: [ui.col({ gap: 8, align: "center" }, [ui.icon("photo", { size: 20, color: "icon-weak" }), ui.text(t(status === "failed" ? "wallpaper.failed" : "wallpaper.empty"), NOTE)])];
			return ui.box({ key: "mp-preview", w: "full", h: h, radius: 10, fill: "surface-2", border: "border-weak", center: true }, inside);
		}
		const picture = ui.image({ image: image, w: "full", h: h, fit: "cover", radius: 6, fadeIn: true });
		if (mode === "panel") {
			return ui.box({ key: "mp-preview", w: "full", h: h }, [picture]);
		}
		return ui.row({ key: "mp-preview", w: "full", h: h }, [
			ui.box({ w: 3, h: h, fill: ui.hex(PREVIEW_MARKS[0]) }),
			ui.box({ grow: 1, minW: 0, h: h }, [picture]),
			ui.box({ w: 3, h: h, fill: ui.hex(PREVIEW_MARKS[1]) }),
		]);
	}

	function wallpaperBlock(mode) {
		const p = prefs.Get();
		// A session without a project runs in a scratch folder named by a UUID: nothing to keep there.
		const dir = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(folderName(currentDir())) ? "" : currentDir();
		const own = dir !== "" && scopeOwn;
		const entry = own ? Prefs.projectEntry(p, dir) : null;
		const source = own && entry !== null ? { path: entry.path, name: entry.name, bytes: entry.bytes, url: entry.url } : Prefs.effectiveWall(p, "");
		const has = source.path !== "" || source.url !== "";
		const inherits = own && entry === null;
		const canRemove = own ? entry !== null : has;
		const caption = inherits ? t("wallpaper.project.usesDefault") : has ? source.name || source.url : t("wallpaper.hintFormats");
		const nodes = [];
		if (dir !== "") {
			nodes.push(
				textSegmented(null, "mp-scope", [["all", t("wallpaper.scope.all")], ["own", t("wallpaper.scope.own")]], own ? "own" : "all", (id) => {
					scopeOwn = id === "own";
					closeLink();
				}),
			);
		}
		nodes.push(preview(source, mode === "page" ? 260 : 164, mode));
		if (linkOpen) {
			const apply = () => {
				if (actions.applyWallUrl(urlEditor[mode].Text(), own ? dir : "")) {
					closeLink();
				} else {
					linkBad = true;
					changed.Fire();
				}
			};
			nodes.push(
				ui.row({ key: "mp-link", w: "full", gap: 6, align: "center" }, [
					ui.field({ key: "mp-wall-url", grow: 1, size: "small", editor: urlEditor[mode], placeholder: t("wallpaper.urlPlaceholder"), onSubmit: apply }),
					ui.button({ key: "mp-wall-apply", text: t("wallpaper.apply"), variant: "neutral", size: "small", onPress: apply }),
					ui.iconButton({ key: "mp-link-cancel", icon: "close", variant: "ghost", size: "small", label: t("wallpaper.cancel"), help: t("wallpaper.cancel"), onPress: closeLink }),
				]),
			);
			if (linkBad) {
				nodes.push(ui.text(t("wallpaper.badUrl"), { size: 12, color: "status-warning", wrap: true }));
			}
		} else {
			nodes.push(
				ui.row({ key: "mp-wall-bar", w: "full", gap: 4, align: "center" }, [
					ui.text(caption, { size: 12, color: "text-weak", noWrap: true, truncate: true, grow: 1, shrink: true, minW: 0 }),
					canRemove
						? ui.iconButton({
								key: "mp-wall-remove",
								icon: "trash",
								variant: "ghost",
								size: "small",
								label: t(own ? "wallpaper.project.useDefault" : "wallpaper.remove"),
								help: t(own ? "wallpaper.project.useDefault" : "wallpaper.remove"),
								onPress: () => (own ? actions.removeProjectWallpaper(dir) : actions.removeWallpaper()),
							})
						: null,
					ui.iconButton({
						key: "mp-wall-link",
						icon: "link",
						variant: "ghost",
						size: "small",
						label: t("wallpaper.useLink"),
						help: t("wallpaper.useLink"),
						onPress: () => {
							urlEditor.set(inherits ? "" : source.url);
							linkOpen = true;
							changed.Fire();
						},
					}),
					ui.button({
						key: "mp-wall-choose",
						text: t(has && !inherits ? "wallpaper.replace" : "wallpaper.choose"),
						variant: "neutral",
						size: "small",
						help: t("wallpaper.chooseHint"),
						onPress: () => (own ? actions.chooseProjectWallpaper(dir) : actions.chooseWallpaper()),
					}),
				]),
			);
		}
		return ui.col({ key: "mp-wall", w: "full", gap: 10, py: mode === "page" ? 14 : 0 }, nodes);
	}

	// Projects that have their own wallpaper. Page only; hidden when there are none.
	function projectRows() {
		const p = prefs.Get();
		return Object.keys(p.projectWalls || {})
			.sort()
			.map((dir) => {
				const entry = Prefs.projectEntry(p, dir);
				if (entry === null) {
					return null;
				}
				return ui.settingsRow(
					{ key: "mp-project-" + dir, id: "mp-project-" + dir, title: folderName(dir), description: entry.name || entry.path || entry.url },
					ui.iconButton({
						key: "mp-project-remove-" + dir,
						icon: "trash",
						variant: "ghost",
						size: "small",
						label: t("wallpaper.project.useDefault"),
						help: t("wallpaper.project.useDefault"),
						onPress: () => actions.removeProjectWallpaper(dir),
					}),
				);
			});
	}

	// In the panel, how the picture is treated sits right under it; on the page it is with the glass.
	function wallpaperGroups(view, mode) {
		if (mode === "page") {
			return [{ title: t("section.wallpaper"), rows: [wallpaperBlock(mode)] }, { title: t("wallpaper.projects.title"), rows: projectRows() }];
		}
		const row = (name, max) => line(mode, "mp-" + name, t("slider." + name + ".title"), t("slider." + name + ".description"), slider(view, name, 0, max));
		// Without a photo, Frosted and Dim have nothing to act on.
		const wall = effective();
		const photo = wall.path !== "" || wall.url !== "";
		return [
			{ rows: [wallpaperBlock(mode)] },
			{
				rows: [
					photo ? row("frost", Prefs.SECTION_LIMIT) : null,
					photo ? row("dim", Prefs.SECTION_LIMIT) : null,
				],
			},
		];
	}

	// ----- glass -----

	function presetControl(view) {
		return textSegmented(view, "mp-preset-pick", Prefs.PRESET_IDS.map((id) => [id, t("preset." + id)]), Prefs.activePreset(prefs.Get()), (id) => actions.applyPreset(id));
	}

	// The window behind the quick panel shows each change as it is made. There, Frosted and Dim are under the
	// picture (Wallpaper tab). The fades need Settings or a dialog open to be seen: only the page has them.
	function glassGroups(view, mode, target) {
		const row = (id, name, control) => line(mode, id, t("slider." + name + ".title"), t("slider." + name + ".description"), control);
		const preset = mode === "page" ? wide(mode, "mp-preset", t("preset.title"), t("preset.description"), presetControl(view)) : ui.col({ key: "mp-preset", w: "full", pb: 4 }, [presetControl(view)]);
		const main = {
			title: t("section.effect"),
			rows: [
				preset,
				mode === "page" ? row("mp-frost", "frost", slider(view, "frost", 0, Prefs.SECTION_LIMIT)) : null,
				mode === "page" ? row("mp-dim", "dim", slider(view, "dim", 0, Prefs.SECTION_LIMIT)) : null,
			],
		};
		return [
			main,
			{
				title: t("section.zones"),
				rows: [
					row("mp-sidebar", "sidebar", slider(view, "sidebar", 0, Prefs.SECTION_LIMIT)),
					row("mp-chat", "chat", slider(view, "chat", 0, Prefs.SECTION_LIMIT)),
					row("mp-side", "side", slider(view, "side", 0, Prefs.SECTION_LIMIT)),
					row("mp-pages", "pages", slider(view, "pages", 0, Prefs.SECTION_LIMIT)),
					row("mp-composer", "composer", slider(view, "composer", 0, Prefs.SECTION_LIMIT)),
					row("mp-adapt", "adapt", slider(view, "adapt", 0, Prefs.SECTION_LIMIT)),
				],
			},
			// The light does nothing without Signal. The search still finds it.
			effect.signalHere() || target === "mp-light"
				? {
						title: t("section.signal"),
						rows: [
							row("mp-light", "light", slider(view, "light", 0, Prefs.SECTION_LIMIT)),
						],
					}
				: null,
			mode === "page"
				? {
						title: t("section.reduce"),
						rows: [
							line(mode, "mp-reduce-settings", t("reduce.settings.title"), t("reduce.settings.description"), slider(view, "reduceSettings", 0, Prefs.SECTION_LIMIT)),
							line(mode, "mp-reduce-dialogs", t("reduce.dialogs.title"), t("reduce.dialogs.description"), slider(view, "reduceDialogs", 0, Prefs.SECTION_LIMIT)),
						],
					}
				: null,
		];
	}

	// ----- logo -----

	// Which colour keys show the full palette. Local to this window.
	const morePalette = {};

	function colorRow(mode, id, title, editor, key) {
		const open = morePalette[key] === true;
		const label = t(open ? "logo.palette.hide" : "logo.palette.show");
		const more = ui.button({
			key: "mp-more-" + key,
			text: label,
			variant: "ghost-muted",
			size: "small",
			onPress: () => {
				morePalette[key] = !open;
				changed.Fire();
			},
		});
		return wide(mode, id, title, null, colorControl(mode, editor, key), more);
	}

	function colorControl(mode, editor, key) {
		const current = String(Prefs.resolve(prefs.Get())[key] || "").toLowerCase();
		const pick = (hex) => {
			editor.set(hex);
			actions.setColor(key, hex);
		};
		const dot = (hex, where) =>
			ui.box({
				key: "mp-dot-" + where + "-" + key + "-" + hex,
				w: 20,
				h: 20,
				radius: 10,
				fill: ui.hex(hex),
				selected: hex === current,
				border: hex === current ? "surface-1" : "border-weak",
				borderWidth: hex === current ? 2 : 1,
				outline: hex === current ? "text-strong" : undefined,
				outlineWidth: hex === current ? 1.5 : undefined,
				role: "button",
				label: hex,
				focusable: true,
				cursor: "pointer",
				onPress: () => pick(hex),
			});
		const open = morePalette[key] === true;
		const quick = COLORS.includes(current) ? COLORS : [current].concat(COLORS.slice(0, -1));
		const nodes = open ? [] : [ui.row({ gap: 7, align: "center" }, quick.map((hex) => dot(hex, "quick")))];
		if (open) {
			PALETTE.forEach((row, r) => nodes.push(ui.row({ key: "mp-dots-" + key + "-" + r, gap: 7 }, row.map((hex) => dot(hex, "all")))));
			nodes.push(ui.field({ key: "mp-field-" + key, w: 120, editor: editor[mode], placeholder: "#rrggbb", size: "small", mono: true }));
		}
		return ui.col({ w: "full", gap: 6 }, nodes);
	}

	// Styles as tiles that show their own colour. "Custom" appears once values were set by hand, so
	// looking at another style's name never hides that there is a mix of one's own.
	function styleTiles() {
		const p = Prefs.resolve(prefs.Get());
		const current = Prefs.activeLogoStyle(p);
		const tile = (id, color, opacity, picked, onPress) =>
			ui.row(
				{
					key: "mp-style-" + id,
					h: 38,
					px: 10,
					gap: 8,
					align: "center",
					radius: 8,
					fill: picked ? "surface-3" : "surface-2",
					hover: "surface-3",
					border: picked ? "text-weak" : "border-weak",
					role: "button",
					label: t("logo.style." + id),
					focusable: true,
					onPress: onPress,
				},
				[
					ui.box({ w: 12, h: 14, radius: 2, border: ui.hex(color), borderWidth: 3, opacity: Math.max(opacity / 100, 0.35) }),
					ui.text(t("logo.style." + id), { size: 12, color: picked ? "text-strong" : "text-base", noWrap: true, truncate: true, shrink: true, minW: 0 }),
				],
			);
		const tiles = Prefs.LOGO_STYLE_IDS.map((id) => {
			const style = Prefs.LOGO_STYLES[id];
			return tile(id, style.logoColor || "#6b6e76", style.logoOpacity ?? 100, current === id, () => actions.applyLogoStyle(id));
		});
		if (Prefs.hasCustomLogo(p)) {
			tiles.push(tile("custom", p.logoColor, p.logoOpacity, current === "", () => actions.set("logoOn", true)));
		}
		return ui.box({ w: "full", cols: 3, gap: 6 }, tiles);
	}

	function logoGroups(view, mode, target) {
		const p = Prefs.resolve(prefs.Get());
		// Only the rows whose title does not say it all carry a description.
		const row = (id, name, control, described) => line(mode, id, t("logo." + name + ".title"), described ? t("logo." + name + ".description") : null, control);
		const wanted = String(target || "");
		// Controls that would change nothing stay out of the way until they apply.
		const logoShown = p.logoOn || ["mp-logo-color", "mp-logo-opacity", "mp-logo-wall"].includes(wanted);
		const textShown = p.logoText.trim() !== "" || wanted.startsWith("mp-logo-text-");
		const logo = [wide(mode, "mp-logo-style", t("logo.style.title"), t("logo.style.description"), styleTiles())];
		if (logoShown) {
			logo.push(
				colorRow(mode, "mp-logo-color", t("logo.color.title"), logoColorEditor, "logoColor"),
				row("mp-logo-opacity", "opacity", slider(view, "logoOpacity", 0, Prefs.SECTION_LIMIT)),
				row("mp-logo-wall", "wall", slider(view, "logoWall", 0, Prefs.SECTION_LIMIT), true),
			);
		}
		const text = [
			wide(
				mode,
				"mp-logo-text",
				t("logo.text.title"),
				t("logo.text.description"),
				ui.field({ key: "mp-field-logo-text", w: "full", editor: logoTextEditor[mode], placeholder: t("logo.text.placeholder"), size: "small" }),
			),
		];
		if (textShown) {
			text.push(
				colorRow(mode, "mp-logo-text-color", t("logo.textColor.title"), logoTextColorEditor, "logoTextColor"),
				row("mp-logo-text-size", "textSize", slider(view, "logoTextSize", 10, 64)),
				row("mp-logo-text-position", "textY", slider(view, "logoTextY", 0, Prefs.SECTION_LIMIT), true),
				row("mp-logo-text-opacity", "textOpacity", slider(view, "logoTextOpacity", 0, Prefs.SECTION_LIMIT)),
				row("mp-logo-text-wall", "textWall", slider(view, "logoTextWall", 0, Prefs.SECTION_LIMIT), true),
				row("mp-logo-text-tracking", "textTracking", slider(view, "logoTextTracking", 0, 20)),
				wide(
					mode,
					"mp-logo-text-weight",
					t("logo.textWeight.title"),
					null,
					textSegmented(view, "mp-weight", ["regular", "medium", "semibold", "bold"].map((id) => [id, t("logo.weight." + id)]), p.logoTextWeight, (id) => actions.set("logoTextWeight", id)),
				),
				line(mode, "mp-logo-text-upper", t("logo.textUpper.title"), null, toggle("mp-upper", t("logo.textUpper.title"), p.logoTextUpper, (on) => actions.set("logoTextUpper", on))),
			);
		}
		return [
			{ title: t("section.logo"), rows: logo },
			{ title: t("section.logoText"), rows: text },
		];
	}

	// ----- quick panel -----

	let tab = "wallpaper";

	// No view.Memo here or on the page: host text fields inside a memoized subtree draw stale text
	// and do not take typing.
	function panel(view, _props) {
		const popover = ctx.GetService("Popover");
		const on = prefs.Get().on !== false;
		const body = tab === "glass" ? groups("panel", glassGroups(view, "panel")) : tab === "logo" ? groups("panel", logoGroups(view, "panel")) : groups("panel", wallpaperGroups(view, "panel"));
		// The host draws no card around plugin popovers, so Minimal Pond draws its own frame. A fixed
		// height keeps the tabs still; the middle column grows and scrolls.
		const ts = options.themeState();
		const marked = ts.ours && ts.dark;
		const frame = (nodes) =>
			ui.row({ key: "mp-panel", w: 348, h: 440, shrink: true, minH: 0, align: "stretch", fill: marked ? ui.hex(PANEL_MARKS[0]) : "surface-1", radius: 12, border: "border-weak", shadow: "floating", clip: true }, [
				ui.col({ grow: 1, minW: 0, h: "full", minH: 0 }, nodes),
				ui.box({ w: 12, h: "full", fill: marked ? ui.hex(PANEL_MARKS[1]) : "surface-1" }),
			]);
		return frame([
			ui.row({ w: "full", h: 44, pl: 14, gap: 10, align: "center" }, [
				ui.text(t("plugin.title"), { size: 13, weight: "medium", color: "text-strong", grow: 1, noWrap: true, truncate: true }),
				toggle("mp-switch-pop", t("switch.title"), on, actions.setOn),
				ui.iconButton({
					key: "mp-pop-settings",
					icon: "settings-gear",
					variant: "ghost",
					size: "small",
					label: t("panel.settings"),
					help: t("panel.settings"),
					onPress: () => {
						popover.Close();
						layout.OpenSettings("minimal-pond");
					},
				}),
			]),
			ui.row({ w: "full", pl: 14, pr: 2 }, [
				ui.tabs({
					key: "mp-tabs",
					w: "full",
					variant: "underline",
					size: "small",
					value: tab,
					items: [["wallpaper", "section.wallpaper"], ["glass", "section.effect"], ["logo", "section.logo"]].map((pair) => ({ id: pair[0], label: t(pair[1]) })),
					onChange: (event) => {
						if (typeof event.value === "string") {
							tab = event.value;
							changed.Fire();
						}
					},
				}),
			]),
			ui.row({ w: "full", pl: 14, pr: 2 }, [ui.divider()]),
			ui.col({ key: "mp-pop-scroll-" + tab, w: "full", grow: 1, minH: 0, scrollY: true }, [ui.col({ w: "full", pl: 14, pr: 2, py: 12, gap: 10 }, [notice()].concat(body).filter(Boolean))]),
		]);
	}

	// ----- settings page -----

	function settings(view, props) {
		const on = prefs.Get().on !== false;
		const target = props && props.target;
		const list = [
			notice(),
			ui.settingsList({}, [
				ui.settingsRow({ key: "mp-on", id: "mp-on", title: t("switch.title"), description: t("switch.description") }, toggle("mp-switch-set", t("switch.title"), on, actions.setOn)),
				ui.settingsRow(
					{ key: "mp-titlebar", id: "mp-titlebar", title: t("titlebar.title"), description: t("titlebar.description") },
					toggle("mp-titlebar-switch", t("titlebar.title"), prefs.Get().titlebar !== false, (value) => actions.set("titlebar", value)),
				),
			]),
		];
		return ui.col({ w: "full", gap: 24 }, list.concat(groups("page", wallpaperGroups(view, "page").concat(glassGroups(view, "page", target), logoGroups(view, "page", target)))).filter(Boolean));
	}

	function entries() {
		return [
			["mp-on", "switch.title"],
			["mp-titlebar", "titlebar.title"],
			["mp-preset", "preset.title"],
			["mp-frost", "slider.frost.title"],
			["mp-dim", "slider.dim.title"],
			["mp-sidebar", "slider.sidebar.title"],
			["mp-chat", "slider.chat.title"],
			["mp-side", "slider.side.title"],
			["mp-pages", "slider.pages.title"],
			["mp-composer", "slider.composer.title"],
			["mp-adapt", "slider.adapt.title"],
			["mp-light", "slider.light.title"],
			["mp-reduce-settings", "reduce.settings.title"],
			["mp-reduce-dialogs", "reduce.dialogs.title"],
			["mp-logo-style", "logo.style.title"],
			["mp-logo-color", "logo.color.title"],
			["mp-logo-text", "logo.text.title"],
			["mp-logo-text-color", "logo.textColor.title"],
			["mp-logo-text-weight", "logo.textWeight.title"],
		].map((pair) => ({ id: pair[0], title: t(pair[1]) }));
	}

	M.panel = panel;
	M.settings = settings;
	M.entries = entries;
	return M;
}

// Text above the logo, drawn from the composer.before slot on the new-session screen. The slot
// sits right above the composer; the text is pinned upwards from there by logoTextY (0 = just
// above the composer, 100 = well above the logo). A window.overlay slot is not used: it takes the
// keyboard away from every text field in the window.
M.LIFT_MAX = 260;
// While the effect runs the text is drawn in the shader's key colour (shader.js mp_text_key) and
// the shader paints it with the chosen colour, opacity and wallpaper; otherwise it is drawn as is.
M.TEXT_KEY = "#ff00fe";
M.overlayText = function (p, keyed) {
	const raw = String(p.logoText ?? "");
	if (raw.trim() === "") {
		return null;
	}
	const text = p.logoTextUpper === true ? raw.toUpperCase() : raw;
	const size = Prefs.toNumber(p.logoTextSize) ?? Prefs.DEFAULTS.logoTextSize;
	const y = Prefs.toNumber(p.logoTextY) ?? Prefs.DEFAULTS.logoTextY;
	const color = Prefs.validHex(p.logoTextColor) ? p.logoTextColor : Prefs.DEFAULTS.logoTextColor;
	const lift = (M.LIFT_MAX * y) / 100 + size * 1.4;
	const style = {
		size: size,
		color: ui.hex(keyed === true ? M.TEXT_KEY : color),
		// OpenCode draws "sans" and "mono" both in OpenMono, so no typeface choice is offered.
		mono: true,
		weight: p.logoTextWeight || "medium",
		tracking: Prefs.toNumber(p.logoTextTracking) ?? 0,
		noWrap: true,
	};
	const inner = { pin: { top: -lift, left: 0, right: 0 }, justify: "center" };
	if (keyed !== true) {
		inner.opacity = (Prefs.toNumber(p.logoTextOpacity) ?? 100) / 100;
	}
	return ui.row({ key: "mp-logo-text", w: "full", h: 0 }, [ui.row(inner, [ui.text(text, style)])]);
};

M.new = create;

module.exports = M;
