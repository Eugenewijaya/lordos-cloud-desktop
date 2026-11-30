const DEFAULT_GUEST_FS = [
	{
		path: "/Home",
		parent: "/",
		name: "Home",
		kind: "folder",
		content: "",
		size: 0,
	},
	{
		path: "/Projects",
		parent: "/",
		name: "Projects",
		kind: "folder",
		content: "",
		size: 0,
	},
	{
		path: "/Notes",
		parent: "/",
		name: "Notes",
		kind: "folder",
		content: "",
		size: 0,
	},
	{
		path: "/Home/Welcome.md",
		parent: "/Home",
		name: "Welcome.md",
		kind: "file",
		content:
			"# Selamat Datang di LordOS Cloud Desktop\n\nAnda sedang di **Mode Tamu** (file disimpan lokal di browser Anda).\nBuka kunci lewat **Layar Kunci Greeter** untuk menyinkronkan file langsung ke **Cloud Firestore Jakarta** & **Antigravity**.\n",
		size: 215,
	},
];

export const OS = {
	mode: "locked", // "locked" | "cloud" | "guest"
	user: null,
	fsNodes: [],
	catalog: [],
	yukiData: { context: {}, orders: [], messages: [] },
	listeners: new Set(),
	prefs: {
		theme: "light",
		style: "flow",
		accent: "azul",
		wallpaper: "ocean",
	},
};

export function subscribe(fn) {
	OS.listeners.add(fn);
	return () => OS.listeners.delete(fn);
}

export function emitChange() {
	for (const fn of OS.listeners) fn();
}

export function toast(msg) {
	const el = document.getElementById("osToast");
	if (!el) return;
	el.textContent = msg;
	el.classList.add("is-visible");
	clearTimeout(toast._t);
	toast._t = setTimeout(() => el.classList.remove("is-visible"), 2800);
}

export function loadPrefs() {
	try {
		const raw = localStorage.getItem("lordos_prefs");
		if (raw) Object.assign(OS.prefs, JSON.parse(raw));
	} catch {
		// ignore
	}
	applyPrefs();
}

export function updatePrefs(patch) {
	Object.assign(OS.prefs, patch);
	try {
		localStorage.setItem("lordos_prefs", JSON.stringify(OS.prefs));
	} catch {
		// ignore
	}
	applyPrefs();
	emitChange();
}

export function applyPrefs() {
	const root = document.documentElement;
	root.dataset.theme = OS.prefs.theme;
	root.dataset.style = OS.prefs.style;
	root.dataset.accent = OS.prefs.accent;
	root.dataset.wallpaper = OS.prefs.wallpaper;
}

function splitPath(fullPath) {
	const clean = String(fullPath || "")
		.trim()
		.replace(/\/+/g, "/")
		.replace(/\/$/, "");
	const idx = clean.lastIndexOf("/");
	return {
		path: clean,
		parent: idx <= 0 ? "/" : clean.slice(0, idx),
		name: clean.slice(idx + 1),
	};
}

function saveGuestStorage() {
	try {
		localStorage.setItem("lordos_guest_fs", JSON.stringify(OS.fsNodes));
	} catch {
		// ignore
	}
}

export async function refreshFilesystem() {
	if (OS.mode === "cloud") {
		const res = await fetch("/api/fs");
		const data = await res.json();
		if (!res.ok || !data.ok)
			throw new Error(data.error || "Gagal memuat Cloud FS");
		OS.fsNodes = data.nodes || [];
	} else {
		try {
			const saved = localStorage.getItem("lordos_guest_fs");
			OS.fsNodes = saved
				? JSON.parse(saved)
				: structuredClone(DEFAULT_GUEST_FS);
		} catch {
			OS.fsNodes = structuredClone(DEFAULT_GUEST_FS);
		}
	}
	emitChange();
	return OS.fsNodes;
}

export async function writeFsNode({ path, kind = "file", content = "" }) {
	const meta = splitPath(path);
	if (!meta.name || meta.name.includes("..")) {
		throw new Error("Nama file/folder tidak valid.");
	}

	if (OS.mode === "cloud") {
		const res = await fetch("/api/fs", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ action: "save", path: meta.path, kind, content }),
		});
		const data = await res.json();
		if (!res.ok || !data.ok)
			throw new Error(data.error || "Gagal menyimpan ke Cloud FS");
		await refreshFilesystem();
		return data.node;
	}

	const node = {
		path: meta.path,
		parent: meta.parent,
		name: meta.name,
		kind,
		content: kind === "folder" ? "" : String(content),
		size: kind === "folder" ? 0 : new Blob([String(content)]).size,
		updatedAt: new Date().toISOString(),
	};
	const idx = OS.fsNodes.findIndex((n) => n.path === meta.path);
	if (idx >= 0) OS.fsNodes[idx] = node;
	else OS.fsNodes.push(node);
	saveGuestStorage();
	emitChange();
	return node;
}

export async function renameFsNode(fromPath, toPath) {
	const toMeta = splitPath(toPath);
	if (!toMeta.name || toMeta.name.includes("..")) {
		throw new Error("Nama baru tidak valid.");
	}
	if (OS.mode === "cloud") {
		const res = await fetch("/api/fs", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ action: "rename", fromPath, toPath: toMeta.path }),
		});
		const data = await res.json();
		if (!res.ok || !data.ok)
			throw new Error(data.error || "Gagal mengubah nama");
		OS.fsNodes = data.nodes || [];
		emitChange();
		return;
	}

	const target = OS.fsNodes.find((n) => n.path === fromPath);
	if (!target) throw new Error("Item tidak ditemukan.");
	target.path = toMeta.path;
	target.parent = toMeta.parent;
	target.name = toMeta.name;
	for (const child of OS.fsNodes) {
		if (child.path.startsWith(`${fromPath}/`)) {
			const moved = splitPath(
				`${toMeta.path}${child.path.slice(fromPath.length)}`,
			);
			child.path = moved.path;
			child.parent = moved.parent;
		}
	}
	saveGuestStorage();
	emitChange();
}

export async function removeFsNode(targetPath) {
	if (OS.mode === "cloud") {
		const res = await fetch("/api/fs", {
			method: "DELETE",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ path: targetPath }),
		});
		const data = await res.json();
		if (!res.ok || !data.ok) throw new Error(data.error || "Gagal menghapus");
		await refreshFilesystem();
		return;
	}
	OS.fsNodes = OS.fsNodes.filter(
		(n) => n.path !== targetPath && !n.path.startsWith(`${targetPath}/`),
	);
	saveGuestStorage();
	emitChange();
}

export async function refreshYukiData() {
	if (OS.mode !== "cloud") return OS.yukiData;
	try {
		const res = await fetch("/api/yuki");
		const data = await res.json();
		if (res.ok && data.ok) {
			OS.yukiData = {
				context: data.context || {},
				orders: data.orders || [],
				messages: data.messages || [],
			};
			emitChange();
		}
	} catch {
		// ignore transient errors
	}
	return OS.yukiData;
}
