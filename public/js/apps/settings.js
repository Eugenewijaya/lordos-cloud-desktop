import { OS, subscribe, updatePrefs } from "../state.js";

const ACCENTS = [
	["azul", "#0a84ff", "Azul"],
	["verde", "#30d158", "Verde"],
	["naranja", "#ff9f0a", "Naranja"],
	["rosa", "#ff375f", "Rosa"],
	["grafito", "#8e8e93", "Grafito"],
];

const WALLPAPERS = [
	["ocean", "Ocean"],
	["alpine", "Alpine"],
	["sunset", "Sunset"],
	["graphite", "Graphite"],
];

export function mountSettingsApp(container, _payload, onLock) {
	container.innerHTML = `
		<div class="settings-pane">
			<div class="setting-card">
				<strong>Gaya Desktop (Live Switch Tanpa Restart)</strong>
				<div style="display:flex;gap:8px;flex-wrap:wrap;">
					<button type="button" class="os-btn" data-style-opt="flow">Flow (Menu Bar + Glass Dock)</button>
					<button type="button" class="os-btn" data-style-opt="classic">Classic (Taskbar + Start Menu)</button>
				</div>
			</div>

			<div class="setting-card">
				<strong>Mode Tampilan</strong>
				<div style="display:flex;gap:8px;flex-wrap:wrap;">
					<button type="button" class="os-btn" data-theme-opt="light">Light</button>
					<button type="button" class="os-btn" data-theme-opt="dark">Dark</button>
				</div>
			</div>

			<div class="setting-card">
				<strong>Warna Aksen LordOS</strong>
				<div class="swatch-row" id="accentRow"></div>
			</div>

			<div class="setting-card">
				<strong>Wallpaper Atmosferik</strong>
				<div style="display:flex;gap:8px;flex-wrap:wrap;" id="wallRow"></div>
			</div>

			<div class="setting-card">
				<strong>Keamanan &amp; Sesi Cloud</strong>
				<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
					<span id="settingsSessionDesc" style="font-size:12.5px;color:var(--text-dim);"></span>
					<button type="button" class="os-btn is-danger" id="btnSettingsLock">Kunci Layar / Keluar Sesi</button>
				</div>
			</div>
		</div>
	`;

	const accentRow = container.querySelector("#accentRow");
	const wallRow = container.querySelector("#wallRow");

	for (const [id, hex, label] of ACCENTS) {
		const b = document.createElement("button");
		b.type = "button";
		b.className = "accent-swatch";
		b.dataset.accentId = id;
		b.style.background = hex;
		b.title = label;
		b.setAttribute("aria-label", `Aksen ${label}`);
		b.addEventListener("click", () => updatePrefs({ accent: id }));
		accentRow.appendChild(b);
	}

	for (const [id, label] of WALLPAPERS) {
		const b = document.createElement("button");
		b.type = "button";
		b.className = "os-btn";
		b.dataset.wallId = id;
		b.textContent = label;
		b.addEventListener("click", () => updatePrefs({ wallpaper: id }));
		wallRow.appendChild(b);
	}

	container.querySelectorAll("[data-style-opt]").forEach((btn) => {
		btn.addEventListener("click", () =>
			updatePrefs({ style: btn.dataset.styleOpt }),
		);
	});

	container.querySelectorAll("[data-theme-opt]").forEach((btn) => {
		btn.addEventListener("click", () =>
			updatePrefs({ theme: btn.dataset.themeOpt }),
		);
	});

	container
		.querySelector("#btnSettingsLock")
		.addEventListener("click", () => onLock?.());

	function syncActive() {
		container.querySelectorAll("[data-style-opt]").forEach((b) => {
			b.classList.toggle("is-primary", b.dataset.styleOpt === OS.prefs.style);
		});
		container.querySelectorAll("[data-theme-opt]").forEach((b) => {
			b.classList.toggle("is-primary", b.dataset.themeOpt === OS.prefs.theme);
		});
		accentRow.querySelectorAll(".accent-swatch").forEach((b) => {
			b.classList.toggle("is-active", b.dataset.accentId === OS.prefs.accent);
		});
		wallRow.querySelectorAll("[data-wall-id]").forEach((b) => {
			b.classList.toggle("is-primary", b.dataset.wallId === OS.prefs.wallpaper);
		});
		container.querySelector("#settingsSessionDesc").textContent =
			OS.mode === "cloud"
				? "Terhubung ke Cloud Firestore pribadi (Eugene Wijaya)"
				: "Mode Tamu Lokal — kunci layar untuk masuk dengan passcode cloud.";
	}

	const unsub = subscribe(syncActive);
	syncActive();
	return { cleanup: unsub };
}
