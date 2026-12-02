// Exports the v2 sources to their final sizes and puts them everywhere they are used:
// rollout/delivery, the public media kit (public/kit), the site's link preview (public/afterkick-share.png).
//   node rollout/graphics/v2/export.mjs
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readdirSync, unlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const v2 = fileURLToPath(new URL('./', import.meta.url)).replace(/\\/g, '/');
const root = v2 + '../../../';
const D = root + 'rollout/delivery/', K = root + 'public/kit/';
const ff = (src, w, h, out) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', v2 + src, '-vf', `scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h}`, out]);
const jobs = [
  ['afterkick-pfp-v2.png', 1000, 1000, 'afterkick-pfp-1000.png'],
  ['afterkick-banner-v2.png', 1500, 500, 'afterkick-banner-1500x500.png'],
  ['afterkick-og-v2.png', 1200, 630, 'afterkick-og-1200x630.png'],
  ['afterkick-promo-lineup-v2.png', 1920, 1080, 'afterkick-promo-lineup-1920x1080.png'],
  ['afterkick-promo-flow-v2.png', 1920, 1080, 'afterkick-promo-flow-1920x1080.png'],
  ['afterkick-promo-proof-v2.png', 1920, 1080, 'afterkick-promo-proof-1920x1080.png']
];
for (const [src, w, h, name] of jobs) {
  if (!existsSync(v2 + src)) throw new Error('missing ' + src);
  ff(src, w, h, D + name);
  copyFileSync(D + name, K + name);
}
// the old campaign graphic this set replaces
for (const dir of [D, K]) if (existsSync(dir + 'afterkick-promo-roll-1920x1080.png')) unlinkSync(dir + 'afterkick-promo-roll-1920x1080.png');
// link preview and touch icon
copyFileSync(D + 'afterkick-og-1200x630.png', root + 'public/afterkick-share.png');
ff('afterkick-pfp-v2.png', 180, 180, root + 'public/apple-touch-icon.png');
// profile picture circle-crop check
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', v2 + 'afterkick-pfp-v2.png', '-vf', "scale=400:400:flags=lanczos,format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lte(hypot(X-200,Y-200),200),255,0)'", v2 + 'afterkick-pfp-v2-circle-check.png']);
copyFileSync(v2 + 'NOTES.md', D + 'ART-DIRECTION-AND-PROMPTS.md'); copyFileSync(v2 + 'NOTES.md', K + 'ART-DIRECTION-AND-PROMPTS.md');
console.log('exported:', readdirSync(K).filter(f => f.endsWith('.png')).join(', '));
