import { describe, expect, it } from "vitest";
import {
  NEEDS,
  REST_SECONDS,
  TUFTS,
  canHelp,
  careFor,
  chosenPet,
  choosePet,
  createYard,
  needLeft,
  nextNeed,
  passTime,
  type PetEvent,
  type PetYard,
} from "@/lib/pet-care";

/** Does whatever the pet wants next until it wants nothing more. */
function careForEverything(yard: PetYard): PetEvent[] {
  const events: PetEvent[] = [];
  const pet = chosenPet(yard)!;
  for (let i = 0; i < 200; i++) {
    const need = nextNeed(pet);
    if (!need) return events;
    events.push(...careFor(yard, need, 0.15, pet.tufts.indexOf(true)));
  }
  throw new Error("The pet never had enough");
}

describe("caring for dogs and cats", () => {
  it("starts with a meadow of dogs and cats that all want something", () => {
    const { pets, chosen } = createYard(1);
    expect(chosen).toBeNull();
    expect(pets.filter((pet) => pet.kind === "dog")).toHaveLength(4);
    expect(pets.filter((pet) => pet.kind === "cat")).toHaveLength(4);
    for (const pet of pets) expect(nextNeed(pet)).toBe("food");
  });

  it("lets a dog bark and a cat meow when it is chosen", () => {
    const yard = createYard(1);
    for (const pet of yard.pets) {
      expect(choosePet(yard, pet.id)).toEqual([{ type: pet.kind === "dog" ? "bark" : "meow" }]);
    }
    expect(choosePet(yard, null)).toEqual([]);
    expect(chosenPet(yard)).toBeNull();
  });

  it("makes a pet wet in the bath and dries it only afterwards", () => {
    const yard = createYard(2);
    choosePet(yard, 3);
    const pet = chosenPet(yard)!;
    careFor(yard, "bath", 0.3);
    expect(pet.wet).toBeGreaterThan(0);
    expect(canHelp(pet, "dry")).toBe(false);
    expect(careFor(yard, "dry", 0.3)).toEqual([{ type: "cuddle" }]);
    careFor(yard, "bath", 1);
    expect([pet.dirt, pet.wet]).toEqual([0, 1]);
    careFor(yard, "dry", 1);
    expect(pet.wet).toBe(0);
  });

  it("cuts one tuft at a time and never the same one twice", () => {
    const yard = createYard(2);
    choosePet(yard, 0);
    const pet = chosenPet(yard)!;
    expect(careFor(yard, "trim", 0, 2)).toEqual([{ type: "snip" }]);
    expect(careFor(yard, "trim", 0, 2)).toEqual([]);
    expect(needLeft(pet, "trim")).toBeCloseTo((TUFTS - 1) / TUFTS);
  });

  it("pays once for a pet that has everything, and strokes it from then on", () => {
    const yard = createYard(4);
    choosePet(yard, 5);
    expect(careForEverything(yard).filter((event) => event.type === "cared")).toHaveLength(1);
    for (const need of NEEDS) {
      expect(needLeft(chosenPet(yard)!, need)).toBe(0);
      expect(careFor(yard, need, 1, 0)).toEqual([{ type: "cuddle" }]);
    }
  });

  it("gives a pet new wishes after a rest, but not while a child is with it", () => {
    const yard = createYard(4);
    choosePet(yard, 5);
    careForEverything(yard);
    passTime(yard, REST_SECONDS * 2);
    expect(nextNeed(yard.pets[5])).toBeNull();
    choosePet(yard, null);
    passTime(yard, REST_SECONDS - 1);
    expect(nextNeed(yard.pets[5])).toBeNull();
    passTime(yard, 2);
    expect(nextNeed(yard.pets[5])).toBe("food");
    choosePet(yard, 5);
    expect(careForEverything(yard).some((event) => event.type === "cared")).toBe(true);
  });

  it("does nothing without a chosen pet", () => {
    expect(careFor(createYard(1), "food", 1)).toEqual([]);
  });
});
