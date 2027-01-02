import * as THREE from "three";
import type { RaceTrackId } from "@/lib/race-progress";

function canvasOf(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is not available");
  return { canvas, ctx };
}

/**
 * Generates a lightweight studio + warm horizon environment map so metallic clearcoat car bodies
 * catch bright overhead softbox reflections without downloading external HDR assets.
 */
export function createStudioEnvMap(renderer: THREE.WebGLRenderer): {
  texture: THREE.Texture;
  dispose: () => void;
} {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x1f2847);

  const domeGeo = new THREE.SphereGeometry(20, 24, 16);
  const { canvas, ctx } = canvasOf(512, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, "#1c2d6e");
  grad.addColorStop(0.32, "#3b82f6");
  grad.addColorStop(0.49, "#fff7ed");
  grad.addColorStop(0.55, "#fb923c");
  grad.addColorStop(0.75, "#334155");
  grad.addColorStop(1.0, "#0f172a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  const domeTex = new THREE.CanvasTexture(canvas);
  domeTex.colorSpace = THREE.SRGBColorSpace;
  const domeMat = new THREE.MeshBasicMaterial({ map: domeTex, side: THREE.BackSide });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  // Overhead softbox strips create iconic motorsport paint highlights across sculpted hoods and roofs.
  const stripGeo = new THREE.PlaneGeometry(18, 2.2);
  const stripMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const warmMat = new THREE.MeshBasicMaterial({ color: 0xffd59e, side: THREE.DoubleSide });
  const cyanMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, side: THREE.DoubleSide });

  const s1 = new THREE.Mesh(stripGeo, stripMat);
  s1.position.set(0, 9, -2);
  s1.rotation.x = Math.PI / 2;
  const s2 = new THREE.Mesh(stripGeo, warmMat);
  s2.position.set(-7, 5, 0);
  s2.rotation.y = Math.PI / 2;
  const s3 = new THREE.Mesh(stripGeo, cyanMat);
  s3.position.set(7, 5, 0);
  s3.rotation.y = -Math.PI / 2;
  envScene.add(s1, s2, s3);

  const target = pmrem.fromScene(envScene, 0.03);
  domeGeo.dispose();
  domeMat.dispose();
  domeTex.dispose();
  stripGeo.dispose();
  stripMat.dispose();
  warmMat.dispose();
  cyanMat.dispose();
  pmrem.dispose();

  return { texture: target.texture, dispose: () => target.dispose() };
}

const TRACK_EDGE_COLORS: Record<RaceTrackId, [string, string]> = {
  sunset: ["#ff8a3d", "#ffd166"],
  neon: ["#22d3ee", "#f472b6"],
  canyon: ["#fb923c", "#fde047"],
  cosmic: ["#a78bfa", "#38bdf8"],
};

const TRACK_ASPHALT: Record<RaceTrackId, string> = {
  sunset: "#242838",
  neon: "#14182b",
  canyon: "#2d2524",
  cosmic: "#181433",
};

export function createAsphaltTexture(track: RaceTrackId): THREE.CanvasTexture {
  const { canvas, ctx } = canvasOf(512, 512);
  ctx.fillStyle = TRACK_ASPHALT[track];
  ctx.fillRect(0, 0, 512, 512);

  // Subtle grain gives the road a real tarmac sense of speed.
  for (let i = 0; i < 4200; i++) {
    const x = (Math.imul(i, 7919) >>> 0) % 512;
    const y = (Math.imul(i, 104729) >>> 0) % 512;
    const shade = i % 2 === 0 ? "rgba(255,255,255,0.038)" : "rgba(0,0,0,0.08)";
    ctx.fillStyle = shade;
    ctx.fillRect(x, y, 2, 2);
  }

  // Slight darker tire-wear tracks in the 4 lanes.
  const laneXs = [90, 200, 312, 422];
  ctx.fillStyle = "rgba(0,0,0,0.14)";
  for (const lx of laneXs) {
    ctx.fillRect(lx - 18, 0, 12, 512);
    ctx.fillRect(lx + 6, 0, 12, 512);
  }

  // Crisp dashed lane dividers (3 dividers for 4 lanes).
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  for (const dx of [145, 256, 367]) {
    const wide = dx === 256 ? 8 : 5;
    for (let y = 0; y < 512; y += 96) {
      ctx.fillRect(dx - wide / 2, y + 10, wide, 52);
    }
  }

  // Glowing side boundary stripes themed to the track.
  const [leftEdge, rightEdge] = TRACK_EDGE_COLORS[track];
  ctx.fillStyle = leftEdge;
  ctx.fillRect(8, 0, 16, 512);
  ctx.fillStyle = "#ffffff";
  for (let y = 0; y < 512; y += 64) ctx.fillRect(24, y, 8, 32);

  ctx.fillStyle = rightEdge;
  ctx.fillRect(488, 0, 16, 512);
  ctx.fillStyle = "#ffffff";
  for (let y = 32; y < 512; y += 64) ctx.fillRect(480, y, 8, 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 24);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createBoostPadTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = canvasOf(256, 256);
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, "#083344");
  bg.addColorStop(1, "#0284c7");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = "#fde047";
  ctx.lineWidth = 22;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const cy of [70, 148, 226]) {
    ctx.beginPath();
    ctx.moveTo(40, cy);
    ctx.lineTo(128, cy - 52);
    ctx.lineTo(216, cy);
    ctx.stroke();
  }
  ctx.strokeStyle = "#22d3ee";
  ctx.lineWidth = 8;
  for (const cy of [70, 148, 226]) {
    ctx.beginPath();
    ctx.moveTo(40, cy);
    ctx.lineTo(128, cy - 52);
    ctx.lineTo(216, cy);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRampTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = canvasOf(256, 256);
  ctx.fillStyle = "#facc15";
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = "#18181b";
  for (let i = -256; i < 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 256);
    ctx.lineTo(i + 32, 256);
    ctx.lineTo(i + 160, 0);
    ctx.lineTo(i + 128, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = "#f97316";
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 242);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFinishTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = canvasOf(512, 128);
  const size = 32;
  for (let y = 0; y < 128; y += size) {
    for (let x = 0; x < 512; x += size) {
      ctx.fillStyle = (x / size + y / size) % 2 === 0 ? "#ffffff" : "#0f172a";
      ctx.fillRect(x, y, size, size);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMysteryTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = canvasOf(256, 256);
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, "#ec4899");
  grad.addColorStop(0.35, "#f59e0b");
  grad.addColorStop(0.68, "#10b981");
  grad.addColorStop(1, "#3b82f6");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = 16;
  ctx.strokeRect(10, 10, 236, 236);

  ctx.font = "900 170px ui-rounded, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 14;
  ctx.strokeStyle = "#1e1b4b";
  ctx.strokeText("?", 128, 138);
  ctx.fillStyle = "#ffffff";
  ctx.fillText("?", 128, 138);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createOilTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = canvasOf(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  const drawBlob = (x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  const sheen = ctx.createRadialGradient(115, 110, 10, 128, 128, 115);
  sheen.addColorStop(0, "#3b0764");
  sheen.addColorStop(0.35, "#0f172a");
  sheen.addColorStop(0.62, "#0e7490");
  sheen.addColorStop(0.8, "#581c87");
  sheen.addColorStop(1, "rgba(15,23,42,0.92)");

  drawBlob(128, 132, 92, 74, sheen);
  drawBlob(72, 118, 42, 34, sheen);
  drawBlob(184, 150, 44, 30, sheen);
  drawBlob(106, 98, 22, 10, "rgba(255,255,255,0.22)");

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
