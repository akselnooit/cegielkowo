import type { Fellow } from "@/components/shared/together-link";
import { followHead, setPoints, type Snake } from "@/lib/snake-game";
import { turnBetween } from "@/lib/walking";

/** Friends are drawn a little ahead of their last sign, but never further than this many seconds. */
const LONGEST_GUESS = 0.35;
/** A bigger gap is not crawled but jumped: they have begun a new round. */
const JUMP = 9;

export interface FriendSnake {
  friend: Fellow<"snakes">;
  snake: Snake;
}

/** The snakes of the others. Only the heads come over the line; the bodies crawl after them on this device. */
export class FriendSnakes {
  private readonly known = new Map<number, Snake>();

  update(friends: readonly Fellow<"snakes">[], dt: number, now: number): FriendSnake[] {
    for (const who of this.known.keys()) if (!friends.some((friend) => friend.who === who)) this.known.delete(who);
    return friends.flatMap((friend): FriendSnake[] => {
      const { who, sight } = friend;
      if (!sight) return [];
      const ahead = Math.min(LONGEST_GUESS, (now - friend.heardAt) / 1000) * sight.speed;
      const goal = { x: sight.x + Math.cos(sight.heading) * ahead, z: sight.z + Math.sin(sight.heading) * ahead };
      let snake = this.known.get(who);
      const head = snake?.links[0];
      if (!snake || !head || Math.hypot(goal.x - head.x, goal.z - head.z) > JUMP) {
        snake = {
          id: -who,
          kind: "friend",
          points: 0,
          links: [goal],
          heading: sight.heading,
          goal: sight.heading,
          thinking: 0,
          chasing: 0,
          hearts: 0,
          resting: 0,
        };
        this.known.set(who, snake);
      }
      const isNew = snake.points === 0;
      if (snake.points !== sight.points) setPoints(snake, sight.points);
      if (isNew) {
        // The body lies straight behind the head until it has crawled a little.
        snake.links = snake.links.map((_, i) => ({
          x: goal.x - Math.cos(sight.heading) * i * 0.45,
          z: goal.z - Math.sin(sight.heading) * i * 0.45,
        }));
      }
      const share = Math.min(1, dt * 9);
      snake.links[0].x += (goal.x - snake.links[0].x) * share;
      snake.links[0].z += (goal.z - snake.links[0].z) * share;
      snake.heading += turnBetween(snake.heading, sight.heading) * share;
      followHead(snake);
      return [{ friend, snake }];
    });
  }
}
