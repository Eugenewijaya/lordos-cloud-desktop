import { getSessionFromRequest } from "../lib/auth.js";
import { isFirestoreConfigured } from "../lib/firestore.js";

export default function handler(req, res) {
	if (req.method !== "GET") {
		return res.status(405).json({ ok: false, error: "Method not allowed" });
	}
	const session = getSessionFromRequest(req);
	return res.status(200).json({
		ok: true,
		os: "LordOS Cloud Desktop",
		version: "0.8.9-web",
		region: process.env.VERCEL_REGION || "local",
		authenticated: Boolean(session),
		user: session?.user || null,
		cloudConfigured: {
			passcode: Boolean(process.env.LORDOS_PASSCODE),
			firestore: isFirestoreConfigured(),
			geminiFlash: Boolean(process.env.GEMINI_API_KEY),
		},
		costTier: "Rp 0 / Free Forever (Vercel Hobby + Firestore Always-Free)",
		timestamp: new Date().toISOString(),
	});
}
