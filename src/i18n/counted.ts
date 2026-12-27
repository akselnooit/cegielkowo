const RULES = new Intl.PluralRules("pl-PL");

/** A number with its noun, which has one form for one, another for a few and a third one for many. */
export function counted(count: number, [one, few, many]: readonly string[]): string {
  const kind = RULES.select(count);
  return `${count} ${kind === "one" ? one : kind === "few" ? few : many}`;
}
