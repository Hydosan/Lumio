'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface OilSlickProps {
  className?: string;
}

const MAX_POINTS = 32;
const LIFETIME = 5.5;
/** Blob sizes are in CSS pixels / UNIT, so a drop looks the same size on a phone and a monitor. */
const UNIT = 700;
/** Furthest a blob spreads (radius 0.035 + 5.5 s × 0.022, plus warp), in UNITs. */
const MAX_REACH = 0.26;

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
  uniform int uCount;
  uniform float uTime;
  uniform vec2 uSize;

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
  float fbm3(vec2 p) {
    float v = 0.5 * noise(p);
    p = p * 2.07 + vec2(11.3, 4.7);
    v += 0.25 * noise(p);
    p = p * 2.07 + vec2(11.3, 4.7);
    v += 0.125 * noise(p);
    return v / 0.875;
  }

  void main() {
    vec2 p = vUv * uSize;
    // Cheap two-noise domain warp so the edges creep like liquid
    vec2 warp = vec2(noise(p * 3.0 + uTime * 0.07), noise(p * 3.0 - uTime * 0.05 + 7.1)) - 0.5;
    vec2 q = p + warp * 0.09;

    float mask = 0.0;
    for (int i = 0; i < ${MAX_POINTS}; i++) {
      if (i >= uCount) break;
      vec3 pt = uPts[i];
      float age = uTime - pt.z;
      float r = 0.035 + age * 0.022;
      vec2 d = q - pt.xy;
      mask += exp(-dot(d, d) / (r * r)) * exp(-age * 0.75);
    }
    if (mask < 0.02) {
      gl_FragColor = vec4(0.0);
      return;
    }

    float thickness = mask * 1.25 + fbm3(q * 5.0 + uTime * 0.04) * 0.55;
    vec3 film = 0.5 + 0.5 * cos(6.28318 * (thickness * 1.35 + vec3(0.0, 0.33, 0.67)));
    // Thick middle reads as dark oil, thin rim as bright rainbow sheen
    float core = smoothstep(0.9, 2.2, mask);
    vec3 oil = mix(film, vec3(0.1, 0.085, 0.07), core * 0.55);
    // A soft specular glint
    oil += pow(max(0.0, noise(q * 9.0 - uTime * 0.12) - 0.55), 2.0) * 1.6;

    float alpha = smoothstep(0.04, 0.45, mask) * 0.62;
    gl_FragColor = vec4(oil, alpha);
  }
`;

/**
 * Oil spilled on the paper wherever the pointer (or a finger) goes:
 * iridescent thin-film colour that spreads, swirls and fades over a few
 * seconds. Draws only while oil is visible, only inside the box around the
 * trail, and at reduced resolution (the film is soft, so it costs nothing in
 * looks).
 */
export function OilSlick({ className }: OilSlickProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const coarse = window.matchMedia('(pointer: coarse)').matches;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: true,
        premultipliedAlpha: false,
        powerPreference: 'low-power',
        depth: false,
        stencil: false,
      });
    } catch {
      return;
    }
    // Render well below screen resolution and let the browser smooth it up
    renderer.setPixelRatio(coarse ? 0.45 : 0.6);
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = false;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    // Ring buffer of drops; each frame the live ones are packed into uPts
    const drops = Array.from({ length: MAX_POINTS }, () => new THREE.Vector3(0, 0, -100));
    const packed = Array.from({ length: MAX_POINTS }, () => new THREE.Vector3(0, 0, -100));
    const uniforms = {
      uPts: { value: packed },
      uCount: { value: 0 },
      uTime: { value: 0 },
      uSize: { value: new THREE.Vector2(1, 1) },
    };
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    scene.add(quad);

    let width = 1;
    let height = 1;
    let rectLeft = 0;
    let rectTop = 0;
    function resize() {
      if (!container) return;
      const rect = container.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      rectLeft = rect.left;
      rectTop = rect.top;
      renderer.setSize(width, height, false);
      uniforms.uSize.value.set(width / UNIT, height / UNIT);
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
    let raf = 0;

    function drop(clientX: number, clientY: number, force = false) {
      const x = (clientX - rectLeft) / UNIT;
      const y = (height - (clientY - rectTop)) / UNIT;
      const t = now();
      if (!force && Math.hypot(x - lastX, y - lastY) < 0.018 && t - lastAt < 0.12) return;
      drops[next].set(x, y, t);
      next = (next + 1) % MAX_POINTS;
      lastX = x;
      lastY = y;
      lastAt = t;
      lastDropAt = t;
      if (!raf) raf = requestAnimationFrame(frame);
    }

    // Mouse and pen: every move. Touch: touch events, which keep firing while
    // a finger drags (pointer events stop as soon as the browser takes a pan).
    function onPointerMove(e: PointerEvent) {
      if (e.pointerType !== 'touch') drop(e.clientX, e.clientY);
    }
    function onTouch(e: TouchEvent) {
      const touch = e.touches[0];
      if (touch) drop(touch.clientX, touch.clientY, e.type === 'touchstart');
    }
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('touchstart', onTouch, { passive: true });
    window.addEventListener('touchmove', onTouch, { passive: true });

    // Phones: 30 fps is plenty for slow-spreading oil
    const minFrameMs = coarse ? 32 : 0;
    let lastFrameAt = 0;
    let dirty = false;

    function frame(ts: number) {
      const t = now();
      if (t - lastDropAt > LIFETIME) {
        // Nothing left to draw: clear once and sleep until the next drop
        if (dirty) {
          renderer.setScissorTest(false);
          renderer.clear();
          dirty = false;
        }
        raf = 0;
        return;
      }
      raf = requestAnimationFrame(frame);
      if (ts - lastFrameAt < minFrameMs) return;
      lastFrameAt = ts;

      // Pack live drops and find the box they can reach
      let count = 0;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const d of drops) {
        if (d.z < 0 || t - d.z > LIFETIME) continue;
        packed[count++].copy(d);
        minX = Math.min(minX, d.x);
        maxX = Math.max(maxX, d.x);
        minY = Math.min(minY, d.y);
        maxY = Math.max(maxY, d.y);
      }
      uniforms.uCount.value = count;
      uniforms.uTime.value = t;

      renderer.setScissorTest(false);
      renderer.clear();
      dirty = true;
      if (count === 0) return;
      const pad = MAX_REACH;
      const x0 = Math.max(0, (minX - pad) * UNIT);
      const y0 = Math.max(0, (minY - pad) * UNIT);
      const x1 = Math.min(width, (maxX + pad) * UNIT);
      const y1 = Math.min(height, (maxY + pad) * UNIT);
      if (x1 <= x0 || y1 <= y0) return;
      renderer.setScissorTest(true);
      renderer.setScissor(x0, y0, x1 - x0, y1 - y0);
      renderer.render(scene, camera);
    }

    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('touchstart', onTouch);
      window.removeEventListener('touchmove', onTouch);
      ro.disconnect();
      quad.geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={containerRef} className={className} aria-hidden="true" />;
}
