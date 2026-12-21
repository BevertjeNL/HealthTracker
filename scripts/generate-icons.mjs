// Generates the Pulse app icon in every format the app uses: SVG sources, PWA PNGs, the Apple touch icon,
// favicon.ico and the Safari pinned-tab mask. Run `npm run icons:generate` after changing the design below,
// then `python3 scripts/generate-splash.py` so the launch images carry the same mark.
//
// Design: a progress ring (the loop you run) with your heartbeat running straight through it,
// and a coral dot at the head of the ring as the runner. Lime on deep green, cream heartbeat.
import { writeFileSync } from "node:fs";
import sharp from "sharp";

const C = { bgTop: "#1b5e43", bgBottom: "#0d3023", ring: "#d0ed77", beat: "#f5f4ef", runner: "#ee7350" };
const ARC = "M282 108.3A150 150 0 1 1 115 204.7";
const BEAT = "M66 272H186L220 196L262 348L298 246L324 272H446";

function art({ scale = 1, ring = C.ring, beat = C.beat, runner = C.runner }) {
  const t = scale === 1 ? "" : ` transform="translate(256 256) scale(${scale}) translate(-256 -256)"`;
  return `<g${t}>
    <path d="${ARC}" fill="none" stroke="${ring}" stroke-width="44" stroke-linecap="round"/>
    <path d="${BEAT}" fill="none" stroke="${beat}" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="115" cy="204.7" r="33" fill="${runner}" stroke="${C.bgBottom}" stroke-width="10"/>
  </g>`;
}
const defs = `<defs><linearGradient id="g" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="${C.bgTop}"/><stop offset="1" stop-color="${C.bgBottom}"/></linearGradient></defs>`;
const svg = (body, label) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"${label ? ` role="img" aria-label="${label}"` : ""}>${defs}${body}</svg>\n`;

const rounded = svg(`<rect width="512" height="512" rx="112" fill="url(#g)"/>${art({})}`, "Pulse");
const full = svg(`<rect width="512" height="512" fill="url(#g)"/>${art({})}`);
const maskable = svg(`<rect width="512" height="512" fill="url(#g)"/>${art({ scale: 0.8 })}`);
const mono = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path d="${ARC}" fill="none" stroke="#000" stroke-width="44" stroke-linecap="round"/><path d="${BEAT}" fill="none" stroke="#000" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/><circle cx="115" cy="204.7" r="33"/></svg>\n`;

writeFileSync("public/icons/icon.svg", rounded);
writeFileSync("public/icons/icon-maskable.svg", maskable);
writeFileSync("public/safari-pinned-tab.svg", mono);

const png = (source, size) => sharp(Buffer.from(source), { density: 384 }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();
writeFileSync("public/icons/icon-192.png", await png(rounded, 192));
writeFileSync("public/icons/icon-512.png", await png(rounded, 512));
writeFileSync("public/icons/icon-maskable-512.png", await png(maskable, 512));
writeFileSync("public/apple-touch-icon.png", await png(full, 180));

// favicon.ico with embedded PNGs (16, 32, 48)
const sizes = [16, 32, 48];
const images = await Promise.all(sizes.map((size) => png(rounded, size)));
const header = Buffer.alloc(6 + sizes.length * 16);
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
sizes.forEach((size, index) => {
  const at = 6 + index * 16;
  header.writeUInt8(size, at); header.writeUInt8(size, at + 1); header.writeUInt8(0, at + 2); header.writeUInt8(0, at + 3);
  header.writeUInt16LE(1, at + 4); header.writeUInt16LE(32, at + 6); header.writeUInt32LE(images[index].length, at + 8); header.writeUInt32LE(offset, at + 12);
  offset += images[index].length;
});
writeFileSync("public/favicon.ico", Buffer.concat([header, ...images]));
console.log("icons written");
