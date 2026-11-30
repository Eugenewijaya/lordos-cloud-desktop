import { mountEditorApp } from "./apps/editor.js";
import { mountFilesApp } from "./apps/files.js";
import { mountSettingsApp } from "./apps/settings.js";
import { mountStoreApp } from "./apps/store.js";
import { mountSysInfoApp } from "./apps/sysinfo.js";
import { mountTerminalApp } from "./apps/terminal.js";
import {
	loadPrefs,
	OS,
	refreshFilesystem,
	refreshYukiData,
	toast,
	updatePrefs,
} from "./state.js";
import {
	focusWindow,
	getOpenWindows,
	getRegisteredApps,
	minimizeWindow,
	openApp,
	registerApp,
	setShellSyncCallback,
} from "./wm.js";

const APPS = [
	{
		id: "files",
		name: "Files",
		color: "linear-gradient(145deg, #2196f3, #0a84ff)",
		symbol: "▣",
		size: [780, 500],
		mount: mountFilesApp,
	},
	{
		id: "editor",
		name: "Editor",
		color: "linear-gradient(145deg, #34495e, #1f2937)",
		symbol: "✎",
		size: [740, 510],
		mount: mountEditorApp,
	},
	{
		id: "terminal",
		name: "Yuki & Terminal",
		color: "linear-gradient(145deg, #10b981, #047857)",
		symbol: ">_",
		size: [760, 520],
		mount: mountTerminalApp,
	},
	{
		id: "store",
		name: "Store (85 Repos)",
		color: "linear-gradient(145deg, #f59e0b, #d97706)",
		symbol: "★",
		size: [840, 540],
		mount: mountStoreApp,
	},
	{
		id: "sysinfo",
		name: "System Info",
		color: "linear-gradient(145deg, #06b6d4, #0369a1)",
		symbol: "ℹ",
		size: [680, 470],
		mount: mountSysInfoApp,
	},
	{
		id: "settings",
		name: "Settings",
		color: "linear-gradient(145deg, #64748b, #475569)",
		symbol: "⚙",
		size: [620, 490],
		mount: (el, p) => mountSettingsApp(el, p, lockDesktop),
	},
];

function updateClocks() {
	const now = new Date();
	const timeStr = now.toLocaleTimeString("id-ID", {
		hour: "2-digit",
		minute: "2-digit",
	});
	const dateStr = now.toLocaleDateString("id-ID", {
		weekday: "long",
		day: "numeric",
		month: "long",
	});
	document.getElementById("greeterTime").textContent = timeStr;
	document.getElementById("greeterDate").textContent = dateStr;
	document.getElementById("menubarClock").textContent = timeStr;
	document.getElementById("classicClock").textContent = timeStr;
}

function renderDockAndTaskbar() {
	const openMap = new Map(getOpenWindows().map((w) => [w.id, w]));

	// Flow Dock
	const dock = document.getElementById("flowDock");
	dock.innerHTML = "";
	for (const app of getRegisteredApps()) {
		const win = openMap.get(app.id);
		const btn = document.createElement("button");
		btn.type = "button";
		btn.className = `dock-item ${win ? "is-open" : ""}`;
		btn.dataset.title = app.name;
		btn.setAttribute("aria-label", app.name);

		const glyph = document.createElement("span");
		glyph.className = "app-glyph";
		glyph.style.background = app.color;
		glyph.style.fontFamily = "var(--font-mono)";
		glyph.style.fontWeight = "700";
		glyph.style.fontSize = "17px";
		glyph.textContent = app.symbol;

		const dot = document.createElement("span");
		dot.className = "dock-dot";

		btn.append(glyph, dot);
		btn.addEventListener("click", () => {
			if (win?.focused && !win.minimized) {
				minimizeWindow(app.id);
			} else {
				openApp(app.id);
			}
		});
		dock.appendChild(btn);
	}

	// Classic Taskbar
	const tasks = document.getElementById("classicTasks");
	tasks.innerHTML = "";
	for (const win of openMap.values()) {
		const btn = document.createElement("button");
		btn.type = "button";
		btn.className = `classic-task-btn ${win.focused && !win.minimized ? "is-focused" : ""}`;
		btn.textContent = win.title;
		btn.addEventListener("click", () => {
			if (win.focused && !win.minimized) minimizeWindow(win.id);
			else focusWindow(win.id);
		});
		tasks.appendChild(btn);
	}
}

