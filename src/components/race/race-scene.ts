import * as THREE from "three";
import { RIVAL_PALETTE, createRaceCarModel, type RaceCarModel } from "@/components/race/race-car-models";
import {
  createAsphaltTexture,
  createBoostPadTexture,
  createFinishTexture,
  createMysteryTexture,
  createOilTexture,
  createRampTexture,
  createStudioEnvMap,
} from "@/components/race/race-textures";
import { TRACK_THEMES, buildRoadsideProp, createSkyBackdrop, type TrackTheme } from "@/components/race/race-tracks";
import { LabelLayer, Sparks } from "@/components/shared/effects";
import { pl } from "@/i18n/pl";
import { TRACK_HALF, playerRacer, type Obstacle, type RaceEvent, type RaceState, type TrackItem } from "@/lib/race-game";
import type { RaceTrackId } from "@/lib/race-progress";
import type { RaceCarId } from "@/lib/race-upgrades";

export type CameraMode = "showroom" | "garage" | "racing" | "finish";

const CONFETTI = [0xef4444, 0xfacc15, 0x22c55e, 0x38bdf8, 0xc084fc, 0xf97316].map((h) => new THREE.Color(h));
const GOLD_SPARK = new THREE.Color(0xfde047);
const CYAN_SPARK = new THREE.Color(0x22d3ee);
const ORANGE_SPARK = new THREE.Color(0xf97316);
const PINK_SPARK = new THREE.Color(0xf472b6);
const WHITE_SPARK = new THREE.Color(0xffffff);

const ROAD_SEG_LEN = 260;

