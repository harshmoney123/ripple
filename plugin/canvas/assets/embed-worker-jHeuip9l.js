(function() {
	// node_modules/atlas-engine/src/ui/embed-worker.js
	let embedder = null;
	self.onmessage = async ({ data: { id, op, tf, model, texts } }) => {
		try {
			if (op === "load") {
				const { pipeline, env } = await import(tf);
				env.allowLocalModels = false;
				embedder = await pipeline("feature-extraction", model, { dtype: "q8" });
				self.postMessage({ id });
			} else {
				const data = (await embedder(texts, {
					pooling: "mean",
					normalize: true
				})).data;
				self.postMessage({
					id,
					data
				}, [data.buffer]);
			}
		} catch (e) {
			self.postMessage({
				id,
				err: String(e?.message || e)
			});
		}
	};
})();
