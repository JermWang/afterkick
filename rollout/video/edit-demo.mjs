// Edits the raw walkthrough into the release cut: 1920x1080, H.264, captions burned in under the app, intro/outro
// cards from the rollout graphics, plus WebVTT captions, a transcript and a poster.
//   node rollout/video/edit-demo.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('./', import.meta.url)).replace(/\\/g, '/');
const g = dir + '../graphics/';
const raw = (await readFile(dir + 'raw-path.txt', 'utf8')).trim().replace(/\\/g, '/');
const timing = JSON.parse(await readFile(dir + 'timing.json', 'utf8'));
const probe = f => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());
const rawDur = probe(raw);
const OFFSET = Math.max(0, rawDur - timing.duration - 0.25);     // the recording starts before the walkthrough clock
const SPEED = 1.25, INTRO = 3.5, OUTRO = 4.5;
const body = timing.duration / SPEED;
const NOTE = 'Recorded on a local fork of Elysium mainnet with a test wallet. No real funds moved.';

// captions: each scene's text, from its start to the next scene's start, on the cut's timeline
const cues = timing.scenes.map((s, i) => {
  const a = INTRO + s.at / SPEED, b = INTRO + (i + 1 < timing.scenes.length ? timing.scenes[i + 1].at : timing.duration) / SPEED;
  return { a, b, title: s.title, text: s.text };
});
const ts = (t, sep) => { const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return sep === 'ass' ? `${h}:${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}` : `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`; };
const esc = s => s.replace(/\\/g, '\\\\').replace(/{/g, '(').replace(/}/g, ')');
const ass = `[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Title,Arial Black,30,&H004C99FF,&H004C99FF,&H00351910,&H00351910,0,1,0,0,100,100,1,0,1,0,0,1,170,170,82,1
Style: Text,Arial,30,&H00E8F3F7,&H00E8F3F7,&H00351910,&H00351910,0,0,0,0,100,100,0,0,1,0,0,1,170,170,36,1
Style: Note,Arial,22,&H00C1ADA5,&H00C1ADA5,&H00351910,&H00351910,0,0,0,0,100,100,0,0,1,0,0,3,60,60,36,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${cues.map(c => `Dialogue: 0,${ts(c.a, 'ass')},${ts(c.b, 'ass')},Title,,0,0,0,,${esc(c.title)}\nDialogue: 0,${ts(c.a, 'ass')},${ts(c.b, 'ass')},Text,,0,0,0,,${esc(c.text)}`).join('\n')}
Dialogue: 0,${ts(INTRO, 'ass')},${ts(INTRO + 6, 'ass')},Note,,0,0,0,,${esc(NOTE)}
`;
await writeFile(dir + 'captions.ass', ass);
await writeFile(dir + 'afterkick-demo.vtt', 'WEBVTT\n\n' + [{ a: 0, b: INTRO, title: 'AFTERKICK', text: 'Pick a side. Play the lineup.' }, ...cues, { a: INTRO + body, b: INTRO + body + OUTRO, title: 'EVERY WIN ROLLS THE BALL', text: 'Wins buy the coin and drop it to new traders.' }]
  .map((c, i) => `${i + 1}\n${ts(c.a)} --> ${ts(c.b)}\n${c.title}\n${c.text}\n`).join('\n') + `\nNOTE ${NOTE}\n`);
await writeFile(dir + 'afterkick-demo-transcript.txt', `AFTERKICK, PRODUCT WALKTHROUGH\n${NOTE}\n\n` + cues.map(c => `[${ts(c.a).slice(3, 8)}] ${c.title}\n${c.text}`).join('\n\n') + '\n');

const fontsdir = 'C\\:/Windows/Fonts';
const out = dir + 'afterkick-demo.mp4';
const filter = [
  `[0:v]scale=1920:1080,setsar=1,fps=60,fade=t=out:st=${INTRO - 0.5}:d=0.5[intro]`,
  `[1:v]trim=start=${OFFSET.toFixed(3)}:duration=${timing.duration.toFixed(3)},setpts=(PTS-STARTPTS)/${SPEED},fps=60,scale=1600:900,setsar=1,pad=1920:1080:160:24:color=0x101935,fade=t=in:st=0:d=0.4[body]`,
  `[2:v]scale=1920:1080,setsar=1,fps=60,fade=t=in:st=0:d=0.5[outro]`,
  `[intro][body][outro]concat=n=3:v=1:a=0,subtitles='${(dir + 'captions.ass').replace(':', '\\:')}':fontsdir='${fontsdir}',format=yuv420p[v]`
].join(';');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error',
  '-loop', '1', '-t', String(INTRO), '-i', g + 'afterkick-promo-lineup-source.png',
  '-i', raw,
  '-loop', '1', '-t', String(OUTRO), '-i', g + 'afterkick-promo-roll-source.png',
  '-filter_complex', filter, '-map', '[v]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-movflags', '+faststart', '-r', '60', out], { stdio: 'inherit' });
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(INTRO + 30), '-i', out, '-frames:v', '1', '-q:v', '3', dir + 'afterkick-demo-poster.jpg']);
console.log(JSON.stringify({ out, seconds: probe(out), offset: OFFSET }));
