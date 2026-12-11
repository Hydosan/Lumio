import * as THREE from 'three';

/**
 * Procedural chrome kit for LUMIO's 3D hero: a vintage handheld microphone
 * hanging from a curly cord, a crimson-chrome map pin, and a studio
 * environment map that gives chrome its hard black/white reflection bands.
 *
 * Everything is generated in code (no downloaded models), so it stays tiny
 * and fully original.
 */

export const CRIMSON = new THREE.Color('#e51919');

/* -------------------------------------------------------------------------- */
/* Studio environment                                                          */
/* -------------------------------------------------------------------------- */

/**
 * Builds a PMREM environment from a tiny procedural "photo studio":
 * a bright ceiling, a dark horizon band and a few HDR strip lights. Chrome
 * reflecting this reads as liquid metal on both paper and black backgrounds.
 */
export function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const envScene = new THREE.Scene();

  // Gradient dome via vertex colours (top: white, horizon: near-black, floor: grey)
  const dome = new THREE.SphereGeometry(20, 64, 32);
  const colors: number[] = [];
  const pos = dome.attributes.position;
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 20; // -1..1
    if (y > 0.18) c.setScalar(THREE.MathUtils.lerp(0.9, 1.25, (y - 0.18) / 0.82));
    else if (y > 0.02) c.setScalar(THREE.MathUtils.lerp(0.05, 0.9, (y - 0.02) / 0.16));
    else if (y > -0.08) c.setScalar(0.02);
    else c.setScalar(THREE.MathUtils.lerp(0.12, 0.42, Math.min(1, (-y - 0.08) / 0.6)));
    colors.push(c.r, c.g, c.b);
  }
  dome.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  envScene.add(
    new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })),
  );

  // HDR strip lights for crisp specular streaks
  const strip = (w: number, h: number, x: number, y: number, z: number, intensity: number) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(intensity, intensity, intensity),
        side: THREE.DoubleSide,
      }),
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    envScene.add(m);
  };
  strip(1.2, 14, -9, 2, 6, 7);
  strip(1.2, 14, 9, 2, 6, 5);
  strip(10, 1.4, 0, 9, 3, 4);
  strip(0.6, 10, 0, 1, -10, 3);
  // A dark slab to the side adds a deep black band down the chrome
  const slab = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 18),
    new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide }),
  );
  slab.position.set(5, 0, 9);
  slab.lookAt(0, 0, 0);
  envScene.add(slab);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(envScene, 0.02);
  pmrem.dispose();
  envScene.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
  return rt.texture;
}

/* -------------------------------------------------------------------------- */
/* Materials                                                                   */
/* -------------------------------------------------------------------------- */

export function chromeMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 1,
    roughness: 0.07,
    clearcoat: 0.4,
    clearcoatRoughness: 0.08,
  });
}

export function crimsonChromeMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#d0101c'),
    metalness: 0.82,
    roughness: 0.14,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    iridescence: 0.35,
    iridescenceIOR: 1.6,
    sheen: 0.6,
    sheenColor: new THREE.Color('#ff3a3a'),
  });
}

/** Diamond wire-mesh alpha map for the mic grille. */
function createGrilleTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size / 2;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3.2;
    const step = 14;
    ctx.beginPath();
    for (let x = -canvas.height; x < canvas.width + canvas.height; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x + canvas.height, canvas.height);
      ctx.moveTo(x, canvas.height);
      ctx.lineTo(x + canvas.height, 0);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/* -------------------------------------------------------------------------- */
/* Microphone                                                                  */
/* -------------------------------------------------------------------------- */

export interface MicRig {
  /** Pivot at the top of the cord; rotate it to swing the whole mic. */
  pivot: THREE.Group;
  /** Straight cord from pivot to the coil; scale.y = cord length. */
  cord: THREE.Mesh;
  /** Curly cord section; scale.y stretches it like a spring. */
  coil: THREE.Group;
  /** The mic body itself (tail up, grille head down). */
  mic: THREE.Group;
  /** Natural (unstretched) length of the coil section. */
  coilLength: number;
  /** Total length of the mic body, tail to grille. */
  micLength: number;
  /** Every mesh in the rig, for raycasting / disposal. */
  meshes: THREE.Mesh[];
  /** Places the coil and mic for a given cord length + coil stretch. */
  layout: (cordLength: number, coilStretch: number) => void;
  dispose: () => void;
}

/**
 * A vintage handheld mic hanging head-down from a curly cord.
 * Local units: the mic is ~2.1 units long, grille ball radius 0.42.
 */
