import * as THREE from "three";
import type { RaceTrackId } from "@/lib/race-progress";

export interface TrackTheme {
  id: RaceTrackId;
  skyTop: number;
  skyBottom: number;
  fog: number;
  ground: number;
  keyLight: number;
  rimLight: number;
  sunColor: number;
  sunGlow: number;
  archColor: number;
}

export const TRACK_THEMES: Record<RaceTrackId, TrackTheme> = {
  sunset: {
    id: "sunset",
    skyTop: 0x3b2878,
    skyBottom: 0xff9a5a,
    fog: 0xf4a261,
    ground: 0xc27b4b,
    keyLight: 0xffdfba,
    rimLight: 0x60a5fa,
    sunColor: 0xffe066,
    sunGlow: 0xff9e64,
    archColor: 0x38bdf8,
  },
  neon: {
    id: "neon",
    skyTop: 0x09081d,
    skyBottom: 0x2e1065,
    fog: 0x1e1145,
    ground: 0x111827,
    keyLight: 0xe0f2fe,
    rimLight: 0xf472b6,
    sunColor: 0xec4899,
    sunGlow: 0x22d3ee,
    archColor: 0x22d3ee,
  },
  canyon: {
    id: "canyon",
    skyTop: 0x0284c7,
    skyBottom: 0xfdba74,
    fog: 0xf0b27a,
    ground: 0xb45309,
    keyLight: 0xfff1d6,
    rimLight: 0xfb923c,
    sunColor: 0xfef08a,
    sunGlow: 0xfb923c,
    archColor: 0xfacc15,
  },
  cosmic: {
    id: "cosmic",
    skyTop: 0x070319,
    skyBottom: 0x312e81,
    fog: 0x1e1b4b,
    ground: 0x0f172a,
    keyLight: 0xe9d5ff,
    rimLight: 0x38bdf8,
    sunColor: 0xa78bfa,
    sunGlow: 0x38bdf8,
    archColor: 0xc084fc,
  },
};

export function createSkyBackdrop(theme: TrackTheme): {
  mesh: THREE.Mesh;
  dispose: () => void;
} {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is not available");
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, `#${theme.skyTop.toString(16).padStart(6, "0")}`);
  grad.addColorStop(0.36, `#${theme.skyTop.toString(16).padStart(6, "0")}`);
  grad.addColorStop(0.5, `#${theme.skyBottom.toString(16).padStart(6, "0")}`);
  grad.addColorStop(0.56, `#${theme.fog.toString(16).padStart(6, "0")}`);
  grad.addColorStop(1.0, `#${theme.ground.toString(16).padStart(6, "0")}`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Distant mountain / skyline silhouette band sits right along the horizon for depth.
  ctx.fillStyle = theme.id === "sunset" || theme.id === "canyon" ? "rgba(67, 20, 7, 0.34)" : "rgba(15, 23, 42, 0.55)";
  ctx.beginPath();
  ctx.moveTo(0, 286);
  for (let x = 0; x <= 256; x += 16) {
    const peak = 248 + ((Math.imul(x + 11, 2654435761) >>> 0) % 28);
    ctx.lineTo(x, peak);
  }
  ctx.lineTo(256, 290);
  ctx.closePath();
  ctx.fill();

  if (theme.id === "cosmic" || theme.id === "neon") {
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    for (let i = 0; i < 110; i++) {
      const sx = (Math.imul(i + 1, 48271) >>> 0) % 256;
      const sy = (Math.imul(i + 3, 16807) >>> 0) % 290;
      const sr = i % 5 === 0 ? 2 : 1;
      ctx.fillRect(sx, sy, sr, sr);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.SphereGeometry(280, 24, 16);
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false });
  const mesh = new THREE.Mesh(geo, mat);
  return {
    mesh,
    dispose() {
      geo.dispose();
      mat.dispose();
      tex.dispose();
    },
  };
}

