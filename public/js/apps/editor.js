import { OS, toast, writeFsNode } from "../state.js";

function renderSafeMarkdown(container, md) {
	container.innerHTML = "";
	const lines = String(md || "").split("\n");
	for (const line of lines) {
		if (line.startsWith("# ")) {
			const h = document.createElement("h2");
			h.style.margin = "0 0 10px";
			h.textContent = line.slice(2);
			container.appendChild(h);
		} else if (line.startsWith("## ")) {
			const h = document.createElement("h3");
			h.style.margin = "14px 0 6px";
			h.textContent = line.slice(3);
			container.appendChild(h);
		} else if (line.startsWith("- ")) {
			const p = document.createElement("div");
			p.style.paddingLeft = "12px";
			p.textContent = `• ${line.slice(2)}`;
			container.appendChild(p);
		} else {
			const p = document.createElement("p");
			p.style.margin = "0 0 8px";
			p.textContent = line;
			container.appendChild(p);
		}
	}
}

export function mountEditorApp(container, payload) {
	const openPaths = ["/Home/Welcome.md"];
	let activePath = payload?.path || "/Home/Welcome.md";
	if (!openPaths.includes(activePath)) openPaths.push(activePath);
	let previewMode = false;
	const drafts = new Map();

	container.innerHTML = `
		<div class="app-main">
			<div class="app-toolbar">
				<div class="editor-tabs" id="editorTabs"></div>
				<div style="display:flex;gap:6px;align-items:center;">
					<button type="button" class="os-btn" id="btnTogglePreview">Pratinjau</button>
					<button type="button" class="os-btn is-primary" id="btnSaveDoc">Simpan (Ctrl+S)</button>
				</div>
			</div>
			<textarea class="editor-area" id="editorTextarea" spellcheck="false"></textarea>
			<div class="editor-preview" id="editorPreview" style="display:none;"></div>
		</div>
	`;

	const tabsEl = container.querySelector("#editorTabs");
	const textarea = container.querySelector("#editorTextarea");
	const previewEl = container.querySelector("#editorPreview");
	const btnPreview = container.querySelector("#btnTogglePreview");

	function getContent(path) {
		if (drafts.has(path)) return drafts.get(path);
		const node = OS.fsNodes.find((n) => n.path === path);
		return node?.content ?? "";
	}

	function render() {
		tabsEl.innerHTML = "";
		for (const p of openPaths) {
			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = `editor-tab ${p === activePath ? "is-active" : ""}`;
			btn.textContent = p.split("/").pop() || p;
			btn.title = p;
			btn.addEventListener("click", () => {
				activePath = p;
				render();
			});
			tabsEl.appendChild(btn);
		}

		const val = getContent(activePath);
		textarea.value = val;
		if (previewMode) {
			textarea.style.display = "none";
			previewEl.style.display = "block";
			renderSafeMarkdown(previewEl, val);
			btnPreview.textContent = "Edit Kode";
		} else {
			textarea.style.display = "block";
			previewEl.style.display = "none";
			btnPreview.textContent = "Pratinjau";
		}
	}

	async function saveCurrent() {
		try {
			await writeFsNode({
				path: activePath,
				kind: "file",
				content: textarea.value,
			});
			drafts.delete(activePath);
			toast(
				`Tersimpan ke ${OS.mode === "cloud" ? "Cloud Firestore" : "Lokal"}: ${activePath}`,
			);
		} catch (err) {
			toast(err.message);
		}
	}

	textarea.addEventListener("input", () => {
		drafts.set(activePath, textarea.value);
	});

	textarea.addEventListener("keydown", (e) => {
		if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
			e.preventDefault();
			saveCurrent();
		}
	});

	btnPreview.addEventListener("click", () => {
		previewMode = !previewMode;
		render();
	});

	container.querySelector("#btnSaveDoc").addEventListener("click", saveCurrent);

	render();

	return {
		onPayload(next) {
			if (next?.path) {
				if (!openPaths.includes(next.path)) openPaths.push(next.path);
				activePath = next.path;
				previewMode = false;
				render();
			}
		},
	};
}
