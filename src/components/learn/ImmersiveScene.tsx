"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

export default function ImmersiveScene({ steps }: { steps: readonly (readonly [string, string])[] }) {
  const mount = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  const [xrSupported, setXrSupported] = useState(false);
  const [xrPending, setXrPending] = useState(false);
  const [notice, setNotice] = useState("");
  const activeStep = useRef(0);

  useEffect(() => { activeStep.current = step; }, [step]);

  useEffect(() => {
    const area = mount.current;
    if (!area) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      setNotice("3D is unavailable on this device. You can still play the sequence and quiz.");
      return;
    }

    let mounted = true;
    rendererRef.current = renderer;
    renderer.xr.enabled = true;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.domElement.setAttribute("aria-hidden", "true");
    renderer.domElement.style.display = "block";
    area.appendChild(renderer.domElement);
    setReady(true);
    navigator.xr?.isSessionSupported("immersive-vr")
      .then((supported) => { if (mounted) setXrSupported(supported); })
      .catch(() => {});

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#08172d");
    const camera = new THREE.PerspectiveCamera(52, 1, 0.05, 30);
    camera.position.set(0, 1.45, 0);
    const geometry = new THREE.BoxGeometry(0.22, 0.22, 0.22);
    const panels = steps.map(([title, detail], index) => {
      const x = (index - (steps.length - 1) / 2) * 0.92;
      const block = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: "#85b8d8" }));
      block.position.set(x, 1.46, -2.9);
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 384;
      const context = canvas.getContext("2d")!;
      context.fillStyle = "#142b49";
      context.fillRect(0, 0, 512, 384);
      context.fillStyle = "#ffffff";
      context.font = "bold 28px sans-serif";
      context.fillText((index + 1) + ". " + title, 22, 48, 468);
      context.font = "25px sans-serif";
      let line = "";
      let y = 96;
      for (const word of detail.split(" ")) {
        const next = line ? line + " " + word : word;
        if (line && context.measureText(next).width > 468) {
          context.fillText(line, 22, y);
          y += 32;
          line = word;
        } else line = next;
      }
      context.fillText(line, 22, y);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture }));
      label.position.set(x, 1.03, -2.9);
      label.scale.set(0.87, 0.65, 1);
      scene.add(block, label);
      return { block, label, texture };
    });
    scene.add(new THREE.HemisphereLight(0xffffff, 0x3c577a, 2.4));
    const controllers = [renderer.xr.getController(0), renderer.xr.getController(1)];
    const advance = () => setStep((previous) => (previous + 1) % steps.length);
    for (const controller of controllers) {
      controller.addEventListener("select", advance);
      scene.add(controller);
    }
    const resize = () => {
      if (renderer.xr.isPresenting) return;
      const width = Math.max(1, area.clientWidth);
      const height = Math.round(Math.max(220, Math.min(width * 0.52, 350)));
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(area);
    renderer.xr.addEventListener("sessionend", resize);
    resize();
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderer.setAnimationLoop((time) => {
      panels.forEach(({ block, label }, index) => {
        const selected = index === activeStep.current;
        block.material.color.set(selected ? "#38bdf8" : "#526a87");
        if (!reducedMotion && selected) block.rotation.y = time * 0.0007;
        label.material.opacity = selected ? 1 : 0.65;
      });
      renderer.render(scene, camera);
    });

    return () => {
      mounted = false;
      rendererRef.current = null;
      renderer.setAnimationLoop(null);
      observer.disconnect();
      renderer.xr.removeEventListener("sessionend", resize);
      const session = renderer.xr.getSession();
      if (session) void session.end().catch(() => {});
      for (const controller of controllers) controller.removeEventListener("select", advance);
      for (const { block, label, texture } of panels) {
        block.material.dispose();
        label.material.dispose();
        texture.dispose();
      }
      geometry.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [steps]);

  const enterVr = async () => {
    const renderer = rendererRef.current;
    if (!navigator.xr || !renderer || xrPending) return;
    setXrPending(true);
    let session: XRSession | undefined;
    try {
      session = await navigator.xr.requestSession("immersive-vr", { requiredFeatures: ["local-floor"] });
      if (rendererRef.current !== renderer) {
        await session.end();
        return;
      }
      renderer.xr.setReferenceSpaceType("local-floor");
      await renderer.xr.setSession(session);
      setNotice("");
    } catch {
      if (session) void session.end().catch(() => {});
      setNotice("VR could not start. The 3D explorer is still available.");
    } finally {
      setXrPending(false);
    }
  };

  return (
    <div className="space-y-3">
      <div ref={mount} className="overflow-hidden rounded-xl" />
      {ready && (
        <div className="space-y-2">
          <p><strong>{steps[step][0]}</strong> · {steps[step][1]}</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => setStep((step + 1) % steps.length)} className="min-h-11 rounded-lg border border-blue-200 px-4 text-sm font-semibold">Next step</button>
            {xrSupported && <button type="button" disabled={xrPending} onClick={enterVr} className="min-h-11 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white">Enter VR</button>}
          </div>
          {xrSupported && <p className="text-sm text-slate-600">In VR, press the controller trigger to advance.</p>}
        </div>
      )}
      {notice && <p role="status" className="text-sm text-slate-700">{notice}</p>}
    </div>
  );
}
