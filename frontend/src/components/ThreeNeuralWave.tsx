import React, { useEffect, useRef } from "react";
import * as THREE from "three";

export const ThreeNeuralWave: React.FC<{ className?: string }> = ({ className = "" }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(
        50,
        Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
        0.1,
        100
      );
      camera.position.z = 5.4;

      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(container.clientWidth, container.clientHeight);
      container.appendChild(renderer.domElement);

      const geometry = new THREE.IcosahedronGeometry(1.75, 4);
      const wireframeMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        wireframe: true,
        transparent: true,
        opacity: 0.22,
      });
      const sphere = new THREE.Mesh(geometry, wireframeMat);
      scene.add(sphere);

      const particleCount = 180;
      const positions = new Float32Array(particleCount * 3);
      for (let i = 0; i < particleCount; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const r = 2.15 + Math.random() * 0.65;
        positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
        positions[i * 3 + 2] = r * Math.cos(phi);
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const pMat = new THREE.PointsMaterial({
        color: 0xa78bfa,
        size: 0.045,
        transparent: true,
        opacity: 0.72,
      });
      const particles = new THREE.Points(pGeo, pMat);
      scene.add(particles);

      let frameId = 0;
      const animate = () => {
        frameId = requestAnimationFrame(animate);
        sphere.rotation.y += 0.0025;
        sphere.rotation.x += 0.0012;
        particles.rotation.y -= 0.0018;
        renderer?.render(scene, camera);
      };
      animate();

      const onResize = () => {
        if (!container || !renderer) return;
        const w = Math.max(container.clientWidth, 1);
        const h = Math.max(container.clientHeight, 1);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener("resize", onResize);

      return () => {
        cancelAnimationFrame(frameId);
        window.removeEventListener("resize", onResize);
        geometry.dispose();
        wireframeMat.dispose();
        pGeo.dispose();
        pMat.dispose();
        renderer?.dispose();
        if (renderer?.domElement && container.contains(renderer.domElement)) {
          container.removeChild(renderer.domElement);
        }
      };
    } catch {
      // Gracefully degrade if WebGL is unavailable in headless/test browser
      return;
    }
  }, []);

  return <div ref={mountRef} className={`pointer-events-none ${className}`} aria-hidden="true" />;
};
