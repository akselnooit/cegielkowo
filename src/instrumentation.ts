/** Runs once when the server starts, before it answers the first request. */
export async function register(): Promise<void> {
  // Written as a condition around the import, because only then the database stays out of the edge bundle.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startServer } = await import("@/server/start");
    await startServer();
  }
}
