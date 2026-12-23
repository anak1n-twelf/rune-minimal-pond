// Keeps copies of file wallpapers in the plugin's own store, so they show with no project open.
// Images.LoadWorkspace only reads files inside the active project: at launch, on a new session
// or in another project the wallpaper vanished. The first time an image's project is open its
// bytes are read once (Workspace.ReadBytesAsync) and saved as a data: URL; from then on
// Images.Load reads that copy, whatever project is active. One entry is kept per referenced
// file wallpaper (the default and each project override). Nothing leaves the machine.

const MAX_CACHE_BYTES = 12 * 1024 * 1024; // larger files keep the workspace-only behaviour
const RETRY_SECONDS = 3; // the image's project may open later
const B64_STEP = 3 * 87381; // about 256 KB: a multiple of 3 so no padding splits
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" };

function mimeOf(path) {
	const found = /\.([A-Za-z0-9]+)$/.exec(String(path));
	const ext = found !== null ? found[1].toLowerCase() : "";
	return MIME[ext] || "application/octet-stream";
}

function base64(bytes) {
	const n = bytes.length;
	const parts = [];
	let chunk = [];
	let i = 0;
	for (; i + 2 < n; i += 3) {
		const v = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
		chunk.push(B64[(v >> 18) & 63] + B64[(v >> 12) & 63] + B64[(v >> 6) & 63] + B64[v & 63]);
		if (chunk.length >= 4096) {
			parts.push(chunk.join(""));
			chunk = [];
		}
	}
	if (i < n) {
		const a = bytes[i];
		const b = i + 1 < n ? bytes[i + 1] : 0;
		const v = (a << 16) | (b << 8);
		chunk.push(B64[(v >> 18) & 63] + B64[(v >> 12) & 63] + (i + 1 < n ? B64[(v >> 6) & 63] : "=") + "=");
	}
	parts.push(chunk.join(""));
	return parts.join("");
}

// The same text, in slices, yielding to the host between them.
async function base64Async(bytes) {
	const n = bytes.length;
	if (n <= B64_STEP) {
		return base64(bytes);
	}
	const parts = [];
	let i = 0;
	while (i < n) {
		const end = Math.min(i + B64_STEP, n);
		const part = typeof bytes.subarray === "function" ? bytes.subarray(i, end) : bytes.slice(i, end);
		parts.push(base64(part));
		i = end;
		if (i < n) {
			await task.wait(0);
		}
	}
	return parts.join("");
}

// File paths referenced by prefs: the default wallpaper plus every project override.
function referencedPaths(p) {
	const out = {};
	if (typeof p !== "object" || p === null) {
		return out;
	}
	if (typeof p.wallPath === "string" && p.wallPath !== "") {
		out[p.wallPath] = true;
	}
	const walls = typeof p.projectWalls === "object" && p.projectWalls !== null ? p.projectWalls : null;
	if (walls !== null) {
		for (const key of Object.keys(walls)) {
			const entry = walls[key];
			if (entry !== null && typeof entry === "object" && typeof entry.path === "string" && entry.path !== "") {
				out[entry.path] = true;
			}
		}
	}
	return out;
}

const M = {};
M.base64 = base64;
M.base64Async = base64Async;
M.mimeOf = mimeOf;
M.MAX_CACHE_BYTES = MAX_CACHE_BYTES;
M.referencedPaths = referencedPaths;
M.entriesOf = function (raw) {
	if (raw === null || typeof raw !== "object") {
		return { entries: {}, migrated: false };
	}
	if (raw.entries !== null && typeof raw.entries === "object" && !Array.isArray(raw.entries)) {
		const out = {};
		for (const key of Object.keys(raw.entries)) {
			const value = raw.entries[key];
			if (key !== "" && typeof value === "string" && value.startsWith("data:")) {
				out[key] = value;
			}
		}
		return { entries: out, migrated: false };
	}
	// Old shape { path, data }: move it under entries so existing copies survive the update.
	if (typeof raw.path === "string" && raw.path !== "" && typeof raw.data === "string" && raw.data.startsWith("data:")) {
		const out = {};
		out[raw.path] = raw.data;
		return { entries: out, migrated: true };
	}
	return { entries: {}, migrated: raw.path !== undefined || raw.data !== undefined };
};

