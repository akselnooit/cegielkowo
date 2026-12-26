/** Draws all icons of the game from assets/icon.svg. Run it with `npm run icons` after changing the picture. */

import fs from "node:fs";
import sharp from "sharp";

const picture = fs.readFileSync("assets/icon.svg");
const draw = (size) => sharp(picture, { density: 300 }).resize(size, size).png({ compressionLevel: 9 });

await draw(192).toFile("public/icon-192.png");
await draw(512).toFile("public/icon-512.png");
await draw(180).toFile("src/app/apple-icon.png");
await draw(64).toFile("src/app/icon.png");
// Android may cut a circle out of this one, so the house keeps away from the edges.
await sharp({ create: { width: 512, height: 512, channels: 3, background: "#a9d6ea" } })
  .composite([{ input: await draw(400).toBuffer() }])
  .png()
  .toFile("public/icon-maskable-512.png");
