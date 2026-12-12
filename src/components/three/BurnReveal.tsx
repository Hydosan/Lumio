'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface BurnRevealProps {
  /** Index of the hovered menu item, or null when nothing is hovered. */
  activeIndex: number | null;
  /** Poster image URLs (same-origin preferred) pasted onto the reveal wall. */
  posters: string[];
  className?: string;
}

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Animated fbm threshold burn: paper scorches, ember edges glow crimson-orange,
// and a wheatpasted wall of gig posters shows through the holes.
const FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uWall;
  uniform float uProgress;
  uniform float uTime;
  uniform float uAspect;
  uniform float uWallAspect;
  uniform vec2 uOffset;
  uniform float uSeed;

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
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = p * 2.03 + vec2(17.1, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = vec2(vUv.x * uAspect, vUv.y);
    float n = fbm(p * 2.4 + uSeed * 7.0 + vec2(uTime * 0.025, -uTime * 0.018));
    n = n * 0.85 + noise(p * 18.0 + uSeed) * 0.15;

    // fbm sits mostly in 0.2..0.8, so the burn starts quickly and finishes clean
    float edge = -0.05 + uProgress * 0.98;
    float d = edge - n;

    // Cover-fit the poster wall, with a small drift that never runs past the
    // texture's edge (an unbounded drift smeared the edge pixels across the screen)
    vec2 wuv = vUv - 0.5;
    if (uAspect > uWallAspect) {
      wuv.y *= uWallAspect / uAspect;
    } else {
      wuv.x *= uAspect / uWallAspect;
    }
    vec2 drift = vec2(sin(uTime * 0.06), cos(uTime * 0.05)) * 0.012;
    wuv = clamp(wuv * 0.9 + 0.5 + uOffset + drift, 0.0, 1.0);
    vec3 wall = texture2D(uWall, wuv).rgb;
    // Grade: punchy contrast and a little warmth, then dimmed so light type
    // on top of the wall stays readable
    wall = clamp((wall - 0.5) * 1.15 + 0.5, 0.0, 1.0);
    wall *= vec3(1.04, 0.98, 0.94) * 0.5;
    wall += (hash(vUv * 900.0 + floor(uTime * 24.0)) - 0.5) * 0.035;

    vec3 ember = mix(vec3(1.0, 0.82, 0.38), vec3(0.95, 0.12, 0.08), smoothstep(0.0, 0.03, d));
    vec3 charred = vec3(0.09, 0.035, 0.02);

    vec4 color = vec4(0.0);
    if (d > 0.0) {
      vec3 c = wall;
      c = mix(charred, c, smoothstep(0.035, 0.085, d));
      c = mix(ember, c, smoothstep(0.0, 0.04, d));
      color = vec4(c, 1.0);
    } else {
      // Scorch halo on the paper just outside the hole
      float scorch = smoothstep(-0.06, 0.0, d);
      color = vec4(vec3(0.24, 0.12, 0.05), scorch * scorch * 0.55);
    }
    gl_FragColor = color;
  }
