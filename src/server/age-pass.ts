/**
 * Who may go to a place that is only for people who are old enough. The device asks for the day of birth and
 * tells only the answer. It counts for this device alone and only while somebody plays, because the next one
 * who holds the phone may be a small child. It lives in memory and is never written down.
 */

/** So long after the last sign of somebody the question comes up again. */
const LASTS = 10 * 60_000;
/** Whoever is too young is not asked again so soon, or they would simply try another year. */
export const REFUSAL_LASTS = 24 * 3_600_000;

export type PassState = "open" | "asks" | "refused";

export class AgePasses {
  private readonly until = new Map<string, number>();
  private readonly refused = new Map<string, number>();

  constructor(private readonly clock: () => number = Date.now) {}

  stateOf(device: string): PassState {
    const now = this.clock();
    if ((this.refused.get(device) ?? 0) > now) return "refused";
    return (this.until.get(device) ?? 0) > now ? "open" : "asks";
  }

  /** What somebody has said about their age. An answer that was no stays for a day, whatever comes afterwards. */
  answer(device: string, isOldEnough: boolean): PassState {
    this.forgetTheOld();
    if (this.stateOf(device) === "refused") return "refused";
    if (isOldEnough) this.until.set(device, this.clock() + LASTS);
    else {
      this.until.delete(device);
      this.refused.set(device, this.clock() + REFUSAL_LASTS);
    }
    return this.stateOf(device);
  }

  /** Somebody is still playing. */
  keep(device: string): void {
    if (this.stateOf(device) === "open") this.until.set(device, this.clock() + LASTS);
  }

  /** Whoever leaves gives the pass back. */
  giveBack(device: string): void {
    this.until.delete(device);
  }

  private forgetTheOld(): void {
    const now = this.clock();
    for (const times of [this.until, this.refused]) for (const [device, until] of times) if (until < now) times.delete(device);
  }
}

declare global {
  // The development server loads this module again after every change; the passes stay.
  var __cegielkowoPasses: AgePasses | undefined;
}

export function agePasses(): AgePasses {
  return (globalThis.__cegielkowoPasses ??= new AgePasses());
}
