import { OS, refreshYukiData, toast, writeFsNode } from "../state.js";

export function mountTerminalApp(container) {
	let activeTab = "yuki"; // "yuki" | "shell"

	container.innerHTML = `
		<div class="app-main">
			<div class="app-toolbar">
				<div style="display:flex;gap:6px;">
					<button type="button" class="os-btn is-primary" id="tabBtnYuki">Yuki Chat</button>
					<button type="button" class="os-btn" id="tabBtnShell">Antigravity Terminal</button>
				</div>
				<span id="yukiSyncBadge" style="font-family:var(--font-mono);font-size:11px;color:var(--text-dim);"></span>
			</div>

			<!-- Yuki Chat View -->
			<div id="paneYuki" style="display:flex;flex-direction:column;flex:1;min-height:0;">
				<div class="yuki-chat-stream" id="yukiStream"></div>
				<form style="display:flex;gap:8px;padding:10px 12px;border-top:1px solid var(--separator);" id="yukiForm">
					<input class="os-input" id="yukiInput" style="flex:1;" type="text" autocomplete="off" placeholder="Chat santai ke Yuki atau minta buat proyek baru..." />
					<button type="submit" class="os-btn is-primary" id="btnYukiSend">Kirim</button>
				</form>
			</div>

			<!-- Antigravity Shell View -->
			<div id="paneShell" style="display:none;flex-direction:column;flex:1;min-height:0;">
				<div class="term-log" id="termLog"></div>
				<form class="term-input-row" id="termForm">
					<span style="color:#58a6ff;font-family:var(--font-mono);font-weight:700;">lordos@cloud:~$</span>
					<input class="term-input" id="termInput" type="text" autocomplete="off" spellcheck="false" placeholder="ketik 'help' untuk daftar perintah..." />
				</form>
			</div>
		</div>
	`;

	const paneYuki = container.querySelector("#paneYuki");
	const paneShell = container.querySelector("#paneShell");
	const tabBtnYuki = container.querySelector("#tabBtnYuki");
	const tabBtnShell = container.querySelector("#tabBtnShell");
	const yukiStream = container.querySelector("#yukiStream");
	const termLog = container.querySelector("#termLog");
	const syncBadge = container.querySelector("#yukiSyncBadge");

	function switchTab(next) {
		activeTab = next;
		const isYuki = activeTab === "yuki";
		paneYuki.style.display = isYuki ? "flex" : "none";
		paneShell.style.display = isYuki ? "none" : "flex";
		tabBtnYuki.classList.toggle("is-primary", isYuki);
		tabBtnShell.classList.toggle("is-primary", !isYuki);
	}

	function appendYukiBubble(role, text) {
		const div = document.createElement("div");
		div.className = `yuki-msg ${role === "user" ? "is-user" : "is-yuki"}`;
		div.textContent = text;
		yukiStream.appendChild(div);
		yukiStream.scrollTop = yukiStream.scrollHeight;
	}

	function appendTerm(text, kind = "") {
		const line = document.createElement("div");
		line.className = `term-line ${kind}`;
		line.textContent = text;
		termLog.appendChild(line);
		termLog.scrollTop = termLog.scrollHeight;
	}

	async function initYuki() {
		syncBadge.textContent =
			OS.mode === "cloud" ? "Cloud Firestore Sync Aktif" : "Mode Tamu Lokal";
		yukiStream.innerHTML = "";
		if (OS.mode === "cloud") {
			await refreshYukiData();
			if (OS.yukiData.messages.length > 0) {
				for (const m of OS.yukiData.messages.slice(-12)) {
					appendYukiBubble(m.role === "user" ? "user" : "yuki", m.text);
				}
				return;
			}
		}
		appendYukiBubble(
			"yuki",
			OS.mode === "cloud"
				? "Halo Eugene! Aku udah nyambung ke Cloud Firestore & semua proyek kamu di sini. Lagi mau cek apa?"
				: "Halo! Ini Mode Tamu. Kalau mau ngobrol langsung & sinkron ke proyek Antigravity kamu, buka kunci lewat Layar Kunci dulu ya.",
		);
	}

	container.querySelector("#yukiForm").addEventListener("submit", async (e) => {
		e.preventDefault();
		const input = container.querySelector("#yukiInput");
		const btn = container.querySelector("#btnYukiSend");
		const val = input.value.trim();
		if (!val) return;
		input.value = "";
		appendYukiBubble("user", val);

		if (OS.mode !== "cloud") {
			appendYukiBubble(
				"yuki",
				"Sesi masih di Mode Tamu lokal — klik Kontrol -> Kunci Layar lalu masukkan passcode buat menyalakan koneksi cloud pribadimu ya.",
			);
			return;
		}

		btn.disabled = true;
		try {
			const res = await fetch("/api/yuki", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ action: "chat", message: val }),
			});
			const data = await res.json();
			appendYukiBubble("yuki", data.reply || data.error || "Gagal membalas.");
		} catch (err) {
			appendYukiBubble("yuki", `Koneksi terputus: ${err.message}`);
		} finally {
			btn.disabled = false;
		}
	});

	appendTerm("LordOS Cloud Shell 0.8.9-web · Antigravity Bridge (Rp 0)");
	appendTerm("Ketik 'help' untuk melihat daftar perintah.\n");

	container.querySelector("#termForm").addEventListener("submit", async (e) => {
		e.preventDefault();
		const input = container.querySelector("#termInput");
		const raw = input.value.trim();
		if (!raw) return;
		input.value = "";
		appendTerm(`lordos@cloud:~$ ${raw}`, "is-cmd");

		const [cmd, ...rest] = raw.split(/\s+/);
		const arg = rest.join(" ").trim();

		switch (cmd.toLowerCase()) {
			case "help":
				appendTerm(
					[
						"Perintah tersedia:",
						"  ls [folder]                      Lihat isi folder (/Home, /Projects, /Notes)",
						"  cat <path>                       Baca isi file (contoh: cat /Home/Welcome.md)",
						"  touch <path>                     Buat file kosong baru",
						"  projects                         Lihat daftar proyek GitHub tersinkron",
						"  orders                           Lihat antrean proyek & tugas Antigravity",
						"  new-project <nama> <deskripsi>   Kirim order proyek baru ke Antigravity",
						"  stack <kata>                     Cari di 85 repositori terverifikasi",
						"  whoami                           Cek status sesi saat ini",
						"  clear                            Bersihkan layar terminal",
					].join("\n"),
				);
				break;

			case "clear":
				termLog.innerHTML = "";
				break;

			case "whoami":
				appendTerm(
					`user=${OS.user || "guest"} · mode=${OS.mode} · cost=Rp 0 (Always-Free)`,
				);
				break;

			case "ls": {
				const dir = arg || "/Home";
				const items = OS.fsNodes.filter((n) => n.parent === dir);
				if (!items.length) appendTerm(`(kosong di ${dir})`);
				else {
					appendTerm(
						items
							.map((i) => `${i.kind === "folder" ? "d" : "-"}  ${i.name}`)
							.join("\n"),
					);
				}
				break;
			}

			case "cat": {
				const f = OS.fsNodes.find((n) => n.path === arg);
				appendTerm(
					f ? f.content || "(file kosong)" : `File tidak ditemukan: ${arg}`,
				);
				break;
			}

			case "touch": {
				if (!arg.startsWith("/")) {
					appendTerm("Gunakan path lengkap, misal: touch /Notes/ide.md");
					break;
				}
				try {
					await writeFsNode({ path: arg, kind: "file", content: "" });
					appendTerm(`File dibuat: ${arg}`);
				} catch (err) {
					appendTerm(`Gagal: ${err.message}`);
				}
				break;
			}

			case "projects": {
				if (OS.mode !== "cloud") {
					appendTerm(
						"Buka kunci Cloud Session untuk membaca daftar lengkap proyek pribadimu.",
					);
					break;
				}
				await refreshYukiData();
				appendTerm(
					OS.yukiData.context?.reposSummary || "Belum ada snapshot proyek.",
					"is-yuki",
				);
				break;
			}

			case "orders": {
				if (OS.mode !== "cloud") {
					appendTerm(
						"Buka kunci Cloud Session untuk melihat antrean Antigravity.",
					);
					break;
				}
				await refreshYukiData();
				if (!OS.yukiData.orders.length) {
					appendTerm("Antrean Antigravity kosong.");
				} else {
					appendTerm(
						OS.yukiData.orders
							.map(
								(o) => `[${o.status}] ${o.id} · ${o.projectName} — ${o.spec}`,
							)
							.join("\n"),
						"is-yuki",
					);
				}
				break;
			}

			case "new-project": {
				if (OS.mode !== "cloud") {
					appendTerm(
						"Buka kunci Cloud Session dulu agar order bisa dikirim ke Antigravity.",
					);
					break;
				}
				const [projName, ...specParts] = rest;
				const spec =
					specParts.join(" ").trim() || `Buat proyek baru ${projName}`;
				if (!projName) {
					appendTerm("Contoh: new-project kasir-kopi Aplikasi POS kafe gratis");
					break;
				}
				const r = await fetch("/api/yuki", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						action: "order",
						type: "new_project",
						projectName: projName,
						spec,
					}),
				});
				const d = await r.json();
				if (d.ok) {
					toast(`Order ${projName} dikirim ke Antigravity!`);
					appendTerm(
						`Terkirim ke antrean Antigravity: ${d.order.id} (${d.order.projectName})`,
						"is-yuki",
					);
				} else {
					appendTerm(`Gagal: ${d.error}`);
				}
				break;
			}

			case "stack": {
				const q = arg.toLowerCase();
				const hits = OS.catalog
					.filter((r) =>
						`${r.full_name} ${r.summary} ${r.pillar}`.toLowerCase().includes(q),
					)
					.slice(0, 6);
				if (!hits.length) appendTerm(`Tidak ada hasil untuk "${arg}"`);
				else {
					appendTerm(
						hits
							.map(
								(h) => `• ${h.full_name} (${h.stars}★)\n  ${h.install_command}`,
							)
							.join("\n"),
					);
				}
				break;
			}

			default:
				appendTerm(`Perintah belum dikenal: ${cmd}. Ketik 'help'.`);
		}
	});

	tabBtnYuki.addEventListener("click", () => switchTab("yuki"));
	tabBtnShell.addEventListener("click", () => switchTab("shell"));

	initYuki();
	return {};
}
