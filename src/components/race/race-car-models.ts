import * as THREE from "three";
import type { RaceCarId } from "@/lib/race-upgrades";

export interface RaceCarModel {
  group: THREE.Group;
  bodyMaterials: THREE.MeshPhysicalMaterial[];
  update: (
    dt: number,
    speed: number,
    nitroOn: boolean,
    shielded: boolean,
    starOn: boolean,
    wheelSteer: number
  ) => void;
  dispose: () => void;
}

const DEFAULT_COLORS: Record<RaceCarId, { primary: number; accent: number; glow: number }> = {
  coupe: { primary: 0xe63946, accent: 0xffffff, glow: 0x38bdf8 },
  muscle: { primary: 0x2563eb, accent: 0xfacc15, glow: 0x60a5fa },
  formula: { primary: 0x10b981, accent: 0xfef08a, glow: 0x34d399 },
  monster: { primary: 0xf97316, accent: 0x18181b, glow: 0xfbbf24 },
  hyper: { primary: 0x9333ea, accent: 0x22d3ee, glow: 0x22d3ee },
  rocket: { primary: 0xf59e0b, accent: 0xef4444, glow: 0xfde047 },
};

export const RIVAL_PALETTE: readonly number[] = [
  0xe63946,
  0x06b6d4,
  0xf59e0b,
  0xec4899,
  0x22c55e,
  0x8b5cf6,
  0xef4444,
];

function paintMat(hex: number, metal = 0.65, rough = 0.16): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: hex,
    metalness: metal,
    roughness: rough,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
}

function glassMat(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0x0b1224,
    metalness: 0.92,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
  });
}

function darkTrimMat(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: 0x14161c, metalness: 0.35, roughness: 0.55 });
}

function chromeMat(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.14 });
}

function emissiveMat(hex: number, intensity = 1.6): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(intensity) });
}

