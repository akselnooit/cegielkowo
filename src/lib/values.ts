/** Small helpers for values that come from outside: a request, the database or the memory of a device. */

/** A whole number, or the fallback when it is missing or makes no sense. */
export function countOr(value: unknown, min: number, fallback: number): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min ? value : fallback;
}

/** Whether a value is a whole number within limits. */
export function isCount(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

/** The fields of an object; empty for anything else. */
export function fieldsOf(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}