export class RaceScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(50, 1, 0.1, 360);
  private readonly labels: LabelLayer;
  private readonly labelCtx: CanvasRenderingContext2D;
  private readonly sparks: Sparks;
  private readonly envMap: { texture: THREE.Texture; dispose: () => void };
  private readonly disposables: { dispose(): void }[] = [];
  private readonly sunDisposables: { dispose(): void }[] = [];
  private readonly raceDisposables: { dispose(): void }[] = [];

  private theme: TrackTheme;
  private sky: { mesh: THREE.Mesh; dispose: () => void };
  private roadMat!: THREE.MeshStandardMaterial;
  private roadTex!: THREE.CanvasTexture;
  private readonly roadMesh: THREE.Mesh;
  private readonly groundMesh: THREE.Mesh;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly sunGroup = new THREE.Group();

  // Showroom turntable & preview car.
  private readonly showroomGroup = new THREE.Group();
  private readonly turntableRing: THREE.Mesh;
  private previewCarId: RaceCarId;
  private previewCar: RaceCarModel;

  // Racing world objects.
  private readonly raceWorld = new THREE.Group();
  private readonly racerModels = new Map<number, RaceCarModel>();
  private readonly itemMeshes = new Map<number, THREE.Object3D>();
  private readonly obstacleMeshes = new Map<number, THREE.Object3D>();
  private readonly propGroup = new THREE.Group();
  private readonly archGroup = new THREE.Group();
  private readonly finishGate = new THREE.Group();

  // Shared pickup & obstacle materials/geometries.
  private readonly coinGeo: THREE.BufferGeometry;
  private readonly coinMat: THREE.MeshStandardMaterial;
  private readonly starGeo: THREE.BufferGeometry;
  private readonly starMat: THREE.MeshStandardMaterial;
  private readonly boostGeo: THREE.BufferGeometry;
  private readonly boostMat: THREE.MeshBasicMaterial;
  private readonly rampGeo: THREE.BufferGeometry;
  private readonly rampMat: THREE.MeshStandardMaterial;
  private readonly nitroGeo: THREE.BufferGeometry;
  private readonly nitroMat: THREE.MeshStandardMaterial;
  private readonly mysteryGeo: THREE.BufferGeometry;
  private readonly mysteryMat: THREE.MeshStandardMaterial;
  private readonly oilGeo: THREE.BufferGeometry;
  private readonly oilMat: THREE.MeshBasicMaterial;
  private readonly barrierMat: THREE.MeshStandardMaterial;
  private readonly coneMat: THREE.MeshStandardMaterial;
  private readonly tireMat: THREE.MeshStandardMaterial;

  private clock = 0;
  private camX = 0;
  private camFov = 54;
  private shake = 0;
  private finishOrbit = 0;
  private countdownPop = { text: "", life: 0, color: "#facc15" };
  private width = 375;
  private height = 812;
  private builtForRace: RaceState | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    labelCanvas: HTMLCanvasElement,
    trackId: RaceTrackId,
    initialCar: RaceCarId
  ) {
    this.labels = new LabelLayer(labelCanvas, this.camera);
    const ctx = labelCanvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D is not available");
    this.labelCtx = ctx;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.envMap = createStudioEnvMap(this.renderer);
    this.scene.environment = this.envMap.texture;

    this.theme = TRACK_THEMES[trackId];
    this.scene.background = new THREE.Color(this.theme.fog);
    this.scene.fog = new THREE.Fog(this.theme.fog, 75, 250);

    this.sky = createSkyBackdrop(this.theme);
    this.scene.add(this.sky.mesh);

    this.scene.add(new THREE.HemisphereLight(0xffffff, this.theme.ground, 1.35));
    this.keyLight = new THREE.DirectionalLight(this.theme.keyLight, 2.35);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.bias = -0.0012;
    const sc = this.keyLight.shadow.camera;
    sc.left = sc.bottom = -28;
    sc.right = sc.top = 28;
    sc.far = 110;
    this.scene.add(this.keyLight, this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(this.theme.rimLight, 1.1);
    this.rimLight.position.set(18, 12, -25);
    this.scene.add(this.rimLight);

    this.sunGroup.position.set(0, 0, 0);
    this.scene.add(this.sunGroup);
    this.addSun();

    // Ground & textured asphalt track.
    const groundGeo = this.keep(new THREE.PlaneGeometry(460, 460));
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = this.keep(new THREE.MeshStandardMaterial({ color: this.theme.ground, roughness: 0.92 }));
    this.groundMesh = new THREE.Mesh(groundGeo, groundMat);
    this.groundMesh.position.y = -0.08;
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);

    const roadGeo = this.keep(new THREE.PlaneGeometry(TRACK_HALF * 2, ROAD_SEG_LEN));
    roadGeo.rotateX(-Math.PI / 2);
    this.roadTex = createAsphaltTexture(trackId);
    this.roadMat = this.keep(new THREE.MeshStandardMaterial({ map: this.roadTex, roughness: 0.72, metalness: 0.14 }));
    this.roadMesh = new THREE.Mesh(roadGeo, this.roadMat);
    this.roadMesh.receiveShadow = true;
    this.scene.add(this.roadMesh);

    // Showroom turntable.
    const baseGeo = this.keep(new THREE.CylinderGeometry(3.35, 3.65, 0.22, 48));
    const baseMat = this.keep(new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.85, roughness: 0.22 }));
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = 0.11;
    base.receiveShadow = true;
    this.showroomGroup.add(base);

    const ringGeo = this.keep(new THREE.TorusGeometry(3.4, 0.09, 10, 48));
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = this.keep(new THREE.MeshBasicMaterial({ color: this.theme.archColor }));
    this.turntableRing = new THREE.Mesh(ringGeo, ringMat);
    this.turntableRing.position.y = 0.22;
    this.showroomGroup.add(this.turntableRing);

    this.previewCarId = initialCar;
    this.previewCar = createRaceCarModel(initialCar);
    this.previewCar.group.position.y = 0.22;
    this.showroomGroup.add(this.previewCar.group);
    this.scene.add(this.showroomGroup);

    // Shared pickup / obstacle assets.
    this.coinGeo = this.keep(new THREE.CylinderGeometry(0.68, 0.68, 0.16, 18));
    this.coinGeo.rotateX(Math.PI / 2);
    this.coinMat = this.keep(new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.18, emissive: 0x713f12, emissiveIntensity: 0.35 }));

    this.starGeo = this.keep(new THREE.OctahedronGeometry(0.88, 0));
    this.starMat = this.keep(new THREE.MeshStandardMaterial({ color: 0xfef08a, metalness: 0.85, roughness: 0.1, emissive: 0xf59e0b, emissiveIntensity: 0.75 }));

    this.boostGeo = this.keep(new THREE.PlaneGeometry(2.3, 4.8));
    this.boostGeo.rotateX(-Math.PI / 2);
    this.boostMat = this.keep(new THREE.MeshBasicMaterial({ map: this.keep(createBoostPadTexture()) }));

    this.rampGeo = this.buildRampGeo();
    this.rampMat = this.keep(new THREE.MeshStandardMaterial({ map: this.keep(createRampTexture()), roughness: 0.45 }));

    this.nitroGeo = this.keep(new THREE.CylinderGeometry(0.36, 0.36, 1.35, 14));
    this.nitroMat = this.keep(new THREE.MeshStandardMaterial({ color: 0x06b6d4, metalness: 0.75, roughness: 0.18, emissive: 0x0891b2, emissiveIntensity: 0.7 }));

    this.mysteryGeo = this.keep(new THREE.BoxGeometry(1.45, 1.45, 1.45));
    this.mysteryMat = this.keep(new THREE.MeshStandardMaterial({ map: this.keep(createMysteryTexture()), roughness: 0.25, metalness: 0.35, emissive: 0x3b0764, emissiveIntensity: 0.25 }));

    this.oilGeo = this.keep(new THREE.PlaneGeometry(2.6, 3.0));
    this.oilGeo.rotateX(-Math.PI / 2);
    this.oilMat = this.keep(new THREE.MeshBasicMaterial({ map: this.keep(createOilTexture()), transparent: true }));

    this.barrierMat = this.keep(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5, emissive: 0x7f1d1d, emissiveIntensity: 0.25 }));
    this.coneMat = this.keep(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45, emissive: 0x7c2d12, emissiveIntensity: 0.2 }));
    this.tireMat = this.keep(new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 }));

    this.sparks = this.keep(new Sparks(this.scene));
    this.raceWorld.add(this.propGroup, this.archGroup, this.finishGate);
    this.scene.add(this.raceWorld);
  }

  private buildRampGeo(): THREE.BufferGeometry {
    const shape = new THREE.Shape();
    shape.moveTo(-2.1, 0);
    shape.lineTo(2.1, 0);
    shape.lineTo(2.1, 1.05);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 2.3, bevelEnabled: false });
    geo.translate(0, 0, -1.15);
    geo.rotateY(-Math.PI / 2);
    geo.computeVertexNormals();
    return this.keep(geo);
  }

  private keep<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private keepRace<T extends { dispose(): void }>(item: T): T {
    this.raceDisposables.push(item);
    return item;
  }

  private addSun(): void {
    for (const d of this.sunDisposables) d.dispose();
    this.sunDisposables.length = 0;
    this.sunGroup.clear();
    const glow = (radius: number, hex: number, opacity: number, z: number) => {
      const geo = new THREE.CircleGeometry(radius, 36);
      const mat = new THREE.MeshBasicMaterial({ color: hex, opacity, transparent: true, fog: false, depthWrite: false });
      this.sunDisposables.push(geo, mat);
      const disc = new THREE.Mesh(geo, mat);
      disc.position.z = z;
      disc.renderOrder = -1;
      this.sunGroup.add(disc);
    };
    glow(30, this.theme.sunGlow, 0.28, -0.2);
    glow(20, this.theme.sunGlow, 0.46, -0.1);
    glow(12.5, this.theme.sunColor, 1, 0);
  }

  setTrackTheme(trackId: RaceTrackId): void {
    if (this.theme.id === trackId) return;
    this.theme = TRACK_THEMES[trackId];
    this.scene.background = new THREE.Color(this.theme.fog);
    this.scene.fog = new THREE.Fog(this.theme.fog, 75, 250);
    this.scene.remove(this.sky.mesh);
    this.sky.dispose();
    this.sky = createSkyBackdrop(this.theme);
    this.scene.add(this.sky.mesh);

    this.keyLight.color.setHex(this.theme.keyLight);
    this.rimLight.color.setHex(this.theme.rimLight);
    (this.groundMesh.material as THREE.MeshStandardMaterial).color.setHex(this.theme.ground);
    this.roadTex.dispose();
    this.roadTex = createAsphaltTexture(trackId);
    this.roadMat.map = this.roadTex;
    this.roadMat.needsUpdate = true;
    (this.turntableRing.material as THREE.MeshBasicMaterial).color.setHex(this.theme.archColor);
    this.sunGroup.position.set(0, 0, 0);
    this.scene.add(this.sunGroup);
    this.addSun();
  }

  setPreviewCar(carId: RaceCarId): void {
    if (this.previewCarId === carId) return;
    this.showroomGroup.remove(this.previewCar.group);
    this.previewCar.dispose();
    this.previewCarId = carId;
    this.previewCar = createRaceCarModel(carId);
    this.previewCar.group.position.y = 0.22;
    this.showroomGroup.add(this.previewCar.group);
  }

  private clearRaceWorld(): void {
    for (const model of this.racerModels.values()) {
      this.raceWorld.remove(model.group);
      model.dispose();
    }
    this.racerModels.clear();
    for (const mesh of this.itemMeshes.values()) this.raceWorld.remove(mesh);
    this.itemMeshes.clear();
    for (const mesh of this.obstacleMeshes.values()) this.raceWorld.remove(mesh);
    this.obstacleMeshes.clear();
    this.propGroup.clear();
    this.archGroup.clear();
    this.finishGate.clear();
    for (const d of this.raceDisposables) d.dispose();
    this.raceDisposables.length = 0;
  }

  private makeItemMesh(item: TrackItem): THREE.Object3D {
    if (item.kind === "coin") {
      const mesh = new THREE.Mesh(this.coinGeo, this.coinMat);
      mesh.castShadow = true;
      return mesh;
    }
    if (item.kind === "airStar") {
      return new THREE.Mesh(this.starGeo, this.starMat);
    }
    if (item.kind === "boost") {
      return new THREE.Mesh(this.boostGeo, this.boostMat);
    }
    if (item.kind === "ramp") {
      const mesh = new THREE.Mesh(this.rampGeo, this.rampMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    }
    if (item.kind === "nitro") {
      const group = new THREE.Group();
      const body = new THREE.Mesh(this.nitroGeo, this.nitroMat);
      const cap = new THREE.Mesh(this.keepRace(new THREE.CylinderGeometry(0.24, 0.36, 0.24, 12)), this.coinMat);
      cap.position.y = 0.78;
      group.add(body, cap);
      return group;
    }
    return new THREE.Mesh(this.mysteryGeo, this.mysteryMat);
  }

  private makeObstacleMesh(obs: Obstacle): THREE.Object3D {
    const group = new THREE.Group();
    if (obs.kind === "oil") {
      const mesh = new THREE.Mesh(this.oilGeo, this.oilMat);
      mesh.position.y = 0.04;
      group.add(mesh);
      return group;
    }
    if (obs.kind === "barrier") {
      const bar = new THREE.Mesh(this.keepRace(new THREE.BoxGeometry(2.1, 0.82, 0.45)), this.barrierMat);
      bar.position.y = 0.56;
      bar.castShadow = true;
      const stripe = new THREE.Mesh(
        this.keepRace(new THREE.BoxGeometry(2.12, 0.22, 0.48)),
        this.keepRace(new THREE.MeshBasicMaterial({ color: 0xffffff }))
      );
      stripe.position.y = 0.56;
      const lamp = new THREE.Mesh(
        this.keepRace(new THREE.SphereGeometry(0.18, 10, 8)),
        this.keepRace(new THREE.MeshBasicMaterial({ color: 0xfacc15 }))
      );
      lamp.position.y = 1.12;
      group.add(bar, stripe, lamp);
      return group;
    }
    if (obs.kind === "cones") {
      const coneGeo = this.keepRace(new THREE.ConeGeometry(0.32, 0.95, 10));
      const baseGeo = this.keepRace(new THREE.BoxGeometry(0.68, 0.1, 0.68));
      const baseMat = this.keepRace(new THREE.MeshStandardMaterial({ color: 0x18181b }));
      for (const [cx, cz] of [[-0.55, 0], [0.55, 0], [0, 0.55]]) {
        const cone = new THREE.Mesh(coneGeo, this.coneMat);
        cone.position.set(cx, 0.52, cz);
        cone.castShadow = true;
        const base = new THREE.Mesh(baseGeo, baseMat);
        base.position.set(cx, 0.05, cz);
        group.add(cone, base);
      }
      return group;
    }
    // Upright rolling giant racing tire with metallic rim.
    const tireGeo = this.keepRace(new THREE.TorusGeometry(0.72, 0.28, 10, 20));
    const tire = new THREE.Mesh(tireGeo, this.tireMat);
    tire.castShadow = true;
    const hub = new THREE.Mesh(
      this.keepRace(new THREE.CylinderGeometry(0.46, 0.46, 0.3, 14).rotateX(Math.PI / 2)),
      this.keepRace(new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.7, roughness: 0.25 }))
    );
    const spoke = new THREE.Mesh(
      this.keepRace(new THREE.BoxGeometry(0.82, 0.14, 0.34)),
      this.keepRace(new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.4 }))
    );
    group.add(tire, hub, spoke);
    return group;
  }

  private buildTrackObjects(race: RaceState): void {
    this.clearRaceWorld();
    this.setTrackTheme(race.setup.track);
    this.builtForRace = race;
    this.finishOrbit = 0;

    for (const racer of race.racers) {
      const color = racer.isPlayer ? undefined : RIVAL_PALETTE[racer.colorIndex % RIVAL_PALETTE.length];
      const model = createRaceCarModel(racer.carId, color, racer.isBoss);
      this.racerModels.set(racer.id, model);
      this.raceWorld.add(model.group);
    }

    for (const item of race.items) {
      const mesh = this.makeItemMesh(item);
      mesh.position.set(item.x, item.y, item.z);
      this.itemMeshes.set(item.id, mesh);
      this.raceWorld.add(mesh);
    }

    for (const obs of race.obstacles) {
      const mesh = this.makeObstacleMesh(obs);
      // Upright rolling tires pivot around their axle at y = 0.96.
      mesh.position.set(obs.x, obs.kind === "tire" ? 0.96 : 0, obs.z);
      this.obstacleMeshes.set(obs.id, mesh);
      this.raceWorld.add(mesh);
    }

    // Trackside scenery & overhead light arches.
    const archMat = this.keepRace(new THREE.MeshBasicMaterial({ color: this.theme.archColor }));
    const pylonMat = this.keepRace(new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 }));
    const beamGeo = this.keepRace(new THREE.BoxGeometry(TRACK_HALF * 2 + 2.4, 0.45, 0.45));
    const pylonGeo = this.keepRace(new THREE.BoxGeometry(0.45, 7.6, 0.45));
    for (let z = 20; z <= race.setup.length + 120; z += 18) {
      for (const side of [-1, 1] as const) {
        const prop = buildRoadsideProp(this.theme, side, Math.floor(z / 18) + (side > 0 ? 7 : 0), (d) =>
          this.keepRace(d)
        );
        prop.position.set(side * (TRACK_HALF + 3.2), 0, z);
        this.propGroup.add(prop);
      }
      if (z % 180 === 20 && z < race.setup.length - 40) {
        const arch = new THREE.Group();
        const beam = new THREE.Mesh(beamGeo, archMat);
        beam.position.y = 7.4;
        const left = new THREE.Mesh(pylonGeo, pylonMat);
        left.position.set(-TRACK_HALF - 1.1, 3.8, 0);
        const right = new THREE.Mesh(pylonGeo, pylonMat);
        right.position.set(TRACK_HALF + 1.1, 3.8, 0);
        arch.add(beam, left, right);
        arch.position.z = z;
        this.archGroup.add(arch);
      }
    }

    // Checkered finish arch.
    const finishTex = this.keepRace(createFinishTexture());
    const bannerMat = this.keepRace(new THREE.MeshBasicMaterial({ map: finishTex }));
    const pillarMat = this.keepRace(new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.5, roughness: 0.25 }));
    const pillarGeo = this.keepRace(new THREE.CylinderGeometry(0.32, 0.4, 7.6, 12));
    for (const sx of [-TRACK_HALF - 0.6, TRACK_HALF + 0.6]) {
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(sx, 3.8, race.setup.length);
      this.finishGate.add(pillar);
    }
    const banner = new THREE.Mesh(this.keepRace(new THREE.BoxGeometry(TRACK_HALF * 2 + 1.6, 2.2, 0.35)), bannerMat);
    banner.position.set(0, 6.8, race.setup.length);
    this.finishGate.add(banner);
    const finishLine = new THREE.Mesh(
      this.keepRace(new THREE.PlaneGeometry(TRACK_HALF * 2, 2.6).rotateX(-Math.PI / 2)),
      bannerMat
    );
    finishLine.position.set(0, 0.03, race.setup.length);
    this.finishGate.add(finishLine);
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const ratio = Math.min(2, pixelRatio);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.labels.resize(this.width, this.height, ratio);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
  }

  /** Converts a horizontal screen X (px) into the corresponding X position on the road. */
  roadAtScreen(race: RaceState, screenX: number): number {
    const player = playerRacer(race);
    const left = this.labels.project(-1, 0, player.z).x;
    const right = this.labels.project(1, 0, player.z).x;
    if (Math.abs(right - left) < 1) return 0;
    return ((screenX - left) / (right - left)) * 2 - 1;
  }

  private react(events: readonly RaceEvent[], race: RaceState): void {
    const player = playerRacer(race);
    for (const ev of events) {
      if (ev.type === "countdown") {
        this.countdownPop = { text: String(ev.value), life: 0.72, color: ev.value === 1 ? "#22c55e" : "#facc15" };
      } else if (ev.type === "go") {
        this.countdownPop = { text: pl.game.race.start.toUpperCase() + "!", life: 0.85, color: "#34d399" };
        this.shake = 0.25;
      } else if (ev.type === "coin") {
        this.sparks.burst(ev.x, ev.y, ev.z, GOLD_SPARK, 6, 3.2);
        if (ev.value > 0) {
          const txt = ev.combo >= 3 ? `+${ev.value} ×${ev.combo}` : `+${ev.value}`;
          this.labels.float(txt, ev.x, ev.y + 0.8, ev.z, true);
        }
      } else if (ev.type === "boost") {
        this.sparks.burst(ev.x, 0.4, ev.z, CYAN_SPARK, 18, 4.8);
        this.shake = 0.28;
        this.labels.float(pl.game.race.turboLabel, ev.x, 1.8, ev.z, true);
      } else if (ev.type === "jump") {
        this.sparks.burst(ev.x, 0.9, ev.z, ORANGE_SPARK, 14, 4.2);
        this.labels.float(pl.game.race.jumpLabel, ev.x, 2.2, ev.z, true);
      } else if (ev.type === "nitroPick") {
        this.sparks.burst(ev.x, 0.9, ev.z, CYAN_SPARK, 12, 3.6);
        this.labels.float(pl.game.race.nitroPlusLabel, ev.x, 2.0, ev.z, true);
      } else if (ev.type === "nitroStart" || ev.type === "adRefill") {
        this.sparks.burst(player.x, 0.6, player.z - 1.5, CYAN_SPARK, 26, 5.5);
        this.shake = 0.35;
        if (ev.type === "adRefill") this.labels.float(pl.game.race.nitroRefillLabel, player.x, 2.4, player.z, true);
      } else if (ev.type === "mystery") {
        this.sparks.burst(ev.x, ev.y, ev.z, PINK_SPARK, 18, 4.6);
        const label =
          ev.power === "magnet"
            ? pl.game.race.powers.magnet
            : ev.power === "shield"
              ? pl.game.race.powers.shield
              : ev.power === "star"
                ? pl.game.race.powers.star
                : ev.coins > 0
                  ? `+${ev.coins}!`
                  : pl.game.race.powers.jackpot;
        this.labels.float(label.toUpperCase(), ev.x, ev.y + 1.4, ev.z, true);
      } else if (ev.type === "overtake") {
        this.sparks.burst(ev.x, 1.0, ev.z, GOLD_SPARK, 10, 3.5);
        if (ev.coins > 0) this.labels.float(`+${ev.coins}`, ev.x, 2.2, ev.z, true);
      } else if (ev.type === "shieldSmash") {
        this.sparks.burst(ev.x, 0.8, ev.z, CYAN_SPARK, 18, 5.2);
        this.shake = 0.2;
      } else if (ev.type === "bump" || ev.type === "oilSpin") {
        this.sparks.burst(ev.x, 0.6, ev.z, WHITE_SPARK, 12, 4.0);
        this.shake = 0.42;
      } else if (ev.type === "rumbled") {
        this.sparks.burst(ev.x + Math.sign(ev.x) * 0.7, 0.2, ev.z, ORANGE_SPARK, 2, 2.2);
      } else if (ev.type === "finished") {
        for (let i = 0; i < CONFETTI.length; i++) {
          this.sparks.burst(player.x + (i - 2.5) * 1.4, 3.2, player.z + 2, CONFETTI[i], 24, 5.2);
        }
      }
    }
  }

  private drawSpeedLines(intensity: number): void {
    if (intensity <= 0.05) return;
    const ctx = this.labelCtx;
    const cx = this.width / 2;
    const cy = this.height * 0.45;
    const maxR = Math.hypot(cx, cy);
    ctx.save();
    ctx.strokeStyle = `rgba(186, 230, 253, ${0.42 * intensity})`;
    ctx.lineWidth = 2.5;
    const count = 22;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.sin(this.clock * 14 + i) * 0.05;
      const r0 = maxR * (0.58 + ((i * 37 + Math.floor(this.clock * 30)) % 10) * 0.02);
      const r1 = maxR * 1.04;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }

  draw(
    mode: CameraMode,
    race: RaceState | null,
    events: readonly RaceEvent[],
    dt: number
  ): void {
    this.clock += dt;
    this.shake = Math.max(0, this.shake - dt * 1.8);
    if (this.countdownPop.life > 0) this.countdownPop.life = Math.max(0, this.countdownPop.life - dt);

    const isShowroom = mode === "showroom" || mode === "garage";
    this.showroomGroup.visible = isShowroom;
    this.raceWorld.visible = !isShowroom;

    if (isShowroom) {
      this.roadMesh.position.set(0, 0, 60);
      this.groundMesh.position.set(0, -0.08, 60);
      this.roadTex.offset.y = 0;
      this.showroomGroup.position.set(0, 0, 0);
      this.previewCar.group.rotation.y = this.clock * 0.45;
      this.previewCar.update(dt, 10, false, false, false, 0);

      const upright = this.camera.aspect < 1;
      const dist = mode === "garage" ? (upright ? 8.2 : 6.4) : upright ? 8.8 : 6.8;
      const yOffset = mode === "garage" ? -0.9 : -0.3;
      const angle = Math.sin(this.clock * 0.35) * 0.45 + 0.62;
      this.camera.fov += (45 - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.position.set(Math.sin(angle) * dist, mode === "garage" ? 2.65 : 3.05, Math.cos(angle) * dist);
      this.camera.lookAt(0, 0.85 + yOffset, 0);
      this.camera.updateProjectionMatrix();

      this.sky.mesh.position.copy(this.camera.position);
      this.sunGroup.position.set(-18, 22, 110);
      this.sunGroup.lookAt(this.camera.position);
      this.keyLight.position.set(-10, 18, 12);
      this.keyLight.target.position.set(0, 0, 0);

      this.renderer.render(this.scene, this.camera);
      this.labels.begin();
      return;
    }

    if (!race) return;
    if (this.builtForRace !== race) this.buildTrackObjects(race);
    this.react(events, race);

    const player = playerRacer(race);
    for (const racer of race.racers) {
      const model = this.racerModels.get(racer.id);
      if (!model) continue;
      model.group.position.set(racer.x, racer.y, racer.z);
      const yaw = racer.spin + racer.slide * 0.032;
      const pitch = -racer.vy * 0.025;
      const roll = -racer.slide * 0.022;
      model.group.rotation.set(pitch, yaw, roll);
      model.update(
        dt,
        racer.speed,
        racer.nitroOn || racer.boostFor > 0,
        racer.shieldFor > 0,
        racer.starFor > 0,
        racer.slide / 10
      );
    }

    // Update pickup visibility & lively floating spins.
    for (const item of race.items) {
      const mesh = this.itemMeshes.get(item.id);
      if (!mesh) continue;
      mesh.visible = !item.taken && Math.abs(item.z - player.z) < 165 && item.z > player.z - 20;
      if (!mesh.visible) continue;
      mesh.position.set(item.x, item.y, item.z);
      if (item.kind === "coin") {
        mesh.rotation.y = this.clock * 3.8 + item.id * 0.5;
        mesh.position.y = item.y + Math.sin(this.clock * 4 + item.id) * 0.14;
      } else if (item.kind === "mystery" || item.kind === "airStar") {
        mesh.rotation.y = this.clock * 2.8 + item.id;
        mesh.rotation.x = Math.sin(this.clock * 2 + item.id) * 0.25;
        mesh.position.y = item.y + Math.sin(this.clock * 3.5 + item.id) * 0.18;
      } else if (item.kind === "nitro") {
        mesh.rotation.y = this.clock * 2.4;
        mesh.position.y = item.y + Math.sin(this.clock * 4.5 + item.id) * 0.14;
      }
    }

    for (const obs of race.obstacles) {
      const mesh = this.obstacleMeshes.get(obs.id);
      if (!mesh) continue;
      mesh.visible = !obs.smashed && Math.abs(obs.z - player.z) < 165 && obs.z > player.z - 20;
      if (!mesh.visible || obs.vx === 0) continue;
      mesh.position.x = obs.x;
      mesh.rotation.z -= obs.vx * dt * 1.4;
    }

    // Scroll ground & asphalt smoothly underneath the racing pack.
    this.roadMesh.position.set(0, 0, player.z + 95);
    this.roadTex.offset.y = -(player.z / ROAD_SEG_LEN) * 24;
    this.groundMesh.position.set(0, -0.08, player.z + 95);

    if (mode === "finish") {
      this.finishOrbit += dt * 0.65;
      const dist = 8.4;
      this.camera.fov += (50 - this.camera.fov) * Math.min(1, dt * 4);
      this.camera.position.set(
        player.x + Math.sin(this.finishOrbit) * dist,
        3.4,
        player.z + Math.cos(this.finishOrbit) * dist
      );
      this.camera.lookAt(player.x, 1.0, player.z);
    } else {
      const upright = this.camera.aspect < 1;
      const baseFov = upright ? 62 : 52;
      const fastFactor =
        player.starFor > 0 ? 1 : player.nitroOn ? 0.9 : player.boostFor > 0 ? 0.6 : 0;
      const targetFov = baseFov + fastFactor * 12;
      this.camFov += (targetFov - this.camFov) * Math.min(1, dt * 6);
      this.camera.fov = this.camFov;

      this.camX += (player.x * 0.56 - this.camX) * Math.min(1, dt * 8);
      const sx = (Math.random() - 0.5) * this.shake * 0.45;
      const sy = (Math.random() - 0.5) * this.shake * 0.35;
      const backDist = upright ? 9.8 : 8.2;
      const camY = upright ? 4.9 : 4.1;
      this.camera.position.set(this.camX + sx, camY + player.y * 0.35 + sy, player.z - backDist);
      this.camera.lookAt(this.camX * 0.72, 1.15 + player.y * 0.25, player.z + 18);
    }

    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();

    this.sky.mesh.position.copy(this.camera.position);
    this.sunGroup.position.set(this.camX - 18, 28, player.z + 175);
    this.sunGroup.lookAt(this.camera.position);
    this.keyLight.position.set(player.x - 14, 28, player.z - 8);
    this.keyLight.target.position.set(player.x, 0, player.z + 14);

    this.sparks.draw(dt);
    this.renderer.render(this.scene, this.camera);

    // 2D overlay: anime speed lines, rival crown tag, countdown pop, and floating numbers.
    this.labels.begin();
    const speedGlow =
      mode === "racing"
        ? player.starFor > 0
          ? 1
          : player.nitroOn
            ? 0.85
            : player.boostFor > 0
              ? 0.55
              : 0
        : 0;
    this.drawSpeedLines(speedGlow);

    for (const rival of race.racers) {
      if (!rival.isBoss || rival.z < player.z - 4 || rival.z > player.z + 85) continue;
      const at = this.labels.project(rival.x, 3.2, rival.z);
      if (at.ahead) {
        const s = Math.min(20, Math.max(10, at.scale * 0.42));
        const ctx = this.labelCtx;
        ctx.save();
        ctx.fillStyle = "rgba(15,23,42,0.78)";
        ctx.beginPath();
        ctx.arc(at.x, at.y, s * 1.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#facc15";
        ctx.beginPath();
        ctx.moveTo(at.x - s * 0.65, at.y + s * 0.45);
        ctx.lineTo(at.x - s * 0.72, at.y - s * 0.35);
        ctx.lineTo(at.x - s * 0.28, at.y + s * 0.02);
        ctx.lineTo(at.x, at.y - s * 0.55);
        ctx.lineTo(at.x + s * 0.28, at.y + s * 0.02);
        ctx.lineTo(at.x + s * 0.72, at.y - s * 0.35);
        ctx.lineTo(at.x + s * 0.65, at.y + s * 0.45);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    if (this.countdownPop.life > 0) {
      const pop = 1 + (0.75 - this.countdownPop.life) * 0.35;
      const size = Math.min(110, 74 * pop);
      this.labels.write(
        this.countdownPop.text,
        { x: this.width / 2, y: this.height * 0.34 },
        size,
        this.countdownPop.color,
        "rgba(11,16,32,0.78)"
      );
    }

    this.labels.drawFloats(dt);
  }

  dispose(): void {
    this.clearRaceWorld();
    for (const d of this.sunDisposables) d.dispose();
    this.sunDisposables.length = 0;
    this.previewCar.dispose();
    this.sky.dispose();
    this.roadTex.dispose();
    this.sparks.dispose();
    this.envMap.dispose();
    for (const item of this.disposables) item.dispose();
    this.renderer.dispose();
  }
}
