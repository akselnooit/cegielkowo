import * as THREE from "three";
import type { BossCast } from "@/components/creatures/boss-figure";
import type { CreatureBatch } from "@/components/shared/creature-figure";
import type { FigureBatch, PartBatch } from "@/components/shared/part-batch";
import type { Fellow } from "@/components/shared/together-link";
import { hue } from "@/components/theme/theme";
import { LaneEcho } from "@/lib/lane-echo";
import { LANES, SPAWN_Z, type CreatureSize, type GameState } from "@/lib/lane-game";
import type { SquadSkin } from "@/lib/skins";

/**
 * The lanes of friends are smaller and lie a little farther up the meadow, so that all nine fit on a phone
 * held upright, and the own three stay as big as they were.
 */
const SCALE = 0.6;
const LINE_Z = -17;
const MOST_SOLDIERS = 14;
/** Drawn into the same batches as the own game, see `LaneScene`. */
export const SIDE_SOLDIERS = 2 * (MOST_SOLDIERS + 24);
export const SIDE_CREATURES = 70;

export interface LaneTools {
  soldiers: FigureBatch;
  creatures: CreatureBatch;
  stars: PartBatch;
  tiles: PartBatch;
  laneWidth: number;
  creatureScale: Record<Exclude<CreatureSize, "boss">, number>;
  bosses: BossCast;
  uniform: (skin: SquadSkin, index: number) => THREE.Color[];
  gold: THREE.Color[];
  hueOf: (id: number) => THREE.Color;
  spell: THREE.Color;
  star: THREE.Color;
  tile: THREE.Color;
}

export interface SideSquad {
  friend: Fellow<"creatures">;
  /** Where the squad stands, for its name. */
  x: number;
  z: number;
  squad: number;
}

/** The three lanes of each friend, on the left and on the right of the own ones. */
export class SideLanes {
  private readonly echoes = new Map<number, LaneEcho>();
  private readonly grounds: THREE.Group[];
  private readonly disposables: { dispose(): void }[] = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly mixed = new THREE.Color();

  constructor(
    scene: THREE.Scene,
    private readonly tools: LaneTools
  ) {
    const length = SPAWN_Z * SCALE + 3;
    const lane = new THREE.PlaneGeometry((tools.laneWidth - 0.35) * SCALE, length).rotateX(-Math.PI / 2);
    const paint = new THREE.MeshLambertMaterial({ color: hue(0xead9b4) });
    this.disposables.push(lane, paint);
    this.grounds = [-1, 1].map((side) => {
      const group = new THREE.Group();
      for (const index of LANES) {
        const mesh = new THREE.Mesh(lane, paint);
        mesh.position.set(this.laneX(side, index), 0.005, LINE_Z + 3 - length / 2);
        mesh.receiveShadow = true;
        group.add(mesh);
      }
      group.visible = false;
      scene.add(group);
      return group;
    });
  }

  private laneX(side: number, lane: number): number {
    const { laneWidth } = this.tools;
    return side * laneWidth * (1.72 + 1.5 * SCALE) + (lane - 1) * laneWidth * SCALE;
  }

  draw(friends: readonly Fellow<"creatures">[], clock: number, now: number): SideSquad[] {
    for (const who of this.echoes.keys()) if (!friends.some((friend) => friend.who === who)) this.echoes.delete(who);
    const seated = friends.slice(0, 2);
    this.grounds.forEach((ground, i) => {
      ground.visible = i < seated.length;
    });
    return seated.flatMap((friend, i): SideSquad[] => {
      if (!friend.sight) return [];
      const echo = this.echoes.get(friend.who) ?? new LaneEcho();
      this.echoes.set(friend.who, echo);
      const game = echo.follow(friend.sight, (now - friend.heardAt) / 1000);
      const side = i === 0 ? -1 : 1;
      this.drawGame(game, side, `friend ${i}`, friend.worn.squad, clock);
      return [{ friend, x: this.laneX(side, game.x), z: LINE_Z, squad: friend.sight.squad }];
    });
  }

  private drawGame(game: GameState, side: number, who: string, skin: SquadSkin, clock: number): void {
    const { soldiers, creatures, stars, tiles, bosses, creatureScale, uniform, gold, hueOf, spell, star, tile } = this.tools;
    const at = (lane: number, z: number) => ({ x: this.laneX(side, lane), z: LINE_Z - z * SCALE });
    const { x: squadX } = at(game.x, 0);
    const shown = Math.min(MOST_SOLDIERS, game.squad);
    const won = game.status === "won";
    for (let i = 0; i < shown; i++) {
      const [angle, radius] = [i * 2.39996, 0.44 * Math.sqrt(i) * SCALE];
      soldiers.add(
        {
          x: squadX + Math.cos(angle) * radius,
          y: won ? Math.abs(Math.sin(clock * 7 + i)) * 0.3 : 0,
          z: LINE_Z + Math.sin(angle) * radius,
          scale: 0.95 * SCALE,
          turn: won ? Math.PI : 0,
          stride: Math.abs(game.targetLane - game.x) > 0.02 ? clock * 16 + i : 0,
        },
        uniform(skin, i)
      );
    }
    for (const entity of game.entities) {
      const { x, z } = at(entity.lane, entity.z);
      if (entity.size === "boss" && entity.hp > 0) {
        bosses.add(who, game.level, { x, z, scale: SCALE, turn: 0, clock, freed: 1 - entity.hp / entity.maxHp });
      } else if (entity.kind === "creature" && entity.size !== "boss" && entity.hp > 0) {
        const scale = creatureScale[entity.size] * SCALE;
        const stride = clock * 11 + entity.id;
        const body = this.mixed.copy(spell).lerp(hueOf(entity.id), 0.75 * (1 - entity.hp / entity.maxHp));
        creatures.add({ x, y: Math.abs(Math.sin(stride)) * 0.12 * scale, z, scale, turn: 0, stride }, body);
      } else if (entity.kind === "statue" && entity.hp > 0) {
        for (let i = 0; i < Math.min(4, entity.value); i++) {
          const pose = { x: x + (i % 2 ? 0.17 : -0.17), y: 0, z: z - Math.floor(i / 2) * 0.3, scale: SCALE, turn: Math.PI, stride: 0 };
          soldiers.add(pose, gold);
        }
      } else if (entity.kind === "pickup" || (entity.kind === "roll" && !entity.opened)) {
        tiles.add(this.matrix.makeScale(SCALE, SCALE, SCALE).setPosition(x, 0.85 * SCALE, z), tile);
      }
    }
    for (const shot of game.shots) {
      for (let i = 0; i < 3; i++) {
        const { x, z } = at(shot.lane, shot.z - i * 0.5);
        this.matrix.makeScale(SCALE, SCALE, SCALE).setPosition(x + (((shot.id * 7 + i * 5) % 9) / 9 - 0.5) * 0.9, 0.5, z);
        if (z < LINE_Z) stars.add(this.matrix, star);
      }
    }
  }

  dispose(): void {
    for (const item of this.disposables) item.dispose();
  }
}
