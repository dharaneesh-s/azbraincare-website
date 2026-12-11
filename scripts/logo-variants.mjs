// Draws the two logo files the site uses from the owner's original mark
// (src/assets/logo-icon.png). The drawing is not changed: the grey brain
// outline is recoloured so it holds up at header size, and the artwork is
// trimmed to its edges. The teal hand is left exactly as it is.
//
//   logo-mark.png         brain outline in the site's ink, for paper backgrounds
//   logo-mark-on-ink.png  brain outline in the paper colour, for the ink footer
//
// Committed static files; run `node scripts/logo-variants.mjs` only if the
// original mark or the palette changes. A vector original from the owner
// would replace this script (docs/content-confirmation.md).
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const file = (name) => fileURLToPath(new URL(`../src/assets/${name}`, import.meta.url));
const { data, info } = await sharp(file('logo-icon.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

async function variant(name, [r, g, b], lightStroke) {
  const out = Buffer.from(data);
  for (let i = 0; i < out.length; i += 4) {
    const [pr, pg, pb, pa] = [out[i], out[i + 1], out[i + 2], out[i + 3]];
    const grey = pa > 0 && Math.abs(pr - pg) < 10 && Math.abs(pg - pb) < 10 && pr < 230;
    if (!grey) continue;
    // The mark has two greys: a heavy outline (#777) and lighter folds (#aaa).
    // The outline takes the full colour; the folds take a share of it.
    const weight = pr <= 0x80 ? 1 : pr >= 0xa8 ? lightStroke : 1 - ((pr - 0x80) / 0x28) * (1 - lightStroke);
    out[i] = r;
    out[i + 1] = g;
    out[i + 2] = b;
    out[i + 3] = Math.round(pa * weight);
  }
  await sharp(out, { raw: info }).trim().resize({ width: 480 }).png({ compressionLevel: 9 }).toFile(file(name));
}

await variant('logo-mark.png', [0x12, 0x30, 0x2f], 0.6);
await variant('logo-mark-on-ink.png', [0xf6, 0xf4, 0xee], 0.62);
