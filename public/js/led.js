/* Hyperball LED board: Hyperliquid's dot texture as a stadium dot-matrix screen, drawing the live HYPE 1h chart.
   WebGL2 fragment shader over a grid texture (one texel per LED). window.HBLed.start(canvas, { coin }) */
(function () {
  'use strict';
  const VS = `#version 300 es
  in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;
  const FS = `#version 300 es
  precision highp float;
  uniform sampler2D g; uniform vec2 res; uniform vec2 grid; uniform float pitch; uniform float t; uniform float rev; uniform float dpr; uniform vec3 mouse;
  out vec4 o;
  void main(){
    vec2 fc = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
    vec2 cell = floor(fc / pitch); vec2 lp = fract(fc / pitch) - .5;
    vec4 d = texture(g, (cell + .5) / grid);
    float on = d.r; float cls = d.g; float x = cell.x / grid.x; float y = cell.y / grid.y;
    // reveal sweep left -> right
    float shown = smoothstep(x - .06, x, rev);
    on *= shown;
    // off LEDs: Hyperliquid dot field with slow travelling waves
    float w = .5 + .5 * sin(cell.x * .085 + cell.y * .055 - t * .8) * sin(cell.y * .07 - cell.x * .02 + t * .45);
    float base = .10 + .16 * w * w;
    vec2 md = (cell + .5) * pitch - mouse.xy; float near = exp(-dot(md, md) / (mouse.z * mouse.z)) * .55;
    base += near;
    // calm behind the headline (left) and fade toward the pitch
    float calm = mix(.42, 1., smoothstep(.10, .62, x));
    float r = length(lp);
    float dotR = .30 + .07 * on;
    float disc = 1. - smoothstep(dotR - .07, dotR + .02, r);
    float halo = (1. - smoothstep(.0, .95, r)) * on * .55;
    vec3 mint = vec3(.592, .988, .894); vec3 red = vec3(.929, .439, .533); vec3 offc = vec3(.40, .85, .74);
    vec3 col = mix(mint, red, step(1.5, cls * 3.));
    // dashed price line (cls ~ 1/3 = line)
    float isLine = step(.25, cls) * step(cls, .45);
    col = mix(col, vec3(.85, 1., .96), isLine);
    float onv = on * mix(.30, 1., smoothstep(.12, .60, x));
    float a = disc * (base * calm + onv * (.88 + .12 * sin(t * 2. + cell.x * .3) * isLine));
    vec3 c = mix(offc, col, clamp(onv * 1.6, 0., 1.));
    float h = halo * mix(.3, 1., smoothstep(.12, .60, x));
    float alpha = clamp(a + h * .22, 0., 1.);
    o = vec4(c, alpha);
  }`;
  function cmp(gl, type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { throw new Error(gl.getShaderInfoLog(s)); } return s; }
  async function candles(coin) {
    try { if (window.HB && HB.candles) { const r = await HB.candles(coin); if (r && r.length) return r; } } catch (_) { }
    const end = Date.now(), start = end - 50 * 3600e3;
    const r = await fetch('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'candleSnapshot', req: { coin, interval: '1h', startTime: start, endTime: end } }) });
    const j = await r.json(); return (j || []).map((c) => ({ t: c.t, o: +c.o, h: +c.h, l: +c.l, c: +c.c }));
  }
  function start(cv, opt) {
    opt = opt || {}; const coin = opt.coin || 'HYPE';
    const gl = cv.getContext('webgl2', { premultipliedAlpha: false, antialias: false, alpha: true });
    if (!gl) { cv.classList.add('on'); return { stop() { } }; }
    let prog;
    try { prog = gl.createProgram(); gl.attachShader(prog, cmp(gl, gl.VERTEX_SHADER, VS)); gl.attachShader(prog, cmp(gl, gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); } catch (e) { console.warn('led', e); return { stop() { } }; }
    gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = (n) => gl.getUniformLocation(prog, n);
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.disable(gl.BLEND);
    let mx = -9999, my = -9999, mz = 0, W = 0, H = 0, dpr = 1, pitch = 10, cols = 0, rows = 0, data = [], t0 = performance.now(), revAt = 0, raf = 0, vis = true, last = null;
    function build() {
      const g = new Uint8Array(cols * rows * 2);
      if (data.length > 3) {
        const n = data.length; const x0 = Math.floor(cols * .03), x1 = Math.floor(cols * .985);
        const span = x1 - x0; const step = Math.max(2, Math.floor(span / n)); const bw = step >= 3 ? step - 1 : 1;
        const used = data.slice(-Math.floor(span / step));
        let lo = Infinity, hi = -Infinity; for (const c of used) { lo = Math.min(lo, c.l); hi = Math.max(hi, c.h); }
        const pad = (hi - lo) * .08 || 1; lo -= pad; hi += pad;
        const r0 = Math.floor(rows * .16), r1 = Math.floor(rows * .80);
        const Y = (v) => Math.round(r1 - (v - lo) / (hi - lo) * (r1 - r0));
        const put = (x, y, v, cls) => { if (x < 0 || y < 0 || x >= cols || y >= rows) return; const i = (y * cols + x) * 2; if (g[i] < v) { g[i] = v; g[i + 1] = cls; } };
        used.forEach((c, k) => {
          const x = x0 + k * step; const up = c.c >= c.o; const cls = up ? 0 : 255;
          const yo = Y(c.o), yc = Y(c.c), yh = Y(c.h), yl = Y(c.l);
          const wx = x + Math.floor((bw - 1) / 2);
          for (let y = Math.min(yh, yl); y <= Math.max(yh, yl); y++) put(wx, y, 150, cls);
          for (let y = Math.min(yo, yc); y <= Math.max(yo, yc); y++) for (let b = 0; b < bw; b++) put(x + b, y, 255, cls);
        });
        const yl = Y(used[used.length - 1].c);
        for (let x = Math.floor(cols * .03); x < cols; x += 2) put(x, yl, 90, 96);
        last = used[used.length - 1];
      }
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, cols, rows, 0, gl.RG, gl.UNSIGNED_BYTE, g);
    }
    function size() {
      const r = cv.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1);
      W = Math.max(2, Math.round(r.width * dpr)); H = Math.max(2, Math.round(r.height * dpr));
      cv.width = W; cv.height = H; pitch = Math.max(7, Math.round((r.width < 700 ? 8 : 10) * dpr));
      cols = Math.ceil(W / pitch); rows = Math.ceil(H / pitch); gl.viewport(0, 0, W, H); build();
    }
    function frame(now) {
      raf = 0; if (!vis) return;
      const t = (now - t0) / 1000; const rev = Math.min(1.2, (now - revAt) / 1700);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(U('res'), W, H); gl.uniform2f(U('grid'), cols, rows); gl.uniform1f(U('pitch'), pitch); gl.uniform1f(U('t'), t); gl.uniform1f(U('rev'), revAt ? rev * 1.08 : 0); gl.uniform1f(U('dpr'), dpr);
      gl.uniform3f(U('mouse'), mx, my, Math.max(1, mz)); mz += ((mx > -999 ? 150 * dpr : 1) - mz) * .08; gl.uniform1i(U('g'), 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      raf = requestAnimationFrame(frame);
    }
    window.addEventListener('pointermove', (e) => { const r = cv.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top; if (x < 0 || y < 0 || x > r.width || y > r.height) { mx = my = -9999; return; } mx = x * dpr; my = y * dpr; }, { passive: true });
    const io = new IntersectionObserver((es) => { vis = es[0].isIntersecting; if (vis && !raf) raf = requestAnimationFrame(frame); }); io.observe(cv);
    let rt = 0; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(size, 120); });
    size(); raf = requestAnimationFrame(frame); requestAnimationFrame(() => cv.classList.add('on'));
    async function load() {
      try { const d = await candles(coin); if (d && d.length) { data = d; build(); if (!revAt) revAt = performance.now(); if (opt.onData) opt.onData(d); } } catch (e) { if (!revAt) revAt = performance.now(); }
    }
    load(); const iv = setInterval(load, 60000);
    return { stop() { clearInterval(iv); cancelAnimationFrame(raf); io.disconnect(); }, get last() { return last; } };
  }
  window.HBLed = { start, candles };
})();
