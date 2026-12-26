/** Names of villages. Everybody sees them, small children too, so they are short and polite. */

export const SHORTEST_NAME = 2;
export const LONGEST_NAME = 24;

/** Beginnings of rude words, Polish and English, written without accents. */
const RUDE = [
  "kurw", "kurew", "chuj", "huj", "pizd", "jeba", "jebi", "pierdol", "pierdal", "cipk", "dziwk", "kutas",
  "dupa", "dupk", "gowno", "gowni", "cwel", "fiut", "fuck", "shit", "bitch", "cunt", "nigg", "hitler", "porn",
];
const LOOKALIKES: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "ł": "l", "@": "a" };

export type NameProblem = "length" | "letters" | "rude";

/** The name without spaces that nobody sees. */
export function tidyName(raw: string): string {
  return raw.normalize("NFC").replace(/\s+/g, " ").trim();
}

/** Two names that look the same have the same key. */
export function nameKey(name: string): string {
  return tidyName(name).toLocaleLowerCase("pl");
}

/** What is wrong with a tidy name, or null when it is fine. */
export function problemWith(name: string): NameProblem | null {
  if (name.length < SHORTEST_NAME || name.length > LONGEST_NAME) return "length";
  if (!/^[\p{Script=Latin}\d][\p{Script=Latin}\d '’.!-]*$/u.test(name) || !/\p{L}/u.test(name)) return "letters";
  const plain = [...name.toLowerCase()]
    .map((letter) => LOOKALIKES[letter] ?? letter)
    .join("")
    .normalize("NFD")
    .replace(/[^a-z]/g, "");
  return RUDE.some((word) => plain.includes(word)) ? "rude" : null;
}

/** A name put together from two lists of words, for children who cannot write yet. */
export function inventName(first: readonly string[], second: readonly string[], random: () => number): string {
  const pick = (words: readonly string[]) => words[Math.floor(random() * words.length)];
  return `${pick(first)} ${pick(second)}`;
}
