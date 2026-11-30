import { OS, toast } from "../state.js";

const PILLARS = [
	["all", "Semua (85)"],
	["video", "Video & Motion (18)"],
	["antigravity", "Antigravity Native (11)"],
	["swe", "SWE Architect (17)"],
	["anti-slop", "Anti-Slop & SAST (12)"],
	["browser", "Browser Gratis (12)"],
	["cloud-qa", "Cloud & QA (15)"],
];

export function mountStoreApp(container, payload) {
	let pillar = "all";
	let query = payload?.query || "";

	container.innerHTML = `
		<div class="app-split">
			<aside class="app-sidebar" id="storeSidebar">
				<div class="side-label">Kategori Stack</div>
			</aside>
			<div class="app-main">
				<div class="app-toolbar">
					<input class="os-input" id="storeSearch" style="flex:1;" type="search" placeholder="Cari dari 85 repositori terverifikasi (ffmpeg, ponytail, playwright, unslop)..." />
					<span id="storeCount" style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-dim);">85 repo</span>
				</div>
				<div class="store-list" id="storeList"></div>
			</div>
		</div>
	`;

	const sidebar = container.querySelector("#storeSidebar");
	const searchInput = container.querySelector("#storeSearch");
	const listEl = container.querySelector("#storeList");
	const countEl = container.querySelector("#storeCount");
	searchInput.value = query;

	function renderSidebar() {
		for (const b of sidebar.querySelectorAll(".side-btn")) {
			b.remove();
		}
		for (const [slug, label] of PILLARS) {
			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = `side-btn ${pillar === slug ? "is-active" : ""}`;
			btn.textContent = label;
			btn.addEventListener("click", () => {
				pillar = slug;
				renderSidebar();
				renderList();
			});
			sidebar.appendChild(btn);
		}
	}

	function renderList() {
		const q = query.trim().toLowerCase();
		const filtered = OS.catalog.filter((r) => {
			if (pillar !== "all" && r.pillar_slug !== pillar) return false;
			if (q) {
				const hay =
					`${r.full_name} ${r.summary} ${r.type} ${r.install_command}`.toLowerCase();
				if (!hay.includes(q)) return false;
			}
			return true;
		});

		countEl.textContent = `${filtered.length} repo`;
		listEl.innerHTML = "";

		for (const r of filtered) {
			const card = document.createElement("article");
			card.className = "store-card";

			const head = document.createElement("div");
			head.style.display = "flex";
			head.style.justifyContent = "space-between";
			head.style.gap = "8px";

			const link = document.createElement("a");
			link.className = "store-title";
			link.href = r.url;
			link.target = "_blank";
			link.rel = "noopener noreferrer";
			link.textContent = r.full_name;

			const stars = document.createElement("span");
			stars.style.fontFamily = "var(--font-mono)";
			stars.style.fontSize = "11px";
			stars.style.color = "var(--text-dim)";
			stars.textContent = `★ ${r.stars >= 1000 ? `${(r.stars / 1000).toFixed(1)}k` : r.stars}`;
			head.append(link, stars);

			const desc = document.createElement("div");
			desc.style.fontSize = "12px";
			desc.style.color = "var(--text-dim)";
			desc.style.flex = "1";
			desc.textContent = r.summary;

			const cmd = document.createElement("div");
			cmd.className = "store-cmd";
			cmd.title = r.install_command;
			cmd.textContent = r.install_command;

			const actions = document.createElement("div");
			actions.style.display = "flex";
			actions.style.gap = "6px";

			const btnCopy = document.createElement("button");
			btnCopy.type = "button";
			btnCopy.className = "os-btn";
			btnCopy.textContent = "Salin";
			btnCopy.addEventListener("click", async () => {
				await navigator.clipboard.writeText(r.install_command);
				toast(`Disalin: ${r.install_command}`);
			});

			const btnQueue = document.createElement("button");
			btnQueue.type = "button";
			btnQueue.className = "os-btn is-primary";
			btnQueue.textContent = "Antrekan ke Antigravity";
			btnQueue.addEventListener("click", async () => {
				if (OS.mode !== "cloud") {
					return toast(
						"Buka kunci Cloud Session untuk mengirim antrean ke Antigravity.",
					);
				}
				const res = await fetch("/api/yuki", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						action: "order",
						type: "task",
						projectName: "global",
						spec: `Pasang / integrasikan ${r.full_name} (${r.install_command})`,
					}),
				});
				const d = await res.json();
				toast(d.ok ? `${r.full_name} masuk antrean Antigravity!` : d.error);
			});

			actions.append(btnCopy, btnQueue);
			card.append(head, desc, cmd, actions);
			listEl.appendChild(card);
		}
	}

	searchInput.addEventListener("input", () => {
		query = searchInput.value;
		renderList();
	});

	renderSidebar();
	renderList();

	return {
		onPayload(next) {
			if (next?.query !== undefined) {
				query = next.query;
				searchInput.value = query;
				renderList();
			}
		},
	};
}
