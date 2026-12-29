import { bindings, defineConfig, triggers } from "cf/config";

export default defineConfig({
	accountId: "b2b015f8a40b6023317fd899ded1df0e",
	worker: {
		name: "dubkit-audio",
		compatibilityDate: "2026-09-18",
		entrypoint: "worker.js",
		workersDev: true,
		previewUrls: false,
		assets: {
			runWorkerFirst: true,
		},
		domains: [
			"audio.anaskhan.me",
		],
		triggers: [
			triggers.fetch({
				pattern: "anaskhan.me/audio",
				zone: "anaskhan.me",
			}),
			triggers.fetch({
				pattern: "anaskhan.me/audio/*",
				zone: "anaskhan.me",
			}),
		],
		env: {
			VOTES: bindings.kv({
				id: "b79afc31329845c789e471c019ae1840",
			}),
			ASSETS: bindings.assets(),
		},
	},
});
