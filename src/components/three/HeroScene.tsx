'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  createMicRig,
  createSparkleTexture,
  createStudioEnvironment,
} from './chromeKit';

/**
 * - `pin`:  intro loader — nothing but the starfield and the logo.
 * - `drop`: the mic drops in on its curly cord.
 * - `hang`: interactive landing state — the mic swings toward the cursor and
 *           can be smacked with a click/tap.
 * - `exit`: the cord yanks the mic back up out of frame (entering the map).
 */
export type HeroPhase = 'pin' | 'drop' | 'hang' | 'exit';

interface HeroSceneProps {
  phase: HeroPhase;
  className?: string;
  /** Fires when the user clicks/taps the mic itself. */
  onMicTap?: () => void;
}

const FOV = 30;
const CAMERA_Z = 10;
/** How far above the top edge the cord is anchored (world units). */
const PIVOT_MARGIN = 0.6;
/** Shortest straight cord between the anchor and the coil. */
const MIN_CORD = 0.15;
/** Most the curly cord may stretch, as a multiple of its rest length. */
const MAX_STRETCH = 2.6;

export function HeroScene({ phase, className, onMicTap }: HeroSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const phaseRef = useRef<HeroPhase>(phase);
  const onMicTapRef = useRef(onMicTap);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    onMicTapRef.current = onMicTap;
  }, [onMicTap]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      return; // No WebGL: the page still works without the 3D hero.
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const envMap = createStudioEnvironment(renderer);
    scene.environment = envMap;

    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
    camera.position.set(0, 0, CAMERA_Z);

    // A touch of direct light for a hot spot on the chrome.
    const key = new THREE.DirectionalLight(0xffffff, 1.4);
    key.position.set(-3, 4, 6);
    scene.add(key);

    const rig = createMicRig();
    scene.add(rig.pivot);

    const sparkleTex = createSparkleTexture();
    const sparkles = Array.from({ length: 3 }, (_, i) => {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: sparkleTex,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          transparent: true,
          opacity: 0,
        }),
      );
      s.userData.seed = i * 2.1;
      scene.add(s);
      return s;
    });

    /* ---------------------------- Layout ---------------------------- */
    const view = { halfH: 1, halfW: 1, pivotY: 3, cordTarget: 0.6, mobile: false };

    function resize() {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      view.halfH = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * CAMERA_Z;
      view.halfW = view.halfH * camera.aspect;
      view.mobile = w < 640;
      // The cord's anchor sits well above the top edge, so the cord always
      // runs off-screen however the mic swings or bounces.
      view.pivotY = view.halfH + PIVOT_MARGIN;
      // Where the bottom of the grille should rest
      const headBottom = view.mobile ? -view.halfH * 0.05 : -view.halfH * 0.32;
      const total = view.pivotY - headBottom;
      // Shrink the rig if even the shortest cord would hang the head too low
      const scale = Math.min(view.mobile ? 0.9 : 1, total / (MIN_CORD + rig.coilLength + rig.micLength));
      view.cordTarget = Math.max(MIN_CORD, total / scale - rig.coilLength - rig.micLength);
      rig.pivot.scale.setScalar(scale);
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    /* --------------------------- Pointer ---------------------------- */
    const pointer = { x: 0, y: 0, active: false };
    function onPointerMove(e: PointerEvent) {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
      pointer.active = true;
    }

    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    function onPointerDown(e: PointerEvent) {
      if (phaseRef.current !== 'hang') return;
      const target = e.target as Element | null;
      if (target?.closest('a, button, input, [role="button"]')) return;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      ndc.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(ndc, camera);
      const hit = raycaster.intersectObjects(rig.meshes, false)[0];
      if (hit) {
        const dir = hit.point.x >= rig.pivot.position.x ? -1 : 1;
        swing.vel += dir * (2.6 + Math.random() * 1.2);
        swing.phiVel += (Math.random() - 0.5) * 2;
        twist.vel += dir * 6;
        drop.stretchVel += 3;
        onMicTapRef.current?.();
      }
    }
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown);

    /* ---------------------------- State ----------------------------- */
    const swing = { theta: 0, vel: 0, phi: 0, phiVel: 0 };
    const twist = { angle: 0.4, vel: 0 };
    const drop = { offset: 0, offsetVel: 0, stretch: 1, stretchVel: 0, started: false };
    const headLocal = new THREE.Vector3(0, -rig.headDepth, 0);
    const headWorld = new THREE.Vector3();

    rig.pivot.position.set(0, view.pivotY, 0);
    rig.layout(view.cordTarget, 1);
    rig.pivot.visible = false;

    /* ---------------------------- Loop ------------------------------ */
    const timer = new THREE.Timer();
    timer.connect(document);
    let raf = 0;
    let running = true;

    function frame(timestamp?: number) {
      raf = requestAnimationFrame(frame);
      if (!running) return;
      timer.update(timestamp);
      const dt = Math.min(timer.getDelta(), 1 / 30);
      const t = timer.getElapsed();
      const p = phaseRef.current;

      /* Mic drop */
      if (p !== 'pin') {
        rig.pivot.visible = true;
        if (!drop.started) {
          drop.started = true;
          // Start fully above the viewport, then fall in
          drop.offset = reducedMotion ? 0 : view.cordTarget + rig.coilLength + rig.micLength + 0.6;
          drop.offsetVel = 0;
        }
        if (reducedMotion) {
          drop.offset = p === 'exit' ? 50 : 0;
          drop.stretch = 1;
        } else {
          // Drops in, the curly cord catches it like a bungee, recoils, settles.
          // On exit the target jumps above the viewport and the mic is yanked up.
          const exiting = p === 'exit';
          const offsetTarget = exiting ? view.cordTarget + rig.coilLength + rig.micLength + 2 : 0;
          // Below its rest point the mic is held by the stretched coil, which
          // is stiffer and soaks up the fall
          const [k, c] = exiting ? [60, 9] : drop.offset < 0 ? [60, 9] : [34, 3.6];
          const acc = k * (offsetTarget - drop.offset) - c * drop.offsetVel;
          drop.offsetVel += acc * dt;
          drop.offset += drop.offsetVel * dt;
          // The curly cord stretches as the fall brakes, then recoils
          const sAcc = 110 * (1 - drop.stretch) - 6 * drop.stretchVel + acc * 0.022;
          drop.stretchVel += sAcc * dt;
          drop.stretch = THREE.MathUtils.clamp(drop.stretch + drop.stretchVel * dt, 0.7, 1.9);
        }
        // The anchor never comes below its resting place above the top edge:
        // any overshoot below rest goes into stretching the coil instead.
        const below = Math.max(0, -drop.offset) / rig.pivot.scale.y;
        rig.pivot.position.y = view.pivotY + Math.max(0, drop.offset);
        rig.layout(
          view.cordTarget,
          THREE.MathUtils.clamp(drop.stretch + below / rig.coilLength, 0.7, MAX_STRETCH),
        );
      }

      /* Pendulum swing toward the cursor */
      const followX = pointer.active ? pointer.x : Math.sin(t * 0.35) * 0.4;
      const targetTheta = reducedMotion ? 0 : followX * 0.11 + Math.sin(t * 0.8) * 0.012;
      const targetPhi = reducedMotion ? 0 : (pointer.active ? pointer.y : 0) * -0.06;
      swing.vel += (16 * (targetTheta - swing.theta) - 1.8 * swing.vel) * dt;
      swing.theta += swing.vel * dt;
      swing.phiVel += (16 * (targetPhi - swing.phi) - 1.8 * swing.phiVel) * dt;
      swing.phi += swing.phiVel * dt;
      rig.pivot.rotation.z = swing.theta;
      rig.pivot.rotation.x = swing.phi;

      /* Slow twist so the chrome catches the light */
      const targetTwist = reducedMotion ? 0.4 : 0.4 + followX * 0.9 + Math.sin(t * 0.4) * 0.25;
      twist.vel += (5 * (targetTwist - twist.angle) - 1.4 * twist.vel) * dt;
      twist.angle += twist.vel * dt;
      rig.mic.rotation.y = twist.angle;
      rig.coil.rotation.y = twist.angle * 0.5;

      rig.mic.localToWorld(headWorld.copy(headLocal));

      /* Sparkles */
      sparkles.forEach((s) => {
        const seed = s.userData.seed as number;
        const tw = Math.max(0, Math.sin(t * 1.7 + seed * 3.1));
        const mat = s.material as THREE.SpriteMaterial;
        if (p === 'pin') {
          mat.opacity = 0;
        } else {
          const angle = seed + t * 0.25;
          s.position.set(
            headWorld.x + Math.cos(angle) * 0.34,
            headWorld.y + Math.sin(angle * 1.3) * 0.3,
            headWorld.z + 0.5,
          );
          mat.opacity = Math.pow(tw, 6) * 0.9 * (reducedMotion ? 0.5 : 1);
          s.scale.setScalar(0.25 + Math.pow(tw, 4) * 0.35);
        }
        mat.rotation = t * 0.3 + seed;
      });

      renderer.render(scene, camera);
    }
    frame();

    function onVisibility() {
      running = !document.hidden;
    }
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('visibilitychange', onVisibility);
      timer.dispose();
      rig.dispose();
      sparkles.forEach((s) => (s.material as THREE.Material).dispose());
      sparkleTex.dispose();
      envMap.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={containerRef} className={className} aria-hidden="true" />;
}
