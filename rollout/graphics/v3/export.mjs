// Exports the v3 promo set to X-ready sizes in rollout/delivery and the public media kit, and lists it on /kit.
//   node rollout/graphics/v3/export.mjs
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const v3 = fileURLToPath(new URL('./', import.meta.url)).replace(/\\/g, '/');
const root = v3 + '../../../', D = root + 'rollout/delivery/', K = root + 'public/kit/';
const jobs = [
  ['afterkick-live-16x9.png', 1920, 1080, 'afterkick-live-1920x1080.png', '$AFTERKICK is live on Elysium', 'Announcement · 1920 × 1080'],
  ['afterkick-long-short-16x9.png', 1920, 1080, 'afterkick-long-short-1920x1080.png', 'Pick a side: long or short', 'Feature · 1920 × 1080'],
  ['afterkick-square-pick.png', 1080, 1080, 'afterkick-square-pick-1080.png', 'Pick a side. Play the lineup.', 'Square post · 1080 × 1080'],
  ['afterkick-square-ten.png', 1080, 1080, 'afterkick-square-ten-1080.png', 'Ten perps. One coin.', 'Square post · 1080 × 1080'],
  ['afterkick-square-roll.png', 1080, 1080, 'afterkick-square-roll-1080.png', 'Every win rolls the ball.', 'Square post · 1080 × 1080'],
  ['afterkick-story-9x16.png', 1080, 1920, 'afterkick-story-1080x1920.png', 'Pick a side. Play the lineup.', 'Story · 1080 × 1920']
];
for (const [src, w, h, out] of jobs) {
  if (!existsSync(v3 + src)) throw new Error('missing ' + src);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', v3 + src, '-vf', `scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h}`, D + out]);
  copyFileSync(D + out, K + out);
}
// the kit page: a "More artwork" grid, inserted once
const page = K + 'index.html';
let html = readFileSync(page, 'utf8');
const start = '<!-- more-artwork -->', end = '<!-- /more-artwork -->';
const items = jobs.map(([, w, h, out, alt, label]) => `    <div class="kit-item${h > w ? ' tall' : ''}"><img src="/kit/${out}" alt="${alt}" loading="lazy"><div class="row"><div><b>${alt}</b><br><span>${label}</span></div><a class="dl" href="/kit/${out}" download>PNG</a></div></div>`).join('\n');
const section = `${start}\n  <h2 class="kit-h2">More artwork</h2>\n  <div class="kit-grid kit-more">\n${items}\n  </div>\n  ${end}`;
if (html.includes(start)) html = html.slice(0, html.indexOf(start)) + section + html.slice(html.indexOf(end) + end.length);
else html = html.replace('  <p class="fine" style="margin-top:28px">Colors:', () => section + '\n  <p class="fine" style="margin-top:28px">Colors:');
if (!html.includes('.kit-h2')) html = html.replace('</style>', '  .kit-h2 { margin: 46px 0 16px; font-size: clamp(28px, 3.4vw, 44px); }\n  .kit-more { grid-template-columns: repeat(3, minmax(0, 1fr)); }\n  .kit-more .kit-item.tall img { max-height: 560px; object-fit: contain; }\n  @media (max-width: 860px) { .kit-more { grid-template-columns: minmax(0, 1fr); } }\n</style>');
writeFileSync(page, html);
copyFileSync(v3 + 'NOTES.md', D + 'ART-DIRECTION-V3.md');
console.log('exported', jobs.length, 'pieces');
