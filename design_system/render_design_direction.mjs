import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const sharp = require("sharp");

const input = new URL("./qesti-roo-design-direction-v1.svg", import.meta.url);
const output = new URL("./qesti-roo-design-direction-v1.png", import.meta.url);

await sharp(fileURLToPath(input))
  .png({ compressionLevel: 9, quality: 100 })
  .toFile(fileURLToPath(output));

const metadata = await sharp(fileURLToPath(output)).metadata();
console.log("Rendered " + metadata.width + "×" + metadata.height + " PNG.");
