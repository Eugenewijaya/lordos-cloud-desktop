const WINDOWS = new Map();
const APP_REGISTRY = new Map();
let topZ = 20;
let onShellSync = () => {};

export function registerApp(appDef) {
	APP_REGISTRY.set(appDef.id, appDef);
}

export function getRegisteredApps() {
	return Array.from(APP_REGISTRY.values());
}

export function setShellSyncCallback(fn) {
	onShellSync = fn;
}

export function getOpenWindows() {
	return Array.from(WINDOWS.values());
}

export function focusWindow(appId) {
	const win = WINDOWS.get(appId);
	if (!win) return;
	win.minimized = false;
	win.el.classList.remove("is-minimized");
	topZ += 1;
	win.el.style.zIndex = String(topZ);

	for (const [id, w] of WINDOWS.entries()) {
		w.focused = id === appId;
		w.el.classList.toggle("is-focused", id === appId);
	}
	const activeLabel = document.getElementById("menuActiveApp");
	if (activeLabel) activeLabel.textContent = win.title;
	onShellSync();
}

export function closeWindow(appId) {
	const win = WINDOWS.get(appId);
	if (!win) return;
	if (typeof win.cleanup === "function") win.cleanup();
	win.el.remove();
	WINDOWS.delete(appId);

	const remaining = Array.from(WINDOWS.values()).filter((w) => !w.minimized);
	if (remaining.length > 0) {
		focusWindow(remaining[remaining.length - 1].id);
	} else {
		const activeLabel = document.getElementById("menuActiveApp");
		if (activeLabel) activeLabel.textContent = "Desktop";
		onShellSync();
	}
}

export function minimizeWindow(appId) {
	const win = WINDOWS.get(appId);
	if (!win) return;
	win.minimized = true;
	win.focused = false;
	win.el.classList.add("is-minimized");
	win.el.classList.remove("is-focused");
	onShellSync();
}

export function toggleMaximize(appId) {
	const win = WINDOWS.get(appId);
	if (!win) return;
	win.maximized = !win.maximized;
	win.el.classList.toggle("is-maximized", win.maximized);
	focusWindow(appId);
}

export function openApp(appId, launchPayload = null) {
	const app = APP_REGISTRY.get(appId);
	if (!app) return;

	if (WINDOWS.has(appId)) {
		const existing = WINDOWS.get(appId);
		focusWindow(appId);
		if (launchPayload && typeof existing.onPayload === "function") {
			existing.onPayload(launchPayload);
		}
		return;
	}

	const stage = document.getElementById("workspaceStage");
	const stageRect = stage.getBoundingClientRect();
	const [defW, defH] = app.size || [760, 500];
	const offset = (WINDOWS.size % 5) * 26;
	const width = Math.min(defW, Math.max(320, stageRect.width - 28));
	const height = Math.min(defH, Math.max(240, stageRect.height - 90));
	const left = Math.max(
		12,
		Math.round((stageRect.width - width) / 2) + offset - 30,
	);
	const top = Math.max(
		10,
		Math.round((stageRect.height - height) / 2.6) + offset - 20,
	);

	const winEl = document.createElement("section");
	winEl.className = "os-window";
	winEl.dataset.app = appId;
	winEl.style.setProperty("--win-w", `${width}px`);
	winEl.style.setProperty("--win-h", `${height}px`);
	winEl.style.setProperty("--win-x", `${left}px`);
	winEl.style.setProperty("--win-y", `${top}px`);

	const titlebar = document.createElement("header");
	titlebar.className = "win-titlebar";

	const lights = document.createElement("div");
	lights.className = "win-lights";

	const btnClose = document.createElement("button");
	btnClose.type = "button";
	btnClose.className = "win-light is-close";
	btnClose.title = "Tutup";
	btnClose.setAttribute("aria-label", `Tutup ${app.name}`);
	btnClose.addEventListener("click", (e) => {
		e.stopPropagation();
		closeWindow(appId);
	});

	const btnMin = document.createElement("button");
	btnMin.type = "button";
	btnMin.className = "win-light is-min";
	btnMin.title = "Sembunyikan";
	btnMin.setAttribute("aria-label", `Minimize ${app.name}`);
	btnMin.addEventListener("click", (e) => {
		e.stopPropagation();
		minimizeWindow(appId);
	});

	const btnMax = document.createElement("button");
	btnMax.type = "button";
	btnMax.className = "win-light is-max";
	btnMax.title = "Perbesar";
	btnMax.setAttribute("aria-label", `Maximize ${app.name}`);
	btnMax.addEventListener("click", (e) => {
		e.stopPropagation();
		toggleMaximize(appId);
	});

	lights.append(btnClose, btnMin, btnMax);

	const title = document.createElement("div");
	title.className = "win-title";
	title.textContent = app.name;

	const spacer = document.createElement("div");
	titlebar.append(lights, title, spacer);

	const body = document.createElement("div");
	body.className = "win-body";

	const resizer = document.createElement("div");
	resizer.className = "win-resize";

	winEl.append(titlebar, body, resizer);
	stage.appendChild(winEl);

	winEl.addEventListener("pointerdown", () => focusWindow(appId));
	titlebar.addEventListener("dblclick", () => toggleMaximize(appId));

	// Pointer drag
	titlebar.addEventListener("pointerdown", (e) => {
		if (e.target.closest("button") || window.innerWidth <= 768) return;
		const rec = WINDOWS.get(appId);
		if (!rec || rec.maximized) return;
		const startX = e.clientX;
		const startY = e.clientY;
		const origLeft = winEl.offsetLeft;
		const origTop = winEl.offsetTop;
		titlebar.setPointerCapture(e.pointerId);

		const onMove = (ev) => {
			const nx = Math.max(0, origLeft + (ev.clientX - startX));
			const ny = Math.max(0, origTop + (ev.clientY - startY));
			winEl.style.setProperty("--win-x", `${nx}px`);
			winEl.style.setProperty("--win-y", `${ny}px`);
		};
		const onUp = () => {
			titlebar.removeEventListener("pointermove", onMove);
			titlebar.removeEventListener("pointerup", onUp);
		};
		titlebar.addEventListener("pointermove", onMove);
		titlebar.addEventListener("pointerup", onUp);
	});

	// Corner resize
	resizer.addEventListener("pointerdown", (e) => {
		if (window.innerWidth <= 768) return;
		e.stopPropagation();
		const rec = WINDOWS.get(appId);
		if (!rec || rec.maximized) return;
		const startX = e.clientX;
		const startY = e.clientY;
		const origW = winEl.offsetWidth;
		const origH = winEl.offsetHeight;
		resizer.setPointerCapture(e.pointerId);

		const onMove = (ev) => {
			winEl.style.setProperty(
				"--win-w",
				`${Math.max(340, origW + (ev.clientX - startX))}px`,
			);
			winEl.style.setProperty(
				"--win-h",
				`${Math.max(240, origH + (ev.clientY - startY))}px`,
			);
		};
		const onUp = () => {
			resizer.removeEventListener("pointermove", onMove);
			resizer.removeEventListener("pointerup", onUp);
		};
		resizer.addEventListener("pointermove", onMove);
		resizer.addEventListener("pointerup", onUp);
	});

	const instance = app.mount(body, launchPayload) || {};
	WINDOWS.set(appId, {
		id: appId,
		title: app.name,
		el: winEl,
		minimized: false,
		maximized: false,
		focused: true,
		cleanup: instance.cleanup,
		onPayload: instance.onPayload,
	});
	focusWindow(appId);
}
