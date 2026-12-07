"use client";

import { useEffect, useRef } from "react";
import {
  BoxGeometry, Color, Group, HemisphereLight, DirectionalLight, Mesh, MeshStandardMaterial,
  PerspectiveCamera, Scene, TorusGeometry, WebGLRenderer,
} from "three";

export default function StudyScene() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
    } catch {
      return;
    }

    const scene = new Scene();
    const camera = new PerspectiveCamera(35, 1, 0.1, 50);
    camera.position.set(5, 4, 7);
    camera.lookAt(0, 0, 0);
    const group = new Group();
    group.rotation.y = -0.35;
    scene.add(group);

    const layer = new BoxGeometry(2.45, 0.22, 1.65);
    const ring = new TorusGeometry(0.57, 0.085, 12, 36);
    const materials = [0x2054e8, 0x5691fb, 0xbfe0ff, 0x31c9a3].map(color =>
      new MeshStandardMaterial({ color: new Color(color), roughness: 0.38 })
    );
    for (let index = 0; index < 3; index++) {
      const book = new Mesh(layer, materials[index]);
      book.position.y = index * 0.32 - 0.64;
      book.rotation.y = index * -0.12;
      group.add(book);
    }
    const orbit = new Mesh(ring, materials[3]);
    orbit.position.set(0.15, 0.65, 0.08);
    orbit.rotation.set(-0.4, 0.32, -0.18);
    group.add(orbit);

    scene.add(new HemisphereLight(0xe9f7ff, 0x6478b6, 2));
    const key = new DirectionalLight(0xffffff, 2.5);
    key.position.set(4, 8, 5);
    scene.add(key);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.domElement.style.display = "block";
    host.appendChild(renderer.domElement);
    function draw() {
      if (!host) return;
      const { clientWidth, clientHeight } = host;
      if (!clientWidth || !clientHeight) return;
      renderer.setSize(clientWidth, clientHeight, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      camera.aspect = clientWidth / clientHeight;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    }
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(host);

    return () => {
      observer.disconnect();
      layer.dispose();
      ring.dispose();
      materials.forEach(material => material.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={ref} aria-hidden="true" style={{ position: "absolute", inset: 0 }} />;
}
