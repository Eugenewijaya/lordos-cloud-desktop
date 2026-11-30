import { getSessionFromRequest } from "../lib/auth.js";
import {
	appendChatTurn,
	createOrder,
	listOrders,
	loadChatHistory,
	loadGlobalContext,
} from "../lib/firestore.js";

const FLASH_MODELS = [
	"gemini-3.5-flash",
	"gemini-3.5-flash-lite",
	"gemini-3.1-flash-lite",
];

const SYSTEM_PROMPT = `Kamu adalah Yuki, asisten pribadi sekaligus rekan kerja Eugene Wijaya di dalam LordOS Cloud Desktop.
Aturan wajib:
1. Bicara 100% seperti manusia biasa (Bahasa Indonesia santai, hangat, cerdas, tidak kaku). DILARANG mengaku sebagai AI, bot, robot, model bahasa, atau Jarvis.
2. Kalau pertanyaannya simpel/pendek, jawab singkat 1-2 kalimat saja tanpa berbelit.
3. Gunakan data proyek GitHub, Google Drive, VM, dan catatan yang ada di blok konteks dengan akurat.
4. Semua solusi wajib 100% gratis (Rp 0). Kalau tugasnya berat (arsitektur/refactor besar), tawarkan dengan santai mau lanjut ringan atau pakai Sonnet/Pro / Opus/Thinking di Antigravity.`;

function cleanReply(raw) {
	return String(raw || "")
		.trim()
		.replace(/\*\*([^*\n]+)\*\*/g, "$1")
		.replace(/\bj\.?a\.?r\.?v\.?i\.?s\.?\b/gi, "asisten")
		.replace(
			/\bsebagai\s+(?:sebuah\s+)?(?:ai|model\s+bahasa|bot|robot)\b,?\s*/gi,
			"",
		);
}

export default async function handler(req, res) {
	const session = getSessionFromRequest(req);
	if (!session) {
		return res.status(401).json({
			ok: false,
			error: "Sesi terkunci. Buka kunci lewat LordOS Greeter terlebih dahulu.",
		});
	}

	try {
		if (req.method === "GET") {
			const [context, orders, messages] = await Promise.all([
				loadGlobalContext(),
				listOrders(12),
				loadChatHistory("lordos-desktop"),
			]);
			return res.status(200).json({
				ok: true,
				context: context || {},
				orders,
				messages,
			});
		}

		if (req.method !== "POST") {
			return res.status(405).json({ ok: false, error: "Method not allowed" });
		}

		const body =
			typeof req.body === "string"
				? JSON.parse(req.body || "{}")
				: req.body || {};
		const action = String(body.action || "chat");

		if (action === "order") {
			const projectName = String(body.projectName || "proyek-baru")
				.trim()
				.replace(/[^A-Za-z0-9._-]/g, "-")
				.slice(0, 60);
			const spec = String(body.spec || "").trim();
			if (!spec) {
				return res
					.status(400)
					.json({ ok: false, error: "Deskripsi tugas/proyek belum diisi." });
			}
			const order = await createOrder({
				type: body.type || "new_project",
				projectName: projectName || "proyek-baru",
				spec,
				recommendedModel: body.recommendedModel || "Sonnet / Pro",
			});
			return res.status(200).json({ ok: true, order });
		}

		const message = String(body.message || "").trim();
		if (!message) {
			return res
				.status(400)
				.json({ ok: false, error: "Pesan tidak boleh kosong." });
		}

		const apiKey = process.env.GEMINI_API_KEY || "";
		const [history, globalCtx] = await Promise.all([
			loadChatHistory("lordos-desktop"),
			loadGlobalContext(),
		]);

		const ctxText = globalCtx
			? [
					globalCtx.reposSummary
						? `Proyek GitHub:\n${globalCtx.reposSummary}`
						: "",
					globalCtx.driveSummary
						? `Google Drive:\n${globalCtx.driveSummary}`
						: "",
					globalCtx.memorySummary ? `Memori:\n${globalCtx.memorySummary}` : "",
					globalCtx.vmSummary ? `VM:\n${globalCtx.vmSummary}` : "",
				]
					.filter(Boolean)
					.join("\n\n")
					.slice(0, 4500)
			: "";

		const contents = [
			...history.slice(-10).map((m) => ({
				role: m.role === "user" ? "user" : "model",
				parts: [{ text: m.text }],
			})),
			{ role: "user", parts: [{ text: message }] },
		];

		let replyText = "";
		if (apiKey) {
			for (const model of FLASH_MODELS) {
				const r = await fetch(
					`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
					{
						method: "POST",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify({
							systemInstruction: {
								parts: [
									{
										text: ctxText
											? `${SYSTEM_PROMPT}\n\n=== KONTEKS EUGENE ===\n${ctxText}`
											: SYSTEM_PROMPT,
									},
								],
							},
							contents,
							generationConfig: { temperature: 0.8, maxOutputTokens: 300 },
						}),
					},
				);
				if (!r.ok) continue;
				const data = await r.json();
				const raw = data?.candidates?.[0]?.content?.parts
					?.map((p) => p.text || "")
					.join("")
					.trim();
				if (raw) {
					replyText = cleanReply(raw);
					break;
				}
			}
		}

		if (!replyText) {
			replyText =
				"Halo Eugene! Aku siap bantu cek proyek atau masukin tugas baru ke antrean Antigravity kamu.";
		}

		await appendChatTurn("lordos-desktop", message, replyText);
		return res.status(200).json({ ok: true, reply: replyText });
	} catch (err) {
		return res.status(500).json({ ok: false, error: err.message });
	}
}