export function createMicRig(): MicRig {
  const chrome = chromeMaterial();
  const darkMetal = new THREE.MeshPhysicalMaterial({
    color: 0x0c0c0c,
    metalness: 0.6,
    roughness: 0.45,
  });
  const cordMat = new THREE.MeshPhysicalMaterial({
    color: 0x141414,
    metalness: 0.2,
    roughness: 0.32,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
  });
  const grilleAlpha = createGrilleTexture();
  const grilleMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 1,
    roughness: 0.16,
    alphaMap: grilleAlpha,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
  });
  grilleAlpha.repeat.set(3, 3);

  const meshes: THREE.Mesh[] = [];
  const track = <T extends THREE.Mesh>(m: T) => {
    meshes.push(m);
    return m;
  };

  const pivot = new THREE.Group();

  // Straight cord: unit-length cylinder hanging downward, scaled in Y
  const cordGeo = new THREE.CylinderGeometry(0.035, 0.035, 1, 12, 1);
  cordGeo.translate(0, -0.5, 0);
  const cord = track(new THREE.Mesh(cordGeo, cordMat));
  pivot.add(cord);

  // Curly cord: helix tube, built pointing down from 0 to -coilLength
  const coilLength = 0.95;
  const turns = 11;
  const coilRadius = 0.085;
  const helixPoints: THREE.Vector3[] = [];
  const helixSamples = turns * 24;
  for (let i = 0; i <= helixSamples; i++) {
    const t = i / helixSamples;
    const a = t * Math.PI * 2 * turns;
    // taper the coil into straight cord at both ends
    const ease = Math.min(1, Math.min(t, 1 - t) * 10);
    helixPoints.push(
      new THREE.Vector3(Math.cos(a) * coilRadius * ease, -t * coilLength, Math.sin(a) * coilRadius * ease),
    );
  }
  const helix = new THREE.CatmullRomCurve3(helixPoints);
  const coilGeo = new THREE.TubeGeometry(helix, turns * 28, 0.026, 8, false);
  const coil = new THREE.Group();
  coil.add(track(new THREE.Mesh(coilGeo, cordMat)));
  pivot.add(coil);

  // Mic body — built tail-up at y=0, head-down at y=-micLength
  const mic = new THREE.Group();
  pivot.add(mic);

  // XLR tail connector
  const tailGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.22, 32);
  tailGeo.translate(0, -0.11, 0);
  mic.add(track(new THREE.Mesh(tailGeo, darkMetal)));
  const tailRing = new THREE.TorusGeometry(0.135, 0.018, 12, 48);
  tailRing.rotateX(Math.PI / 2);
  tailRing.translate(0, -0.22, 0);
  mic.add(track(new THREE.Mesh(tailRing, chrome)));

  // Tapered handle (lathe profile, radius grows toward the head)
  const handleLen = 1.18;
  const profile: THREE.Vector2[] = [];
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    let r = THREE.MathUtils.lerp(0.15, 0.235, Math.pow(t, 1.6));
    // two subtle machined grooves
    if (Math.abs(t - 0.18) < 0.02 || Math.abs(t - 0.24) < 0.02) r -= 0.012;
    profile.push(new THREE.Vector2(r, -0.22 - t * handleLen));
  }
  profile.unshift(new THREE.Vector2(0.001, -0.22));
  const handleGeo = new THREE.LatheGeometry(profile, 64);
  mic.add(track(new THREE.Mesh(handleGeo, chrome)));

  // Collar ring between handle and grille
  const collarY = -0.22 - handleLen;
  const collarGeo = new THREE.CylinderGeometry(0.29, 0.26, 0.12, 64);
  collarGeo.translate(0, collarY - 0.06, 0);
  mic.add(track(new THREE.Mesh(collarGeo, chrome)));
  const collarBand = new THREE.TorusGeometry(0.292, 0.022, 12, 64);
  collarBand.rotateX(Math.PI / 2);
  collarBand.translate(0, collarY - 0.12, 0);
  mic.add(track(new THREE.Mesh(collarBand, chrome)));

  // Grille ball: dark inner foam + chrome wire mesh + equator band
  const headR = 0.42;
  const headY = collarY - 0.12 - headR * 0.82;
  const inner = new THREE.SphereGeometry(headR * 0.93, 48, 32);
  inner.translate(0, headY, 0);
  mic.add(track(new THREE.Mesh(inner, darkMetal)));
  const grille = new THREE.SphereGeometry(headR, 64, 48);
  grille.translate(0, headY, 0);
  mic.add(track(new THREE.Mesh(grille, grilleMat)));
  const band = new THREE.TorusGeometry(headR * 1.005, 0.03, 16, 96);
  band.rotateX(Math.PI / 2);
  band.translate(0, headY + headR * 0.22, 0);
  mic.add(track(new THREE.Mesh(band, chrome)));
  // Small solid cap at the bottom pole hides grille pinching
  const capMesh = track(new THREE.Mesh(new THREE.CircleGeometry(headR * 0.16, 32), chrome));
  capMesh.rotation.x = Math.PI / 2;
  capMesh.position.y = headY - headR + 0.004;
  mic.add(capMesh);

  const micLength = -(headY - headR);

  const layout = (cordLength: number, coilStretch: number) => {
    const len = Math.max(0.001, cordLength);
    cord.scale.set(1, len, 1);
    coil.position.y = -len;
    coil.scale.y = coilStretch;
    mic.position.y = -len - coilLength * coilStretch;
  };
  layout(1, 1);

  const dispose = () => {
    meshes.forEach((m) => m.geometry.dispose());
    [chrome, darkMetal, cordMat, grilleMat].forEach((m) => m.dispose());
    grilleAlpha.dispose();
  };

  return { pivot, cord, coil, mic, coilLength, micLength, meshes, layout, dispose };
}

