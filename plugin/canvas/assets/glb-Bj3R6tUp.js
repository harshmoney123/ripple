const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/GLTFLoader-CadX6W0S.js","assets/three.module-bvNbXiRX.js","assets/OrbitControls-syj0c4fX.js"])))=>i.map(i=>d[i]);
import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { f as require_jsx_runtime, h as require_react } from "./auth-CS1Z3fw7.js";
import { t as HAND_3D_EVENT } from "./boot-BlZ0XpSv.js";
import { t as __vitePreload } from "./index-Dt98jng6.js";
// src/desk/glb.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
/**
* A GLB in a window: three.js (MIT), loaded on first use so the desk bundle stays small. One WebGL context per
* visible window; the render loop pauses when the window leaves the viewport and the context is released on unmount.
* `props.spin` = 0 turns the idle turntable off.
*/
function GlbView({ src, title, spin = .6 }) {
	const host = (0, import_react.useRef)(null);
	const [state, setState] = (0, import_react.useState)("loading");
	const [info, setInfo] = (0, import_react.useState)("");
	(0, import_react.useEffect)(() => {
		if (!src || !host.current) return;
		const el = host.current;
		let dead = false, raf = 0, visible = true, cleanup = () => {};
		(async () => {
			const [THREE, { GLTFLoader }, { OrbitControls }] = await Promise.all([
				__vitePreload(() => import("./three.module-bvNbXiRX.js"), []),
				__vitePreload(() => import("./GLTFLoader-CadX6W0S.js"), __vite__mapDeps([0,1])),
				__vitePreload(() => import("./OrbitControls-syj0c4fX.js"), __vite__mapDeps([2,1]))
			]);
			if (dead) return;
			let renderer;
			try {
				renderer = new THREE.WebGLRenderer({
					antialias: true,
					alpha: true,
					powerPreference: "high-performance"
				});
			} catch {
				setState("error");
				setInfo("WebGL is not available");
				return;
			}
			renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
			el.appendChild(renderer.domElement);
			renderer.domElement.style.cssText = "width:100%;height:100%;display:block;touch-action:none";
			const scene = new THREE.Scene();
			const camera = new THREE.PerspectiveCamera(40, 1, .01, 1e3);
			scene.add(new THREE.HemisphereLight(0xffffff, 3359829, 1.6));
			const key = new THREE.DirectionalLight(0xffffff, 2.2);
			key.position.set(3, 5, 4);
			scene.add(key);
			const controls = new OrbitControls(camera, renderer.domElement);
			controls.enableDamping = true;
			let handUntil = 0;
			const onHand = (e) => {
				const { yaw, pitch, dolly } = e.detail;
				const offset = camera.position.clone().sub(controls.target);
				const s = new THREE.Spherical().setFromVector3(offset);
				s.theta += yaw;
				s.phi = Math.min(Math.PI - .05, Math.max(.05, s.phi + pitch));
				s.radius /= dolly;
				camera.position.copy(controls.target).add(offset.setFromSpherical(s));
				controls.update();
				handUntil = performance.now() + 1500;
			};
			el.addEventListener(HAND_3D_EVENT, onHand);
			const size = () => {
				const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
				renderer.setSize(w, h, false);
				camera.aspect = w / h;
				camera.updateProjectionMatrix();
			};
			const ro = new ResizeObserver(size);
			ro.observe(el);
			size();
			const io = new IntersectionObserver(([e]) => {
				visible = !!e?.isIntersecting;
				if (visible) tick();
			}, { threshold: 0 });
			io.observe(el);
			let model = null;
			new GLTFLoader().load(src, (g) => {
				if (dead) return;
				model = g.scene;
				const box = new THREE.Box3().setFromObject(model), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
				model.position.sub(c);
				scene.add(model);
				const r = Math.max(s.x, s.y, s.z) || 1;
				camera.position.set(r * 1.4, r * .9, r * 1.9);
				controls.target.set(0, 0, 0);
				controls.update();
				let tris = 0;
				model.traverse((o) => {
					const m = o;
					if (m.isMesh) tris += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3;
				});
				setInfo(`${Math.round(tris).toLocaleString()} tris`);
				setState("ready");
			}, void 0, (e) => {
				if (!dead) {
					setState("error");
					setInfo(String(e?.message ?? e));
				}
			});
			const clock = new THREE.Clock();
			function tick() {
				cancelAnimationFrame(raf);
				if (dead || !visible) return;
				raf = requestAnimationFrame(tick);
				const dt = clock.getDelta();
				if (model && spin && performance.now() > handUntil) model.rotation.y += dt * spin;
				controls.update();
				renderer.render(scene, camera);
			}
			tick();
			cleanup = () => {
				cancelAnimationFrame(raf);
				ro.disconnect();
				io.disconnect();
				controls.dispose();
				el.removeEventListener(HAND_3D_EVENT, onHand);
				scene.traverse((o) => {
					const m = o;
					if (m.isMesh) {
						m.geometry.dispose();
						[m.material].flat().forEach((x) => x.dispose());
					}
				});
				renderer.dispose();
				renderer.forceContextLoss();
				renderer.domElement.remove();
			};
		})().catch((e) => {
			if (!dead) {
				setState("error");
				setInfo(String(e?.message ?? e));
			}
		});
		return () => {
			dead = true;
			cleanup();
		};
	}, [src, spin]);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "dk-glb",
		ref: host,
		"data-testid": "glb",
		"data-state": state,
		role: "img",
		"aria-label": title,
		children: [state !== "ready" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "dk-glb-msg",
			children: state === "loading" ? "loading 3D…" : `3D failed: ${info}`
		}), state === "ready" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", {
			className: "dk-glb-info",
			children: ["drag = orbit · wheel = zoom · ", info]
		})]
	});
}
export { GlbView };
