import * as THREE from "three";
import type { Shot } from "@/lib/film-shots";
import { PLOT_GAP, placeOf } from "@/lib/village";
import { VILLAGE_EDGE, WORLD_GAP, type Point } from "@/lib/world";

const CLOSEST = 10;
/** Flat enough to see faces, steep enough that the roof in front does not cover the view. */
const CLOSE_TILT = 0.86;
/** The world is looked at almost like a map. */
const MAP_TILT = 1.2;
/** On foot the eye is behind the figure, a little above its head, and sees more to the sides. */
const AFOOT = { distance: 6.6, pitch: 0.36, height: 1.05, fov: { upright: 66, wide: 50 } };
const FLIGHT_SECONDS = 0.9;
/** On foot and in a film as much of the world is drawn as if one looked at it from here. */
const CLOSE_BY = 26;
const FOV = 36;
/** Half of the widest view: about seven villages side by side. */
const WIDEST = WORLD_GAP * 3.6;
const GROUND = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

interface View extends Point {
  distance: number;
}

interface Bounds {
  left: number;
  right: number;
  back: number;
  front: number;
}

/**
 * The eye over the world. It moves over the ground and comes closer; the closer it is, the flatter it
 * looks, so that near the ground one sees the creatures and not only their heads.
 */
export class WorldCamera {
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 1, 420);
  private now: View = { x: 0, z: 0, distance: 60 };
  private goal: View = { ...this.now };
  private bounds: Bounds = { left: -VILLAGE_EDGE, right: VILLAGE_EDGE, back: -VILLAGE_EDGE, front: VILLAGE_EDGE };
  private width = 1;
  private height = 1;
  private readonly half = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  private afoot: { x: number; z: number; turn: number; distance: number } | null = null;
  /** Where the camera of a film is, as long as there is one. */
  private film: Shot | null = null;
  /** Seconds left of the flight down to the figure or back up, and where it began. */
  private flight = 0;
  private readonly start = { eye: new THREE.Vector3(), look: new THREE.Vector3(), fov: FOV };
  private readonly eye = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly ray = new THREE.Raycaster();
  private readonly spot = new THREE.Vector2();

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.camera.aspect = width / height;
    this.goal = this.limited(this.goal);
    this.now = this.limited(this.now);
    this.place();
  }

  /** The villages one can look at; the forest around them goes on by itself. */
  setWorld(middles: readonly Point[]): void {
    const xs = middles.map(({ x }) => x);
    const zs = middles.map(({ z }) => z);
    this.bounds = {
      left: Math.min(...xs) - VILLAGE_EDGE,
      right: Math.max(...xs) + VILLAGE_EDGE,
      back: Math.min(...zs) - VILLAGE_EDGE,
      front: Math.max(...zs) + VILLAGE_EDGE,
    };
    this.goal = this.limited(this.goal);
  }

  /** From where a piece of ground fits both ways, with room for the bars at the top and the bottom. */
  private distanceFor(halfWidth: number, halfDepth: number): number {
    return Math.max(halfWidth / (this.half * this.camera.aspect), (halfDepth * 1.15) / this.half);
  }

  /** From where the whole world is in sight, or as much of it as one can still make out. */
  get farthest(): number {
    const { left, right, back, front } = this.bounds;
    return this.distanceFor(Math.min(WIDEST, (right - left) / 2 + 8), Math.min(WIDEST, (front - back) / 2 + 8));
  }

  /** From where a whole village is in sight. */
  get villageDistance(): number {
    return this.distanceFor(VILLAGE_EDGE + 1, VILLAGE_EDGE + 1);
  }

  get view(): Readonly<View> {
    return this.film ? { x: this.film.look.x, z: this.film.look.z, distance: CLOSE_BY } : this.now;
  }

  get isAfoot(): boolean {
    return this.afoot !== null;
  }

  /** Pixels for one unit of the ground in the middle of the picture. */
  get scale(): number {
    return this.height / (2 * this.half * this.now.distance);
  }

  /** The farther the eye, the closer it stays to the middle, so that the world is never cut off. */
  private limited(view: View): View {
    const { left, right, back, front } = this.bounds;
    const distance = THREE.MathUtils.clamp(view.distance, CLOSEST, this.farthest);
    const freedom = Math.min(1, 1.5 * (1 - distance / this.farthest));
    const within = (value: number, low: number, high: number) => {
      const [middle, room] = [(low + high) / 2, ((high - low) / 2) * freedom];
      return THREE.MathUtils.clamp(value, middle - room, middle + room);
    };
    return { x: within(view.x, left, right), z: within(view.z, back, front), distance };
  }

  private place(): void {
    const { eye, look, camera } = this;
    let fov = FOV;
    if (this.film) {
      eye.copy(this.film.eye);
      look.copy(this.film.look);
      fov = this.film.fov;
      camera.near = 0.2;
      camera.far = 260;
    } else if (this.afoot) {
      const { x, z, turn, distance } = this.afoot;
      const back = distance * Math.cos(AFOOT.pitch);
      eye.set(x - Math.sin(turn) * back, AFOOT.height + distance * Math.sin(AFOOT.pitch), z - Math.cos(turn) * back);
      look.set(x + Math.sin(turn) * 1.6, AFOOT.height + 0.25, z + Math.cos(turn) * 1.6);
      fov = camera.aspect < 1 ? AFOOT.fov.upright : AFOOT.fov.wide;
      camera.near = 0.2;
      camera.far = 260;
    } else {
      const { x, z, distance } = this.now;
      const { lerp, smoothstep } = THREE.MathUtils;
      const high = camera.aspect < 1 ? 1.03 : 0.93;
      const low = lerp(CLOSE_TILT, high, smoothstep(distance, CLOSEST, 55));
      const tilt = lerp(low, MAP_TILT, smoothstep(distance, 180, 600));
      eye.set(x, distance * Math.sin(tilt), z + distance * Math.cos(tilt));
      look.set(x, 0, z);
      // From a single creature to the whole world is a long way; the depth is only as deep as needed.
      camera.near = this.flight > 0 ? 0.5 : Math.max(1, distance * 0.2);
      camera.far = distance * 3 + 300;
    }
    if (this.flight > 0) {
      const share = THREE.MathUtils.smoothstep(1 - this.flight / FLIGHT_SECONDS, 0, 1);
      eye.lerpVectors(this.start.eye, eye, share);
      look.lerpVectors(this.start.look, look, share);
      fov = THREE.MathUtils.lerp(this.start.fov, fov, share);
    }
    camera.position.copy(eye);
    camera.lookAt(look);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  private takeOff(): void {
    this.flight = FLIGHT_SECONDS;
    this.start.eye.copy(this.eye);
    this.start.look.copy(this.look);
    this.start.fov = this.camera.fov;
  }

  /** Stays behind somebody on foot. `sight` is how far it can see before a wall is in the way. */
  follow({ x, z, turn }: Point & { turn: number }, sight: number, dt: number): void {
    if (!this.afoot) this.takeOff();
    const wanted = THREE.MathUtils.clamp(sight - 0.25, 1.4, AFOOT.distance);
    const before = this.afoot?.distance ?? wanted;
    // In front of a wall at once, and back only slowly, so that corners do not make the picture jump.
    const distance = wanted < before ? wanted : before + (wanted - before) * Math.min(1, dt * 2);
    this.afoot = { x, z, turn, distance };
    this.now = { x, z, distance: CLOSE_BY };
    this.flight = Math.max(0, this.flight - dt);
    this.place();
  }

  /** One picture of a film. The camera flies to the first one, unless the film begins somewhere else. */
  show(shot: Shot, dt: number, isElsewhere: boolean): void {
    if (!this.film) {
      this.flight = 0;
      if (!isElsewhere) this.takeOff();
    }
    this.film = shot;
    this.flight = Math.max(0, this.flight - dt);
    this.place();
  }

  /** The film is over, and the camera flies back to where the player was. */
  release(): void {
    if (!this.film) return;
    this.takeOff();
    this.film = null;
  }

  /** The line of sight from the head of the figure to the eye, for finding out what is in the way. */
  static readonly behind = { height: AFOOT.height, slope: Math.tan(AFOOT.pitch), most: AFOOT.distance / Math.cos(AFOOT.pitch) };

  /** Rises from the figure and looks at the world from above again. */
  rise(): void {
    if (!this.afoot) return;
    this.takeOff();
    this.afoot = null;
    this.now = this.limited(this.now);
    this.goal = this.limited({ ...this.now, distance: this.villageDistance * 0.55 });
  }

  /** Looks at a village with all these plots in sight, but at least at a few around them. */
  frame(middle: Point, plots: readonly number[]): void {
    const places = plots.length > 0 ? plots.map(placeOf) : [{ x: 0, z: 0 }];
    const xs = places.map((place) => place.x);
    const zs = places.map((place) => place.z);
    const [left, right] = [Math.min(...xs), Math.max(...xs)];
    const [back, front] = [Math.min(...zs), Math.max(...zs)];
    const side = Math.max(Math.max(right - left, front - back) / 2 + PLOT_GAP / 2, PLOT_GAP * 1.5) + 1;
    this.goal = this.limited({
      x: middle.x + (left + right) / 2,
      z: middle.z + (back + front) / 2,
      distance: this.distanceFor(side, side),
    });
    this.now = { ...this.goal };
    this.place();
  }

  /** The line of sight through a point of the screen. */
  sight(x: number, y: number): THREE.Ray {
    this.spot.set((x / this.width) * 2 - 1, 1 - (y / this.height) * 2);
    this.ray.setFromCamera(this.spot, this.camera);
    return this.ray.ray;
  }

  /** The ground under a point of the screen. */
  ground(x: number, y: number): Point {
    const hit = this.sight(x, y).intersectPlane(GROUND, new THREE.Vector3());
    return hit ? { x: hit.x, z: hit.z } : { x: this.now.x, z: this.now.z };
  }

  /** The piece of ground in sight, as a box around it. */
  footprint(): Bounds {
    const corners = [
      this.ground(0, 0),
      this.ground(this.width, 0),
      this.ground(0, this.height),
      this.ground(this.width, this.height),
    ];
    const xs = corners.map(({ x }) => x);
    const zs = corners.map(({ z }) => z);
    return { left: Math.min(...xs), right: Math.max(...xs), back: Math.min(...zs), front: Math.max(...zs) };
  }

  private jump(view: View): void {
    this.now = this.limited(view);
    this.goal = { ...this.now };
    this.place();
  }

  /** Moves the world so that the ground stays under the finger. */
  pan(from: { x: number; y: number }, to: { x: number; y: number }): void {
    const before = this.ground(from.x, from.y);
    const after = this.ground(to.x, to.y);
    this.jump({ ...this.now, x: this.now.x + before.x - after.x, z: this.now.z + before.z - after.z });
  }

  /** Changes the distance while the ground at a point of the screen stays where it is. */
  zoomAt(factor: number, x: number, y: number): void {
    const before = this.ground(x, y);
    this.jump({ ...this.now, distance: this.now.distance * factor });
    const after = this.ground(x, y);
    this.jump({ ...this.now, x: this.now.x + before.x - after.x, z: this.now.z + before.z - after.z });
  }

  /** For the buttons: glides closer or farther. */
  glide(factor: number): void {
    this.goal = this.limited({ ...this.goal, distance: this.goal.distance * factor });
  }

  /** Flies to a place and stops at a distance from it. */
  flyTo({ x, z }: Point, distance: number): void {
    this.goal = this.limited({ x, z, distance });
  }

  update(dt: number): void {
    this.flight = Math.max(0, this.flight - dt);
    const share = Math.min(1, dt * 6);
    // The distance changes by factors, so that a long flight is as smooth at its end as at its start.
    this.now.distance *= (this.goal.distance / this.now.distance) ** share;
    this.now.x += (this.goal.x - this.now.x) * share;
    this.now.z += (this.goal.z - this.now.z) * share;
    this.place();
  }
}
