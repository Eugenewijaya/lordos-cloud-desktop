import { OS, refreshYukiData } from "../state.js";

export function mountSysInfoApp(container) {
	container.innerHTML = `
		<div class="settings-pane">
			<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
				<div>
					<h2 style="margin:0;font-size:18px;">LordOS Cloud Desktop · 0.8.9-web</h2>
					<div style="color:var(--text-dim);font-size:12.5px;margin-top:2px;">
						Diadaptasi dari arsitektur tema resmi <code>lordbasex/LordOS</code> di atas Vercel Serverless + Cloud Firestore Jakarta
					</div>
				</div>
			</div>

			<div class="kv-grid" id="sysKvGrid"></div>

			<div class="setting-card">
				<strong>Snapshot Ekosistem Antigravity Remote Cloud</strong>
				<pre id="sysContextPre" style="margin:0;white-space:pre-wrap;font-family:var(--font-mono);font-size:11.5px;color:var(--text-dim);max-height:220px;overflow-y:auto;">Memuat status...</pre>
			</div>
		</div>
	`;

	const kvGrid = container.querySelector("#sysKvGrid");
	const pre = container.querySelector("#sysContextPre");

	async function load() {
		let health = { region: "local", cloudConfigured: {} };
		try {
			const res = await fetch("/api/health");
			health = await res.json();
		} catch {
			// ignore
		}
		if (OS.mode === "cloud") {
			await refreshYukiData();
		}

		const cards = [
			[
				"Mode Sesi",
				OS.mode === "cloud" ? "Cloud Unlocked (Eugene)" : "Mode Tamu Lokal",
			],
			["Gaya Desktop", `${OS.prefs.style.toUpperCase()} (${OS.prefs.theme})`],
			["Vercel Region", health.region || "edge"],
			[
				"Database Cloud",
				health.cloudConfigured?.firestore
					? "Firestore asia-southeast2"
					: "Offline",
			],
			["File Tersimpan", `${OS.fsNodes.length} item`],
			["Biaya Berjalan", "Rp 0 (Always-Free)"],
		];

		kvGrid.innerHTML = "";
		for (const [k, v] of cards) {
			const box = document.createElement("div");
			box.className = "kv-box";
			const l = document.createElement("div");
			l.className = "kv-label";
			l.textContent = k;
			const val = document.createElement("div");
			val.className = "kv-val";
			val.textContent = v;
			box.append(l, val);
			kvGrid.appendChild(box);
		}

		if (OS.mode === "cloud" && OS.yukiData.context?.vmSummary) {
			pre.textContent = `${OS.yukiData.context.vmSummary}\n\n${OS.yukiData.context.reposSummary || ""}`;
		} else {
			pre.textContent =
				"Buka kunci sesi pribadi di Layar Kunci Greeter untuk melihat ringkasan lengkap 35 repositori GitHub (termasuk private) dan indeks Google Drive Anda.";
		}
	}

	load();
	return {};
}
