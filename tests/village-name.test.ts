import { describe, expect, it } from "vitest";
import { pl } from "@/i18n/pl";
import { createRandom } from "@/lib/random";
import { LONGEST_NAME, SHORTEST_NAME, inventName, nameKey, problemWith, tidyName } from "@/lib/village-name";

describe("the name of a village", () => {
  it("may have letters of any European language, numbers and a few signs", () => {
    for (const name of ["Łąka", "Wesoła Polana", "Blåbær 7", "Zosia i Jaś", "Dom św. Mikołaja", "O’Hara", "Bum-Bum!"]) {
      expect(problemWith(name), name).toBeNull();
    }
  });

  it("is neither too short nor too long, and starts with something to read", () => {
    expect(problemWith("A".repeat(SHORTEST_NAME - 1))).toBe("length");
    expect(problemWith("A".repeat(LONGEST_NAME))).toBeNull();
    expect(problemWith("A".repeat(LONGEST_NAME + 1))).toBe("length");
    for (const name of ["<b>Dom</b>", "Dom 🏠", "12345", "-Dom", "http://dom.pl", "Дом"]) {
      expect(problemWith(name), name).toBe("letters");
    }
  });

  it("is polite, also when somebody tries to be clever", () => {
    for (const name of ["Kurwidołek", "KURWA", "k u r w a", "Ch0j i Chuj", "Dup4", "Fuck off", "Gówno"]) {
      expect(problemWith(name), name).toBe("rude");
    }
    for (const name of ["Nigdylandia", "Hodowla", "Krupówki", "Szyszkowo", "Kanał", "Jezioro"]) {
      expect(problemWith(name), name).toBeNull();
    }
  });

  it("loses spaces nobody sees, and looks the same in capitals", () => {
    expect(tidyName("  Wesoła \n  Polana ")).toBe("Wesoła Polana");
    expect(nameKey("WESOŁA  polana")).toBe(nameKey(" Wesoła Polana"));
  });

  it("can be invented for children who cannot write, and every invented one is fine", () => {
    for (const first of pl.naming.first) {
      for (const second of pl.naming.second) expect(problemWith(`${first} ${second}`)).toBeNull();
    }
    const random = createRandom(4);
    const names = Array.from({ length: 40 }, () => inventName(pl.naming.first, pl.naming.second, random));
    expect(new Set(names).size).toBeGreaterThan(20);
  });
});
