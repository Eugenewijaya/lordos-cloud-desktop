import {
	OS,
	removeFsNode,
	renameFsNode,
	subscribe,
	toast,
	writeFsNode,
} from "../state.js";
import { openApp } from "../wm.js";

function fmtSize(bytes = 0) {
	if (bytes < 1024) return `${bytes} B`;
	return `${(bytes / 1024).toFixed(1)} KB`;
}

export function mountFilesApp(container) {
	let currentDir = "/Home";
	let selectedPath = "";

	container.innerHTML = `
		<div class="app-split">
			<aside class="app-sidebar" id="filesSidebar">
				<div class="side-label">Lokasi</div>
				<button type="button" class="side-btn" data-dir="/">Root (/)</button>
				<button type="button" class="side-btn is-active" data-dir="/Home">Home</button>
				<button type="button" class="side-btn" data-dir="/Projects">Projects</button>
				<button type="button" class="side-btn" data-dir="/Notes">Notes</button>
			</aside>
			<div class="app-main">
				<div class="app-toolbar">
					<div style="display:flex;align-items:center;gap:6px;">
						<button type="button" class="os-btn" id="btnUpDir" title="Naik Folder">↑</button>
						<strong id="filesPathLabel" style="font-family:var(--font-mono);font-size:12px;">/Home</strong>
					</div>
					<div style="display:flex;flex-wrap:wrap;gap:6px;">
						<button type="button" class="os-btn is-primary" id="btnNewFile">+ File</button>
						<button type="button" class="os-btn" id="btnNewFolder">+ Folder</button>
						<button type="button" class="os-btn" id="btnUploadFile">Unggah</button>
						<button type="button" class="os-btn" id="btnRenameItem">Ubah Nama</button>
						<button type="button" class="os-btn" id="btnDownloadItem">Unduh</button>
						<button type="button" class="os-btn is-danger" id="btnDeleteItem">Hapus</button>
						<input type="file" id="hiddenFileInput" style="display:none;" />
					</div>
				</div>
				<div class="files-grid" id="filesGrid"></div>
			</div>
		</div>
	`;

	const grid = container.querySelector("#filesGrid");
	const pathLabel = container.querySelector("#filesPathLabel");

	function render() {
		pathLabel.textContent = currentDir;
		container.querySelectorAll(".side-btn[data-dir]").forEach((btn) => {
			btn.classList.toggle("is-active", btn.dataset.dir === currentDir);
		});

		const children = OS.fsNodes.filter((n) => n.parent === currentDir);
		grid.innerHTML = "";

		if (children.length === 0) {
			const empty = document.createElement("div");
			empty.style.color = "var(--text-dim)";
			empty.style.gridColumn = "1 / -1";
			empty.textContent =
				"Folder ini kosong. Klik '+ File' untuk membuat dokumen baru.";
			grid.appendChild(empty);
			return;
		}

		for (const item of children) {
			const tile = document.createElement("div");
			tile.className = `file-tile ${selectedPath === item.path ? "is-selected" : ""}`;

			const icon = document.createElement("div");
			icon.style.fontSize = "28px";
			icon.textContent = item.kind === "folder" ? "📁" : "📄";

			const name = document.createElement("div");
			name.className = "file-name";
			name.textContent = item.name;

			const meta = document.createElement("div");
			meta.className = "file-meta";
			meta.textContent = item.kind === "folder" ? "Folder" : fmtSize(item.size);

			tile.append(icon, name, meta);

			tile.addEventListener("click", () => {
				selectedPath = item.path;
				render();
			});

			tile.addEventListener("dblclick", () => {
				if (item.kind === "folder") {
					currentDir = item.path;
					selectedPath = "";
					render();
				} else {
					openApp("editor", { path: item.path });
				}
			});

			grid.appendChild(tile);
		}
	}

	container.querySelectorAll(".side-btn[data-dir]").forEach((btn) => {
		btn.addEventListener("click", () => {
			currentDir = btn.dataset.dir;
			selectedPath = "";
			render();
		});
	});

	container.querySelector("#btnUpDir").addEventListener("click", () => {
		if (currentDir === "/") return;
		const idx = currentDir.lastIndexOf("/");
		currentDir = idx <= 0 ? "/" : currentDir.slice(0, idx);
		selectedPath = "";
		render();
	});

	container.querySelector("#btnNewFile").addEventListener("click", async () => {
		const name = window.prompt(
			"Nama file baru (contoh: Catatan.md atau script.js):",
			"Dokumen-Baru.md",
		);
		if (!name) return;
		const target =
			currentDir === "/" ? `/${name.trim()}` : `${currentDir}/${name.trim()}`;
		try {
			await writeFsNode({
				path: target,
				kind: "file",
				content: `# ${name.trim()}\n`,
			});
			toast(
				`File dibuat (${OS.mode === "cloud" ? "Cloud Firestore" : "Lokal"}).`,
			);
			openApp("editor", { path: target });
		} catch (err) {
			toast(err.message);
		}
	});

	container
		.querySelector("#btnNewFolder")
		.addEventListener("click", async () => {
			const name = window.prompt("Nama folder baru:", "Folder-Baru");
			if (!name) return;
			const target =
				currentDir === "/" ? `/${name.trim()}` : `${currentDir}/${name.trim()}`;
			try {
				await writeFsNode({ path: target, kind: "folder", content: "" });
				toast("Folder dibuat.");
			} catch (err) {
				toast(err.message);
			}
		});

	container
		.querySelector("#btnRenameItem")
		.addEventListener("click", async () => {
			if (!selectedPath)
				return toast("Pilih file atau folder terlebih dahulu.");
			const cur = OS.fsNodes.find((n) => n.path === selectedPath);
			if (!cur) return;
			const nextName = window.prompt("Nama baru:", cur.name);
			if (!nextName || nextName.trim() === cur.name) return;
			const nextPath =
				cur.parent === "/"
					? `/${nextName.trim()}`
					: `${cur.parent}/${nextName.trim()}`;
			try {
				await renameFsNode(cur.path, nextPath);
				selectedPath = nextPath;
				toast("Nama berhasil diubah.");
			} catch (err) {
				toast(err.message);
			}
		});

	container.querySelector("#btnDownloadItem").addEventListener("click", () => {
		const cur = OS.fsNodes.find((n) => n.path === selectedPath);
		if (cur?.kind !== "file") return toast("Pilih sebuah file untuk diunduh.");
		const blob = new Blob([cur.content || ""], {
			type: "text/plain;charset=utf-8",
		});
		const a = document.createElement("a");
		a.href = URL.createObjectURL(blob);
		a.download = cur.name;
		a.click();
		URL.revokeObjectURL(a.href);
	});

	container
		.querySelector("#btnDeleteItem")
		.addEventListener("click", async () => {
			if (!selectedPath) return toast("Pilih item yang ingin dihapus.");
			if (!window.confirm(`Hapus ${selectedPath}?`)) return;
			try {
				await removeFsNode(selectedPath);
				selectedPath = "";
				toast("Item dihapus.");
			} catch (err) {
				toast(err.message);
			}
		});

	const fileInput = container.querySelector("#hiddenFileInput");
	container
		.querySelector("#btnUploadFile")
		.addEventListener("click", () => fileInput.click());
	fileInput.addEventListener("change", async () => {
		const file = fileInput.files?.[0];
		if (!file) return;
		try {
			const text = await file.text();
			const cleanName = file.name.replace(/[^A-Za-z0-9._ -]/g, "_");
			const target =
				currentDir === "/" ? `/${cleanName}` : `${currentDir}/${cleanName}`;
			await writeFsNode({ path: target, kind: "file", content: text });
			toast(`${cleanName} berhasil diunggah.`);
		} catch (err) {
			toast(err.message);
		} finally {
			fileInput.value = "";
		}
	});

	const unsub = subscribe(render);
	render();
	return { cleanup: unsub };
}
