import crypto from "node:crypto";

const COOKIE_NAME = "lordos_session";
const DEFAULT_TTL_SEC = 60 * 60 * 24 * 7; // 7 days

function toBase64Url(bufOrStr) {
	const buf = Buffer.isBuffer(bufOrStr)
		? bufOrStr
		: Buffer.from(String(bufOrStr), "utf8");
	return buf
		.toString("base64")
		.replace(/\+/g, "-")
		.replace(/\//g, "_")
		.replace(/=+$/g, "");
}

function fromBase64Url(str) {
	const padded = String(str).replace(/-/g, "+").replace(/_/g, "/");
	return Buffer.from(padded, "base64").toString("utf8");
}

export function verifyPasscode(expected, provided) {
	if (!expected || typeof expected !== "string") return false;
	if (!provided || typeof provided !== "string") return false;
	const a = Buffer.from(expected.trim(), "utf8");
	const b = Buffer.from(provided.trim(), "utf8");
	if (a.length !== b.length) return false;
	return crypto.timingSafeEqual(a, b);
}

export function signSessionToken(
	secret,
	user = "eugene",
	ttlSec = DEFAULT_TTL_SEC,
) {
	if (!secret || secret.length < 16) {
		throw new Error("LORDOS_SESSION_SECRET minimal 16 karakter.");
	}
	const now = Math.floor(Date.now() / 1000);
	const payload = toBase64Url(
		JSON.stringify({
			sub: user,
			iat: now,
			exp: now + ttlSec,
		}),
	);
	const sig = toBase64Url(
		crypto.createHmac("sha256", secret).update(payload).digest(),
	);
	return `${payload}.${sig}`;
}

export function verifySessionToken(secret, token) {
	if (!secret || !token || typeof token !== "string") return null;
	const parts = token.split(".");
	if (parts.length !== 2) return null;
	const [payloadB64, sigB64] = parts;
	const expectedSig = toBase64Url(
		crypto.createHmac("sha256", secret).update(payloadB64).digest(),
	);
	const a = Buffer.from(expectedSig, "utf8");
	const b = Buffer.from(sigB64, "utf8");
	if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
		return null;
	}
	try {
		const parsed = JSON.parse(fromBase64Url(payloadB64));
		const now = Math.floor(Date.now() / 1000);
		if (!parsed?.exp || parsed.exp < now) return null;
		return { user: parsed.sub || "eugene", exp: parsed.exp };
	} catch {
		return null;
	}
}

export function parseCookies(cookieHeader = "") {
	const out = {};
	for (const chunk of String(cookieHeader || "").split(";")) {
		const idx = chunk.indexOf("=");
		if (idx <= 0) continue;
		const k = chunk.slice(0, idx).trim();
		const v = chunk.slice(idx + 1).trim();
		out[k] = decodeURIComponent(v);
	}
	return out;
}

export function getSessionFromRequest(
	req,
	secret = process.env.LORDOS_SESSION_SECRET,
) {
	const cookies = parseCookies(req.headers?.cookie || "");
	return verifySessionToken(secret, cookies[COOKIE_NAME] || "");
}

export function buildSessionCookie(
	token,
	secure = true,
	ttlSec = DEFAULT_TTL_SEC,
) {
	const attrs = [
		`${COOKIE_NAME}=${encodeURIComponent(token)}`,
		"Path=/",
		"HttpOnly",
		"SameSite=Lax",
		`Max-Age=${ttlSec}`,
	];
	if (secure) attrs.push("Secure");
	return attrs.join("; ");
}

export function buildClearCookie(secure = true) {
	const attrs = [
		`${COOKIE_NAME}=`,
		"Path=/",
		"HttpOnly",
		"SameSite=Lax",
		"Max-Age=0",
	];
	if (secure) attrs.push("Secure");
	return attrs.join("; ");
}
