import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CREATURE_COLORS, CreatureBatch, DARK, WHITE, bowShape } from "@/components/shared/creature-figure";
import { LabelLayer, Sparks } from "@/components/shared/effects";
import { PartBatch } from "@/components/shared/part-batch";
import type { Fellow } from "@/components/shared/together-link";
import { SNAKE_PAINTS } from "@/components/skins/skin-paints";
import { bossLook, type BossLook } from "@/components/snakes/boss-looks";
import { FriendSnakes, type FriendSnake } from "@/components/snakes/friend-snakes";
import { crystal, cut, heart } from "@/components/theme/shapes";
import { THEME, color, dyedColor, hue, themed } from "@/components/theme/theme";
import {
  FIELD,
  HUNT_SECONDS,
  hiddenPlace,
  isSafe,
  readyForBoss,
  snakeRadius,
  type Duel,
  type Point,
  type PowerId,
  type Rock,
  type Snake,
  type SnakeEvent,
  type SnakeState,
} from "@/lib/snake-game";
import { createRandom } from "@/lib/random";
import type { SnakeSkin } from "@/lib/skins";

const SKY = hue(0xd8e6e4);
const ROCK_HEIGHT = 4.4;

const GOLD = color(0xf0b32e);
const LEAF = color(0x4f8f55);
/** Behind the points of a snake that the player can eat, and of one that eats the player. */
const EATABLE = "rgba(74, 107, 83, 0.95)";
const HUNGRY = "rgba(176, 80, 47, 0.95)";
const FRIEND_PILL = "rgba(59, 111, 176, 0.95)";

/** The last seconds before the duel are counted aloud, in big numbers. */
const COUNTDOWN = 5;

type Paint = Pick<BossLook, "colors" | "spikes" | "glitter" | "spots">;
const RIVAL_PAINTS: Paint[] = [
  [0x4f9d8a, 0x7fc4b0],
  [0x5b86c4, 0x9dbbe6],
  [0xc7638c, 0xeaa6c0],
  [0x8fa63a, 0xc9d977],
  [0xb08a2e, 0xe6cd7d],
].map((pair) => ({ colors: pair.map(dyedColor) }));
const SKIN_PAINTS = Object.fromEntries(
  Object.entries(SNAKE_PAINTS).map(([skin, { colors, spikes, glitter }]): [string, Paint] => [
    skin,
    {
      colors: colors.map((hex) => new THREE.Color(hex)),
      spikes: spikes === undefined ? undefined : new THREE.Color(spikes),
      glitter: glitter === undefined ? undefined : new THREE.Color(glitter),
    },
  ])
) as Record<SnakeSkin, Paint>;
const FRUIT_COLORS = [0xd6453d, 0xf08a2c, 0x8a4fa0, 0xe8c832].map(dyedColor);
const POWER_COLORS: Record<PowerId, THREE.Color> = {
  pierce: dyedColor(0xe0533d),
  swap: dyedColor(0x3f9d6b),
  hypnosis: dyedColor(0x9b59c9),
  magnet: dyedColor(0x3b7fc4),
  speed: dyedColor(0xf0b32e),
};

/** What every snake wears on its head: nothing, a bow, or two horns. */
const HEADGEAR = new THREE.Color(themed(0xffffff, 0xff3f9b, 0xd3ae62));

interface RockView {
  group: THREE.Group;
  materials: THREE.MeshLambertMaterial[];
}

