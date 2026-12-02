// Engine state: one JSON file, written atomically (temp file + rename). Bigints are stored as strings.
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const EMPTY = () => ({
  v: 1, nextIndex: 1, cursor: { launches: null, swaps: null },
  prepared: {},      // salt -> { index, feeWallet, creator, name, symbol, lineup, meta, image, at }
  coins: {},         // token -> coin record
  events: [],        // the play-by-play, newest last
  drops: {},         // token -> [wallet]
  received: {},      // wallet -> [{ token, at, tx, amount }]
  optouts: {},       // wallet -> at
  swappers: {}       // wallet -> { last, n, since }
});

export function openStore(dir) {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'state.json');
  let s = EMPTY();
  if (existsSync(file)) s = Object.assign(EMPTY(), JSON.parse(readFileSync(file, 'utf8')));
  let timer = null;
  const flush = () => {
    timer = null;
    const tmp = file + '.tmp';
    writeFileSync(tmp, JSON.stringify(s, (_, v) => typeof v === 'bigint' ? v.toString() : v));
    renameSync(tmp, file);
  };
  return {
    get s() { return s; },
    save(now) { if (now) { if (timer) clearTimeout(timer); flush(); return; } if (!timer) timer = setTimeout(flush, 400); },
    flush,
    event(e) {
      const ev = Object.assign({ at: Date.now() }, e);
      s.events.push(ev);
      if (s.events.length > 20000) s.events.splice(0, s.events.length - 20000);
      this.save();
      return ev;
    }
  };
}
