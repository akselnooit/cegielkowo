/**
 * Some of the game is only for people who are old enough. The device asks for the day of birth, works out the
 * age and forgets the day again: it is neither sent anywhere nor written down.
 */

/** From this age on one may play in Malinka. */
export const OLD_ENOUGH = 13;
const OLDEST = 120;

export interface Birthday {
  year: number;
  /** From 1 to 12. */
  month: number;
  day: number;
}

export function daysIn(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** The age in whole years on a day, or null for a day that has never been or that nobody alive can remember. */
export function ageOn({ year, month, day }: Birthday, today: Date): number | null {
  if (![year, month, day].every(Number.isInteger) || month < 1 || month > 12 || day < 1 || day > daysIn(year, month)) return null;
  const [thisYear, thisMonth, thisDay] = [today.getFullYear(), today.getMonth() + 1, today.getDate()];
  const hadBirthday = thisMonth > month || (thisMonth === month && thisDay >= day);
  const age = thisYear - year - (hadBirthday ? 0 : 1);
  return age >= 0 && age <= OLDEST ? age : null;
}

export function isOldEnough(age: number): boolean {
  return age >= OLD_ENOUGH;
}
