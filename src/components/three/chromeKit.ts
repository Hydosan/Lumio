import * as THREE from 'three';
import { BURST, LETTERS, LOGO_SHIFT_X, LOGO_SKEW_DEG, LOGO_VIEWBOX, O_COUNTER } from '../brand/logoPaths';

/**
 * Procedural chrome kit for LUMIO's 3D hero: a handheld microphone hanging
 * from a curly cord, and a studio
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

/** Canvas helper: returns a 2D context or null (no canvas support). */
function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext('2d')];
}

function canvasTexture(canvas: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Woven diamond wire mesh for the grille ball, as colour, roughness/metal and
 * bump maps. The holes are dark foam, the wires polished steel. It's opaque and
 * mipmapped, so it averages to a fine satin grey from afar instead of the
 * shimmering speckle an alpha-tested mesh gives.
 */
function createGrilleMaps() {
  const S = 128;
  const draw = (ctx: CanvasRenderingContext2D, hole: string, wire: string, core: string) => {
    ctx.fillStyle = hole;
    ctx.fillRect(0, 0, S, S);
    ctx.lineCap = 'square';
    for (const [width, color] of [
      [S * 0.2, wire],
      [S * 0.08, core],
    ] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (const o of [-S, 0, S]) {
        ctx.moveTo(o, 0);
        ctx.lineTo(o + S, S);
        ctx.moveTo(o + S, 0);
        ctx.lineTo(o, S);
      }
      ctx.stroke();
    }
  };
  const [colorCanvas, c1] = makeCanvas(S, S);
  const [ormCanvas, c2] = makeCanvas(S, S);
  const [bumpCanvas, c3] = makeCanvas(S, S);
  // colour: dark foam behind bright wire
  if (c1) draw(c1, '#141414', '#bdbdbd', '#ffffff');
  // G = roughness, B = metalness
  if (c2) draw(c2, 'rgb(0,235,10)', 'rgb(0,80,255)', 'rgb(0,45,255)');
  // height: wire crowns are highest
  if (c3) draw(c3, '#000', '#8a8a8a', '#fff');
  const maps = [canvasTexture(colorCanvas, true), canvasTexture(ormCanvas, false), canvasTexture(bumpCanvas, false)];
  maps.forEach((m) => {
    m.wrapS = THREE.RepeatWrapping;
    m.wrapT = THREE.RepeatWrapping;
    // Square cells at the equator: the sphere's u spans twice its v.
    m.repeat.set(56, 28);
  });
  const [map, orm, bump] = maps;
  return { map, orm, bump };
}

/** Length (along the handle) and width (around it) of the engraved logo. */
const ENGRAVE_LENGTH = 0.66;
const ENGRAVE_WIDTH = ENGRAVE_LENGTH * (LOGO_VIEWBOX[3] / LOGO_VIEWBOX[2]);
/** Margin (in texture px) of plain metal around the logo, so clamped edges stay blank. */
const ENGRAVE_PAD = 24;

/**
 * The LUMIO wordmark, engraved into the handle and filled with black enamel:
 * colour, roughness/metal and bump maps. Drawn turned 90° so it reads down the
 * length of the hanging mic, from the cable toward the grille.
 */
function createEngravingMaps(baseRoughness: number) {
  const along = 1024; // texture px along the handle (canvas height)
  const around = Math.round(along * (ENGRAVE_WIDTH / ENGRAVE_LENGTH)); // canvas width
  const W = around + ENGRAVE_PAD * 2;
  const H = along + ENGRAVE_PAD * 2;

  // The wordmark's coverage (white, on transparent), turned to read top to bottom
  const [mask, m] = makeCanvas(W, H);
  if (m) {
    const [vx, vy, vw] = LOGO_VIEWBOX;
    const k = along / vw;
    m.translate(ENGRAVE_PAD + around, ENGRAVE_PAD);
    m.rotate(Math.PI / 2);
    m.scale(k, k);
    m.translate(-vx + LOGO_SHIFT_X, -vy);
    m.transform(1, 0, Math.tan(THREE.MathUtils.degToRad(LOGO_SKEW_DEG)), 1, 0, 0);
    m.fillStyle = '#fff';
    m.fill(new Path2D(BURST));
    LETTERS.forEach((d) => m.fill(new Path2D(d)));
    m.globalCompositeOperation = 'destination-out';
    m.fill(new Path2D(O_COUNTER));
  }

  // Plain metal everywhere, the enamel value inside the letters
  const paint = (metal: string, enamel: string, blurPx = 0) => {
    const [canvas, ctx] = makeCanvas(W, H);
    if (!ctx) return canvas;
    ctx.fillStyle = metal;
    ctx.fillRect(0, 0, W, H);
    const [tinted, t] = makeCanvas(W, H);
    if (t) {
      t.drawImage(mask, 0, 0);
      t.globalCompositeOperation = 'source-in';
      t.fillStyle = enamel;
      t.fillRect(0, 0, W, H);
      if (blurPx) ctx.filter = `blur(${blurPx}px)`;
      ctx.drawImage(tinted, 0, 0);
    }
    return canvas;
  };

  const rough = Math.round(baseRoughness * 255);
  const map = canvasTexture(paint('#ffffff', '#1b1b1d'), true);
  // G = roughness, B = metalness: enamel is matte-ish and not metal
  const orm = canvasTexture(paint(`rgb(0,${rough},255)`, 'rgb(0,120,0)'), false);
  // Recessed letters with a softened cut edge
  const bump = canvasTexture(paint('#ffffff', '#000000', 1.5), false);
  [map, orm, bump].forEach((t) => {
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
  });
  return { map, orm, bump, texW: W, texH: H, around, along };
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
  /** The mic body itself (cable plug up, grille head down). */
  mic: THREE.Group;
  /** Natural (unstretched) length of the coil section. */
  coilLength: number;
  /** Total length of the mic body, cable boot to grille. */
  micLength: number;
  /** Radius of the grille ball, and its centre's distance below the mic top. */
  headRadius: number;
  headDepth: number;
  /** Every mesh in the rig, for raycasting / disposal. */
  meshes: THREE.Mesh[];
  /** Places the coil and mic for a given cord length + coil stretch. */
  layout: (cordLength: number, coilStretch: number) => void;
  dispose: () => void;
}

/**
 * The mic's angle around its own axis (local phi) that faces the camera when
 * it hangs at rest: HeroScene twists the mic to about +0.4 rad.
 */
const FRONT_PHI = -0.4;

/**
 * Lathe geometry from a top-to-bottom profile, with its seam at the back.
 * Three wants lathe profiles bottom-to-top (otherwise the faces point inward
 * and the camera sees the inside of the far wall), so it's reversed here.
 */
function lathe(profile: Array<[r: number, y: number]>, segments = 64) {
  return new THREE.LatheGeometry(
    [...profile].reverse().map(([r, y]) => new THREE.Vector2(r, y)),
    segments,
    FRONT_PHI - Math.PI,
    Math.PI * 2,
  );
}

/**
 * A handheld vocal mic hanging head-down from a curly cord: rubber boot and
 * XLR plug, a satin handle with the LUMIO wordmark engraved down its side,
 * a polished collar and a woven wire grille ball.
 * Local units: the mic is ~2.6 units long, grille ball radius 0.42.
 */
export function createMicRig(): MicRig {
  const chrome = chromeMaterial();
  const HANDLE_ROUGHNESS = 0.2;
  const engraving = createEngravingMaps(HANDLE_ROUGHNESS);
  // Satin, lathe-turned steel: the highlight smears along the handle.
  const handleMat = new THREE.MeshPhysicalMaterial({
    color: 0xe4e4e6,
    metalness: 1,
    roughness: 1, // scaled by the roughness map
    map: engraving.map,
    roughnessMap: engraving.orm,
    metalnessMap: engraving.orm,
    bumpMap: engraving.bump,
    bumpScale: 1.6,
    anisotropy: 0.45,
    anisotropyRotation: Math.PI / 2,
  });
  const satin = new THREE.MeshStandardMaterial({
    color: 0xd2d2d4,
    metalness: 1,
    roughness: 0.3,
  });
  const blackPlastic = new THREE.MeshStandardMaterial({
    color: 0x0b0b0b,
    metalness: 0,
    roughness: 0.38,
  });
  const rubber = new THREE.MeshStandardMaterial({
    color: 0x111111,
    metalness: 0,
    roughness: 0.42,
  });
  const grilleMaps = createGrilleMaps();
  const grilleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    metalness: 1,
    roughness: 1,
    map: grilleMaps.map,
    roughnessMap: grilleMaps.orm,
    metalnessMap: grilleMaps.orm,
    bumpMap: grilleMaps.bump,
    bumpScale: 2.2,
  });

  const meshes: THREE.Mesh[] = [];
  const track = <T extends THREE.Mesh>(m: T) => {
    meshes.push(m);
    return m;
  };

  const pivot = new THREE.Group();

  // Straight cord: unit-length cylinder hanging downward, scaled in Y
  const CORD_R = 0.034;
  const cordGeo = new THREE.CylinderGeometry(CORD_R, CORD_R, 1, 14, 1);
  cordGeo.translate(0, -0.5, 0);
  const cord = track(new THREE.Mesh(cordGeo, rubber));
  pivot.add(cord);

  // Curly cord: helix tube, built pointing down from 0 to -coilLength
  const coilLength = 0.95;
  const turns = 12;
  const coilRadius = 0.088;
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
  const coilGeo = new THREE.TubeGeometry(helix, turns * 28, 0.027, 10, false);
  const coil = new THREE.Group();
  coil.add(track(new THREE.Mesh(coilGeo, rubber)));
  pivot.add(coil);

  // Mic body — built cable-end up at y=0, head down at y=-micLength
  const mic = new THREE.Group();
  pivot.add(mic);

  // Rubber strain-relief boot, ribbed where the cable enters
  const BOOT_LEN = 0.24;
  const boot: Array<[number, number]> = [[0.001, 0]];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    let r = THREE.MathUtils.lerp(CORD_R + 0.004, 0.094, Math.pow(t, 1.5));
    if (t < 0.7) r += 0.006 * Math.max(0, Math.cos(t * Math.PI * 14));
    boot.push([r, -t * BOOT_LEN]);
  }
  mic.add(track(new THREE.Mesh(lathe(boot, 40), rubber)));

  // Female XLR plug: satin shell with a ring of grip grooves and a latch tab
  const PLUG_TOP = -BOOT_LEN;
  const PLUG_LEN = 0.3;
  const PLUG_R = 0.114;
  const plug: Array<[number, number]> = [[0.094, PLUG_TOP]];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const y = PLUG_TOP - t * PLUG_LEN;
    let r = PLUG_R;
    if (t < 0.08) r = THREE.MathUtils.lerp(0.098, PLUG_R, Math.sin((t / 0.08) * (Math.PI / 2)));
    if (t > 0.14 && t < 0.46) r -= 0.005 * Math.max(0, Math.sin(((t - 0.14) / 0.32) * Math.PI * 7));
    if (t > 0.97) r -= 0.004;
    plug.push([r, y]);
  }
  mic.add(track(new THREE.Mesh(lathe(plug), satin)));
  const latch = new THREE.BoxGeometry(0.046, 0.075, 0.03);
  latch.translate(0, 0, PLUG_R);
  latch.rotateY(FRONT_PHI);
  latch.translate(0, PLUG_TOP - PLUG_LEN * 0.74, 0);
  mic.add(track(new THREE.Mesh(latch, blackPlastic)));

  // Hairline seam where the plug meets the mic, then the polished tail ring
  const JOINT = PLUG_TOP - PLUG_LEN;
  const seam = new THREE.CylinderGeometry(0.108, 0.108, 0.008, 48, 1, true);
  seam.translate(0, JOINT, 0);
  mic.add(track(new THREE.Mesh(seam, blackPlastic)));
  const TAIL_LEN = 0.07;
  const tail = lathe(
    [
      [0.118, JOINT - 0.004],
      [0.13, JOINT - 0.012],
      [0.142, JOINT - TAIL_LEN * 0.6],
      [0.148, JOINT - TAIL_LEN],
    ],
    48,
  );
  mic.add(track(new THREE.Mesh(tail, chrome)));

  // Tapered handle (lathe profile, radius grows toward the head)
  const HANDLE_TOP = JOINT - TAIL_LEN;
  const handleLen = 1.18;
  const handleProfile: Array<[number, number]> = [[0.148, HANDLE_TOP]];
  const steps = 48;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    let r = THREE.MathUtils.lerp(0.15, 0.235, Math.pow(t, 1.6));
    // two subtle machined grooves near the tail
    if (Math.abs(t - 0.1) < 0.015 || Math.abs(t - 0.15) < 0.015) r -= 0.01;
    handleProfile.push([r, HANDLE_TOP - t * handleLen]);
  }
  const handleGeo = lathe(handleProfile, 72);
  // Re-map UVs to true arc length × height, so the engraving isn't stretched
  // where the handle flares. Its centre sits on the front, low on the handle.
  {
    const uv = handleGeo.attributes.uv;
    const pos = handleGeo.attributes.position;
    const rows = handleProfile.length;
    const segs = 72;
    const engraveCenterY = HANDLE_TOP - handleLen * 0.57;
    const sU = (engraving.around / engraving.texW) / ENGRAVE_WIDTH;
    const sV = (engraving.along / engraving.texH) / ENGRAVE_LENGTH;
    for (let i = 0; i <= segs; i++) {
      const phi = -Math.PI + (i / segs) * Math.PI * 2; // relative to FRONT_PHI
      for (let j = 0; j < rows; j++) {
        const idx = i * rows + j;
        const r = Math.hypot(pos.getX(idx), pos.getZ(idx));
        uv.setXY(idx, 0.5 + r * phi * sU, 0.5 + (pos.getY(idx) - engraveCenterY) * sV);
      }
    }
    uv.needsUpdate = true;
  }
  mic.add(track(new THREE.Mesh(handleGeo, handleMat)));

  // Collar ring between handle and grille
  const collarY = HANDLE_TOP - handleLen;
  const collarGeo = lathe(
    [
      [0.235, collarY + 0.002],
      [0.262, collarY - 0.006],
      [0.284, collarY - 0.03],
      [0.29, collarY - 0.07],
      [0.286, collarY - 0.1],
      [0.27, collarY - 0.12],
    ],
    72,
  );
  mic.add(track(new THREE.Mesh(collarGeo, chrome)));
  const collarBand = new THREE.TorusGeometry(0.288, 0.016, 12, 72);
  collarBand.rotateX(Math.PI / 2);
  collarBand.translate(0, collarY - 0.05, 0);
  mic.add(track(new THREE.Mesh(collarBand, satin)));

  // Grille ball: woven wire mesh with a polished equator band
  const headR = 0.42;
  const headY = collarY - 0.12 - headR * 0.82;
  const grille = new THREE.SphereGeometry(headR, 72, 48);
  grille.translate(0, headY, 0);
  mic.add(track(new THREE.Mesh(grille, grilleMat)));
  const band = new THREE.TorusGeometry(headR * 1.004, 0.026, 16, 96);
  band.rotateX(Math.PI / 2);
  band.translate(0, headY + headR * 0.22, 0);
  mic.add(track(new THREE.Mesh(band, chrome)));
  // Small solid cap at the bottom pole hides the mesh pinching there
  const capMesh = track(new THREE.Mesh(new THREE.CircleGeometry(headR * 0.12, 32), satin));
  capMesh.rotation.x = Math.PI / 2;
  capMesh.position.y = headY - headR - 0.002;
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
    [chrome, handleMat, satin, blackPlastic, rubber, grilleMat].forEach((m) => m.dispose());
    [engraving.map, engraving.orm, engraving.bump, grilleMaps.map, grilleMaps.orm, grilleMaps.bump].forEach((t) =>
      t.dispose(),
    );
  };

  return {
    pivot,
    cord,
    coil,
    mic,
    coilLength,
    micLength,
    headRadius: headR,
    headDepth: -headY,
    meshes,
    layout,
    dispose,
  };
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
