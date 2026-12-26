/**
 * Rules of the calm game with dogs and cats. A pet can be hungry, dirty, wet and overgrown; nothing ever
 * goes wrong, there is no clock and no way to lose. Drawing lives elsewhere, so the rules can be tested.
 */

import { createRandom } from "@/lib/random";

export type Need = "food" | "bath" | "dry" | "trim";
export type PetKind = "dog" | "cat";

export const NEEDS: readonly Need[] = ["food", "bath", "dry", "trim"];
export const TUFTS = 7;
/** Seconds until a pet that has been cared for wants something again. */
export const REST_SECONDS = 100;

export interface Pet {
  id: number;
  kind: PetKind;
  /** From 0, nothing to do, to 1. */
  hunger: number;
  dirt: number;
  wet: number;
  /** Which tufts of long fur are still there. */
  tufts: boolean[];
  /** Whether its care has been paid for; it can be once, until it wants something again. */
  cared: boolean;
  resting: number;
}

export interface PetYard {
  pets: Pet[];
  chosen: number | null;
}

export type PetEvent = { type: "munch" | "scrub" | "blow" | "snip" | "cuddle" | "cared" | "bark" | "meow" };

/** The eight pets of the family, by their numbers. */
export const KINDS: readonly PetKind[] = ["dog", "cat", "cat", "dog", "dog", "cat", "cat", "dog"];

function overgrown(): boolean[] {
  return Array.from({ length: TUFTS }, () => true);
}

export function createYard(seed: number): PetYard {
  const random = createRandom(seed);
  return {
    chosen: null,
    pets: KINDS.map((kind, id) => ({
      id,
      kind,
      hunger: 1,
      dirt: 0.7 + random() * 0.3,
      wet: 0,
      tufts: overgrown(),
      cared: false,
      resting: 0,
    })),
  };
}

export function chosenPet(yard: PetYard): Pet | null {
  return yard.pets.find((pet) => pet.id === yard.chosen) ?? null;
}

/** How much of a need is left, from 0 to 1. */
export function needLeft(pet: Pet, need: Need): number {
  if (need === "food") return pet.hunger;
  if (need === "bath") return pet.dirt;
  if (need === "dry") return pet.wet;
  return pet.tufts.filter(Boolean).length / TUFTS;
}

/** What to do next. Drying waits until the bath is over, or the pet would only get wet again. */
export function nextNeed(pet: Pet): Need | null {
  return NEEDS.find((need) => needLeft(pet, need) > 0 && canHelp(pet, need)) ?? null;
}

export function canHelp(pet: Pet, need: Need): boolean {
  return needLeft(pet, need) > 0 && (need !== "dry" || pet.dirt === 0);
}

export function choosePet(yard: PetYard, id: number | null): PetEvent[] {
  yard.chosen = id;
  const pet = chosenPet(yard);
  return pet ? [{ type: pet.kind === "dog" ? "bark" : "meow" }] : [];
}

/**
 * Touches the chosen pet with a tool. `amount` is a part of the whole job; for the scissors `tuft` names
 * the fur that is cut. A tool the pet does not need just strokes it, so every touch does something nice.
 */
export function careFor(yard: PetYard, tool: Need, amount: number, tuft = -1): PetEvent[] {
  const pet = chosenPet(yard);
  if (!pet) return [];
  if (!canHelp(pet, tool)) return [{ type: "cuddle" }];

  const events: PetEvent[] = [];
  const less = (value: number) => (value - amount < 0.01 ? 0 : value - amount);
  if (tool === "food") {
    pet.hunger = less(pet.hunger);
    events.push({ type: "munch" });
  } else if (tool === "bath") {
    pet.dirt = less(pet.dirt);
    pet.wet = Math.max(pet.wet, 1 - pet.dirt);
    events.push({ type: "scrub" });
  } else if (tool === "dry") {
    pet.wet = less(pet.wet);
    events.push({ type: "blow" });
  } else {
    if (!pet.tufts[tuft]) return [];
    pet.tufts[tuft] = false;
    events.push({ type: "snip" });
  }
  if (!pet.cared && NEEDS.every((need) => needLeft(pet, need) === 0)) {
    pet.cared = true;
    pet.resting = REST_SECONDS;
    events.push({ type: "cared" });
  }
  return events;
}

/** Lets time pass: pets that have rested long enough want to be cared for again. */
export function passTime(yard: PetYard, dt: number): void {
  for (const pet of yard.pets) {
    if (!pet.cared || pet.id === yard.chosen) continue;
    pet.resting -= dt;
    if (pet.resting > 0) continue;
    pet.cared = false;
    pet.hunger = 1;
    pet.dirt = 0.85;
    pet.wet = 0;
    pet.tufts = overgrown();
  }
}