/** Draws the snake game. The camera looks down at a slant, so a tall rock really hides what lies behind it. */
export class SnakeScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(46, 1, 0.1, 160);
  private readonly labels: LabelLayer;
  private readonly sparks: Sparks;
  private readonly creatures: CreatureBatch;
  private readonly links: PartBatch;
  private readonly eyes: PartBatch;
  private readonly pupils: PartBatch;
  private readonly fruits: PartBatch;
  private readonly leaves: PartBatch;
  private readonly coins: PartBatch;
  private readonly gems: PartBatch;
  private readonly spikes: PartBatch;
  private readonly headgear: PartBatch;
  private readonly friends = new FriendSnakes();
  private readonly boss: BossLook;
  private readonly crown: THREE.Mesh;
  private readonly horns: THREE.Mesh;
  private readonly magnetRing: THREE.Mesh;
  private readonly sun = new THREE.DirectionalLight(hue(0xfff1d6), 2.1);
  private readonly rocks = new Map<number, RockView>();
  private readonly disposables: { dispose(): void }[] = [];
  private readonly view = new THREE.Vector3();
  private clock = 0;
  private nextGlint = 0;
  private drawnAt = 0;
  private distance = 20;
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly place = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly tint = new THREE.Color();
  private readonly ray = new THREE.Raycaster();
  private readonly ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  constructor(
    canvas: HTMLCanvasElement,
    labelCanvas: HTMLCanvasElement,
    state: SnakeState,
    private readonly skin: SnakeSkin
  ) {
    this.boss = bossLook(state.level);
    this.labels = new LabelLayer(labelCanvas, this.camera);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.background = new THREE.Color(SKY);

    this.scene.add(new THREE.HemisphereLight(0xffffff, hue(0xb9c79a), 1.9));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.002;
    const box = this.sun.shadow.camera;
    box.left = box.bottom = -26;
    box.right = box.top = 26;
    box.far = 70;
    this.keep(this.sun);
    this.scene.add(this.sun, this.sun.target);
    this.addField();
    for (const rock of state.rocks) this.addRock(rock);

    this.creatures = this.keep(new CreatureBatch(this.scene, 60));
    this.sparks = this.keep(new Sparks(this.scene));
    this.links = this.batch(new THREE.SphereGeometry(1, 16, 12), 1250);
    this.eyes = this.batch(new THREE.SphereGeometry(1, 12, 10), 40, { shadow: false });
    this.pupils = this.batch(new THREE.SphereGeometry(1, 8, 8), 40, { shadow: false });
    // Fruit, strawberries in the shape of hearts, or bottles with something that glows.
    const fruit = themed(() => new THREE.SphereGeometry(0.34, 12, 10), () => heart(0.78), () => cut(new THREE.IcosahedronGeometry(0.34, 0)));
    const stalk = themed(() => new THREE.ConeGeometry(0.1, 0.3, 5), () => new THREE.ConeGeometry(0.14, 0.18, 5), () => new THREE.CylinderGeometry(0.1, 0.12, 0.24, 6));
    this.fruits = this.batch(fruit(), 90);
    this.leaves = this.batch(stalk(), 90, { shadow: false });
    this.coins = this.batch(new THREE.CylinderGeometry(0.34, 0.34, 0.1, themed(18, 18, 6)).rotateX(Math.PI / 2), 90);
    this.gems = this.batch(new THREE.OctahedronGeometry(0.48), 12, { glow: true });
    this.spikes = this.batch(new THREE.ConeGeometry(0.42, 1, 6), 180, { shadow: false });

    const horns = () => {
      const pair = [-1, 1].map((side) => new THREE.ConeGeometry(0.17, 0.8, 6).rotateX(side * 0.5).translate(-0.25, 0.3, side * 0.52));
      const whole = mergeGeometries(pair);
      for (const horn of pair) horn.dispose();
      return whole;
    };
    // Both look along +x, like a snake with the heading 0.
    this.headgear = this.batch(THEME === "heroes" ? horns() : bowShape(1.5).rotateY(Math.PI / 2), 40);

    this.crown = new THREE.Mesh(
      this.keep(new THREE.CylinderGeometry(0.62, 0.44, 0.5, 7, 1, true)),
      this.keep(new THREE.MeshLambertMaterial({ color: GOLD, side: THREE.DoubleSide }))
    );
    this.horns = new THREE.Mesh(
      this.keep(horns()),
      this.keep(new THREE.MeshLambertMaterial({ color: this.boss.horns ?? WHITE }))
    );
    this.crown.castShadow = this.horns.castShadow = true;
    this.magnetRing = new THREE.Mesh(
      this.keep(new THREE.RingGeometry(0.94, 1, 48).rotateX(-Math.PI / 2)),
      this.keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5 }))
    );
    this.scene.add(this.crown, this.horns, this.magnetRing);
    this.view.set(state.player.links[0].x, 0, state.player.links[0].z);
  }

  private keep<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private batch(
    geometry: THREE.BufferGeometry,
    capacity: number,
    { shadow = true, glow = false } = {}
  ): PartBatch {
    const material = glow ? new THREE.MeshBasicMaterial() : new THREE.MeshLambertMaterial();
    const batch = this.keep(new PartBatch(geometry, material, capacity, shadow && !glow));
    this.scene.add(batch.mesh);
    return batch;
  }

  private addField(): void {
    const plane = (size: number, hex: number, y: number) => {
      const mesh = new THREE.Mesh(
        this.keep(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2)),
        this.keep(new THREE.MeshLambertMaterial({ color: hue(hex) }))
      );
      mesh.position.y = y;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    };
    plane(200, 0x86ac6c, -0.04);
    plane(FIELD * 2 + 1, 0xb5cf92, 0);

    // Tufts and flowers show that the snake is moving; without them the lawn looks still.
    const random = createRandom(7);
    const tufts = this.batch(new THREE.ConeGeometry(0.16, 0.3, 4), 240, { shadow: false });
    const flower = themed(() => new THREE.SphereGeometry(0.13, 8, 6), () => heart(0.3, true), () => crystal(0.16, 0.32));
    const flowers = this.batch(flower(), 160, { shadow: false });
    const bush = themed(() => new THREE.SphereGeometry(1.15, 10, 8), () => new THREE.SphereGeometry(1.15, 10, 8), () => cut(new THREE.IcosahedronGeometry(1.2, 1)));
    const hedge = this.batch(bush(), 140);
    const spot = () => (random() * 2 - 1) * (FIELD - 0.6);
    const grass = color(0x9dbd78);
    const petals = [0xffffff, 0xf6d565, 0xe9a3b8].map(color);
    for (let i = 0; i < 240; i++) tufts.add(this.matrix.makeTranslation(spot(), 0.12, spot()), grass);
    for (let i = 0; i < 160; i++) {
      flowers.add(this.matrix.makeTranslation(spot(), 0.1, spot()), petals[i % petals.length]);
    }
    const greens = [0x5f8f5b, 0x6f9f62, 0x568655].map(color);
    const perSide = 32;
    for (let i = 0; i < perSide; i++) {
      const along = -FIELD - 0.9 + (i * (FIELD * 2 + 1.8)) / (perSide - 1);
      for (const [x, z] of [
        [along, -FIELD - 1],
        [along, FIELD + 1],
        [-FIELD - 1, along],
        [FIELD + 1, along],
      ]) {
        hedge.add(this.matrix.makeTranslation(x, 0.45, z), greens[i % greens.length]);
      }
    }
    for (const batch of [tufts, flowers, hedge]) batch.end();
  }

  private addRock(rock: Rock): void {
    const material = this.keep(
      new THREE.MeshLambertMaterial({ color: hue(0x9a948a), transparent: true, flatShading: true })
    );
    const group = new THREE.Group();
    const materials = [material];
    // Pink cushions pile up as high as rocks do.
    material.flatShading = THEME !== "doll";
    const stone = (x: number, z: number, radius: number, height: number, turn: number) => {
      const shape = THEME === "doll" ? new THREE.SphereGeometry(1, 16, 12) : new THREE.DodecahedronGeometry(1, 0);
      const mesh = new THREE.Mesh(this.keep(shape), material);
      mesh.scale.set(radius, height / 1.7, radius);
      mesh.position.set(x, height * 0.42, z);
      mesh.rotation.y = turn;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    };
    const r = rock.radius;
    stone(0, 0, r * 0.98, ROCK_HEIGHT, rock.id);
    stone(-r * 0.62, 0.15, r * 0.62, ROCK_HEIGHT * 0.72, rock.id * 2);
    stone(r * 0.62, 0.1, r * 0.6, ROCK_HEIGHT * 0.78, rock.id * 3);
    if (THEME !== "classic") {
      const shine = this.keep(new THREE.MeshLambertMaterial({ color: themed(0xffffff, 0xffc845, 0x27d3c6), transparent: true }));
      materials.push(shine);
      const top = new THREE.Mesh(this.keep(THEME === "doll" ? heart(1.5) : crystal(0.9, 2.2)), shine);
      top.position.set(0, ROCK_HEIGHT * 0.98, 0);
      group.add(top);
      if (THEME === "heroes") {
        for (const side of [-1, 1]) {
          const small = new THREE.Mesh(this.keep(crystal(0.55, 1.3)), shine);
          small.position.set(side * r * 0.8, 0.6, r * 0.75);
          small.rotation.z = -side * 0.35;
          group.add(small);
        }
      }
    }
    group.position.set(rock.x, 0, rock.z);
    this.scene.add(group);
    this.rocks.set(rock.id, { group, materials });
  }

  resize(width: number, height: number, pixelRatio: number): void {
    const ratio = Math.min(2, pixelRatio);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.labels.resize(width, height, ratio);
    const aspect = width / height;
    this.camera.aspect = aspect;
    // About 18 units across on a phone held upright, 18 from top to bottom on a wide screen.
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.distance = aspect < 1 ? Math.min(46, 9 / (half * aspect)) : 9 / half;
    this.camera.updateProjectionMatrix();
    this.aim(this.view.x, this.view.z);
  }

  private aim(x: number, z: number): void {
    this.view.set(x, 0, z);
    this.camera.position.set(x, this.distance * 0.84, z + this.distance * 0.54);
    this.camera.lookAt(this.view);
    this.camera.updateMatrixWorld();
    this.sun.position.set(x - 8, 22, z + 8);
    this.sun.target.position.set(x, 0, z);
  }

  /** The heading from the head of the player's snake to a point of the screen, in pixels. */
  headingAtScreen(state: SnakeState, x: number, y: number): number | null {
    const at = new THREE.Vector2((x / this.labels.width) * 2 - 1, 1 - (y / this.labels.height) * 2);
    this.ray.setFromCamera(at, this.camera);
    const hit = this.ray.ray.intersectPlane(this.ground, new THREE.Vector3());
    const head = state.player.links[0];
    if (!hit || Math.hypot(hit.x - head.x, hit.z - head.z) < 0.4) return null;
    return Math.atan2(hit.z - head.z, hit.x - head.x);
  }

  private react(state: SnakeState, events: readonly SnakeEvent[]): void {
    for (const event of events) {
      if (event.type === "won" || event.type === "lost") continue;
      const { x, z } = event.at;
      if (event.type === "ate") {
        this.sparks.burst(x, 0.5, z, event.food === "coin" ? GOLD : FRUIT_COLORS[0], 5, 2);
      } else if (event.type === "swallowed") {
        const { colors } = this.paintOf(event.snake);
        event.snake.links.forEach((link, i) => {
          if (i % 3 === 0) this.sparks.burst(link.x, 0.5, link.z, colors[0], 4, 3);
        });
        this.labels.float(`+${event.gain}`, x, 1.4, z, true);
      } else if (event.type === "power") {
        this.sparks.burst(x, 0.8, z, POWER_COLORS[event.power], 30, 4);
      } else if (event.type === "used") {
        this.sparks.burst(x, 0.8, z, POWER_COLORS[event.power], 36, 6);
      } else if (event.type === "cut") {
        this.sparks.burst(x, 0.6, z, POWER_COLORS.pierce, 30, 5);
      } else if (event.type === "hatched") {
        this.sparks.burst(x, 0.6, z, WHITE, 40, 5);
        this.labels.float("−♥", x, 1.6, z, false);
      } else if (event.type === "clashed") {
        this.sparks.burst(x, 1.2, z, GOLD, 90, 8);
        this.sparks.burst(x, 1.2, z, WHITE, 50, 6);
      } else if (event.type === "munch") {
        const { colors } = this.paintOf(event.snake);
        this.sparks.burst(x, 0.7, z, colors[0], 4, 4);
      } else if (event.type === "popped") {
        this.sparks.burst(x, 0.6, z, WHITE, 40, 5);
      }
    }
    this.nextGlint -= state.status === "playing" ? 1 : 0;
    if (this.nextGlint > 0) return;
    this.nextGlint = 22;
    for (const rock of state.rocks) {
      if (rock.power) this.sparks.burst(rock.x, ROCK_HEIGHT * 0.95, rock.z - 0.3, GOLD, 2, 1.4);
    }
  }

  private paintOf(snake: Snake): Paint {
    if (snake.kind === "player") return SKIN_PAINTS[this.skin];
    return snake.kind === "boss" ? this.boss : RIVAL_PAINTS[snake.id % RIVAL_PAINTS.length];
  }

  private ball(batch: PartBatch, x: number, y: number, z: number, radius: number, hue: THREE.Color): void {
    this.matrix.makeScale(radius, radius, radius).setPosition(x, y, z);
    batch.add(this.matrix, hue);
  }

  private drawSnake(state: SnakeState, snake: Snake, paint = this.paintOf(snake)): void {
    const isPlayer = snake.kind === "player";
    const radius = snakeRadius(snake);
    const { colors, spikes, glitter, spots } = paint;
    // Blinking shows that nobody can eat the snake yet, gold that it goes through the others.
    const blink = isPlayer && isSafe(state) && state.active.pierce === 0 && Math.sin(this.clock * 18) > 0.2;
    const piercing = isPlayer && state.active.pierce > 0;
    const count = snake.links.length;
    for (let i = count - 1; i >= 0; i--) {
      const link = snake.links[i];
      const taper = i === 0 ? 1.18 : Math.min(1, 0.45 + ((count - i) / count) * 1.6);
      let hue = colors[Math.floor(i / 2) % colors.length];
      if (glitter && Math.sin(this.clock * 5 + i * 2.4) > 0.86) hue = glitter;
      if (spikes && i % 2 === 1) {
        this.matrix.makeScale(radius * taper, radius * taper * 0.9, radius * taper);
        this.spikes.add(this.matrix.setPosition(link.x, radius * taper * 2.1, link.z), spikes);
      }
      if (spots && i > 0) this.ball(this.links, link.x, radius * taper * 1.6, link.z, radius * taper * 0.5, spots);
      if (blink) hue = WHITE;
      else if (piercing) hue = this.tint.copy(GOLD).lerp(WHITE, 0.35 + 0.35 * Math.sin(this.clock * 14 - i * 0.7));
      this.ball(this.links, link.x, radius * taper * 0.9, link.z, radius * taper, hue);
    }

    const head = snake.links[0];
    const dizzy = snake.kind === "rival" && state.active.hypnosis > 0;
    const forward = snake.heading;
    for (const side of [-0.62, 0.62]) {
      const angle = forward + side;
      const ex = head.x + Math.cos(angle) * radius * 0.86;
      const ez = head.z + Math.sin(angle) * radius * 0.86;
      const ey = radius * 1.75;
      this.ball(this.eyes, ex, ey, ez, radius * 0.4, WHITE);
      const look = dizzy ? this.clock * 9 * Math.sign(side) : forward;
      const reach = radius * 0.2;
      this.ball(this.pupils, ex + Math.cos(look) * reach, ey + radius * 0.2, ez + Math.sin(look) * reach, radius * 0.24, DARK);
    }
    if (THEME !== "classic" && snake.kind !== "boss") {
      this.turn.setFromEuler(this.euler.set(0, -forward, 0));
      const back = THEME === "doll" ? 0.35 : 0.1;
      this.place.set(head.x - Math.cos(forward) * radius * back, radius * 2.15, head.z - Math.sin(forward) * radius * back);
      this.headgear.add(this.matrix.compose(this.place, this.turn, this.size.setScalar(radius * 1.25)), HEADGEAR);
    }
    if (snake.kind === "boss") {
      this.crown.position.set(head.x - Math.cos(forward) * radius * 0.3, radius * 2.3, head.z - Math.sin(forward) * radius * 0.3);
      this.horns.position.set(head.x, radius * 1.75, head.z);
      this.horns.scale.setScalar(radius * 1.7);
      this.crown.scale.setScalar(radius);
      this.crown.rotation.y = this.horns.rotation.y = -forward;
    }
  }

  private drawFood(state: SnakeState): void {
    for (const food of state.foods) {
      const bob = Math.sin(this.clock * 3 + food.id) * 0.06;
      if (food.kind === "creature") {
        const pose = {
          x: food.x,
          y: Math.abs(Math.sin(this.clock * 7 + food.id)) * 0.15,
          z: food.z,
          scale: 0.62,
          turn: 0,
          stride: this.clock * 9 + food.id,
        };
        this.creatures.add(pose, CREATURE_COLORS[food.id % CREATURE_COLORS.length]);
      } else if (food.kind === "coin") {
        this.turn.setFromEuler(this.euler.set(-0.5, this.clock * 2.5 + food.id, 0));
        this.matrix.compose(this.place.set(food.x, 0.48 + bob, food.z), this.turn, this.size.setScalar(1));
        this.coins.add(this.matrix, GOLD);
      } else {
        this.fruits.add(
          this.matrix.makeTranslation(food.x, 0.36 + bob, food.z),
          FRUIT_COLORS[food.id % FRUIT_COLORS.length]
        );
        this.leaves.add(this.matrix.makeTranslation(food.x + 0.06, 0.76 + bob, food.z), LEAF);
      }
    }
  }

  private drawRocks(state: SnakeState, dt: number): void {
    const head = state.player.links[0];
    for (const { group } of this.rocks.values()) group.visible = state.duel === null;
    for (const rock of state.rocks) {
      const rockView = this.rocks.get(rock.id);
      if (!rockView) continue;
      // A rock turns to glass while the player is behind it, which also shows what it hid.
      const behind = Math.abs(head.x - rock.x) < rock.radius + 1.3 && head.z < rock.z && head.z > rock.z - 5.5;
      const goal = behind ? 0.3 : 1;
      for (const material of rockView.materials) material.opacity += (goal - material.opacity) * Math.min(1, dt * 9);
      if (!rock.power) continue;
      const place = hiddenPlace(rock);
      this.turn.setFromEuler(this.euler.set(0, this.clock * 2.4, 0));
      this.matrix.compose(this.place.set(place.x, 0.5, place.z), this.turn, this.size.setScalar(1));
      this.gems.add(this.matrix, POWER_COLORS[rock.power]);
    }
  }

  /** The names of friends. Whoever is out of sight waits at the edge, on the side where they are. */
  private drawFriendLabels(friends: readonly FriendSnake[]): void {
    for (const { friend, snake } of friends) {
      const head = snake.links[0];
      const at = this.labels.project(head.x, snakeRadius(snake) * 2.6 + 1.5, head.z);
      const x = Math.min(this.labels.width - 58, Math.max(58, at.x));
      const y = Math.min(this.labels.height - 130, Math.max(140, at.y));
      const isAway = Math.hypot(x - at.x, y - at.y) > 24;
      const { text, size } = this.labels.fitted(`♥ ${friend.name}`, isAway ? 104 : 150, isAway ? 13 : 15, 10);
      this.labels.write(text, { x, y }, size, "#ffffff", FRIEND_PILL);
    }
  }

  /** The points of the boss. While it is out of sight they wait at the edge, on the side where it crawls. */
  private drawBossLabel(state: SnakeState): void {
    const head = state.boss.links[0];
    const at = this.labels.project(head.x, snakeRadius(state.boss) * 3.4 + 1, head.z);
    const x = Math.min(this.labels.width - 48, Math.max(48, at.x));
    const y = Math.min(this.labels.height - 130, Math.max(144, at.y));
    this.labels.write(`♛ ${state.boss.points}`, { x, y }, 24, "#ffffff", readyForBoss(state) ? EATABLE : HUNGRY);
    const left = Math.ceil(HUNT_SECONDS - state.time);
    if (left > COUNTDOWN || left < 1) return;
    // Every number starts big and shrinks until the next one.
    const beat = left - (HUNT_SECONDS - state.time);
    const middle = { x: this.labels.width / 2, y: this.labels.height * 0.26 };
    this.labels.write(String(left), middle, 84 - beat * 24, "#ffffff", "rgba(28, 27, 25, 0.6)");
  }

  /** Two big numbers: they decide who eats whom. */
  private drawDuelLabels(state: SnakeState, duel: Duel): void {
    const size = Math.min(54, this.labels.height * 0.08, this.labels.width * 0.11);
    const isOver = duel.phase === "eating" || duel.phase === "over";
    // One on the left and one on the right, so that neither hides a face when the two meet.
    const write = (snake: Snake, side: 1 | -1, text: string, pill: string) => {
      const head = snake.links[0];
      const { x, y, scale } = this.labels.project(head.x, snakeRadius(snake), head.z);
      const edge = size * 1.9;
      const beside = x + side * (snakeRadius(snake) * scale + size * 1.9);
      const at = { x: Math.min(this.labels.width - edge, Math.max(edge, beside)), y: Math.max(144, y) };
      this.labels.write(text, at, size, "#ffffff", pill);
    };
    if (!isOver || !duel.won) write(state.boss, -1, `♛ ${state.boss.points}`, duel.won ? EATABLE : HUNGRY);
    if (!isOver || duel.won) write(state.player, 1, String(duel.points), "rgba(28, 27, 25, 0.88)");
  }

  private drawLabels(state: SnakeState, friends: readonly FriendSnake[], dt: number): void {
    const { player } = state;
    this.labels.begin();
    if (state.duel) {
      this.drawDuelLabels(state, state.duel);
      this.labels.drawFloats(dt);
      return;
    }
    this.drawFriendLabels(friends);
    for (const snake of [...state.rivals, player]) {
      const head = snake.links[0];
      const radius = snakeRadius(snake);
      const at = this.labels.project(head.x, radius * 2.6 + 0.7, head.z);
      if (at.x < -40 || at.x > this.labels.width + 40 || at.y < -40 || at.y > this.labels.height + 40) continue;
      const pill =
        snake === player
          ? "rgba(28, 27, 25, 0.88)"
          : snake.points < player.points
            ? EATABLE
            : snake.points > player.points
              ? HUNGRY
              : "rgba(138, 132, 123, 0.95)";
      this.labels.write(String(snake.points), at, Math.max(14, at.scale * 0.55), "#ffffff", pill);
    }
    if (state.status === "playing") this.drawBossLabel(state);
    this.labels.drawFloats(dt);
  }

  /** What the camera looks at: the player, the middle between the two in a duel, and then whoever wins it. */
  private watched({ player, boss, duel }: SnakeState): Point {
    if (!duel) return player.links[0];
    if (duel.phase === "facing" || duel.phase === "rushing") return { x: 0, z: 0 };
    return (duel.won ? player : boss).links[0];
  }

  /** One picture of the meadow. `others` are the friends who play beside the player. */
  draw(state: SnakeState, events: readonly SnakeEvent[], dt: number, others: readonly Fellow<"snakes">[] = []): void {
    this.clock += dt;
    this.react(state, events);
    // Friends go on also while this game is paused.
    const now = performance.now();
    const friends = this.friends.update(others, Math.min(0.1, (now - this.drawnAt) / 1000), now);
    this.drawnAt = now;
    const head = state.player.links[0];
    const follow = Math.min(1, dt * 7);
    const goal = this.watched(state);
    this.aim(this.view.x + (goal.x - this.view.x) * follow, this.view.z + (goal.z - this.view.z) * follow);

    const batches = [
      this.creatures,
      this.links,
      this.eyes,
      this.pupils,
      this.fruits,
      this.leaves,
      this.coins,
      this.gems,
      this.spikes,
      this.headgear,
    ];
    for (const batch of batches) batch.begin();
    if (!state.duel) for (const { friend, snake } of friends) this.drawSnake(state, snake, SKIN_PAINTS[friend.worn.snake]);
    for (const rival of state.rivals) this.drawSnake(state, rival);
    this.crown.visible = state.status !== "won";
    this.horns.visible = this.crown.visible && this.boss.horns !== undefined;
    if (state.status !== "won") this.drawSnake(state, state.boss);
    this.drawSnake(state, state.player);
    this.drawFood(state);
    this.drawRocks(state, dt);
    for (const batch of batches) batch.end();

    this.magnetRing.visible = state.active.magnet > 0 || state.active.hypnosis > 0;
    if (this.magnetRing.visible) {
      const magnet = state.active.magnet > 0;
      const pulse = (this.clock * (magnet ? -0.9 : 0.9)) % 1;
      this.magnetRing.scale.setScalar(1 + (pulse < 0 ? pulse + 1 : pulse) * 8);
      this.magnetRing.position.set(head.x, 0.05, head.z);
      (this.magnetRing.material as THREE.MeshBasicMaterial).color.copy(
        magnet ? POWER_COLORS.magnet : POWER_COLORS.hypnosis
      );
    }
    if (state.active.speed > 0 && dt > 0) {
      const tail = state.player.links[state.player.links.length - 1];
      this.sparks.burst(tail.x, 0.3, tail.z, GOLD, 1, 1.2);
    }
    this.sparks.draw(dt);
    this.renderer.render(this.scene, this.camera);
    this.drawLabels(state, friends, dt);
  }

  dispose(): void {
    for (const item of this.disposables) item.dispose();
    this.renderer.dispose();
  }
}
