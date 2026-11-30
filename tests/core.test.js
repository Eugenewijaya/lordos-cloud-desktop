import assert from "node:assert/strict";
import test from "node:test";
import {
	getSessionFromRequest,
	signSessionToken,
	verifyPasscode,
	verifySessionToken,
} from "../lib/auth.js";
import { fromFsValue, toFsValue } from "../lib/firestore.js";
import { normalizeFsPath, validateFileContent } from "../lib/fs-guard.js";

test("verifyPasscode performs constant-time comparison accurately", () => {
	assert.equal(verifyPasscode("yuki-2026", "yuki-2026"), true);
	assert.equal(verifyPasscode("yuki-2026", "wrong"), false);
	assert.equal(verifyPasscode("", "yuki-2026"), false);
});

test("HMAC-SHA256 session tokens sign, verify, and reject tampering", () => {
	const secret = "0123456789abcdef0123456789abcdef";
	const tok = signSessionToken(secret, "eugene", 3600);
	const verified = verifySessionToken(secret, tok);
	assert.equal(verified?.user, "eugene");

	assert.equal(verifySessionToken(secret, `${tok}tampered`), null);
	assert.equal(verifySessionToken("wrong-secret-0123456789", tok), null);

	const expired = signSessionToken(secret, "eugene", -10);
	assert.equal(verifySessionToken(secret, expired), null);

	const req = {
		headers: { cookie: `foo=1; lordos_session=${encodeURIComponent(tok)}` },
	};
	assert.equal(getSessionFromRequest(req, secret)?.user, "eugene");
});

test("normalizeFsPath blocks path traversal and normalizes clean paths", () => {
	const ok = normalizeFsPath("/Projects//New App/README.md");
	assert.equal(ok.valid, true);
	assert.equal(ok.path, "/Projects/New App/README.md");
	assert.equal(ok.parent, "/Projects/New App");
	assert.equal(ok.name, "README.md");

	assert.equal(normalizeFsPath("/Home/../etc/passwd").valid, false);
	assert.equal(normalizeFsPath("relative/path.md").valid, false);
	assert.equal(normalizeFsPath("/Home/<script>.md").valid, false);
});

test("validateFileContent enforces 120 KB limit and Firestore converter round-trips", () => {
	assert.equal(validateFileContent("hello world").valid, true);
	assert.equal(validateFileContent("x".repeat(130_000)).valid, false);

	const obj = { path: "/Home/Welcome.md", size: 42, ok: true };
	assert.deepEqual(fromFsValue(toFsValue(obj)), obj);
});
