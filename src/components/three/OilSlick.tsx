'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface OilSlickProps {
  className?: string;
}

const MAX_POINTS = 40;
const LIFETIME = 5.5;

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Each pointer sample drops a blob of oil that spreads and thins as it ages.
// Thickness drives thin-film interference colours, like petrol on wet tarmac.
const FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform vec3 uPts[${MAX_POINTS}];
  uniform float uTime;
  uniform float uAspect;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.07 + vec2(11.3, 4.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = vec2(vUv.x * uAspect, vUv.y);
    // Domain warp so the edges creep like liquid instead of drawing circles
    vec2 warp = vec2(fbm(p * 3.0 + uTime * 0.07), fbm(p * 3.0 - uTime * 0.05 + 7.1)) - 0.5;
    vec2 q = p + warp * 0.09;

    float mask = 0.0;
    for (int i = 0; i < ${MAX_POINTS}; i++) {
      vec3 pt = uPts[i];
      float age = uTime - pt.z;
      if (pt.z < 0.0 || age > ${LIFETIME.toFixed(1)}) continue;
      vec2 c = vec2(pt.x * uAspect, pt.y);
      float r = 0.035 + age * 0.022;
      float d = length(q - c);
      float fade = exp(-age * 0.75);
      mask += exp(-(d * d) / (r * r)) * fade;
    }
    if (mask < 0.02) {
      gl_FragColor = vec4(0.0);
      return;
    }

    float thickness = mask * 1.25 + fbm(q * 5.0 + uTime * 0.04) * 0.55;
    vec3 film = 0.5 + 0.5 * cos(6.28318 * (thickness * 1.35 + vec3(0.0, 0.33, 0.67)));
    // Thick middle reads as dark oil, thin rim as bright rainbow sheen
    float core = smoothstep(0.9, 2.2, mask);
    vec3 oil = mix(film, vec3(0.1, 0.085, 0.07), core * 0.55);
    // A soft specular glint
    oil += pow(max(0.0, fbm(q * 9.0 - uTime * 0.12) - 0.55), 2.0) * 1.6;

    float alpha = smoothstep(0.04, 0.45, mask) * 0.62;
    gl_FragColor = vec4(oil, alpha);
  }
`;

/**
 * Oil spilled on the paper wherever the pointer goes: iridescent thin-film
 * colour that spreads, swirls and fades over a few seconds.
 */
export function OilSlick({ className }: OilSlickProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, premultipliedAlpha: false });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const points = Array.from({ length: MAX_POINTS }, () => new THREE.Vector3(0, 0, -100));
    const uniforms = {
      uPts: { value: points },
      uTime: { value: 0 },
      uAspect: { value: 1 },
    };
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms,
      transparent: true,
      depthTest: false,
    });
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    scene.add(quad);

    function resize() {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      renderer.setSize(w, h, false);
      uniforms.uAspect.value = w / h;
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const start = performance.now();
    const now = () => (performance.now() - start) / 1000;
    let next = 0;
    let lastX = -1;
    let lastY = -1;
    let lastAt = 0;
    let lastDropAt = -100;

    function onPointerMove(e: PointerEvent) {
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = 1 - (e.clientY - rect.top) / rect.height;
      const t = now();
      const dist = Math.hypot((x - lastX) * uniforms.uAspect.value, y - lastY);
      if (dist < 0.018 && t - lastAt < 0.12) return;
      points[next].set(x, y, t);
      next = (next + 1) % MAX_POINTS;
      lastX = x;
      lastY = y;
      lastAt = t;
      lastDropAt = t;
    }
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let raf = 0;
    let cleared = true;
    function frame() {
      raf = requestAnimationFrame(frame);
      const t = now();
      if (t - lastDropAt > LIFETIME) {
        if (!cleared) {
          renderer.clear();
          cleared = true;
        }
        return;
      }
      cleared = false;
      uniforms.uTime.value = t;
      renderer.render(scene, camera);
    }
    frame();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onPointerMove);
      ro.disconnect();
      quad.geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={containerRef} className={className} aria-hidden="true" />;
}
