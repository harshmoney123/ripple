// src/desk/cameraTracking/jarvis.ts
function deskHands(raw, owner, now) {
	const s = raw;
	if (!owner || s?.desk !== owner || s.armed !== true || s.kill !== false || s.live !== true || typeof s.mirror !== "boolean" || typeof s.captured !== "number" || !Number.isFinite(s.captured) || now < s.captured || now - s.captured > .2 || !Array.isArray(s.points) || s.points.length > 2) return null;
	const hands = [];
	for (const points of s.points) {
		if (!Array.isArray(points) || points.length !== 21 || !points.every((p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite))) return null;
		hands.push({
			handedness: "unknown",
			landmarks: points.map(([x, y, z]) => ({
				x: s.mirror ? x : 1 - x,
				y,
				z
			}))
		});
	}
	return hands;
}
function riftNodes(windows) {
	return windows.map((w) => ({
		id: `${w.id.pid}:${w.id.idx}`,
		kind: "note",
		title: w.title || w.app_name || "Untitled",
		props: {
			focused: w.is_focused,
			text: w.app_name ?? ""
		}
	}));
}
/** camhub multipart JPEG parts have Content-Length. A fetch chunk can split anywhere. */
async function frames(stream, draw) {
	const reader = stream.getReader();
	const decoder = new TextDecoder();
	let pending = /* @__PURE__ */ new Uint8Array(0);
	try {
		for (;;) {
			const chunk = await reader.read();
			if (chunk.done) return;
			const next = new Uint8Array(pending.length + chunk.value.length);
			next.set(pending);
			next.set(chunk.value, pending.length);
			pending = next;
			while (pending.length) {
				const head = decoder.decode(pending.subarray(0, 1024));
				const end = head.indexOf("\r\n\r\n");
				if (end < 0 && pending.length < 1024) break;
				const size = Number(/content-length:\s*(\d+)/i.exec(head.slice(0, end))?.[1]);
				if (end < 0 || !Number.isSafeInteger(size) || size < 1 || size > 8e6) throw Error("Invalid S22 frame");
				const start = end + 4;
				if (pending.length < start + size) break;
				draw(new Blob([pending.slice(start, start + size)], { type: "image/jpeg" }));
				pending = pending.subarray(start + size);
			}
		}
	} finally {
		await reader.cancel();
	}
}
async function request(token, path, signal, body, owner) {
	const response = await fetch("/api/desk/jarvis/" + path, {
		signal,
		cache: "no-store",
		redirect: "error",
		method: body || owner ? "POST" : "GET",
		body: body ? JSON.stringify(body) : void 0,
		headers: {
			authorization: "Bearer " + token,
			"x-ripple": "1",
			"x-desk": owner ?? ""
		}
	});
	if (!response.ok) throw new Error(`Jarvis ${response.status}`);
	return response;
}
export { riftNodes as i, frames as n, request as r, deskHands as t };
