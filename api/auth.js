import {
	buildClearCookie,
	buildSessionCookie,
	getSessionFromRequest,
	signSessionToken,
	verifyPasscode,
} from "../lib/auth.js";

export default function handler(req, res) {
	const isHttps =
		(req.headers["x-forwarded-proto"] || "https").includes("https") ||
		Boolean(process.env.VERCEL);

	if (req.method === "GET") {
		const session = getSessionFromRequest(req);
		return res.status(200).json({
			ok: true,
			authenticated: Boolean(session),
			user: session?.user || null,
		});
	}

	if (req.method !== "POST") {
		return res.status(405).json({ ok: false, error: "Method not allowed" });
	}

	const body =
		typeof req.body === "string"
			? JSON.parse(req.body || "{}")
			: req.body || {};
	const action = String(body.action || "login");

	if (action === "logout") {
		res.setHeader("Set-Cookie", buildClearCookie(isHttps));
		return res.status(200).json({ ok: true, authenticated: false });
	}

	const expected = process.env.LORDOS_PASSCODE || "";
	const secret = process.env.LORDOS_SESSION_SECRET || "";
	if (!expected || !secret) {
		return res.status(503).json({
			ok: false,
			error:
				"LORDOS_PASSCODE / LORDOS_SESSION_SECRET belum dikonfigurasi di Vercel.",
		});
	}

	const passcode = String(body.passcode || "");
	if (!verifyPasscode(expected, passcode)) {
		return res
			.status(401)
			.json({ ok: false, error: "Passcode tidak cocok. Coba lagi." });
	}

	const token = signSessionToken(secret, "eugene");
	res.setHeader("Set-Cookie", buildSessionCookie(token, isHttps));
	return res.status(200).json({
		ok: true,
		authenticated: true,
		user: "eugene",
	});
}