/** Builds lightweight roadside props for one track theme so every circuit feels unmistakably unique. */
export function buildRoadsideProp(
  theme: TrackTheme,
  side: -1 | 1,
  seed: number,
  track: (d: { dispose(): void }) => void
): THREE.Group {
  const prop = new THREE.Group();
  const mat = (hex: number, emissive?: number) => {
    const m = emissive
      ? new THREE.MeshBasicMaterial({ color: hex })
      : new THREE.MeshStandardMaterial({ color: hex, roughness: 0.72, metalness: 0.15 });
    track(m);
    return m;
  };
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rz = 0) => {
    track(geo);
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.rotation.z = rz;
    prop.add(mesh);
  };

  if (theme.id === "sunset") {
    if (seed % 3 === 0) {
      // Stylized coastal palm tree sharing one leaf geometry across fronds.
      add(new THREE.CylinderGeometry(0.18, 0.34, 7.2, 8), mat(0x5c4033), 0, 3.6, 0, -side * 0.18);
      const leafGeo = new THREE.ConeGeometry(0.65, 3.6, 5);
      const leafMat = mat(0x166534);
      track(leafGeo);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const leaf = new THREE.Mesh(leafGeo, leafMat);
        leaf.position.set(side * 0.65 + Math.cos(a) * 1.1, 7.0, Math.sin(a) * 1.1);
        leaf.rotation.set(Math.sin(a) * 1.15, 0, -Math.cos(a) * 1.15);
        prop.add(leaf);
      }
    } else {
      // Glowing coastal boardwalk lamp post.
      add(new THREE.CylinderGeometry(0.12, 0.16, 6.2, 8), mat(0x334155), 0, 3.1, 0);
      add(new THREE.BoxGeometry(1.5, 0.18, 0.35), mat(0xfef08a, 1), -side * 0.7, 6.1, 0);
    }
  } else if (theme.id === "neon") {
    const h = 10 + (seed % 5) * 4.5;
    const w = 3.8 + (seed % 3) * 1.1;
    add(new THREE.BoxGeometry(w, h, w), mat(0x1e1b4b), side * 3.8, h / 2, 0);
    const neonHex = seed % 2 === 0 ? 0x22d3ee : 0xf472b6;
    add(new THREE.BoxGeometry(0.22, h * 0.92, 0.22), mat(neonHex, 1), side * (3.8 - w * 0.52), h / 2, 0);
    add(new THREE.BoxGeometry(w * 0.88, 0.28, 0.22), mat(neonHex, 1), side * 3.8, h - 1.2, w * 0.52);
  } else if (theme.id === "canyon") {
    if (seed % 2 === 0) {
      // Red-rock mesa formation.
      const h = 6 + (seed % 4) * 3;
      add(new THREE.CylinderGeometry(2.8, 5.2, h, 7), mat(0x9a3412), side * 6.5, h / 2, 0);
      add(new THREE.CylinderGeometry(1.6, 2.8, 2.4, 6), mat(0xc2410c), side * 6.5, h + 1.1, 0);
    } else {
      // Desert saguaro silhouette.
      const cMat = mat(0x15803d);
      add(new THREE.CylinderGeometry(0.28, 0.32, 4.4, 8), cMat, 0, 2.2, 0);
      add(new THREE.CylinderGeometry(0.2, 0.2, 1.5, 8), cMat, side * 0.65, 2.8, 0, side * 0.6);
    }
  } else {
    // Cosmic glowing track pylon + occasional floating orb.
    add(new THREE.ConeGeometry(0.75, 6.5, 6), mat(0x312e81), 0, 3.25, 0);
    const glowHex = seed % 2 === 0 ? 0x38bdf8 : 0xc084fc;
    add(new THREE.TorusGeometry(0.85, 0.14, 8, 16), mat(glowHex, 1), 0, 5.6, 0);
    if (seed % 3 === 0) {
      add(new THREE.SphereGeometry(1.2, 14, 12), mat(0xf472b6, 1), side * 5.2, 9.5, 0);
    }
  }
  return prop;
}
