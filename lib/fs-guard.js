const SEGMENT_RE = /^[A-Za-z0-9._ -]{1,64}$/;
const MAX_CONTENT_BYTES = 120_000;

export function normalizeFsPath(rawPath) {
	if (typeof rawPath !== "string") {
		return { valid: false, error: "Path harus berupa teks." };
	}
	const trimmed = rawPath.trim().replace(/\\/g, "/");
	if (!trimmed.startsWith("/") || trimmed.length > 180) {
		return { valid: false, error: "Path tidak valid." };
	}
	if (trimmed === "/") {
		return {
			valid: true,
			path: "/",
			parent: "",
			name: "/",
			docId: "root",
		};
	}

	const collapsed = trimmed.replace(/\/+/g, "/").replace(/\/$/, "");
	const segments = collapsed.slice(1).split("/");
	if (segments.length === 0 || segments.length > 6) {
		return { valid: false, error: "Kedalaman folder maksimal 6 level." };
	}

	for (const seg of segments) {
		if (
			!seg ||
			seg === "." ||
			seg === ".." ||
			seg.includes("..") ||
			!SEGMENT_RE.test(seg)
		) {
			return {
				valid: false,
				error: `Nama file/folder tidak diizinkan: "${seg}"`,
			};
		}
	}

	const normalized = `/${segments.join("/")}`;
	const name = segments[segments.length - 1];
	const parent =
		segments.length === 1 ? "/" : `/${segments.slice(0, -1).join("/")}`;
	const docId = Buffer.from(normalized, "utf8")
		.toString("base64")
		.replace(/\+/g, "-")
		.replace(/\//g, "_")
		.replace(/=+$/g, "");

	return { valid: true, path: normalized, parent, name, docId };
}

export function validateFileContent(content = "") {
	const str = String(content ?? "");
	const bytes = Buffer.byteLength(str, "utf8");
	if (bytes > MAX_CONTENT_BYTES) {
		return {
			valid: false,
			error: "Ukuran file teks maksimal 120 KB di Cloud FS.",
		};
	}
	return { valid: true, content: str, size: bytes };
}
