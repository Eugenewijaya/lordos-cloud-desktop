import crypto from "node:crypto";
import { normalizeFsPath, validateFileContent } from "./fs-guard.js";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/datastore";

let cachedToken = { accessToken: "", expiresAt: 0 };

export const SEED_NODES = [
	{ path: "/Home", kind: "folder", content: "" },
	{ path: "/Projects", kind: "folder", content: "" },
	{ path: "/Notes", kind: "folder", content: "" },
	{
		path: "/Home/Welcome.md",
		kind: "file",
		content: `# Selamat Datang di LordOS Cloud Desktop

Komputer virtual pribadi kamu yang aktif **24/7 di Vercel (Rp 0)** dan tersinkron langsung ke **Cloud Firestore Jakarta** + **Antigravity Remote Cloud**.

## Pintasan Cepat
- **Ctrl/Cmd + K** — Buka App Launcher & Pencarian Cepat
- **Files & Editor** — Semua file yang kamu simpan di sini otomatis tersimpan ke Cloud Firestore pribadimu
- **Yuki & Terminal** — Chat santai dengan Yuki atau kirim order proyek baru langsung ke Antigravity
- **Store (85 Repos)** — Jelajahi 85 repositori terverifikasi & antrekan instalasi ke Antigravity
- **Settings** — Ganti gaya desktop **Flow** ↔ **Classic**, **Light** ↔ **Dark**, aksen warna, & wallpaper secara instan
`,
	},
	{
		path: "/Projects/Antigravity-Stack.md",
		kind: "file",
		content: `# Ringkasan Ekosistem Antigravity Kamu

- **85-Repo Stack:** https://github.com/Eugenewijaya/antigravity-autonomous-stack
- **TeleBridge (@Miss_Yuki_Antigravity_bot):** https://antigravity-telebridge.vercel.app
- **Google Drive Hub:** Antigravity Editor (shared ke evidhuang@gmail.com)
- **Aturan Biaya:** 100% Gratis (Rp 0) + Ponytail 5 Token Economy
`,
	},
	{
		path: "/Notes/Catatan-Harian.md",
		kind: "file",
		content: `# Catatan Cepat

Tulis ide fitur atau proyek baru di sini, lalu tekan **Ctrl+S** untuk menyimpan ke cloud.
`,
	},
];

function parseServiceAccount(rawJson = process.env.FIREBASE_SA_JSON) {
	if (!rawJson) return null;
	try {
		const sa = typeof rawJson === "string" ? JSON.parse(rawJson) : rawJson;
		if (!sa?.project_id || !sa?.client_email || !sa?.private_key) return null;
		return sa;
	} catch {
		return null;
	}
}

export function isFirestoreConfigured(rawJson = process.env.FIREBASE_SA_JSON) {
	return Boolean(parseServiceAccount(rawJson));
}

