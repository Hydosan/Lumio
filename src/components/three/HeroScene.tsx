'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  createMicRig,
  createPin,
  createSparkleTexture,
  createStudioEnvironment,
} from './chromeKit';

/**
 * - `pin`:  intro loader — the crimson chrome pin spins alone in the dark.
 * - `drop`: the mic drops in on its curly cord and the pin flies into orbit.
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

    // A touch of direct light so the crimson pin gets a hot spot.
    const key = new THREE.DirectionalLight(0xffffff, 1.4);
    key.position.set(-3, 4, 6);
    scene.add(key);

    const rig = createMicRig();
    scene.add(rig.pivot);

    const pin = createPin();
    scene.add(pin.group);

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
      view.pivotY = view.halfH + 0.35;
      // Where the bottom of the grille should rest
      const headBottom = view.mobile ? -view.halfH * 0.05 : -view.halfH * 0.32;
      const total = view.pivotY - headBottom;
      view.cordTarget = Math.max(0.15, total - rig.coilLength - rig.micLength);
      const scale = view.mobile ? 0.9 : 1;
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
    const pinState = { spin: 0, spinVel: 14, toOrbit: 0 };
    const headLocal = new THREE.Vector3(0, -rig.micLength + 0.42, 0);
    const headWorld = new THREE.Vector3();

    rig.pivot.position.set(0, view.pivotY, 0);
    rig.layout(view.cordTarget, 1);
    rig.pivot.visible = false;

    if (reducedMotion) {
      pinState.spinVel = 1;
    }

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
          // Underdamped spring: drops, overshoots, bounces on the cord, settles.
          // On exit the target jumps above the viewport and the mic is yanked up.
          const exiting = p === 'exit';
          const offsetTarget = exiting ? view.cordTarget + rig.coilLength + rig.micLength + 2 : 0;
          const acc = (exiting ? 60 : 34) * (offsetTarget - drop.offset) - (exiting ? 9 : 3.6) * drop.offsetVel;
          drop.offsetVel += acc * dt;
          drop.offset += drop.offsetVel * dt;
          // The curly cord stretches as the fall brakes, then recoils
          const sAcc = 110 * (1 - drop.stretch) - 6 * drop.stretchVel + acc * 0.022;
          drop.stretchVel += sAcc * dt;
          drop.stretch = THREE.MathUtils.clamp(drop.stretch + drop.stretchVel * dt, 0.7, 1.9);
        }
        rig.pivot.position.y = view.pivotY + drop.offset;
        rig.layout(view.cordTarget, drop.stretch);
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

      /* Pin: spins center-stage in the intro, then orbits the grille */
      rig.mic.localToWorld(headWorld.copy(headLocal));
      const orbitTarget = p === 'pin' ? 0 : 1;
      pinState.toOrbit += (orbitTarget - pinState.toOrbit) * Math.min(1, dt * (reducedMotion ? 20 : 2.2));
      const o = pinState.toOrbit;
      pinState.spinVel += ((p === 'pin' ? 5.5 : 1.6) - pinState.spinVel) * Math.min(1, dt * 1.5);
      pinState.spin += pinState.spinVel * dt * (reducedMotion ? 0.2 : 1);

      const orbitA = t * (reducedMotion ? 0.15 : 0.85);
      const orbitR = view.mobile ? 0.62 : 0.78;
      const orbitPos = new THREE.Vector3(
        headWorld.x + Math.cos(orbitA) * orbitR,
        headWorld.y - 0.55 + Math.sin(t * 1.3) * 0.08,
        headWorld.z + Math.sin(orbitA) * orbitR,
      );
      const centerPos = new THREE.Vector3(0, -0.45 + Math.sin(t * 1.6) * 0.04, 0);
      pin.group.position.lerpVectors(centerPos, orbitPos, o);
      const pinScale = THREE.MathUtils.lerp(view.mobile ? 0.95 : 1.15, view.mobile ? 0.36 : 0.42, o);
      pin.group.scale.setScalar(pinScale);
      pin.group.rotation.set(0.18 * (1 - o) + Math.sin(t) * 0.1 * o, pinState.spin, 0.12 * o);

      /* Sparkles */
      sparkles.forEach((s, i) => {
        const seed = s.userData.seed as number;
        const tw = Math.max(0, Math.sin(t * 1.7 + seed * 3.1));
        const mat = s.material as THREE.SpriteMaterial;
        if (p === 'pin') {
          if (i === 0) {
            s.position.set(pin.group.position.x + 0.18, pin.group.position.y + 1.05 * pinScale, 0.6);
            mat.opacity = 0.6 + tw * 0.4;
            s.scale.setScalar(0.5 + tw * 0.35);
          } else {
            mat.opacity = 0;
          }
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
      pin.dispose();
      sparkles.forEach((s) => (s.material as THREE.Material).dispose());
      sparkleTex.dispose();
      envMap.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={containerRef} className={className} aria-hidden="true" />;
}
