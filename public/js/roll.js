/* Hyperball roller: the path-traced ball (48-frame sprite, rotation about the view axis) rolling for real.
   Frame follows distance travelled: frame = x / (pi * ballDiameter) * 48. window.HBRoll */
(function () {
  'use strict';
  const SHEET = '/assets/brand/roll.webp', FIRST = '/assets/brand/roll-0.webp', N = 48, COLS = 8, S = 320, BALL = 0.70; // ball diameter / frame
  let img = null, ready = null;
  function load() {
    if (ready) return ready;
    ready = new Promise((res) => { const i = new Image(); i.decoding = 'async'; i.onload = () => { img = i; res(i); }; i.onerror = () => res(null); i.src = SHEET; });
    return ready;
  }
  function painter(cv) {
    const ctx = cv.getContext('2d'); let first = null, lastF = -1;
    const f0 = new Image(); f0.onload = () => { first = f0; if (!img) draw(0, true); }; f0.src = FIRST;
    function draw(f, force) {
      f = ((Math.floor(f) % N) + N) % N; if (f === lastF && !force) return; lastF = f;
      const w = cv.width, h = cv.height; ctx.clearRect(0, 0, w, h);
      if (img) ctx.drawImage(img, (f % COLS) * S, Math.floor(f / COLS) * S, S, S, 0, 0, w, h);
      else if (first) ctx.drawImage(first, 0, 0, w, h);
    }
    load().then(() => draw(lastF < 0 ? 0 : lastF, true));
    return { draw, get frame() { return lastF; } };
  }
  // hero: drag / flick / scroll-nudge physics along one line
  function hero(stage, el, cv, opt) {
    opt = opt || {}; const p = painter(cv);
    let sq = 0, sqT = 0, downAt = 0, downX = 0, x = -9999, vx = 0, bs = 300, minX = 0, maxX = 1000, drag = null, raf = 0, t0 = 0, intro = true, lastT = 0, hint = opt.hint || null, rest = .62;
    function sizeUp() {
      const r = stage.getBoundingClientRect(); const vw = window.innerWidth;
      bs = Math.round(Math.max(190, Math.min(vw < 700 ? 230 : 350, vw * (vw < 700 ? .52 : .215))));
      if (opt.restEl && opt.line && vw > 980) { const q = opt.restEl.getBoundingClientRect(), L = opt.line.getBoundingClientRect(); const avail = (L.top - q.bottom - 10) / .72; if (avail > 120) bs = Math.round(Math.max(170, Math.min(bs, avail))); }
      el.style.setProperty('--bs', bs + 'px'); const d = Math.min(2, window.devicePixelRatio || 1); cv.width = cv.height = Math.round(bs * d);
      minX = -bs * .12; maxX = r.width - bs * .88;
      if (opt.keepOut && vw > 980) { const k = opt.keepOut.getBoundingClientRect(); minX = Math.max(minX, k.right - r.left - bs * .12 + 8); }
      const line = opt.line && opt.line.getBoundingClientRect();
      const top = line ? (line.top - r.top) - bs * .86 : r.height - bs * .95;
      el.style.top = Math.round(top) + 'px';
      if (hint) { hint.style.top = Math.round(top + bs * .96) + 'px'; }
      if (opt.restEl && vw > 980) { const q = opt.restEl.getBoundingClientRect(); rest = Math.max(.3, Math.min(.92, ((q.left + q.width / 2 - r.left) - bs / 2) / Math.max(1, maxX))); }
      p.draw(frameAt(x), true);
    }
    const circ = () => Math.PI * bs * BALL;
    const frameAt = (px) => (px / circ()) * N;
    function place() { const k = sq * Math.exp(-(performance.now() - sqT) / 140) * Math.cos((performance.now() - sqT) / 45); el.style.transform = `translate3d(${x}px,0,0) scale(${1 - k * .07},${1 + k * .05})`; el.style.transformOrigin = sq > 0 && x <= minX + 2 ? '0% 86%' : '100% 86%'; p.draw(frameAt(x)); if (hint) hint.style.left = Math.round(x + bs * .5 - 50) + 'px'; }
    function tick(now) {
      raf = 0; const dt = Math.min(.04, (now - (lastT || now)) / 1000); lastT = now;
      if (intro) {
        const target = maxX * rest; const k = Math.min(1, (now - t0) / 2100);
        const e = 1 - Math.pow(1 - k, 3); const over = Math.sin(k * Math.PI) * bs * .06 * (1 - k);
        x = -bs * 1.1 + (target + bs * 1.1) * e + over; place();
        if (k >= 1) { intro = false; vx = 0; }
        raf = requestAnimationFrame(tick); return;
      }
      if (!drag) {
        x += vx * dt; vx *= Math.pow(.42, dt);              // rolling friction
        if (x < minX) { x = minX; sq = Math.min(1, Math.abs(vx) / 1800); sqT = performance.now(); vx = Math.abs(vx) * .5; }
        if (x > maxX) { x = maxX; sq = Math.min(1, Math.abs(vx) / 1800); sqT = performance.now(); vx = -Math.abs(vx) * .5; }
        place();
        if (Math.abs(vx) < 4 && performance.now() - sqT > 700) { vx = 0; return; }
      }
      raf = requestAnimationFrame(tick);
    }
    const kick = () => { if (!raf) { lastT = 0; raf = requestAnimationFrame(tick); } };
    el.addEventListener('pointerdown', (e) => {
      intro = false; el.setPointerCapture(e.pointerId); el.classList.add('drag');
      drag = { id: e.pointerId, ox: e.clientX - x, pts: [[performance.now(), e.clientX]] }; vx = 0; downAt = performance.now(); downX = e.clientX;
      if (hint) hint.style.opacity = '0'; kick();
    });
    el.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return; x = Math.max(minX, Math.min(maxX, e.clientX - drag.ox)); place();
      drag.pts.push([performance.now(), e.clientX]); if (drag.pts.length > 6) drag.pts.shift();
    });
    const up = (e) => {
      if (!drag || e.pointerId !== drag.id) return; const pts = drag.pts; const a = pts[0], b = pts[pts.length - 1];
      const dt = Math.max(16, b[0] - a[0]); vx = Math.max(-4200, Math.min(4200, (b[1] - a[1]) / dt * 1000));
      if (performance.now() - downAt < 260 && Math.abs(e.clientX - downX) < 6) { const mid = (minX + maxX) / 2; vx = (x > mid ? -1 : 1) * (1600 + Math.random() * 1400); }
      drag = null; el.classList.remove('drag'); kick();
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    let sy = window.scrollY;
    window.addEventListener('scroll', () => { const d = window.scrollY - sy; sy = window.scrollY; if (intro || drag || window.scrollY > window.innerHeight) return; vx += d * 9; kick(); }, { passive: true });
    let rt = 0; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { sizeUp(); x = Math.max(minX, Math.min(maxX, x)); place(); }, 100); });
    sizeUp();
    const re = () => { sizeUp(); if (!intro) { x = Math.max(minX, Math.min(maxX, x)); place(); } };
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(re);
    if (window.ResizeObserver && opt.restEl) new ResizeObserver(re).observe(opt.restEl);
    load().then(() => { t0 = performance.now(); x = -bs * 1.1; kick(); });
    return { nudge(v) { intro = false; vx += v; kick(); } };
  }
  // preview: rolls in place slowly (launch page)
  function idle(cv, speed) {
    const p = painter(cv); const d = Math.min(2, window.devicePixelRatio || 1); const r = cv.getBoundingClientRect();
    if (r.width) { cv.width = cv.height = Math.round(r.width * d); }
    let f = 0, last = 0, on = true;
    function tick(now) { if (!on) return; const dt = Math.min(.05, (now - (last || now)) / 1000); last = now; f += dt * (speed || 9); p.draw(f); requestAnimationFrame(tick); }
    requestAnimationFrame(tick);
    return { stop() { on = false; }, spin(v) { f += v; } };
  }
  window.HBRoll = { hero, idle, painter, load };
})();