function base64Url(input) {
	const buf = Buffer.isBuffer(input)
		? input
		: Buffer.from(String(input), "utf8");
	return buf
		.toString("base64")
		.replace(/\+/g, "-")
		.replace(/\//g, "_")
		.replace(/=+$/g, "");
}

async function getAccessToken(sa, fetchImpl = fetch) {
	const now = Math.floor(Date.now() / 1000);
	if (cachedToken.accessToken && cachedToken.expiresAt > now + 120) {
		return cachedToken.accessToken;
	}
	const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
	const claim = base64Url(
		JSON.stringify({
			iss: sa.client_email,
			scope: SCOPE,
			aud: TOKEN_URL,
			iat: now,
			exp: now + 3600,
		}),
	);
	const signingInput = `${header}.${claim}`;
	const signer = crypto.createSign("RSA-SHA256");
	signer.update(signingInput);
	const sig = base64Url(signer.sign(sa.private_key));

	const res = await fetchImpl(TOKEN_URL, {
		method: "POST",
		headers: { "Content-Type": "application/x-www-form-urlencoded" },
		body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${signingInput}.${sig}`,
	});
	const data = await res.json();
	if (!res.ok || !data.access_token) {
		throw new Error(data.error_description || `OAuth failed (${res.status})`);
	}
	cachedToken = {
		accessToken: data.access_token,
		expiresAt: now + (data.expires_in || 3600),
	};
	return cachedToken.accessToken;
}

export function toFsValue(val) {
	if (val === null || val === undefined) return { nullValue: null };
	if (typeof val === "boolean") return { booleanValue: val };
	if (typeof val === "number") {
		return Number.isInteger(val)
			? { integerValue: String(val) }
			: { doubleValue: val };
	}
	if (typeof val === "string") return { stringValue: val };
	if (Array.isArray(val)) return { arrayValue: { values: val.map(toFsValue) } };
	if (typeof val === "object") {
		const fields = {};
		for (const [k, v] of Object.entries(val)) {
			if (v !== undefined) fields[k] = toFsValue(v);
		}
		return { mapValue: { fields } };
	}
	return { stringValue: String(val) };
}

export function fromFsValue(v) {
	if (!v || typeof v !== "object") return null;
	if ("stringValue" in v) return v.stringValue;
	if ("integerValue" in v) return Number(v.integerValue);
	if ("doubleValue" in v) return Number(v.doubleValue);
	if ("booleanValue" in v) return Boolean(v.booleanValue);
	if ("nullValue" in v) return null;
	if ("timestampValue" in v) return v.timestampValue;
	if ("arrayValue" in v) return (v.arrayValue.values || []).map(fromFsValue);
	if ("mapValue" in v) {
		const out = {};
		for (const [k, fv] of Object.entries(v.mapValue.fields || {})) {
			out[k] = fromFsValue(fv);
		}
		return out;
	}
	return null;
}

function docFromResponse(doc) {
	if (!doc?.fields) return null;
	const out = {};
	for (const [k, v] of Object.entries(doc.fields)) {
		out[k] = fromFsValue(v);
	}
	if (doc.name) out._id = doc.name.split("/").pop();
	return out;
}

export async function fsRequest(
	path,
	{ method = "GET", body = null, saRaw, fetchImpl = fetch } = {},
) {
	const sa = parseServiceAccount(saRaw);
	if (!sa) return null;
	const token = await getAccessToken(sa, fetchImpl);
	const base = `https://firestore.googleapis.com/v1/projects/${sa.project_id}/databases/(default)/documents`;
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), 5500);
	try {
		const res = await fetchImpl(`${base}/${path}`, {
			method,
			headers: {
				Authorization: `Bearer ${token}`,
				...(body ? { "Content-Type": "application/json" } : {}),
			},
			...(body ? { body: JSON.stringify(body) } : {}),
			signal: controller.signal,
		});
		if (res.status === 404) return null;
		if (!res.ok) throw new Error(`Firestore HTTP ${res.status}`);
		if (res.status === 204) return {};
		const txt = await res.text();
		return txt ? JSON.parse(txt) : {};
	} finally {
		clearTimeout(timer);
	}
}

export async function saveCloudNode(
	{ path, kind = "file", content = "" },
	opts = {},
) {
	const norm = normalizeFsPath(path);
	if (!norm.valid || norm.path === "/") {
		throw new Error(norm.error || "Path root tidak dapat ditimpa.");
	}
	const val = validateFileContent(kind === "folder" ? "" : content);
	if (!val.valid) throw new Error(val.error);

	const nowIso = new Date().toISOString();
	const record = {
		path: norm.path,
		parent: norm.parent,
		name: norm.name,
		kind: kind === "folder" ? "folder" : "file",
		content: val.content,
		size: val.size,
		updatedAt: nowIso,
	};

	await fsRequest(`lordos_fs/${norm.docId}`, {
		...opts,
		method: "PATCH",
		body: {
			fields: Object.fromEntries(
				Object.entries(record).map(([k, v]) => [k, toFsValue(v)]),
			),
		},
	});
	return record;
}

export async function listCloudNodes(opts = {}) {
	const res = await fsRequest("lordos_fs?pageSize=200", opts);
	let items = (res?.documents || []).map(docFromResponse).filter(Boolean);
	if (items.length === 0) {
		items = [];
		for (const seed of SEED_NODES) {
			const created = await saveCloudNode(seed, opts);
			items.push(created);
		}
	}
	return items.sort((a, b) => {
		if (a.kind !== b.kind) return a.kind === "folder" ? -1 : 1;
		return String(a.path).localeCompare(String(b.path));
	});
}

export async function deleteCloudNode(targetPath, opts = {}) {
	const norm = normalizeFsPath(targetPath);
	if (!norm.valid || norm.path === "/") {
		throw new Error(norm.error || "Root tidak dapat dihapus.");
	}
	const all = await listCloudNodes(opts);
	const toDelete = all.filter(
		(n) => n.path === norm.path || n.path.startsWith(`${norm.path}/`),
	);
	for (const item of toDelete) {
		const itemNorm = normalizeFsPath(item.path);
		if (itemNorm.valid) {
			await fsRequest(`lordos_fs/${itemNorm.docId}`, {
				...opts,
				method: "DELETE",
			});
		}
	}
	return toDelete.length;
}

export async function loadGlobalContext(opts = {}) {
	const doc = await fsRequest("yuki_context/global", opts);
	return docFromResponse(doc);
}

export async function loadChatHistory(chatId = "lordos-desktop", opts = {}) {
	const safeId = String(chatId).replace(/[^A-Za-z0-9_-]/g, "_");
	const doc = await fsRequest(`yuki_chats/${safeId}`, opts);
	const parsed = docFromResponse(doc);
	return Array.isArray(parsed?.messages) ? parsed.messages : [];
}

export async function appendChatTurn(
	chatId = "lordos-desktop",
	userText = "",
	yukiText = "",
	opts = {},
) {
	const safeId = String(chatId).replace(/[^A-Za-z0-9_-]/g, "_");
	const existing = await loadChatHistory(safeId, opts);
	const nowIso = new Date().toISOString();
	const updated = [
		...existing,
		{ role: "user", text: String(userText).slice(0, 1000), at: nowIso },
		{ role: "yuki", text: String(yukiText).slice(0, 1500), at: nowIso },
	].slice(-24);
	await fsRequest(`yuki_chats/${safeId}`, {
		...opts,
		method: "PATCH",
		body: {
			fields: {
				chatId: toFsValue(safeId),
				updatedAt: toFsValue(nowIso),
				messages: toFsValue(updated),
			},
		},
	});
}

export async function listOrders(limit = 10, opts = {}) {
	const res = await fsRequest(`yuki_orders?pageSize=${limit}`, opts);
	return (res?.documents || [])
		.map(docFromResponse)
		.filter(Boolean)
		.sort((a, b) =>
			String(b.createdAt || "").localeCompare(String(a.createdAt || "")),
		);
}

export async function createOrder(order, opts = {}) {
	const id = `ord_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`;
	const nowIso = new Date().toISOString();
	const record = {
		id,
		type: order.type || "new_project",
		projectName: String(order.projectName || "proyek-baru").slice(0, 80),
		spec: String(order.spec || "").slice(0, 1200),
		recommendedModel: String(order.recommendedModel || "Sonnet / Pro"),
		chatId: "lordos-desktop",
		status: "queued",
		createdAt: nowIso,
		updatedAt: nowIso,
	};
	await fsRequest(`yuki_orders/${id}`, {
		...opts,
		method: "PATCH",
		body: {
			fields: Object.fromEntries(
				Object.entries(record).map(([k, v]) => [k, toFsValue(v)]),
			),
		},
	});
	return record;
}