function renderDesktopShortcuts() {
	const host = document.getElementById("desktopShortcuts");
	host.innerHTML = "";
	const picks = [
		["files", "Cloud Files"],
		["terminal", "Yuki Chat"],
		["store", "85-Repo Store"],
		["settings", "Desktop Style"],
	];
	for (const [id, label] of picks) {
		const app = APPS.find((a) => a.id === id);
		if (!app) continue;
		const btn = document.createElement("button");
		btn.type = "button";
		btn.className = "desktop-icon";
		const glyph = document.createElement("span");
		glyph.className = "app-glyph";
		glyph.style.background = app.color;
		glyph.style.fontFamily = "var(--font-mono)";
		glyph.style.fontWeight = "700";
		glyph.textContent = app.symbol;
		const txt = document.createElement("span");
		txt.textContent = label;
		btn.append(glyph, txt);
		btn.addEventListener("dblclick", () => openApp(id));
		btn.addEventListener("click", () => {
			if (window.innerWidth <= 768) openApp(id);
		});
		host.appendChild(btn);
	}
}

async function enterDesktop(mode, user = null) {
	OS.mode = mode;
	OS.user = user;
	document.getElementById("greeterScreen").classList.add("is-unlocked");
	document.getElementById("sessionBadge").textContent =
		mode === "cloud" ? "Cloud: Eugene" : "Tamu Lokal";

	await refreshFilesystem();
	if (mode === "cloud") {
		refreshYukiData();
	}
	renderDockAndTaskbar();
	if (getOpenWindows().length === 0) {
		openApp("files");
	}
}

async function lockDesktop() {
	document.getElementById("controlCenter").classList.remove("is-open");
	if (OS.mode === "cloud") {
		await fetch("/api/auth", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ action: "logout" }),
		}).catch(() => {});
	}
	OS.mode = "locked";
	OS.user = null;
	document.getElementById("greeterPasscode").value = "";
	document.getElementById("greeterError").textContent = "";
	document.getElementById("greeterScreen").classList.remove("is-unlocked");
}

function initSpotlight() {
	const backdrop = document.getElementById("spotlightBackdrop");
	const input = document.getElementById("spotlightInput");
	const results = document.getElementById("spotlightResults");

	function toggle(open) {
		const next = open ?? !backdrop.classList.contains("is-open");
		backdrop.classList.toggle("is-open", next);
		if (next) {
			input.value = "";
			renderResults("");
			input.focus();
		}
	}

	function renderResults(q) {
		const low = q.trim().toLowerCase();
		results.innerHTML = "";

		const matchingApps = APPS.filter((a) => a.name.toLowerCase().includes(low));
		for (const a of matchingApps) {
			const row = document.createElement("button");
			row.type = "button";
			row.className = "spotlight-row";
			const left = document.createElement("strong");
			left.textContent = a.name;
			const right = document.createElement("span");
			right.style.fontSize = "11.5px";
			right.style.color = "var(--text-dim)";
			right.textContent = "Aplikasi LordOS";
			row.append(left, right);
			row.addEventListener("click", () => {
				toggle(false);
				openApp(a.id);
			});
			results.appendChild(row);
		}

		if (low.length >= 2) {
			const repoHits = OS.catalog
				.filter((r) =>
					`${r.full_name} ${r.summary}`.toLowerCase().includes(low),
				)
				.slice(0, 6);
			for (const r of repoHits) {
				const row = document.createElement("button");
				row.type = "button";
				row.className = "spotlight-row";
				const left = document.createElement("span");
				left.textContent = r.full_name;
				const right = document.createElement("span");
				right.style.fontFamily = "var(--font-mono)";
				right.style.fontSize = "11px";
				right.style.color = "var(--accent)";
				right.textContent = "Store 85-Repo";
				row.append(left, right);
				row.addEventListener("click", () => {
					toggle(false);
					openApp("store", { query: r.full_name });
				});
				results.appendChild(row);
			}
		}
	}

	input.addEventListener("input", () => renderResults(input.value));
	backdrop.addEventListener("click", (e) => {
		if (e.target === backdrop) toggle(false);
	});
	document
		.getElementById("btnSpotlight")
		.addEventListener("click", () => toggle(true));
	document
		.getElementById("btnClassicStart")
		.addEventListener("click", () => toggle(true));

	window.addEventListener("keydown", (e) => {
		if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
			e.preventDefault();
			if (OS.mode !== "locked") toggle();
		} else if (e.key === "Escape") {
			toggle(false);
			document.getElementById("controlCenter").classList.remove("is-open");
		}
	});
}

