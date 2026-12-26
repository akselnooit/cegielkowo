/** Keeps a single visitor from flooding the door with requests. Counted in memory: a restart forgives. */

const WINDOW = 10 * 60_000;
const MOST_IN_WINDOW = 40;
const visits = new Map<string, { count: number; until: number }>();

export function isTooEager(request: Request, now = Date.now()): boolean {
  if (visits.size > 5_000) {
    for (const [visitor, { until }] of visits) if (until < now) visits.delete(visitor);
  }
  const visitor = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const visit = visits.get(visitor);
  if (!visit || visit.until < now) {
    visits.set(visitor, { count: 1, until: now + WINDOW });
    return false;
  }
  visit.count++;
  return visit.count > MOST_IN_WINDOW;
}
