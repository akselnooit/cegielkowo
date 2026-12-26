/** Test players instead of Telegram. A production build never has them, whatever the settings say. */
export function isDevLoginOn(): boolean {
  return process.env.NODE_ENV !== "production";
}