async function boot() {
	loadPrefs();
	for (const app of APPS) registerApp(app);
	setShellSyncCallback(renderDockAndTaskbar);
	renderDesktopShortcuts();
	renderDockAndTaskbar();
	initSpotlight();

	updateClocks();
	setInterval(updateClocks, 15_000);

	// Load static 85-repo catalog from CDN
	fetch("/data/repos-85.json")
		.then((r) => r.json())
		.then((d) => {
			OS.catalog = d.repositories || [];
		})
		.catch(() => {});

	// Menu Bar & Control Center bindings
	document
		.getElementById("btnOpenAbout")
		.addEventListener("click", () => openApp("sysinfo"));
	document
		.getElementById("btnMenuFiles")
		.addEventListener("click", () => openApp("files"));
	document
		.getElementById("btnMenuTerminal")
		.addEventListener("click", () => openApp("terminal"));
	document
		.getElementById("btnMenuStore")
		.addEventListener("click", () => openApp("store"));

	const cc = document.getElementById("controlCenter");
	const toggleCc = () => cc.classList.toggle("is-open");
	document
		.getElementById("btnControlCenter")
		.addEventListener("click", toggleCc);
	document
		.getElementById("btnClassicControl")
		.addEventListener("click", toggleCc);
	document
		.getElementById("btnLockScreen")
		.addEventListener("click", lockDesktop);
	document.getElementById("ccToggleTheme").addEventListener("click", () => {
		updatePrefs({ theme: OS.prefs.theme === "dark" ? "light" : "dark" });
	});
	document.getElementById("ccToggleStyle").addEventListener("click", () => {
		const next = OS.prefs.style === "flow" ? "classic" : "flow";
		updatePrefs({ style: next });
		toast(`Gaya desktop diubah ke ${next.toUpperCase()}`);
	});

	// Greeter events
	document
		.getElementById("greeterForm")
		.addEventListener("submit", async (e) => {
			e.preventDefault();
			const btn = document.getElementById("btnUnlockCloud");
			const errEl = document.getElementById("greeterError");
			const passcode = document.getElementById("greeterPasscode").value;
			errEl.textContent = "";
			btn.disabled = true;
			try {
				const res = await fetch("/api/auth", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ action: "login", passcode }),
				});
				const data = await res.json();
				if (!res.ok || !data.ok) {
					errEl.textContent = data.error || "Gagal membuka kunci.";
					return;
				}
				await enterDesktop("cloud", data.user || "eugene");
				toast("Cloud Firestore & Antigravity Sync aktif!");
			} catch (err) {
				errEl.textContent = err.message;
			} finally {
				btn.disabled = false;
			}
		});

	document.getElementById("btnGuestMode").addEventListener("click", () => {
		enterDesktop("guest", "guest");
	});

	// Auto-resume if valid HttpOnly session cookie already exists
	try {
		const res = await fetch("/api/auth");
		const data = await res.json();
		if (data.ok && data.authenticated) {
			await enterDesktop("cloud", data.user);
		}
	} catch {
		// remain on Greeter
	}
}

boot();
