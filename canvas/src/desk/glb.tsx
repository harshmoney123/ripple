import { useEffect, useRef, useState } from "react";
import { HAND_3D_EVENT, type Hand3DDetail } from "./cameraTracking/events";

/**
 * A GLB in a window: three.js (MIT), loaded on first use so the desk bundle stays small. One WebGL context per
 * visible window; the render loop pauses when the window leaves the viewport and the context is released on unmount.
 * `props.spin` = 0 turns the idle turntable off.
 */
export function GlbView({ src, title, spin = 0.6 }: { src?: string; title: string; spin?: number }) {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [info, setInfo] = useState("");

  useEffect(() => {
    if (!src || !host.current) return;
    const el = host.current;
    let dead = false, raf = 0, visible = true, cleanup = () => {};
    (async () => {
      const [THREE, { GLTFLoader }, { OrbitControls }] = await Promise.all([
        import("three"),
        import("three/examples/jsm/loaders/GLTFLoader.js"),
        import("three/examples/jsm/controls/OrbitControls.js"),
      ]);
      if (dead) return;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" }); } catch { setState("error"); setInfo("WebGL is not available"); return; }
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      el.appendChild(renderer.domElement);
      renderer.domElement.style.cssText = "width:100%;height:100%;display:block;touch-action:none";
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 1000);
      scene.add(new THREE.HemisphereLight(0xffffff, 0x334455, 1.6));
      const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(3, 5, 4); scene.add(key);
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      // Cam 3D (webcam hand tracking) orbits and dollies through a DOM event; the turntable waits while a hand holds the model.
      let handUntil = 0;
      const onHand = (e: Event) => {
        const { yaw, pitch, dolly } = (e as CustomEvent<Hand3DDetail>).detail;
        const offset = camera.position.clone().sub(controls.target);
        const s = new THREE.Spherical().setFromVector3(offset);
        s.theta += yaw;
        s.phi = Math.min(Math.PI - 0.05, Math.max(0.05, s.phi + pitch));
        s.radius /= dolly;
        camera.position.copy(controls.target).add(offset.setFromSpherical(s));
        controls.update();
        handUntil = performance.now() + 1500;
      };
      el.addEventListener(HAND_3D_EVENT, onHand);
      const size = () => {
        const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
        renderer.setSize(w, h, false);
        camera.aspect = w / h; camera.updateProjectionMatrix();
      };
      const ro = new ResizeObserver(size); ro.observe(el); size();
      const io = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; if (visible) tick(); }, { threshold: 0 });
      io.observe(el);
      let model: InstanceType<typeof THREE.Object3D> | null = null;
      new GLTFLoader().load(src, (g) => {
        if (dead) return;
        model = g.scene;
        const box = new THREE.Box3().setFromObject(model), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
        model.position.sub(c);
        scene.add(model);
        const r = Math.max(s.x, s.y, s.z) || 1;
        camera.position.set(r * 1.4, r * 0.9, r * 1.9); controls.target.set(0, 0, 0); controls.update();
        let tris = 0;
        model.traverse((o) => { const m = o as InstanceType<typeof THREE.Mesh>; if (m.isMesh) tris += (m.geometry.index?.count ?? m.geometry.attributes.position!.count) / 3; });
        setInfo(`${Math.round(tris).toLocaleString()} tris`);
        setState("ready");
      }, undefined, (e) => { if (!dead) { setState("error"); setInfo(String((e as Error)?.message ?? e)); } });
      const clock = new THREE.Clock();
      function tick() {
        cancelAnimationFrame(raf);
        if (dead || !visible) return; // off screen: no frames, no GPU
        raf = requestAnimationFrame(tick);
        const dt = clock.getDelta();
        if (model && spin && performance.now() > handUntil) model.rotation.y += dt * spin;
        controls.update();
        renderer.render(scene, camera);
      }
      tick();
      cleanup = () => {
        cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); controls.dispose();
        el.removeEventListener(HAND_3D_EVENT, onHand);
        scene.traverse((o) => { const m = o as InstanceType<typeof THREE.Mesh>; if (m.isMesh) { m.geometry.dispose(); [m.material].flat().forEach((x) => x.dispose()); } });
        renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
      };
    })().catch((e) => { if (!dead) { setState("error"); setInfo(String(e?.message ?? e)); } });
    return () => { dead = true; cleanup(); };
  }, [src, spin]);

  return (
    <div className="dk-glb" ref={host} data-testid="glb" data-state={state} role="img" aria-label={title}>
      {state !== "ready" && <span className="dk-glb-msg">{state === "loading" ? "loading 3D…" : `3D failed: ${info}`}</span>}
      {state === "ready" && <small className="dk-glb-info">drag = orbit · wheel = zoom · {info}</small>}
    </div>
  );
}
