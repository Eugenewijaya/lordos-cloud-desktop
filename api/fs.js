import { getSessionFromRequest } from "../lib/auth.js";
import {
	deleteCloudNode,
	isFirestoreConfigured,
	listCloudNodes,
	saveCloudNode,
} from "../lib/firestore.js";
import { normalizeFsPath } from "../lib/fs-guard.js";

export default async function handler(req, res) {
	const session = getSessionFromRequest(req);
	if (!session) {
		return res.status(401).json({
			ok: false,
			error: "Sesi terkunci. Buka kunci lewat LordOS Greeter terlebih dahulu.",
		});
	}

	if (!isFirestoreConfigured()) {
		return res.status(503).json({
			ok: false,
			error: "Cloud Firestore belum dikonfigurasi.",
		});
	}

	try {
		if (req.method === "GET") {
			const nodes = await listCloudNodes();
			return res.status(200).json({ ok: true, nodes });
		}

		const body =
			typeof req.body === "string"
				? JSON.parse(req.body || "{}")
				: req.body || {};

		if (req.method === "POST") {
			const action = String(body.action || "save");
			if (action === "rename") {
				const fromNorm = normalizeFsPath(body.fromPath || "");
				const toNorm = normalizeFsPath(body.toPath || "");
				if (!fromNorm.valid || !toNorm.valid) {
					return res.status(400).json({
						ok: false,
						error: fromNorm.error || toNorm.error,
					});
				}
				const all = await listCloudNodes();
				const target = all.find((n) => n.path === fromNorm.path);
				if (!target) {
					return res
						.status(404)
						.json({ ok: false, error: "File/folder asal tidak ditemukan." });
				}
				await saveCloudNode({
					path: toNorm.path,
					kind: target.kind,
					content: target.content || "",
				});
				if (target.kind === "folder") {
					const children = all.filter((n) =>
						n.path.startsWith(`${fromNorm.path}/`),
					);
					for (const child of children) {
						const movedPath = `${toNorm.path}${child.path.slice(fromNorm.path.length)}`;
						await saveCloudNode({
							path: movedPath,
							kind: child.kind,
							content: child.content || "",
						});
					}
				}
				await deleteCloudNode(fromNorm.path);
				const updated = await listCloudNodes();
				return res.status(200).json({ ok: true, nodes: updated });
			}

			const saved = await saveCloudNode({
				path: body.path,
				kind: body.kind || "file",
				content: body.content ?? "",
			});
			return res.status(200).json({ ok: true, node: saved });
		}

		if (req.method === "DELETE") {
			const targetPath = String(body.path || req.query?.path || "");
			const removedCount = await deleteCloudNode(targetPath);
			return res.status(200).json({ ok: true, removedCount });
		}

		return res.status(405).json({ ok: false, error: "Method not allowed" });
	} catch (err) {
		return res.status(400).json({ ok: false, error: err.message });
	}
}