`;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/** Paints a wheatpaste wall of overlapping, slightly rotated posters. */
async function buildPosterWall(posters: string[]): Promise<HTMLCanvasElement> {
  const W = 2048;
  const H = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#161616';
  ctx.fillRect(0, 0, W, H);

  const results = await Promise.allSettled(posters.map(loadImage));
  const imgs = results
    .filter((r): r is PromiseFulfilledResult<HTMLImageElement> => r.status === 'fulfilled')
    .map((r) => r.value);
  if (imgs.length === 0) return canvas;

  // Deterministic pseudo-random so the wall is stable between hovers
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const cols = 7;
  const pw = W / (cols - 0.8);
  const ph = pw * 1.25;
  let k = 0;
  for (let row = -1; row * ph * 0.82 < H + ph; row++) {
    for (let col = -1; col <= cols; col++) {
      const img = imgs[k++ % imgs.length];
      const x = col * pw * 0.94 + (row % 2 ? pw * 0.45 : 0) + (rand() - 0.5) * 30;
      const y = row * ph * 0.82 + (rand() - 0.5) * 40;
      ctx.save();
      ctx.translate(x + pw / 2, y + ph / 2);
      ctx.rotate((rand() - 0.5) * 0.08);
      // cover-crop each poster into the 4:5 slot
      const ir = img.width / img.height;
      const sr = pw / ph;
      let sw = img.width;
      let sh = img.height;
      if (ir > sr) sw = img.height * sr;
      else sh = img.width / sr;
      ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, -pw / 2, -ph / 2, pw, ph);
      // torn paper edge + paste sheen
      ctx.strokeStyle = 'rgba(239,239,239,0.55)';
      ctx.lineWidth = 3;
      ctx.strokeRect(-pw / 2, -ph / 2, pw, ph);
      ctx.fillStyle = `rgba(255,255,255,${0.03 + rand() * 0.05})`;
      ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
      ctx.restore();
    }
  }
  return canvas;
}

export function BurnReveal({ activeIndex, posters, className }: BurnRevealProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeRef = useRef<number | null>(activeIndex);
  const wallRef = useRef<THREE.Texture | null>(null);
  const postersKey = posters.join('|');

  useEffect(() => {
    activeRef.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, premultipliedAlpha: false });
    } catch {
      return;
    }
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const wallTexture = new THREE.Texture();
    wallTexture.colorSpace = THREE.SRGBColorSpace;
    wallRef.current = wallTexture;
    const uniforms = {
      uWall: { value: wallTexture },
      uProgress: { value: 0 },
      uTime: { value: 0 },
      uAspect: { value: 1 },
      uWallAspect: { value: 2048 / 1280 },
      uOffset: { value: new THREE.Vector2() },
      uSeed: { value: 0 },
    };
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms,
      transparent: true,
      depthTest: false,
    });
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

    const timer = new THREE.Timer();
    timer.connect(document);
    let raf = 0;
    let lastIndex = -1;
    let drawnEmpty = false;
    function frame(timestamp?: number) {
      raf = requestAnimationFrame(frame);
      timer.update(timestamp);
      const dt = Math.min(timer.getDelta(), 1 / 30);
      const idx = activeRef.current;
      const target = idx === null ? 0 : 1;
      const speed = target > uniforms.uProgress.value ? 1.9 : 2.6;
      if (reducedMotion) {
        uniforms.uProgress.value = target;
      } else {
        const delta = target - uniforms.uProgress.value;
        uniforms.uProgress.value += Math.sign(delta) * Math.min(Math.abs(delta), speed * dt);
      }
      if (idx !== null && idx !== lastIndex) {
        lastIndex = idx;
        // Each menu item burns a different pattern over a different stretch of wall
        uniforms.uSeed.value = idx * 1.37;
        uniforms.uOffset.value.set((idx % 2) * 0.05 - 0.025, Math.floor(idx / 2) * 0.04 - 0.02);
      }
      uniforms.uTime.value = timer.getElapsed();
      if (uniforms.uProgress.value <= 0.0005) {
        if (!drawnEmpty) {
          renderer.clear();
          drawnEmpty = true;
        }
        return;
      }
      drawnEmpty = false;
      renderer.render(scene, camera);
    }
    frame();

    return () => {
      wallRef.current = null;
      cancelAnimationFrame(raf);
      timer.dispose();
      ro.disconnect();
      quad.geometry.dispose();
      material.dispose();
      wallTexture.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  // Repaint the poster wall whenever the poster list changes (no new GL context)
  useEffect(() => {
    let cancelled = false;
    void buildPosterWall(postersKey ? postersKey.split('|') : []).then((canvas) => {
      const tex = wallRef.current;
      if (cancelled || !tex) return;
      tex.image = canvas;
      // Mipmaps keep the downscaled wall from shimmering as it drifts
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
    });
    return () => {
      cancelled = true;
    };
  }, [postersKey]);

  return <div ref={containerRef} className={className} aria-hidden="true" />;
}