// onCached runs when a fresh copy lands, so the effect and the settings page can use it.
M.create = function (ctx, prefs, onCached) {
	const store = ctx.GetService("Store");
	const workspace = ctx.GetService("Workspace");
	const cache = store.Value("wallcache", { entries: {} });
	let disposed = false;
	const running = {}; // paths a reader loop is working on
	const skipped = {}; // paths too large or empty: not read again until forgotten

	function stored() {
		return M.entriesOf(cache.Get());
	}

	function current() {
		return stored().entries;
	}

	// The saved copy of `path` as a data: URL, or "" when there is none.
	function src(path) {
		const c = current();
		return path !== "" && typeof c[path] === "string" && c[path].startsWith("data:") ? c[path] : "";
	}

	// The image for `path`: the saved copy when there is one, else the workspace file.
	function load(images, path, opts) {
		const data = src(path);
		if (data !== "") {
			return images.Load(data, opts);
		}
		return images.LoadWorkspace(path, opts);
	}

	// A wallpaper source has either a workspace path or an https link; links load directly.
	function loadSource(images, source, opts) {
		if (source === null || typeof source !== "object") {
			return null;
		}
		const path = typeof source.path === "string" ? source.path : "";
		if (path !== "") {
			return load(images, path, opts);
		}
		const url = typeof source.url === "string" ? source.url : "";
		return url !== "" ? images.Load(url, opts) : null;
	}

	async function readOnce(path, token) {
		let bytes = null;
		try {
			bytes = await workspace.ReadBytesAsync(path);
		} catch (e) {
			bytes = null;
		}
		if (running[path] !== token) {
			return "stop";
		}
		if (bytes === null || bytes === undefined || typeof bytes.length !== "number") {
			return "retry";
		}
		if (bytes.length === 0 || bytes.length > MAX_CACHE_BYTES) {
			skipped[path] = true;
			return "skip";
		}
		const data = "data:" + mimeOf(path) + ";base64," + (await base64Async(bytes));
		if (running[path] !== token || disposed || referencedPaths(prefs.Get())[path] !== true) {
			return "stop";
		}
		const next = current();
		next[path] = data;
		cache.Set({ entries: next });
		return "done";
	}

	function startReader(path) {
		if (running[path] !== undefined) {
			return;
		}
		const token = {};
		running[path] = token;
		task.spawn(async () => {
			try {
				while (!disposed && running[path] === token && referencedPaths(prefs.Get())[path] === true) {
					const r = await readOnce(path, token);
					if (r === "done") {
						if (running[path] === token) {
							delete running[path];
							if (onCached) {
								onCached();
							}
						}
						return;
					}
					if (r === "skip" || r === "stop") {
						break;
					}
					await task.wait(RETRY_SECONDS);
				}
			} catch (e) {
				// a failed read never leaves the path marked as running
			} finally {
				if (running[path] === token) {
					delete running[path];
				}
			}
		});
	}

	// Makes sure the stored copies match the referenced wallpapers and drops the rest. Failed
	// reads keep retrying until the image's project opens.
	function ensure() {
		const refs = referencedPaths(prefs.Get());
		const info = stored();
		const old = info.entries;
		const next = {};
		let dropped = false;
		for (const key of Object.keys(old)) {
			if (refs[key] === true && typeof old[key] === "string" && old[key].startsWith("data:")) {
				next[key] = old[key];
			} else {
				dropped = true;
			}
		}
		if (info.migrated || dropped) {
			cache.Set({ entries: next });
		}
		for (const path of Object.keys(refs)) {
			if (typeof next[path] !== "string" && skipped[path] !== true) {
				startReader(path);
			}
		}
	}

	// Drops the copy of `path` and clears its skipped mark; an empty path does nothing.
	function forget(path) {
		if (typeof path !== "string" || path === "") {
			return;
		}
		delete running[path];
		delete skipped[path];
		const cur = current();
		if (typeof cur[path] === "string") {
			const next = Object.assign({}, cur);
			delete next[path];
			cache.Set({ entries: next });
		}
	}

	// Drops the copy of `path` only when prefs no longer reference it.
	function release(path) {
		if (typeof path !== "string" || path === "") {
			return;
		}
		if (referencedPaths(prefs.Get())[path] !== true) {
			forget(path);
		}
	}

	function dispose() {
		disposed = true;
		for (const key of Object.keys(running)) {
			delete running[key];
		}
	}

	return { src: src, load: load, loadSource: loadSource, ensure: ensure, forget: forget, release: release, dispose: dispose };
};

module.exports = M;
