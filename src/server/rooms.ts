import { MOST_TOGETHER, parseSight, type Companion, type Sight, type TogetherGame, type TogetherMessage } from "@/lib/together";
import type { Worn } from "@/lib/skins";
import { Seats, shownOf, type Seat, type Visitor } from "@/server/seats";

/** What everybody shows goes out together this often. Each group is small, so it can be quicker than the world. */
const SIGHT_PAUSE = 60;

interface Chair extends Seat<TogetherMessage> {
  game: TogetherGame;
  worn: Worn;
  room: Room;
  place: number;
  sight: Sight | null;
}

/** A few players of one game who see each other. */
type Room = Set<Chair>;

/**
 * Who plays which game right now, a few in every room. A room is filled up before the next one is opened,
 * and when somebody leaves, those who are left over move together, so that nobody plays alone for long.
 */
export class GameRooms {
  private readonly rooms: Record<TogetherGame, Set<Room>> = {
    pets: new Set(),
    snakes: new Set(),
    creatures: new Set(),
    cars: new Set(),
  };
  private readonly seats: Seats<TogetherMessage, Chair>;
  private readonly moved = new Set<Chair>();
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    clock: () => number = Date.now,
    /** Called when somebody begins or stops to play. */
    private readonly onChange: () => void = () => {}
  ) {
    this.seats = new Seats(clock, (chair) => {
      this.standUp(chair);
      this.moveTogether(chair.game);
      this.onChange();
    });
  }

  join(
    playerId: number,
    visitor: Visitor & { worn: Worn },
    game: TogetherGame,
    send: Chair["send"]
  ): { key: string; leave: () => void } | null {
    const { worn, ...rest } = visitor;
    const chair = this.seats.take({ playerId, visitor: rest, send }, { game, worn, room: new Set(), place: 0, sight: null });
    if (!chair) return null;
    // The fullest room that still has a place.
    const [room] = [...this.rooms[game]].filter(({ size }) => size < MOST_TOGETHER).sort((a, b) => b.size - a.size);
    this.sitDown(chair, room ?? new Set());
    this.onChange();
    return { key: chair.key, leave: () => this.seats.leave(chair.key) };
  }

  /** What somebody shows of the game. */
  hear(key: string, value: unknown): "heard" | "invalid" | "gone" {
    const chair = this.seats.speaker(key);
    if (!chair) return "gone";
    const sight = parseSight(chair.game, value);
    if (!sight) return "invalid";
    if (!this.seats.mayTalk(chair)) return "heard";
    chair.sight = sight;
    this.moved.add(chair);
    this.timer ??= setTimeout(() => this.sendSights(), SIGHT_PAUSE);
    return "heard";
  }

  /** Everybody who plays, and what. */
  players(): { playerId: number; visitor: Visitor; game: TogetherGame }[] {
    return this.seats.all().map(({ playerId, visitor, game }) => ({ playerId, visitor, game }));
  }

  private companionOf({ who, place, visitor, worn, sight }: Chair): Companion {
    return { who, place, ...shownOf(visitor), worn, sight };
  }

  private sitDown(chair: Chair, room: Room): void {
    const others = [...room];
    chair.room = room;
    chair.place = [0, 1, 2].find((place) => others.every((other) => other.place !== place)) ?? 0;
    room.add(chair);
    this.rooms[chair.game].add(room);
    const you = this.companionOf(chair);
    chair.send({ type: "hello", seat: chair.key, you, others: others.map((other) => this.companionOf(other)) });
    for (const other of others) other.send({ type: "joined", companion: you });
  }

  private standUp(chair: Chair): void {
    const { room, who, game } = chair;
    room.delete(chair);
    this.moved.delete(chair);
    if (room.size === 0) this.rooms[game].delete(room);
    for (const other of room) other.send({ type: "left", who });
  }

  /** Two rooms become one as soon as everybody fits into it. */
  private moveTogether(game: TogetherGame): void {
    const [small, next] = [...this.rooms[game]].sort((a, b) => a.size - b.size);
    if (!next || small.size + next.size > MOST_TOGETHER) return;
    for (const chair of [...small]) {
      this.standUp(chair);
      this.sitDown(chair, next);
    }
  }

  private sendSights(): void {
    this.timer = null;
    const moved = [...this.moved];
    this.moved.clear();
    for (const room of new Set(moved.map((chair) => chair.room))) {
      const sights = moved.flatMap((chair): [number, Sight][] =>
        chair.room === room && chair.sight ? [[chair.who, chair.sight]] : []
      );
      for (const chair of room) {
        const others = sights.filter(([who]) => who !== chair.who);
        if (others.length > 0) chair.send({ type: "sights", sights: others });
      }
    }
  }
}
