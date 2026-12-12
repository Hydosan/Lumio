'use client';

import { useEffect, useRef } from 'react';

interface StarfieldProps {
  /** `stars`: slow twinkling dust. `streaks`: warp-speed rain as the mic drops. */
  mode: 'stars' | 'streaks';
  className?: string;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  size: number;
  twinkle: number;
}

/** Lightweight 2D-canvas star dust / warp streaks for the black intro screen. */
export function Starfield({ mode, className }: StarfieldProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modeRef = useRef(mode);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(window.devicePixelRatio, 2);
    let w = 1;
    let h = 1;

    const particles: Particle[] = [];
    function seed() {
      particles.length = 0;
      const count = Math.round((w * h) / 9000);
      for (let i = 0; i < count; i++) {
        particles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          z: 0.3 + Math.random() * 0.7,
          size: Math.random() < 0.08 ? 2.4 : Math.random() < 0.3 ? 1.6 : 1,
          twinkle: Math.random() * Math.PI * 2,
        });
      }
    }

    function resize() {
      if (!canvas) return;
      w = canvas.clientWidth || window.innerWidth;
      h = canvas.clientHeight || window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed();
    }
    resize();
    window.addEventListener('resize', resize);

    let warp = 0; // 0 = stars, 1 = full streaks
    let raf = 0;
    let last = performance.now();
    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      if (!ctx) return;
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      const target = modeRef.current === 'streaks' ? 1 : 0;
      warp += (target - warp) * Math.min(1, dt * 2.5);

      ctx.clearRect(0, 0, w, h);
      for (const p of particles) {
        const speed = reducedMotion ? 0 : (6 + warp * 1300) * p.z;
        p.y += speed * dt;
        p.x -= speed * dt * 0.08 * warp; // slight diagonal slant
        p.twinkle += dt * (1.5 + p.z * 2);
        if (p.y > h + 60) {
          p.y = -60;
          p.x = Math.random() * (w + 80);
        }
        if (p.x < -60) p.x = w + 40;

        const tw = 0.45 + 0.55 * Math.abs(Math.sin(p.twinkle));
        const alpha = (0.35 + p.z * 0.65) * (warp > 0.1 ? 0.75 : tw);
        if (warp > 0.05) {
          const len = 4 + warp * 90 * p.z;
          ctx.strokeStyle = `rgba(239,239,239,${alpha * Math.min(1, warp * 1.5)})`;
          ctx.lineWidth = p.size * 0.9;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + len * 0.08, p.y - len);
          ctx.stroke();
        }
        if (warp < 0.95) {
          ctx.fillStyle = `rgba(239,239,239,${alpha * (1 - warp)})`;
          ctx.fillRect(p.x, p.y, p.size, p.size);
        }
      }
    }
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