/* -------------------------------------------------------------------------- */
/* Map pin                                                                     */
/* -------------------------------------------------------------------------- */

/** Chunky crimson-chrome map pin (tip at y=0, head above). */
export function createPin(): { group: THREE.Group; dispose: () => void } {
  const mat = crimsonChromeMaterial();
  const chrome = chromeMaterial();
  const group = new THREE.Group();

  // Teardrop lathe profile: point at bottom, ball on top
  const pts: THREE.Vector2[] = [new THREE.Vector2(0.001, 0)];
  const headR = 0.34;
  const headCY = 0.78;
  // cone flank tangent to the ball
  const tangentAngle = Math.asin(headR / headCY);
  const flankSteps = 18;
  const tanY = headCY - headR * Math.sin(tangentAngle);
  const tanR = headR * Math.cos(tangentAngle);
  for (let i = 1; i <= flankSteps; i++) {
    const t = i / flankSteps;
    pts.push(new THREE.Vector2(tanR * t, tanY * t));
  }
  const arcSteps = 36;
  const startA = -tangentAngle;
  for (let i = 1; i <= arcSteps; i++) {
    const a = startA + (i / arcSteps) * (Math.PI / 2 - startA);
    pts.push(new THREE.Vector2(Math.max(0.001, Math.cos(a) * headR), headCY + Math.sin(a) * headR));
  }
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 72), mat);
  group.add(body);

  // Chrome eyelet ring on both faces of the head
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 16, 64), chrome);
  ring.position.set(0, headCY, headR * 0.9);
  group.add(ring);
  const ringBack = ring.clone();
  ringBack.position.z = -headR * 0.9;
  group.add(ringBack);
  const hole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.13, headR * 1.9, 32),
    new THREE.MeshBasicMaterial({ color: 0x050505 }),
  );
  hole.rotation.x = Math.PI / 2;
  hole.position.y = headCY;
  group.add(hole);

  const dispose = () => {
    group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    mat.dispose();
    chrome.dispose();
    (hole.material as THREE.Material).dispose();
  };
  return { group, dispose };
}

/* -------------------------------------------------------------------------- */
/* Sparkles                                                                    */
/* -------------------------------------------------------------------------- */

/** Additive four-point star glint texture. */
export function createSparkleTexture(): THREE.CanvasTexture {
  const s = 128;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.12, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.4, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    ctx.globalCompositeOperation = 'lighter';
    for (const [w, h] of [
      [s, 3],
      [3, s],
    ]) {
      const lg = ctx.createLinearGradient(
        w > h ? 0 : s / 2,
        w > h ? s / 2 : 0,
        w > h ? s : s / 2,
        w > h ? s / 2 : s,
      );
      lg.addColorStop(0, 'rgba(255,255,255,0)');
      lg.addColorStop(0.5, 'rgba(255,255,255,1)');
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = lg;
      ctx.fillRect((s - w) / 2, (s - h) / 2, w, h);
    }
  }
  return new THREE.CanvasTexture(canvas);
}

/** Disposes every geometry/material/texture reachable from an object. */
export function disposeObject(root: THREE.Object3D) {
  root.traverse((o) => {
    if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) {
      o.geometry?.dispose();
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => {
        if ('map' in m && m.map instanceof THREE.Texture) m.map.dispose();
        m.dispose();
      });
    }
  });
}