/** Soft radial gradient underglow plane so there are never blocky rectangles under the car. */
function makeUnderglowTexture(hex: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is not available");
  const col = new THREE.Color(hex);
  const rgb = `${Math.round(col.r * 255)}, ${Math.round(col.g * 255)}, ${Math.round(col.b * 255)}`;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0.0, `rgba(${rgb}, 0.65)`);
  grad.addColorStop(0.45, `rgba(${rgb}, 0.28)`);
  grad.addColorStop(0.75, `rgba(${rgb}, 0.08)`);
  grad.addColorStop(1.0, `rgba(${rgb}, 0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Smooth beveled extrusion along the car length (+Z is front, +Y is up) centered on X. */
function extrudeSideProfile(
  points: [number, number][],
  width: number,
  bevelSize = 0.09
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize: bevelSize * 0.72,
    bevelSegments: 4,
    curveSegments: 10,
  });
  geo.translate(0, 0, -width / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

interface WheelRig {
  pivot: THREE.Group;
  spin: THREE.Group;
  radius: number;
  front: boolean;
}

/** Detailed tire + recessed dark barrel + crisp thin 5-spoke metallic rim + brake caliper. */
function createWheel(
  radius: number,
  width: number,
  rimHex: number,
  caliperHex: number,
  knobby: boolean,
  track: (d: { dispose(): void }) => void
): WheelRig {
  const pivot = new THREE.Group();
  const spin = new THREE.Group();
  pivot.add(spin);

  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 26);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.88, metalness: 0.08 });
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  spin.add(tire);
  track(tireGeo);
  track(tireMat);

  if (knobby) {
    const lugGeo = new THREE.BoxGeometry(width * 1.03, radius * 0.2, radius * 0.18);
    const lugMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.92 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const lug = new THREE.Mesh(lugGeo, lugMat);
      lug.position.set(0, Math.sin(a) * radius * 0.96, Math.cos(a) * radius * 0.96);
      lug.rotation.x = -a;
      spin.add(lug);
    }
    track(lugGeo);
    track(lugMat);
  }

  // Dark inner barrel so spokes pop cleanly against deep depth.
  const barrelGeo = new THREE.CylinderGeometry(radius * 0.68, radius * 0.68, width * 1.01, 20);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.6 });
  spin.add(new THREE.Mesh(barrelGeo, barrelMat));
  track(barrelGeo);
  track(barrelMat);

  // Outer metallic lip ring on both faces.
  const lipGeo = new THREE.TorusGeometry(radius * 0.67, radius * 0.055, 8, 24);
  lipGeo.rotateY(Math.PI / 2);
  const lipMat = new THREE.MeshStandardMaterial({ color: rimHex, metalness: 0.9, roughness: 0.18 });
  for (const side of [-1, 1]) {
    const lip = new THREE.Mesh(lipGeo, lipMat);
    lip.position.x = side * (width * 0.51);
    spin.add(lip);
  }
  track(lipGeo);
  track(lipMat);

  // 5 razor-clean twin-style alloy spokes + center cap.
  const spokeGeo = new THREE.BoxGeometry(width * 1.05, radius * 0.62, radius * 0.085);
  const spokeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.94, roughness: 0.16 });
  for (let s = 0; s < 5; s++) {
    const a = (s / 5) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeGeo, spokeMat);
    spoke.position.set(0, Math.cos(a) * radius * 0.34, Math.sin(a) * radius * 0.34);
    spoke.rotation.x = -a;
    spin.add(spoke);
  }
  track(spokeGeo);
  track(spokeMat);

  const hubGeo = new THREE.CylinderGeometry(radius * 0.17, radius * 0.17, width * 1.08, 14);
  hubGeo.rotateZ(Math.PI / 2);
  const hubMat = new THREE.MeshStandardMaterial({ color: caliperHex, metalness: 0.7, roughness: 0.25 });
  spin.add(new THREE.Mesh(hubGeo, hubMat));
  track(hubGeo);
  track(hubMat);

  return { pivot, spin, radius, front: false };
}

export function createRaceCarModel(
  carId: RaceCarId,
  colorOverride?: number,
  isBoss = false
): RaceCarModel {
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const palette = DEFAULT_COLORS[carId];
  const primaryHex = colorOverride ?? palette.primary;
  const accentHex = isBoss ? 0xfacc15 : palette.accent;
  const glowHex = isBoss ? 0xfef08a : palette.glow;

  const group = new THREE.Group();
  const bodyMat = keep(paintMat(primaryHex));
  const accentMat = keep(paintMat(accentHex, 0.5, 0.2));
  const glass = keep(glassMat());
  const trim = keep(darkTrimMat());
  const chrome = keep(chromeMat());
  const headlightMat = keep(emissiveMat(0xfffbeb, 1.5));
  const taillightMat = keep(emissiveMat(0xff2a3c, 1.7));

  const glowTex = keep(makeUnderglowTexture(glowHex));
  const glowMat = keep(
    new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );

  const addMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number] = [0, 0, 0],
    rot: [number, number, number] = [0, 0, 0],
    shadow = true
  ) => {
    keep(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  const wheels: WheelRig[] = [];
  const placeWheel = (
    x: number,
    y: number,
    z: number,
    radius: number,
    width: number,
    front: boolean,
    rimHex = 0xcbd5e1,
    knobby = false
  ) => {
    const rig = createWheel(radius, width, rimHex, primaryHex, knobby, keep);
    rig.front = front;
    rig.pivot.position.set(x, y, z);
    group.add(rig.pivot);
    wheels.push(rig);
  };

  // Soft radial underglow halo on the road.
  const underGeo = keep(new THREE.PlaneGeometry(3.2, 5.2));
  underGeo.rotateX(-Math.PI / 2);
  const under = new THREE.Mesh(underGeo, glowMat);
  under.position.set(0, 0.03, 0);
  group.add(under);

  const exhaustOffsets: [number, number, number][] = [];

  if (carId === "coupe") {
    // Lower sculpted GT body stopping at beltline (y = 0.88) so the tinted cabin sits clearly on top.
    const lower = extrudeSideProfile(
      [
        [-2.0, 0.3],
        [1.92, 0.28],
        [2.08, 0.52],
        [1.9, 0.72],
        [1.05, 0.84],
        [-1.85, 0.88],
        [-2.06, 0.74],
      ],
      1.66,
      0.1
    );
    addMesh(lower, bodyMat);
    // Tinted wrap-around glass cabin resting cleanly above the beltline.
    const cabin = extrudeSideProfile(
      [
        [-1.42, 0.84],
        [0.84, 0.82],
        [0.14, 1.3],
        [-0.92, 1.3],
      ],
      1.38,
      0.06
    );
    addMesh(cabin, glass);
    // Body-colored roof panel floating flush atop the glass cabin.
    addMesh(new THREE.BoxGeometry(1.36, 0.08, 1.04), bodyMat, [0, 1.34, -0.39]);
    // Side mirrors.
    for (const sx of [-0.94, 0.94]) addMesh(new THREE.BoxGeometry(0.24, 0.12, 0.18), bodyMat, [sx, 0.94, 0.44]);
    // Flush twin racing stripes matching exact hood & roof slope.
    for (const sx of [-0.2, 0.2]) {
      addMesh(new THREE.BoxGeometry(0.14, 0.02, 0.96), accentMat, [sx, 0.88, 1.32], [0.13, 0, 0], false);
      addMesh(new THREE.BoxGeometry(0.14, 0.02, 0.98), accentMat, [sx, 1.39, -0.39], [0, 0, 0], false);
    }
    // Low rear lip spoiler & dual exhausts.
    addMesh(new THREE.BoxGeometry(1.78, 0.07, 0.34), accentMat, [0, 1.12, -1.9], [-0.14, 0, 0]);
    for (const sx of [-0.6, 0.6]) addMesh(new THREE.BoxGeometry(0.08, 0.22, 0.14), trim, [sx, 0.99, -1.86]);
    addMesh(new THREE.BoxGeometry(1.62, 0.14, 0.14), trim, [0, 0.3, -2.06]);
    // Crisp LED headlights and glowing rear taillight bar.
    for (const sx of [-0.62, 0.62]) {
      addMesh(new THREE.BoxGeometry(0.42, 0.12, 0.1), headlightMat, [sx, 0.6, 2.04], [0, 0, 0], false);
      addMesh(new THREE.BoxGeometry(0.46, 0.12, 0.1), taillightMat, [sx, 0.66, -2.09], [0, 0, 0], false);
    }
    addMesh(new THREE.BoxGeometry(0.68, 0.05, 0.09), taillightMat, [0, 0.66, -2.09], [0, 0, 0], false);
    for (const sx of [-0.52, 0.52]) {
      exhaustOffsets.push([sx, 0.34, -2.18]);
      addMesh(new THREE.CylinderGeometry(0.09, 0.09, 0.24, 12).rotateX(Math.PI / 2), chrome, [sx, 0.34, -2.08]);
    }
    placeWheel(-0.92, 0.39, 1.24, 0.39, 0.32, true);
    placeWheel(0.92, 0.39, 1.24, 0.39, 0.32, true);
    placeWheel(-0.95, 0.42, -1.24, 0.42, 0.36, false);
    placeWheel(0.95, 0.42, -1.24, 0.42, 0.36, false);
  } else if (carId === "muscle") {
    const lower = extrudeSideProfile(
      [
        [-2.08, 0.3],
        [2.05, 0.3],
        [2.16, 0.68],
        [1.92, 0.86],
        [-2.0, 0.9],
        [-2.14, 0.72],
      ],
      1.78,
      0.1
    );
    addMesh(lower, bodyMat);
    const cabin = extrudeSideProfile(
      [
        [-1.34, 0.86],
        [0.64, 0.86],
        [0.12, 1.34],
        [-0.98, 1.34],
      ],
      1.48,
      0.06
    );
    addMesh(cabin, glass);
    addMesh(new THREE.BoxGeometry(1.46, 0.09, 1.06), bodyMat, [0, 1.37, -0.43]);
    // Chrome V8 supercharger hood blower & center stripe.
    addMesh(new THREE.BoxGeometry(0.56, 0.28, 0.68), chrome, [0, 1.02, 1.18]);
    addMesh(new THREE.BoxGeometry(0.46, 0.14, 0.14), trim, [0, 1.08, 1.52]);
    addMesh(new THREE.BoxGeometry(0.24, 0.02, 1.18), accentMat, [0, 0.96, 1.3], [0.02, 0, 0], false);
    // Tall GT wing & side mirrors.
    addMesh(new THREE.BoxGeometry(1.98, 0.09, 0.4), accentMat, [0, 1.38, -1.96], [-0.15, 0, 0]);
    for (const sx of [-0.68, 0.68]) addMesh(new THREE.BoxGeometry(0.1, 0.42, 0.18), trim, [sx, 1.12, -1.92]);
    for (const sx of [-0.68, 0.68]) {
      addMesh(new THREE.BoxGeometry(0.42, 0.16, 0.1), headlightMat, [sx, 0.64, 2.16], [0, 0, 0], false);
      addMesh(new THREE.BoxGeometry(0.5, 0.16, 0.1), taillightMat, [sx, 0.68, -2.18], [0, 0, 0], false);
    }
    for (const sx of [-0.54, -0.32, 0.32, 0.54]) {
      addMesh(new THREE.CylinderGeometry(0.08, 0.08, 0.26, 10).rotateX(Math.PI / 2), chrome, [sx, 0.34, -2.16]);
    }
    exhaustOffsets.push([-0.44, 0.34, -2.26], [0.44, 0.34, -2.26]);
    placeWheel(-0.98, 0.41, 1.3, 0.41, 0.36, true, 0xfacc15);
    placeWheel(0.98, 0.41, 1.3, 0.41, 0.36, true, 0xfacc15);
    placeWheel(-1.02, 0.47, -1.28, 0.47, 0.44, false, 0xfacc15);
    placeWheel(1.02, 0.47, -1.28, 0.47, 0.44, false, 0xfacc15);
  } else if (carId === "formula") {
    const nose = extrudeSideProfile(
      [
        [-1.95, 0.26],
        [2.28, 0.2],
        [2.2, 0.42],
        [0.55, 0.72],
        [-0.35, 0.88],
        [-1.18, 1.02],
        [-1.92, 0.5],
      ],
      0.78,
      0.07
    );
    addMesh(nose, bodyMat);
    for (const sx of [-0.68, 0.68]) {
      addMesh(new THREE.BoxGeometry(0.54, 0.34, 1.62), bodyMat, [sx, 0.42, -0.46]);
      addMesh(new THREE.BoxGeometry(0.42, 0.22, 0.14), trim, [sx, 0.44, 0.36]);
    }
    // Wide front wing & DRS rear wing with endplates.
    addMesh(new THREE.BoxGeometry(2.38, 0.08, 0.52), accentMat, [0, 0.22, 2.1], [0.08, 0, 0]);
    for (const sx of [-1.18, 1.18]) addMesh(new THREE.BoxGeometry(0.08, 0.34, 0.58), bodyMat, [sx, 0.32, 2.1]);
    addMesh(new THREE.BoxGeometry(2.05, 0.09, 0.44), accentMat, [0, 1.28, -1.86], [-0.14, 0, 0]);
    for (const sx of [-0.98, 0.98]) addMesh(new THREE.BoxGeometry(0.08, 0.6, 0.56), bodyMat, [sx, 1.06, -1.86]);
    addMesh(new THREE.BoxGeometry(0.16, 0.56, 0.26), trim, [0, 0.9, -1.8]);
    // Suspension wishbones.
    for (const sx of [-0.78, 0.78]) {
      addMesh(new THREE.BoxGeometry(0.66, 0.06, 0.1), trim, [sx, 0.42, 1.32]);
      addMesh(new THREE.BoxGeometry(0.66, 0.06, 0.1), trim, [sx, 0.42, -1.32]);
    }
    // Driver helmet with dark visor + halo bar.
    addMesh(new THREE.SphereGeometry(0.26, 16, 14), accentMat, [0, 0.96, -0.18]);
    addMesh(new THREE.BoxGeometry(0.32, 0.12, 0.22), glass, [0, 0.99, 0.02], [0, 0, 0], false);
    const haloGeo = keep(new THREE.TorusGeometry(0.33, 0.045, 8, 18, Math.PI));
    haloGeo.rotateX(Math.PI / 2 - 0.15);
    const halo = new THREE.Mesh(haloGeo, trim);
    halo.position.set(0, 1.02, 0.06);
    group.add(halo);
    addMesh(new THREE.BoxGeometry(0.18, 0.26, 0.1), taillightMat, [0, 0.46, -2.02], [0, 0, 0], false);
    exhaustOffsets.push([0, 0.64, -2.08]);
    placeWheel(-1.08, 0.4, 1.34, 0.4, 0.4, true, 0xfef08a);
    placeWheel(1.08, 0.4, 1.34, 0.4, 0.4, true, 0xfef08a);
    placeWheel(-1.12, 0.46, -1.32, 0.46, 0.48, false, 0xfef08a);
    placeWheel(1.12, 0.46, -1.32, 0.46, 0.48, false, 0xfef08a);
  } else if (carId === "monster") {
    // Lower lifted pickup body ONLY up to beltline (y = 1.46).
    const lower = extrudeSideProfile(
      [
        [-2.06, 0.9],
        [2.02, 0.9],
        [2.12, 1.32],
        [1.92, 1.46],
        [-2.02, 1.46],
      ],
      1.8,
      0.09
    );
    addMesh(lower, bodyMat);
    // Separate tinted wrap-around glass cab sitting clearly ON TOP of the truck body.
    const cabGlass = extrudeSideProfile(
      [
        [-1.02, 1.42],
        [0.78, 1.42],
        [0.24, 2.02],
        [-0.86, 2.02],
      ],
      1.56,
      0.06
    );
    addMesh(cabGlass, glass);
    // Orange roof cap & LED off-road lightbar.
    addMesh(new THREE.BoxGeometry(1.58, 0.1, 1.12), bodyMat, [0, 2.06, -0.31]);
    addMesh(new THREE.BoxGeometry(1.4, 0.12, 0.16), headlightMat, [0, 2.16, 0.2], [0, 0, 0], false);
    // Chrome roll cage bars in the open pickup bed.
    for (const sx of [-0.74, 0.74]) {
      addMesh(new THREE.BoxGeometry(0.11, 0.62, 1.05), chrome, [sx, 1.72, -1.36], [0.42, 0, 0]);
    }
    // Underbody steel chassis & bright shock springs.
    addMesh(new THREE.BoxGeometry(1.06, 0.34, 3.0), trim, [0, 0.72, 0]);
    for (const [sx, sz] of [[-0.65, 1.28], [0.65, 1.28], [-0.65, -1.28], [0.65, -1.28]]) {
      addMesh(new THREE.CylinderGeometry(0.1, 0.1, 0.72, 10), accentMat, [sx, 0.74, sz]);
    }
    // Chrome front bullbar, headlights, taillights & dual exhausts.
    addMesh(new THREE.BoxGeometry(1.88, 0.14, 0.16), chrome, [0, 1.12, 2.22]);
    for (const sx of [-0.66, 0.66]) {
      addMesh(new THREE.BoxGeometry(0.46, 0.18, 0.12), headlightMat, [sx, 1.24, 2.16], [0, 0, 0], false);
      addMesh(new THREE.BoxGeometry(0.46, 0.18, 0.12), taillightMat, [sx, 1.24, -2.14], [0, 0, 0], false);
      addMesh(new THREE.CylinderGeometry(0.12, 0.12, 0.38, 10).rotateX(Math.PI / 2), chrome, [sx * 0.78, 0.96, -2.08]);
    }
    exhaustOffsets.push([-0.52, 0.96, -2.2], [0.52, 0.96, -2.2]);
    placeWheel(-1.14, 0.68, 1.32, 0.68, 0.56, true, 0xf97316, true);
    placeWheel(1.14, 0.68, 1.32, 0.68, 0.56, true, 0xf97316, true);
    placeWheel(-1.14, 0.68, -1.32, 0.68, 0.56, false, 0xf97316, true);
    placeWheel(1.14, 0.68, -1.32, 0.68, 0.56, false, 0xf97316, true);
  } else if (carId === "hyper") {
    // Low aggressive wedge chassis ending cleanly at beltline (y = 0.76).
    const lower = extrudeSideProfile(
      [
        [-2.18, 0.24],
        [2.16, 0.22],
        [2.28, 0.44],
        [1.45, 0.68],
        [-1.95, 0.8],
        [-2.2, 0.62],
      ],
      1.84,
      0.1
    );
    addMesh(lower, bodyMat);
    // Sleek fighter-jet tinted glass canopy prominently visible above the purple wedge!
    const canopy = extrudeSideProfile(
      [
        [-1.18, 0.76],
        [1.06, 0.66],
        [0.08, 1.24],
        [-0.96, 1.18],
      ],
      1.42,
      0.06
    );
    addMesh(canopy, glass);
    // Roof spine & central aero dorsal fin.
    addMesh(new THREE.BoxGeometry(1.12, 0.06, 0.92), bodyMat, [0, 1.26, -0.44]);
    addMesh(new THREE.BoxGeometry(0.1, 0.34, 1.18), accentMat, [0, 1.26, -1.32], [-0.14, 0, 0]);
    // Glowing cyan side intake blades.
    for (const sx of [-1.01, 1.01]) {
      addMesh(new THREE.BoxGeometry(0.08, 0.18, 1.42), keep(emissiveMat(0x22d3ee, 1.6)), [sx, 0.5, 0.05], [0, 0, 0], false);
    }
    // Wide double rear wing.
    addMesh(new THREE.BoxGeometry(2.14, 0.08, 0.42), trim, [0, 1.28, -2.04], [-0.14, 0, 0]);
    addMesh(new THREE.BoxGeometry(2.14, 0.06, 0.28), keep(emissiveMat(0x22d3ee, 1.3)), [0, 1.44, -2.14], [-0.16, 0, 0], false);
    for (const sx of [-0.94, 0.94]) addMesh(new THREE.BoxGeometry(0.08, 0.62, 0.5), bodyMat, [sx, 1.14, -2.04]);
    // Razor LED light bars front and rear.
    addMesh(new THREE.BoxGeometry(1.76, 0.08, 0.1), keep(emissiveMat(0x22d3ee, 1.7)), [0, 0.46, 2.28], [0, 0, 0], false);
    addMesh(new THREE.BoxGeometry(1.82, 0.11, 0.1), keep(emissiveMat(0xf43f5e, 1.8)), [0, 0.64, -2.23], [0, 0, 0], false);
    for (const sx of [-0.42, 0.42]) exhaustOffsets.push([sx, 0.4, -2.3]);
    placeWheel(-1.02, 0.42, 1.38, 0.42, 0.38, true, 0x22d3ee);
    placeWheel(1.02, 0.42, 1.38, 0.42, 0.38, true, 0x22d3ee);
    placeWheel(-1.04, 0.45, -1.36, 0.45, 0.42, false, 0x22d3ee);
    placeWheel(1.04, 0.45, -1.36, 0.45, 0.42, false, 0x22d3ee);
  } else {
    // Rocket jet car: sleek golden fuselage, prominent tinted glass cockpit bubble, delta wings, twin plasma jets.
    const fuselage = extrudeSideProfile(
      [
        [-2.2, 0.28],
        [2.32, 0.24],
        [2.48, 0.46],
        [1.55, 0.72],
        [-2.0, 0.9],
        [-2.22, 0.7],
      ],
      1.36,
      0.12
    );
    addMesh(fuselage, bodyMat);
    // Gleaming curved jet canopy bubble on top.
    const bubbleGeo = keep(new THREE.SphereGeometry(0.68, 20, 14));
    bubbleGeo.scale(0.86, 0.72, 1.85);
    const bubble = new THREE.Mesh(bubbleGeo, glass);
    bubble.position.set(0, 0.92, -0.08);
    bubble.castShadow = true;
    group.add(bubble);
    // Swept delta wings cleanly integrated into the rear fuselage.
    addMesh(new THREE.BoxGeometry(2.48, 0.08, 1.2), accentMat, [0, 0.56, -1.05]);
    for (const sx of [-1.22, 1.22]) {
      addMesh(new THREE.BoxGeometry(0.09, 0.52, 0.9), bodyMat, [sx, 0.82, -1.24]);
    }
    addMesh(new THREE.BoxGeometry(0.11, 0.82, 1.1), accentMat, [0, 1.38, -1.48], [-0.3, 0, 0]);
    // Massive twin chrome jet turbine pods!
    for (const sx of [-0.54, 0.54]) {
      addMesh(new THREE.CylinderGeometry(0.3, 0.36, 1.5, 18).rotateX(Math.PI / 2), chrome, [sx, 0.68, -1.52]);
      addMesh(
        new THREE.CylinderGeometry(0.24, 0.28, 0.16, 16).rotateX(Math.PI / 2),
        keep(emissiveMat(0x38bdf8, 1.9)),
        [sx, 0.68, -2.28],
        [0, 0, 0],
        false
      );
      exhaustOffsets.push([sx, 0.68, -2.38]);
    }
    addMesh(new THREE.BoxGeometry(0.86, 0.12, 0.12), headlightMat, [0, 0.48, 2.48], [0, 0, 0], false);
    placeWheel(-0.96, 0.42, 1.4, 0.42, 0.38, true, 0xfde047);
    placeWheel(0.96, 0.42, 1.4, 0.42, 0.38, true, 0xfde047);
    placeWheel(-1.04, 0.48, -1.35, 0.48, 0.46, false, 0xfde047);
    placeWheel(1.04, 0.48, -1.35, 0.48, 0.46, false, 0xfde047);
  }

  // Twin animated translucent plasma Nitro flame cones.
  const flamesGroup = new THREE.Group();
  const outerFlameGeo = keep(new THREE.ConeGeometry(0.28, 1.85, 12));
  outerFlameGeo.rotateX(-Math.PI / 2);
  outerFlameGeo.translate(0, 0, -0.92);
  const outerFlameMat = keep(
    new THREE.MeshBasicMaterial({ color: 0xff6b00, transparent: true, opacity: 0.85, depthWrite: false })
  );
  const innerFlameGeo = keep(new THREE.ConeGeometry(0.15, 1.25, 10));
  innerFlameGeo.rotateX(-Math.PI / 2);
  innerFlameGeo.translate(0, 0, -0.62);
  const innerFlameMat = keep(
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.95, depthWrite: false })
  );
  for (const [ex, ey, ez] of exhaustOffsets) {
    const outer = new THREE.Mesh(outerFlameGeo, outerFlameMat);
    outer.position.set(ex, ey, ez);
    const inner = new THREE.Mesh(innerFlameGeo, innerFlameMat);
    inner.position.set(ex, ey, ez);
    flamesGroup.add(outer, inner);
  }
  flamesGroup.visible = false;
  group.add(flamesGroup);

  // Translucent energy shield sphere.
  const shieldGeo = keep(new THREE.SphereGeometry(2.7, 22, 16));
  shieldGeo.scale(0.85, 0.65, 1.05);
  const shieldMat = keep(
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28, depthWrite: false })
  );
  const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
  shieldMesh.position.set(0, 0.95, 0);
  shieldMesh.visible = false;
  group.add(shieldMesh);

  let crown: THREE.Group | null = null;
  if (isBoss) {
    crown = new THREE.Group();
    const crownMat = keep(new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.15 }));
    crown.add(new THREE.Mesh(keep(new THREE.CylinderGeometry(0.55, 0.48, 0.22, 12)), crownMat));
    const spikeGeo = keep(new THREE.ConeGeometry(0.16, 0.42, 6));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(spikeGeo, crownMat);
      spike.position.set(Math.cos(a) * 0.42, 0.3, Math.sin(a) * 0.42);
      crown.add(spike);
    }
    crown.position.set(0, carId === "monster" ? 2.85 : 2.25, 0);
    group.add(crown);
  }

  let clock = 0;
  const savedColor = new THREE.Color(primaryHex);
  const rainbowColor = new THREE.Color();

  return {
    group,
    bodyMaterials: [bodyMat],
    update(dt, speed, nitroOn, shielded, starOn, wheelSteer) {
      clock += dt;
      for (const wheel of wheels) {
        wheel.spin.rotation.x += (speed * dt) / wheel.radius;
        if (wheel.front) wheel.pivot.rotation.y = wheelSteer * 0.38;
      }
      flamesGroup.visible = nitroOn || starOn;
      if (flamesGroup.visible) {
        const stretch = 0.85 + Math.sin(clock * 48) * 0.22 + (starOn ? 0.35 : 0);
        flamesGroup.scale.set(1, 1, stretch);
        outerFlameMat.color.setHex(starOn ? 0xfacc15 : 0xff6b00);
      }
      shieldMesh.visible = shielded || starOn;
      if (shieldMesh.visible) {
        const pulse = 1 + Math.sin(clock * 12) * 0.04;
        shieldMesh.scale.set(0.85 * pulse, 0.65 * pulse, 1.05 * pulse);
        shieldMat.color.setHex(starOn ? 0xfde047 : 0x38bdf8);
      }
      if (starOn) {
        rainbowColor.setHSL((clock * 1.4) % 1, 0.9, 0.56);
        bodyMat.color.copy(rainbowColor);
      } else {
        bodyMat.color.copy(savedColor);
      }
      if (crown) {
        crown.rotation.y = clock * 2.2;
        crown.position.y = (carId === "monster" ? 2.85 : 2.25) + Math.sin(clock * 4) * 0.12;
      }
    },
    dispose() {
      for (const item of disposables) item.dispose();
    },
  };
}
