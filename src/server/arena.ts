import { ATTACKS, FULL_LIFE, HEALTHY, POINTS, harmOf, lifeNow, reached, type AttackId, type Health } from "@/lib/duel";
import type { Hit, Step } from "@/lib/live";

/** Somebody on foot who can hit or be hit. */
export interface Standing {
  who: number;
  playerId: number;
  step: Step;
  isHero: boolean;
}

/** Strikes that come this much too early count, because two of them can need a different time to get here. */
const TOLERANCE = 0.8;

/** How everybody is after the last fights. It lives in memory: after a restart everybody is well. */
export class Arena {
  private readonly hurt = new Map<number, { life: number; at: number }>();
  private readonly struck = new Map<string, number>();

  constructor(private readonly clock: () => number) {}

  healthOf(playerId: number): Health {
    const hurt = this.hurt.get(playerId);
    return hurt ? { life: hurt.life, since: this.clock() - hurt.at } : HEALTHY;
  }

  /** One strike of a hero: who was hit, and the points for those who are beaten. Null when it comes too early. */
  strike(hero: Standing, attack: AttackId, others: readonly Standing[]): { hits: Hit[]; points: number } | null {
    const now = this.clock();
    if (lifeNow(this.healthOf(hero.playerId)) === 0) return null;
    const key = `${hero.playerId}/${attack}`;
    if (now - (this.struck.get(key) ?? -Infinity) < ATTACKS[attack].pause * TOLERANCE) return null;
    this.forgetTheHealed();
    this.struck.set(key, now);

    const rivals = others.filter(({ playerId }) => playerId !== hero.playerId && lifeNow(this.healthOf(playerId)) > 0);
    const hits: Hit[] = [];
    let points = 0;
    const done = new Set<number>();
    for (const { who, playerId, step, isHero } of reached(attack, hero.step, rivals)) {
      // Somebody who is there on two devices is hit only once.
      if (done.has(playerId)) continue;
      done.add(playerId);
      const harm = harmOf(attack, hero.step, step);
      const life = Math.max(0, Math.round(lifeNow(this.healthOf(playerId)) - harm));
      this.hurt.set(playerId, { life, at: now });
      hits.push({ who, life, harm });
      if (life === 0) points += isHero ? POINTS.hero : POINTS.other;
    }
    return { hits, points };
  }

  /** Whoever is well again needs no place in the memory. */
  private forgetTheHealed(): void {
    const now = this.clock();
    for (const playerId of this.hurt.keys()) if (lifeNow(this.healthOf(playerId)) === FULL_LIFE) this.hurt.delete(playerId);
    for (const [key, at] of this.struck) if (now - at > 60_000) this.struck.delete(key);
  }
}
