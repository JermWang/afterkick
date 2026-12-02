/* Afterkick site UI. Talks to window.HB (core.js). Everything it shows comes from the server's live data: no samples
 * presented as live, no hard-coded statuses. */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const HB = window.HB;
  const ADDR = /^0x[0-9a-fA-F]{40}$/;
  const short = a => { a = String(a || ''); return a.length > 12 ? a.slice(0, 6) + '…' + a.slice(-4) : a; };
  const ico = c => '/assets/coins/' + encodeURIComponent(c) + '.svg';
  const icoErr = "this.onerror=null;this.src='/assets/brand/mark-64.png'";
  const px = v => { v = +v; if (!isFinite(v)) return '—'; const a = Math.abs(v); return a >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: a >= 10000 ? 0 : 1 }) : a >= 1 ? v.toFixed(a >= 100 ? 2 : 3) : a >= .01 ? v.toFixed(4) : v.toPrecision(3); };
  const pct = v => { v = +v; if (!isFinite(v)) return '—'; return (v >= 0 ? '+' : '') + v.toFixed(2) + '%'; };
  const usd = v => { v = +v; if (!isFinite(v)) return '—'; const a = Math.abs(v); return (v < 0 ? '-$' : '$') + (a >= 1e6 ? (a / 1e6).toFixed(2) + 'M' : a >= 1e4 ? (a / 1e3).toFixed(1) + 'K' : a >= 1000 ? Math.round(a).toLocaleString('en-US') : a.toFixed(2)); };
  const num = (v, d) => { v = +v; if (!isFinite(v)) return '—'; const a = Math.abs(v); return a >= 1e9 ? (v / 1e9).toFixed(2) + 'B' : a >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : a >= 1e4 ? (v / 1e3).toFixed(1) + 'K' : a >= 1 ? v.toFixed(d == null ? 2 : d) : v.toPrecision(3); };
  const ago = t => { const s = Math.max(0, Math.round((Date.now() - Number(t)) / 1000)); return s < 60 ? s + 's' : s < 3600 ? Math.round(s / 60) + 'm' : s < 86400 ? Math.round(s / 3600) + 'h' : Math.round(s / 86400) + 'd'; };
  const hhmm = t => { const d = new Date(Number(t)); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  let toastT = 0; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3200); }
  async function copy(s, what) { try { await navigator.clipboard.writeText(s); toast((what || 'Copied') + ' copied'); } catch (_) { toast('Copy failed'); } }

  // ================================================================ data
  let CFG = null, MK = [];
  const MKBY = new Map();
  const ex = () => (CFG && CFG.chain && CFG.chain.explorer) || 'https://elysium.kinetiq.xyz';
  const txUrl = h => ex() + '/tx/' + h, addrUrl = a => ex() + '/address/' + a;
  const hlTx = h => 'https://app.hyperliquid.xyz/explorer/tx/' + h, hlAddr = a => 'https://app.hyperliquid.xyz/explorer/address/' + a;
  const relayUrl = id => 'https://relay.link/transaction/' + id;
  async function config() { try { CFG = await HB.config(); } catch (_) { CFG = CFG || null; } return CFG; }
  async function markets() {
    try { const L = await HB.markets(); if (L && L.length) { MK = L; MKBY.clear(); L.forEach(m => MKBY.set(m.coin, m)); } } catch (_) { }
    return MK;
  }
  const maxLevOf = c => Math.min(10, (MKBY.get(c) || {}).maxLev || 10);

  // ================================================================ router
  const views = { home: $('#home'), launch: $('#launch'), coin: $('#coin'), proof: $('#proof') };
  let homeReady = false, launchReady = false, coinTimer = 0;
  function route() {
    const p = location.pathname.replace(/\/+$/, '') || '/';
    const m = p.match(/^\/coin\/(0x[0-9a-fA-F]{40})$/);
    const which = p === '/launch' ? 'launch' : p === '/proof' ? 'proof' : m ? 'coin' : 'home';
    for (const k in views) views[k].hidden = k !== which;
    $('#drawer').hidden = true; clearInterval(coinTimer);
    if (which === 'home') { initHome(); if (location.hash) { const t = $(location.hash); if (t) setTimeout(() => t.scrollIntoView({ behavior: 'smooth' }), 60); } else window.scrollTo(0, 0); }
    if (which === 'launch') { initLaunch(); window.scrollTo(0, 0); }
    if (which === 'coin') { showCoin(m[1]); coinTimer = setInterval(() => showCoin(m[1], true), 20000); window.scrollTo(0, 0); }
    if (which === 'proof') { showProof(); window.scrollTo(0, 0); }
    document.title = which === 'launch' ? 'Lineup builder | Afterkick' : which === 'coin' ? 'Coin board | Afterkick' : which === 'proof' ? 'Proof | Afterkick' : 'Afterkick | The match board';
  }
  const go = path => { history.pushState(null, '', path); route(); };
  document.addEventListener('click', e => {
    const a = e.target.closest('a[data-link]');
    if (a && !e.metaKey && !e.ctrlKey && a.origin === location.origin) {
      e.preventDefault(); const u = new URL(a.href);
      if (u.pathname === location.pathname && u.hash) { const t = $(u.hash); if (t) t.scrollIntoView({ behavior: 'smooth' }); $('#drawer').hidden = true; return; }
      history.pushState(null, '', u.pathname + u.hash); route(); return;
    }
    const s = e.target.closest('a[data-scroll]');
    if (s) { const t = $(s.getAttribute('href')); if (t) { e.preventDefault(); t.scrollIntoView({ behavior: 'smooth' }); } }
  });
  window.addEventListener('popstate', route);
  $('#burger').addEventListener('click', () => { $('#drawer').hidden = !$('#drawer').hidden; });

  // ================================================================ scorebug, notice, CA
  async function paintTick() {
    await markets(); const h = MKBY.get('HYPE'); if (!h) return;
    const s = $('#bugTick span'); s.textContent = '$' + px(h.mark) + ' ' + pct(h.change24h); s.className = h.change24h >= 0 ? 'up' : 'dn'; fitBug();
  }
  function fitBug() {
    const bug = $('#bug'), acts = $('#acts'); if (!bug || !acts) return;
    bug.classList.remove('fit1', 'fit2', 'fit3');
    for (const c of ['fit1', 'fit2', 'fit3']) { if (acts.getBoundingClientRect().left - bug.getBoundingClientRect().right >= 10) break; bug.classList.add(c); }
  }
  window.addEventListener('resize', fitBug);
  // The floating notice is only for real problems (the server not answering, the engine paused). Launches not being
  // open yet is shown quietly on the lineup builder instead. A closed notice stays closed in this browser.
  function paintNotice() {
    const n = $('#notice'), key = noticeKey();
    let gone = ''; try { gone = localStorage.getItem('ak:notice-x') || ''; } catch (_) { }
    if (key === 'ok' || key === 'closed' || gone === key) { n.hidden = true; return; }
    n.hidden = false;
    n.innerHTML = (key === 'down' ? 'The Afterkick server did not answer. Data on this page may be missing.' : 'The round engine is paused. Open positions keep their take-profit and stop on Hyperliquid; no new rounds open until it resumes.') + '<button class="nx" aria-label="Dismiss">×</button>';
  }
  const noticeKey = () => !CFG ? 'down' : CFG.paused ? 'paused' : !CFG.live ? 'closed' : 'ok';
  $('#notice').addEventListener('click', e => { if (e.target.closest('.nx')) { $('#notice').hidden = true; try { localStorage.setItem('ak:notice-x', noticeKey()); } catch (_) { } } });
  function paintCa() {
    const ca = CFG && CFG.ca; if (!ca || !ADDR.test(ca)) return;
    const b = $('#bugCa'); b.hidden = false; $('#bugCaTxt').textContent = short(ca); b.onclick = () => copy(ca, 'Contract address');
    $('#bug').classList.add('has-ca');
    const k = $('#kickCa'); k.hidden = false; $('#kickCaTxt').textContent = ca.slice(0, 8) + '…' + ca.slice(-6); $('#kickCaCopy').onclick = () => copy(ca, 'Contract address');
    // $AFTERKICK trades on Uniswap v4 on Elysium (it was not launched through the Afterkick launcher)
    $('#kickCaBuy').href = 'https://app.uniswap.org/swap?chain=elysium&inputCurrency=NATIVE&outputCurrency=' + ca;
    $('#kickCaChart').href = 'https://dexscreener.com/elysium/' + ca;
    caPrice(ca); setInterval(() => caPrice(ca), 30000);
    fitBug();
    const f = $('#footCa'); f.hidden = false; f.textContent = 'CA ' + ca; f.onclick = () => copy(ca, 'Contract address');
  }
  // the live price of $AFTERKICK from DexScreener (hidden until it answers)
  async function caPrice(ca) {
    try {
      const r = await fetch('https://api.dexscreener.com/tokens/v1/elysium/' + ca); if (!r.ok) return;
      const L = await r.json(), p = Array.isArray(L) && L.filter(x => x && +x.priceUsd > 0).sort((a, b) => ((b.liquidity || {}).usd || 0) - ((a.liquidity || {}).usd || 0))[0]; if (!p) return;
      const mc = +(p.marketCap || p.fdv || 0), ch = p.priceChange && p.priceChange.h24, el = $('#kickCaPx');
      el.innerHTML = `<i></i>$${esc(px(+p.priceUsd))}${mc ? ` <span>MC ${esc(usd(mc))}</span>` : ''}${ch != null && isFinite(+ch) ? ` <b class="${+ch >= 0 ? 'up' : 'dn'}">${esc(pct(+ch))}</b>` : ''}`;
      el.hidden = false;
    } catch (_) { }
  }
  function paintFoot() {
    if (!CFG) return;
    if (CFG.x) { const x = $('#footX'); x.hidden = false; x.href = 'https://x.com/' + CFG.x; }
    if (CFG.repo) { const r = $('#footRepo'); r.hidden = false; r.href = CFG.repo; }
  }

  // ================================================================ wallet
  function paintWallet() { const b = $('#wBtn'); b.textContent = HB.address ? short(HB.address) : 'Connect'; validateLaunch(); paintTrade(); }
  function modal(html) { $('#modalIn').innerHTML = html; $('#modal').hidden = false; }
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal' || e.target.closest('[data-close]')) $('#modal').hidden = true; });
  function pickWallet() {
    return new Promise(done => {
      if (HB.address) { if (confirm('Disconnect ' + short(HB.address) + '?')) { HB.disconnect(); paintWallet(); } return done(null); }
      const list = HB.wallets();
      if (!list.length) {
        modal('<h3>Connect a wallet</h3><p class="dim" style="margin-bottom:14px">No EVM wallet found in this browser. Afterkick works with Rabby, MetaMask and other EVM wallets on Elysium.</p><div class="acts"><a class="btn btn-go" href="https://rabby.io" target="_blank" rel="noopener">Get Rabby</a><a class="btn btn-line" href="https://metamask.app.link/dapp/' + esc(location.host + location.pathname) + '">Open in MetaMask</a></div>');
        return done(null);
      }
      modal('<h3>Connect a wallet</h3><div class="wl" id="wl">' + list.map((w, i) => `<button data-i="${i}">${w.icon ? `<img src="${esc(w.icon)}" alt="">` : ''}${esc(w.name)}</button>`).join('') + '</div><p class="fine">Afterkick asks your wallet to switch to Elysium (chain 99901) before anything is signed.</p>');
      $('#wl').onclick = async e => {
        const b = e.target.closest('button[data-i]'); if (!b) return;
        try { await HB.connect(list[+b.dataset.i].id); $('#modal').hidden = true; paintWallet(); done(HB.address); }
        catch (err) { toast(err.code === 'rejected' ? 'Connection cancelled' : err.message || 'That wallet did not connect'); done(null); }
      };
    });
  }
  $('#wBtn').addEventListener('click', () => pickWallet());

  // ================================================================ HOME
  const SAMPLE = [{ coin: 'BTC', side: 'long', lev: 5 }, { coin: 'HYPE', side: 'long', lev: 3 }, { coin: 'ETH', side: 'short', lev: 2 }, { coin: 'SOL', side: 'long', lev: 4 }];
  function paintSheet() {
    $('#sheetRows').innerHTML = SAMPLE.map((l, i) => { const m = MKBY.get(l.coin) || {}; return `<li data-i="${i}"><span class="jersey"><span>${l.lev}x</span></span><img class="cico" src="${ico(l.coin)}" alt="" onerror="${icoErr}"><span class="nm"><b>${esc(l.coin)}</b><span>${m.mark ? '$' + px(m.mark) + ' · ' + `<i class="${m.change24h >= 0 ? 'up' : 'dn'}" style="font-style:normal">${pct(m.change24h)}</i>` : 'Hyperliquid perp'}</span></span><span class="side ${l.side}">${l.side.toUpperCase()}</span></li>`; }).join('');
  }
  $('#sheetRows').addEventListener('click', e => { const li = e.target.closest('li[data-i]'); if (!li) return; const l = SAMPLE[+li.dataset.i]; l.side = l.side === 'long' ? 'short' : 'long'; paintSheet(); if (heroBall) heroBall.nudge(l.side === 'long' ? 900 : -900); });
  $('#sheetGo').addEventListener('click', () => { try { sessionStorage.setItem('ak:lineup', JSON.stringify(SAMPLE)); } catch (_) { } });
  let heroBall = null;
  function initHome() {
    if (homeReady) return; homeReady = true;
    if (window.HBLed) window.HBLed.start($('#led'), { coin: 'HYPE', onData: d => { const l = d[d.length - 1]; if (l) $('#ledPx').textContent = '$' + px(l.c); } });
    if (window.HBRoll) heroBall = window.HBRoll.hero($('#ballStage'), $('#ball'), $('#ballCv'), { line: $('.pitch-line'), hint: $('#ballHint'), restEl: $('#sheetCard'), keepOut: $('.kick-copy .cta') });
    paintSheet(); markets().then(() => { paintSheet(); paintPerps(); });
    buildTactics(); loadBoard(); loadFeed(); paintRules(); setupReveal();
    setInterval(() => { if (!views.home.hidden) paintTick().then(paintSheet); }, 20000);
    setInterval(() => { if (!views.home.hidden) { loadBoard(); loadFeed(); } }, 30000);
  }

  // ---------------- tactics board
  const NODES = [
    { x: 150, y: 470, lbl: 'Launch', sm: 'lineup on-chain' }, { x: 380, y: 250, lbl: 'Fees', sm: '1% of every trade' },
    { x: 640, y: 420, lbl: 'Perp opens', sm: 'next in the lineup' }, { x: 860, y: 200, lbl: 'Win', sm: 'profit after fees' }, { x: 1060, y: 400, lbl: 'Drops', sm: 'new traders' }
  ];
  let tacLen = 0, tacPath = null, tacOn = null;
  function buildTactics() {
    const s = $('#tactics'), ch = d => `<path class="tac-chalk" d="${d}"/>`;
    let h = ch('M40 40 H1160 V600 H40 Z') + ch('M600 40 V600') + `<circle class="tac-chalk" cx="600" cy="320" r="86"/><circle cx="600" cy="320" r="5" fill="rgba(239,255,250,.3)"/>`;
    h += ch('M40 170 H210 V470 H40') + ch('M1160 170 H990 V470 H1160') + ch('M40 245 H110 V395 H40') + ch('M1160 245 H1090 V395 H1160');
    h += `<path class="tac-chalk" d="M210 270 A70 70 0 0 1 210 370"/><path class="tac-chalk" d="M990 270 A70 70 0 0 0 990 370"/>`;
    const d = `M${NODES[0].x} ${NODES[0].y} C 230 330, 290 250, ${NODES[1].x} ${NODES[1].y} S 560 430, ${NODES[2].x} ${NODES[2].y} S 790 190, ${NODES[3].x} ${NODES[3].y} S 1010 360, ${NODES[4].x} ${NODES[4].y}`;
    h += `<path class="tac-path" d="${d}"/><path class="tac-path-on" id="tacOn" d="${d}"/>`;
    [{ x: 1130, y: 300 }, { x: 1120, y: 520 }, { x: 990, y: 560 }, { x: 1150, y: 430 }].forEach(p => { h += `<g class="tac-fan" opacity="0"><circle cx="${p.x}" cy="${p.y}" r="9" fill="#97FCE4"/></g>`; });
    NODES.forEach((n, i) => {
      h += `<g class="tac-node" id="tn${i}"><circle class="ring" cx="${n.x}" cy="${n.y}" r="34"/>`;
      h += i === 2 ? `<image href="${ico('BTC')}" x="${n.x - 17}" y="${n.y - 17}" width="34" height="34"/>` : `<text x="${n.x}" y="${n.y + 7}" text-anchor="middle" style="font-size:20px">${String(i + 1).padStart(2, '0')}</text>`;
      h += `<text class="lbl" x="${n.x}" y="${n.y + 66}" text-anchor="middle">${n.lbl}</text><text class="sm" x="${n.x}" y="${n.y + 88}" text-anchor="middle">${n.sm}</text></g>`;
    });
    s.innerHTML = h; tacOn = $('#tacOn'); tacPath = tacOn; tacLen = tacOn.getTotalLength();
    tacOn.style.strokeDasharray = tacLen; tacOn.style.strokeDashoffset = tacLen;
    window.addEventListener('scroll', tacScroll, { passive: true }); window.addEventListener('resize', tacScroll); tacScroll();
  }
  const ARRIVE = [0, .22, .48, .72, 1];
  function tacScroll() {
    if (!tacPath || views.home.hidden) return;
    const r = $('#play').getBoundingClientRect(), vh = window.innerHeight, mobile = window.innerWidth <= 980;
    let k = mobile ? Math.min(1, Math.max(0, (vh * .8 - r.top) / (r.height * .9))) : Math.min(1, Math.max(0, -r.top / (r.height - vh)));
    k = Math.min(1, k * 1.08); tacOn.style.strokeDashoffset = tacLen * (1 - k);
    const pt = tacPath.getPointAtLength(tacLen * k), b = $('#tactics').getBoundingClientRect(), wrap = $('.board-wrap').getBoundingClientRect();
    const sc = Math.min(b.width / 1200, b.height / 640), ox = (b.width - 1200 * sc) / 2, oy = (b.height - 640 * sc) / 2;
    $('#tacBall').style.transform = `translate(${b.left - wrap.left + ox + pt.x * sc}px, ${b.top - wrap.top + oy + pt.y * sc}px) rotate(${k * 1440}deg)`;
    let step = 0; for (let i = 0; i < ARRIVE.length; i++) if (k >= ARRIVE[i] - .04) step = i;
    NODES.forEach((_, i) => { const g = $('#tn' + i); if (g) g.classList.toggle('on', i <= step); });
    $$('.tac-fan').forEach((g, i) => g.setAttribute('opacity', k > .96 ? String(Math.min(1, (k - .96) * 25 - i * .2)) : '0'));
    $$('#playSteps li').forEach((li, i) => { li.classList.toggle('on', i === step); li.classList.toggle('done', i < step); });
  }

  // ---------------- board + play-by-play
  async function loadBoard() {
    const box = $('#matches'); let coins = [];
    try { coins = await HB.coins(); } catch (_) { box.innerHTML = '<p class="dim">The board did not load. It retries in 30 seconds.</p>'; return; }
    const ca = CFG && CFG.ca; coins.sort((a, b) => (b.token === ca) - (a.token === ca) || (b.leg ? 1 : 0) - (a.leg ? 1 : 0) || b.launchedAt - a.launchedAt);
    let html = coins.slice(0, 9).map(c => matchCard(c, c.token === ca)).join('');
    const open = Math.max(1, 3 - coins.length);
    for (let i = 0; i < open; i++) html += `<a class="match open" href="/launch" data-link><div class="m-img">+</div><div class="m-mid"><div class="m-top"><b>Open slot</b></div><p style="margin-top:6px">Launch a coin, link your perps, and it kicks off here.</p></div><div class="m-score"><span class="res wait">Launch →</span></div></a>`;
    box.innerHTML = html;
  }
  function statusOf(c) {
    if (c.leg) return { cls: 'win', txt: 'IN PLAY ' + c.leg.coin };
    if (c.bridging) return { cls: 'wait', txt: c.bridging === 'in' ? 'FEES MOVING' : 'WIN COMING HOME' };
    if (c.last) return c.last.result === 'win' ? { cls: 'win', txt: 'WIN ' + c.last.coin } : { cls: 'loss', txt: 'OUT ' + c.last.coin };
    return { cls: 'wait', txt: 'WAITING FOR FEES' };
  }
  function matchCard(c, main) {
    const chips = (c.lineup || []).map((l, i) => `<span class="chip ${i === c.turn ? 'next' : ''}"><img src="${ico(l.coin)}" alt="" onerror="${icoErr}">${esc(l.coin)} <b class="${l.side === 'short' ? 's-s' : 's-l'}">${l.side === 'short' ? 'S' : 'L'} ${l.lev}x</b></span>`).join('');
    const st = statusOf(c);
    return `<a class="match ${main ? 'main' : ''}" href="/coin/${esc(c.token)}" data-link>${main ? '<span class="tag-live"><i></i>AFTERKICK</span>' : ''}<img class="m-img" src="${esc(c.image || '/assets/brand/mark-128.png')}" alt="" onerror="this.onerror=null;this.src='/assets/brand/mark-128.png'"><div class="m-mid"><div class="m-top"><b>$${esc(c.symbol)}</b><span>${esc(c.name)}</span></div><div class="m-chips">${chips}</div></div><div class="m-score"><span class="rd">${c.rounds ? 'ROUND ' + (c.rounds + (c.leg ? 1 : 0)) : c.leg ? 'ROUND 1' : 'ROUND —'}</span><span class="res ${st.cls}">${esc(st.txt)}</span>${c.reached ? `<span class="rd">${Number(c.reached).toLocaleString()} wallets reached</span>` : c.price && c.price.mcapUsd ? `<span class="rd">MC ${usd(c.price.mcapUsd)}</span>` : ''}</div></a>`;
  }
  async function loadFeed() {
    const ol = $('#pbp'); let ev = [];
    try { ev = await HB.feed(); } catch (_) { ol.innerHTML = '<li class="empty">The play-by-play did not load.</li>'; return; }
    ev = ev.filter(e => e.kind !== 'note');
    if (!ev.length) { ol.innerHTML = '<li class="empty">No rounds yet. The first launch kicks off the play-by-play.</li>'; return; }
    ol.innerHTML = ev.slice(0, 30).map(e => `<li><time>${hhmm(e.at)}</time><span>${feedLine(e)} ${proofLink(e)}</span></li>`).join('');
  }
  function feedLine(e) {
    const sym = '<b>$' + esc(e.symbol || '') + '</b>', leg = esc(e.coin || '') + ' ' + (e.side === 'short' ? 'short' : 'long') + ' ' + (e.lev || '') + 'x';
    switch (e.kind) {
      case 'launch': return `${sym} kicks off. Lineup: <b>${esc(String(e.lineup || '').split(',').map(x => x.split(':')).map(([c, s, l]) => c + ' ' + (s === 'short' ? 'S' : 'L') + l + 'x').join(' · '))}</b>.`;
      case 'claim': return `${sym} fees claimed: ${num(e.hype, 3)} HYPE to the coin${e.tokens ? ` and ${num(e.tokens)} $${esc(e.symbol)} for drops` : ''}.`;
      case 'fees': return `${sym} fees in play: ${num(e.hype, 3)} HYPE became <b>${usd(e.usd)}</b> on Hyperliquid.`;
      case 'open': return `${sym} opens <b>${leg}</b> with ${usd(e.usd)} at ${px(e.entry)}.`;
      case 'win': return `${sym} <span class="w">wins</span> on ${leg}: ${usd(e.usd)} (${pct(e.roe)})${e.why === 'time' ? ' at the time limit' : ''}. The ball rolls.`;
      case 'loss': return `${sym} <span class="l">out</span> on ${leg}: ${usd(e.usd)} (${pct(e.roe)})${e.why === 'sl' ? ' at the stop' : e.why === 'time' ? ' at the time limit' : e.why === 'liquidation' ? ', liquidated' : ''}. Next perp up.`;
      case 'out': return `${sym} sends the ${usd(e.usd)} win back to Elysium.`;
      case 'home': return `${sym} win is home: ${num(e.hype, 3)} HYPE.`;
      case 'buy': return `${sym} buys ${num(e.tokens)} $${esc(e.symbol)} with the win.`;
      case 'drop': return `${sym} drops to <b>${Number(e.count || 0).toLocaleString()}</b> new wallets.`;
      case 'note': return `${sym} ${esc(e.text || '')}`;
      default: return `${sym} ${esc(e.kind)}`;
    }
  }
  function proofLink(e) {
    if (e.tx) return `<a class="pl" href="${txUrl(e.tx)}" target="_blank" rel="noopener">tx</a>`;
    if (e.hl) return `<a class="pl" href="${hlTx(e.hl)}" target="_blank" rel="noopener">fill</a>`;
    if (e.relay) return `<a class="pl" href="${relayUrl(e.relay)}" target="_blank" rel="noopener">relay</a>`;
    return '';
  }

  // ---------------- perps grid
  let perpSort = 'vol', perpQ = '';
  function paintPerps() {
    const g = $('#perpGrid'); let L = MK.slice();
    if (!L.length) { g.innerHTML = '<p class="dim">Hyperliquid markets did not load. They retry in 20 seconds.</p>'; return; }
    if (perpQ) L = L.filter(m => m.coin.toLowerCase().includes(perpQ));
    if (perpSort === 'chg') L.sort((a, b) => Math.abs(b.change24h) - Math.abs(a.change24h));
    if (perpSort === 'lev') L.sort((a, b) => (b.maxLev - a.maxLev) || (b.volume24h - a.volume24h));
    L = L.slice(0, perpQ ? 40 : 24);
    g.innerHTML = L.map(m => `<div class="perp" data-c="${esc(m.coin)}"><div class="perp-top"><img src="${ico(m.coin)}" alt="" onerror="${icoErr}"><b>${esc(m.coin)}</b><span class="lev">max ${m.maxLev}x</span></div><div class="perp-px"><b>$${px(m.mark)}</b><span class="${m.change24h >= 0 ? 'up' : 'dn'}">${pct(m.change24h)}</span></div><canvas width="300" height="60"></canvas><div class="perp-acts"><button data-side="long">+ LONG</button><button data-side="short">+ SHORT</button></div></div>`).join('');
    const io = new IntersectionObserver(es => es.forEach(en => { if (!en.isIntersecting) return; io.unobserve(en.target); HB.candles(en.target.dataset.c).then(d => spark($('canvas', en.target), d)).catch(() => { }); }), { rootMargin: '200px' });
    $$('.perp', g).forEach(el => io.observe(el));
  }
  function spark(cv, d) {
    if (!cv || !d || d.length < 2) return; const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth || 200, h = cv.clientHeight || 46;
    cv.width = w * dpr; cv.height = h * dpr; const x = cv.getContext('2d'); x.scale(dpr, dpr);
    const v = d.map(k => k.c), lo = Math.min(...v), hi = Math.max(...v), up = v[v.length - 1] >= v[0], col = up ? '#97FCE4' : '#ED7088';
    const P = i => [i / (v.length - 1) * w, h - 4 - (v[i] - lo) / ((hi - lo) || 1) * (h - 8)];
    x.fillStyle = 'rgba(151,252,228,.07)'; for (let yy = 2; yy < h; yy += 5) for (let xx = 2; xx < w; xx += 5) { x.beginPath(); x.arc(xx, yy, .9, 0, 7); x.fill(); }
    x.beginPath(); v.forEach((_, i) => { const [a, b] = P(i); i ? x.lineTo(a, b) : x.moveTo(a, b); }); x.strokeStyle = col; x.lineWidth = 1.6; x.lineJoin = 'round'; x.stroke();
    const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, up ? 'rgba(151,252,228,.22)' : 'rgba(237,112,136,.2)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.lineTo(w, h); x.lineTo(0, h); x.closePath(); x.fillStyle = gr; x.fill();
  }
  $('#perpQ').addEventListener('input', e => { perpQ = e.target.value.trim().toLowerCase(); paintPerps(); });
  $('#perpSort').addEventListener('click', e => { const b = e.target.closest('button[data-s]'); if (!b) return; perpSort = b.dataset.s; $$('#perpSort button').forEach(x => x.classList.toggle('on', x === b)); paintPerps(); });
  $('#perpGrid').addEventListener('click', e => {
    const b = e.target.closest('button[data-side]'); if (!b) return; const coin = b.closest('.perp').dataset.c;
    let L = []; try { L = JSON.parse(sessionStorage.getItem('ak:lineup') || '[]'); } catch (_) { }
    if (!Array.isArray(L)) L = []; if (L.length >= 10) { toast('A lineup holds ten perps.'); return; }
    if (!L.some(l => l.coin === coin)) L.push({ coin, side: b.dataset.side, lev: Math.min(3, maxLevOf(coin)) });
    try { sessionStorage.setItem('ak:lineup', JSON.stringify(L)); } catch (_) { }
    toast(`${coin} ${b.dataset.side} added to your lineup`); go('/launch');
  });

  // ---------------- rules (numbers from the live config)
  function paintRules() {
    const c = CFG || {}, r = c.round || {}, share = c.treasuryShareBps != null ? c.treasuryShareBps / 100 : null;
    const v = (x, s) => x == null ? '…' : esc(String(x)) + (s || '');
    const R = [
      ['1.1', 'What is linked?', `Up to ten Hyperliquid perps per coin, picked at launch and written into the coin's contract. Each link is a market, a side (long or short) and a leverage from 1x to 10x, never above what the market allows.`],
      ['1.2', 'Where does the money come from?', `Only from the coin's trading fees. Every trade in its Uniswap v3 pool on Elysium pays 1%. Of the HYPE side, ${share == null ? '…' : 100 - share}% goes to the coin's own wallet and ${v(share, '%')} to the Afterkick treasury. Fees paid in the coin itself go to the drops. Nobody deposits into the positions.`],
      ['1.3', 'Who runs the positions?', `Afterkick's engine. Each coin has its own wallet, which is also its Hyperliquid account, and Afterkick's server holds its key. Once the wallet holds ${v(c.bridgeMinHype)} HYPE of fees, they move to Hyperliquid through Relay.`],
      ['2.1', 'How does a round play?', `A round opens once the account holds $${v(r.minUsd)}. It puts up to $${v(r.maxUsd)} of margin, isolated, on the next perp in the lineup, with a take-profit at +${v(r.tpRoe)}% and a stop at −${v(r.slRoe)}% of margin. After ${v(r.hours)} hours it closes at the market.`],
      ['2.2', 'What counts as a win?', `A round that closes in profit after Hyperliquid's trading fees and funding. The profit goes back to Elysium through Relay, buys the coin, and gets dropped. Wins under $${v(c.winMinUsd)} are saved up and go together once they reach $${v(c.winMinUsd)}. A loss ends the round and the next perp is up.`],
      ['2.3', 'Who gets the drops?', `Wallets that bought at least ${v(c.dropMinBuyHype)} HYPE of any coin on Elysium's Uniswap v3 pools in the last ${v(c.dropWindowH)} hours, sending the trade themselves, and don't hold this coin. Up to ${v(c.dropMax)} of them, picked at random, get equal slices; one drop per wallet per coin. Contracts, opted-out wallets and wallets with more than ${v(c.botMaxSwaps)} swaps in the window are skipped. Nobody claims anything.`],
      ['3.1', 'Is the liquidity locked?', `Yes. The launcher holds every coin's liquidity position and has no function that removes liquidity or moves the position. Anyone can call collect() to pay out the fees. <a href="/proof" data-link>See the contracts.</a>`],
      ['3.2', 'What does a launch cost?', `${v(c.launchFee)} HYPE to the treasury, plus gas. An optional first buy of up to ${v(c.maxFirstBuy)} HYPE lands in the same transaction, before anyone else can buy. The coin starts at a value of about ${c.startFdvHype ? Math.round(c.startFdvHype) : '…'} HYPE.`],
      ['3.3', 'Is profit guaranteed?', `No. Perps move both ways and leverage cuts both ways. Relay and Hyperliquid are outside services. Every round is on the board, wins and losses alike, with its transactions.`],
      ['3.4', 'Can I opt out of drops?', `Yes. Connect the wallet in the wallet check above and switch drops off. You sign a message; nothing is sent.`]
    ];
    $('#rulebook').innerHTML = R.map(([b, h, p]) => `<div class="rule"><b>${b}</b><h3>${h}</h3><p>${p}</p></div>`).join('');
  }

  // ---------------- reach (lookup) + opt-out
  $('#reachForm').addEventListener('submit', async e => {
    e.preventDefault(); const w = $('#reachIn').value.trim(), out = $('#reachOut');
    if (!ADDR.test(w)) { out.innerHTML = '<p>That is not an Elysium (0x…) address.</p>'; return; }
    out.innerHTML = '<p>Checking…</p>';
    try {
      const r = await HB.lookup(w), L = r.reached || [];
      out.innerHTML = (r.optedOut ? '<p>Drops are switched off for this wallet.</p>' : '') + (L.length
        ? L.map(d => `<div class="hit"><img src="${esc(d.image || '/assets/brand/mark-64.png')}" alt="" onerror="this.onerror=null;this.src='/assets/brand/mark-64.png'"><div><b>${num(d.amount)} $${esc(d.symbol)}</b> dropped here <span style="color:var(--faint)">${ago(d.at)} ago</span> <a class="pl" href="${txUrl(d.tx)}" target="_blank" rel="noopener">tx</a></div></div>`).join('')
        : `<p>Not yet. ${r.activeTrader ? 'This wallet is on the list of recent Elysium traders, so the next win of a coin it doesn\'t hold may reach it.' : 'Buy anything on Elysium\'s Uniswap pools and the next win of a coin you don\'t hold may reach you.'}</p>`);
    } catch (err) { out.innerHTML = '<p>' + esc(err.message || 'The check did not answer.') + '</p>'; }
  });
  $('#optBtn').addEventListener('click', async () => {
    if (!HB.address) { await pickWallet(); if (!HB.address) return; }
    if (!confirm('Switch Afterkick drops off for ' + short(HB.address) + '? You sign a message, nothing is sent.')) return;
    try { await HB.optOut(); toast('Drops are off for this wallet'); } catch (err) { toast(err.code === 'rejected' ? 'Cancelled in the wallet' : err.message || 'That did not go through'); }
  });

  function setupReveal() {
    const els = $$('.sec-head, .match, .perp-grid, .reach-card, .rule, .foot-word, .pbp'); els.forEach(el => el.classList.add('rv'));
    const io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -8% 0px' });
    els.forEach(el => io.observe(el)); setTimeout(() => $$('.rv').forEach(el => el.classList.add('in')), 4000);
  }

  // ================================================================ LAUNCH
  let LINEUP = [], imgFile = null, firstBuy = 0, lnBall = null;
  function initLaunch() {
    try { const s = JSON.parse(sessionStorage.getItem('ak:lineup') || 'null'); if (Array.isArray(s) && s.length) { LINEUP = s.slice(0, 10); sessionStorage.removeItem('ak:lineup'); } } catch (_) { }
    if (!launchReady) {
      launchReady = true;
      markets().then(() => { LINEUP.forEach(l => { l.lev = Math.min(l.lev, maxLevOf(l.coin)); }); paintPick(); paintLineup(); });
      $('#pickQ').addEventListener('input', paintPick);
      $('#pickList').addEventListener('click', e => { const b = e.target.closest('button[data-c]'); if (b) addLink(b.dataset.c); });
      $('#lineup').addEventListener('click', onLineupClick);
      const drop = $('#imgDrop');
      $('#imgIn').addEventListener('change', e => setImg(e.target.files && e.target.files[0]));
      drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
      drop.addEventListener('dragleave', () => drop.classList.remove('over'));
      drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); setImg(e.dataTransfer.files && e.dataTransfer.files[0]); });
      ['#fName', '#fSym', '#fDesc'].forEach(s => $(s).addEventListener('input', () => { if (s === '#fSym') { const v = $(s).value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10); if (v !== $(s).value) $(s).value = v; } paintPreview(); validateLaunch(); }));
      $('#buySeg').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b) return; firstBuy = +b.dataset.v; $$('#buySeg button').forEach(x => x.classList.toggle('on', x === b)); validateLaunch(); });
      $('#lnForm').addEventListener('submit', e => { e.preventDefault(); launch(); });
    }
    if (CFG && CFG.maxFirstBuy != null) $$('#buySeg button').forEach(b => { b.disabled = +b.dataset.v > CFG.maxFirstBuy; });
    paintLineup(); paintPick(); paintPreview(); validateLaunch();
    if (!lnBall && window.HBRoll && window.innerWidth > 980) lnBall = window.HBRoll.idle($('#lnBallCv'), 7);
  }
  function setImg(f) {
    if (!f) return; if (!/^image\/(png|jpeg|gif|webp)$/.test(f.type)) { toast('Use a PNG, JPG, GIF or WebP image'); return; }
    imgFile = f; const u = URL.createObjectURL(f), p = $('#imgPrev'); p.src = u; p.hidden = false; $('#imgDrop em').hidden = true;
    $('#pvImg').innerHTML = `<img src="${u}" alt="">`; validateLaunch();
  }
  function addLink(coin) {
    if (LINEUP.length >= 10) { toast('A lineup holds ten perps.'); return; }
    LINEUP.push({ coin, side: 'long', lev: Math.min(3, maxLevOf(coin)) }); $('#pickQ').value = ''; paintLineup(); paintPick(); if (lnBall) lnBall.spin(12);
  }
  function onLineupClick(e) {
    const li = e.target.closest('li[data-i]'), b = e.target.closest('button'); if (!li || !b) return;
    const i = +li.dataset.i, l = LINEUP[i], a = b.dataset.a;
    if (a === 'long' || a === 'short') l.side = a;
    if (a === 'up' && i > 0) LINEUP.splice(i - 1, 0, LINEUP.splice(i, 1)[0]);
    if (a === 'down' && i < LINEUP.length - 1) LINEUP.splice(i + 1, 0, LINEUP.splice(i, 1)[0]);
    if (a === 'x') LINEUP.splice(i, 1);
    if (a === '+') l.lev = Math.min(maxLevOf(l.coin), l.lev + 1);
    if (a === '-') l.lev = Math.max(1, l.lev - 1);
    paintLineup(); paintPick();
  }
  function paintLineup() {
    $('#lineup').innerHTML = LINEUP.map((l, i) => { const m = MKBY.get(l.coin) || {}; return `<li class="lnk" data-i="${i}"><span class="jersey"><span>${i + 1}</span></span><img class="cico" src="${ico(l.coin)}" alt="" onerror="${icoErr}"><span class="nm"><b>${esc(l.coin)}</b><span>${m.mark ? '$' + px(m.mark) : 'Hyperliquid'}${m.maxLev ? ' · max ' + m.maxLev + 'x' : ''}</span></span><span class="sidesw"><button type="button" data-a="long" class="l ${l.side === 'long' ? 'on' : ''}">LONG</button><button type="button" data-a="short" class="s ${l.side === 'short' ? 'on' : ''}">SHORT</button></span><span class="levsw"><button type="button" data-a="-" aria-label="Less leverage">−</button><b>${l.lev}x</b><button type="button" data-a="+" aria-label="More leverage">+</button></span><span class="mv"><button type="button" data-a="up" aria-label="Move up">↑</button><button type="button" data-a="down" aria-label="Move down">↓</button><button type="button" data-a="x" aria-label="Remove">✕</button></span></li>`; }).join('');
    $('#lnCount').textContent = LINEUP.length + ' / 10'; paintPreview(); validateLaunch();
  }
  function paintPick() {
    const q = ($('#pickQ').value || '').trim().toLowerCase(), have = new Set(LINEUP.map(l => l.coin));
    let L = MK.filter(m => !have.has(m.coin)); if (q) L = L.filter(m => m.coin.toLowerCase().includes(q));
    $('#pickList').innerHTML = L.slice(0, q ? 30 : 16).map(m => `<button type="button" data-c="${esc(m.coin)}"><img src="${ico(m.coin)}" alt="" onerror="${icoErr}">${esc(m.coin)}<span>$${px(m.mark)}</span></button>`).join('') || `<span style="color:var(--faint);font-size:13px">${MK.length ? 'No market by that name.' : 'Loading Hyperliquid markets…'}</span>`;
  }
  function paintPreview() {
    const sym = $('#fSym').value || 'TICKER'; $('#pvSym').textContent = '$' + sym; $('#pvName').textContent = $('#fName').value || 'Your coin';
    $('#pvLineup').innerHTML = LINEUP.map((l, i) => `<li class="${i === 0 ? 'first' : ''}"><i>${i + 1}</i><img src="${ico(l.coin)}" alt="" onerror="${icoErr}"><span>${esc(l.coin)}</span><span class="side ${l.side}" style="font-size:10.5px;padding:3px 7px">${l.side === 'long' ? 'L' : 'S'} ${l.lev}x</span></li>`).join('');
    $('#pvFoot').innerHTML = LINEUP.length ? `Round 1 opens <b>${esc(LINEUP[0].coin)} ${LINEUP[0].side} ${LINEUP[0].lev}x</b>${LINEUP.length > 1 ? `, then ${LINEUP.slice(1).map(l => esc(l.coin)).join(' → ')}` : ''}. Every win drops $${esc(sym)} to new traders.` : 'Add perps to see the order they open in.';
  }
  function problems() {
    const p = [], sym = $('#fSym').value;
    if (!$('#fName').value.trim()) p.push('Give the coin a name.');
    if (!/^[A-Z0-9]{1,10}$/.test(sym)) p.push('The ticker needs 1 to 10 letters or digits.');
    if (!imgFile) p.push('Add a coin image.');
    if (!LINEUP.length) p.push('Link at least one perp.');
    return p;
  }
  function validateLaunch() {
    if (!launchReady) return; const sym = $('#fSym').value || 'TICKER', p = problems(), btn = $('#lnBtn');
    const open = CFG && CFG.live;
    btn.textContent = !open ? 'Launches open soon' : HB.address ? `Launch $${sym}` : 'Connect a wallet to launch';
    btn.disabled = !open;
    const soon = $('#lnSoon'); if (soon) soon.hidden = !!open;
    const fee = CFG && CFG.launchFee != null ? CFG.launchFee : null;
    $('#lnSum').innerHTML = `Launch: <b>${fee != null ? fee + ' HYPE' : 'the launch fee'}</b>${firstBuy ? ` + <b>${firstBuy} HYPE</b> first buy` : ''} + gas, on Elysium. ${LINEUP.length ? `Lineup: <b>${LINEUP.map(l => esc(l.coin) + ' ' + (l.side === 'long' ? 'L' : 'S') + l.lev + 'x').join(' · ')}</b>.` : ''}`;
    $('#lnErr').textContent = p.length && (imgFile || $('#fName').value || $('#fSym').value || LINEUP.length) ? p[0] : '';
  }
  const STEP_TXT = { resize: 'Preparing the image', prepare: 'Checking the team sheet', sign: 'Sign in your wallet', confirm: 'Confirming on Elysium', done: 'Kick-off' };
  async function launch() {
    if (!CFG || !CFG.live) { toast('Launches are not open yet.'); return; }
    if (!HB.address) { await pickWallet(); if (!HB.address) return; }
    const p = problems(); if (p.length) { $('#lnErr').textContent = p[0]; return; }
    const sym = $('#fSym').value, keys = Object.keys(STEP_TXT);
    $('#stTitle').textContent = `Rolling out $${sym}`; $('#stDone').innerHTML = ''; $('#stList').innerHTML = keys.map(k => `<li data-k="${k}">${STEP_TXT[k]}</li>`).join(''); $('#steps').hidden = false;
    const onStep = k => { const i = keys.indexOf(k); if (i < 0) return; $$('#stList li').forEach((li, j) => { li.className = j < i ? 'ok' : j === i ? (k === 'done' ? 'ok' : 'on') : ''; }); };
    try {
      const r = await HB.launch({ image: imgFile, name: $('#fName').value.trim(), symbol: sym, description: $('#fDesc').value.trim(), twitter: $('#fX').value.trim(), telegram: $('#fTg').value.trim(), website: $('#fWeb').value.trim(), firstBuy, lineup: LINEUP.map(l => ({ coin: l.coin, side: l.side, lev: l.lev })) }, onStep);
      $$('#stList li').forEach(li => (li.className = 'ok'));
      const site = (CFG && CFG.site) || location.origin, xh = CFG && CFG.x;
      const text = `$${sym} just kicked off on ${xh ? '@' + xh : 'Afterkick'}. Lineup: ${LINEUP.map(l => l.coin + ' ' + l.side + ' ' + l.lev + 'x').join(', ')}. Every win rolls the ball.`;
      $('#stDone').innerHTML = `<div class="big">$${esc(sym)} is live</div><p>Round 1 opens ${esc(LINEUP[0].coin)} once its fees reach $${esc(CFG.round.minUsd)} on Hyperliquid. <a class="pl" href="${txUrl(r.tx)}" target="_blank" rel="noopener">launch tx</a></p><div class="acts"><a class="btn btn-go" href="/coin/${esc(r.token)}" data-link id="stView">See the coin</a><a class="btn btn-line" target="_blank" rel="noopener" href="https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(site + '/coin/' + r.token)}">Share on X</a></div>`;
      $('#stView').addEventListener('click', () => { $('#steps').hidden = true; });
    } catch (err) {
      const code = err && err.code;
      const msg = code === 'rejected' ? 'You cancelled in the wallet. Nothing was sent.' : (err && err.message) || 'Something went wrong. Nothing was charged.';
      $('#stDone').innerHTML = `<p class="err">${esc(msg)}</p>${err && err.tx ? `<p><a class="pl" href="${txUrl(err.tx)}" target="_blank" rel="noopener">See the transaction</a></p>` : ''}`;
      if (err && err.field === 'image') toast('Check the image');
    }
  }
  $('#stClose').addEventListener('click', () => { $('#steps').hidden = true; });

  // ================================================================ COIN
  let CUR = null, tradeSide = 'buy';
  async function showCoin(token, refresh) {
    const box = $('#coinView');
    if (!refresh) box.innerHTML = '<p style="padding-top:60px;color:var(--faint)">Loading the ball…</p>';
    let r; try { r = await HB.coin(token); } catch (err) {
      if (!refresh) box.innerHTML = `<div style="padding-top:60px"><h1>${err.code === 'notFound' ? 'Coin not found' : 'The coin did not load'}</h1><p style="color:var(--dim);margin-top:12px">${err.code === 'notFound' ? 'No Afterkick coin at this address.' : esc(err.message)} <a data-link href="/" style="color:var(--mint)">Back to the pitch</a>.</p></div>`;
      return;
    }
    await markets();
    const c = r.coin, log = r.log || []; CUR = c;
    const keepAmt = refresh && $('#tdAmt') ? $('#tdAmt').value : '';
    const L = c.lineup || [];
    const posRow = (l, i) => {
      const open = c.leg && c.leg.i === i ? c.leg : null, lastHere = (c.legs || []).find(x => x.i === i), m = MKBY.get(l.coin) || {};
      const st = open ? 'in play' : i === c.turn ? 'up next' : lastHere ? (lastHere.status === 'won' ? 'won last' : 'out last') : 'on deck';
      const roe = open ? open.roe : lastHere ? lastHere.roe : null;
      return `<div class="pos ${open ? 'on' : ''}"><span class="jersey" style="width:30px;height:28px;font-size:14px"><span>${i + 1}</span></span><img class="cico" src="${ico(l.coin)}" alt="" onerror="${icoErr}"><span><b>${esc(l.coin)}</b> <span class="side ${l.side}" style="font-size:10.5px;padding:3px 7px">${l.side.toUpperCase()} ${l.lev}x</span><br><span class="mono" style="font-size:12px;color:var(--faint)">${open ? `entry $${px(open.entry)} · TP $${px(open.tp)} · stop $${px(open.sl)} · ends ${hhmm(open.until)}` : 'mark $' + px(m.mark)}</span></span><span class="st ${st.startsWith('won') ? 'up' : st.startsWith('out') ? 'dn' : ''}">${esc(st.toUpperCase())}</span><span class="pn ${roe > 0 ? 'up' : roe < 0 ? 'dn' : ''}">${roe != null ? pct(roe) : '—'}</span></div>`;
    };
    const pr = c.price;
    box.innerHTML = `<div class="c-head"><img src="${esc(c.image || '/assets/brand/mark-128.png')}" alt="" onerror="this.onerror=null;this.src='/assets/brand/mark-128.png'"><div><p class="lower" style="margin-bottom:10px"><span class="lower-tag live"><i></i>LIVE</span><span>${c.leg ? 'Round ' + (c.rounds + 1) + ' in play' : c.rounds ? c.rounds + ' rounds · ' + c.wins + ' won' : 'Waiting for round 1'}</span></p><h1>$${esc(c.symbol)}</h1><div style="color:var(--dim)">${esc(c.name)}${c.description ? ' · ' + esc(c.description) : ''}</div><button class="ca" id="cCa" type="button">${esc(c.token)}</button></div><div class="c-links"><a class="btn btn-line" target="_blank" rel="noopener" href="${addrUrl(c.token)}">Explorer</a>${['x', 'telegram', 'website'].filter(k => c.links[k]).map(k => `<a class="btn btn-line" target="_blank" rel="noopener nofollow" href="${esc(c.links[k])}">${k === 'x' ? 'X' : k === 'telegram' ? 'Telegram' : 'Site'}</a>`).join('')}</div></div>
      <div class="c-stats"><div><span>Price</span><b>${pr && pr.usd ? '$' + px(pr.usd) : pr ? num(pr.hype) + ' HYPE' : '—'}</b></div><div><span>Market cap</span><b>${pr && pr.mcapUsd ? usd(pr.mcapUsd) : '—'}</b></div><div><span>Bankroll on Hyperliquid</span><b>${c.bankroll != null ? usd(c.bankroll) : '—'}</b></div><div><span>Wallets reached</span><b>${Number(c.reached || 0).toLocaleString()}</b></div></div>
      ${c.wait ? `<p class="c-wait">${esc(c.wait)}</p>` : ''}
      <div class="c-grid"><div><div class="c-card"><h3>Lineup</h3>${L.map(posRow).join('')}</div>
        <div class="c-card"><h3>Its accounts</h3><p class="mono acc">Coin wallet and Hyperliquid account: <a href="${hlAddr(c.feeWallet)}" target="_blank" rel="noopener">${short(c.feeWallet)}</a> · <a href="${addrUrl(c.feeWallet)}" target="_blank" rel="noopener">on Elysium</a><br>Pool: <a href="${addrUrl(c.pool)}" target="_blank" rel="noopener">${short(c.pool)}</a> · Launch: <a href="${txUrl(c.launchTx)}" target="_blank" rel="noopener">tx</a> · Creator: <a href="${addrUrl(c.creator)}" target="_blank" rel="noopener">${short(c.creator)}</a></p></div></div>
        <div><div class="c-card trade" id="trade"></div>
        <div class="c-card"><h3>Rounds</h3><ol class="rd-log">${log.length ? log.filter(e => e.kind !== 'note' || Date.now() - e.at < 864e5).slice(0, 80).map(e => `<li><time>${hhmm(e.at)}</time><span>${feedLine({ ...e, symbol: c.symbol })} ${proofLink(e)}</span></li>`).join('') : '<li>No rounds yet. The first one opens when fees are in play.</li>'}</ol></div></div></div>`;
    $('#cCa').onclick = () => copy(c.token, 'Contract address');
    paintTrade(keepAmt);
  }
  function paintTrade(keep) {
    const el = $('#trade'); if (!el || !CUR) return;
    el.innerHTML = `<h3>Trade $${esc(CUR.symbol)}</h3><div class="seg wide" id="tdSide"><button type="button" data-s="buy" class="${tradeSide === 'buy' ? 'on' : ''}">Buy</button><button type="button" data-s="sell" class="${tradeSide === 'sell' ? 'on' : ''}">Sell</button></div>
      <label class="fld"><span>${tradeSide === 'buy' ? 'HYPE to spend' : '$' + esc(CUR.symbol) + ' to sell'} <em id="tdBal"></em></span><input id="tdAmt" inputmode="decimal" placeholder="0.0" value="${esc(keep || '')}"></label>
      <p class="td-q" id="tdQ">Uniswap v3 on Elysium · 1% pool fee · 3% price limit</p>
      <button class="btn btn-go" id="tdGo" type="button">${HB.address ? (tradeSide === 'buy' ? 'Buy' : 'Sell') : 'Connect a wallet'}</button>`;
    $('#tdSide').onclick = e => { const b = e.target.closest('button[data-s]'); if (!b) return; tradeSide = b.dataset.s; paintTrade(''); };
    let qt = 0;
    $('#tdAmt').oninput = () => { clearTimeout(qt); qt = setTimeout(tdQuote, 350); };
    $('#tdGo').onclick = tdGo;
    HB.balance(tradeSide === 'buy' ? null : CUR.token).then(b => { if (b != null && $('#tdBal')) { $('#tdBal').innerHTML = `<button type="button" class="linkbtn" id="tdMax">balance ${num(b, 4)}</button>`; $('#tdMax').onclick = () => { $('#tdAmt').value = String(tradeSide === 'buy' ? Math.max(0, b - 0.01).toFixed(4) : b); tdQuote(); }; } });
    if (keep) tdQuote();
  }
  async function tdQuote() {
    const a = $('#tdAmt').value.trim(), q = $('#tdQ'); if (!(+a > 0)) { q.textContent = 'Uniswap v3 on Elysium · 1% pool fee · 3% price limit'; return; }
    try { const r = await HB.quote(CUR.token, tradeSide, a); q.innerHTML = `You get about <b>${num(r.out, 4)} ${tradeSide === 'buy' ? '$' + esc(CUR.symbol) : 'HYPE'}</b> (at least ${num(r.min, 4)})`; }
    catch (err) { q.textContent = err.message || 'No quote right now.'; }
  }
  async function tdGo() {
    if (!HB.address) { await pickWallet(); return; }
    const a = $('#tdAmt').value.trim(); if (!(+a > 0)) { toast('Enter an amount'); return; }
    const b = $('#tdGo'); b.disabled = true;
    try {
      const r = await HB.trade(CUR.token, tradeSide, a, s => { b.textContent = s === 'approve' ? 'Approve in wallet…' : s === 'swap' ? 'Confirm in wallet…' : 'Confirming…'; });
      toast('Done. ' + (tradeSide === 'buy' ? 'Bought' : 'Sold') + '.'); $('#tdQ').innerHTML = `Done. <a class="pl" href="${txUrl(r.tx)}" target="_blank" rel="noopener">tx</a>`; $('#tdAmt').value = '';
    } catch (err) { toast(err.code === 'rejected' ? 'Cancelled in the wallet' : err.message || 'The trade did not go through'); }
    b.disabled = false; b.textContent = tradeSide === 'buy' ? 'Buy' : 'Sell';
  }

  // ================================================================ PROOF
  async function showProof() {
    runLive();
    const c = CFG || await config(), ct = (c && c.contracts) || {};
    const row = (k, a, note) => a ? `<p class="mono acc"><b>${esc(k)}</b> <a href="${addrUrl(a)}" target="_blank" rel="noopener">${esc(a)}</a>${note ? ' · ' + note : ''}</p>` : `<p class="mono acc"><b>${esc(k)}</b> not deployed yet</p>`;
    $('#pfContracts').innerHTML = row('AfterkickLauncher', ct.launcher, '<a href="/source/AfterkickLauncher.sol" target="_blank">source</a> · <a href="/source/build.json" target="_blank">build</a>') + row('Treasury', c && c.treasury) + row('Uniswap v3 factory', ct.factory) + row('Position manager', ct.positions) + row('SwapRouter02', ct.router) + row('WHYPE', ct.whype)
      + `<p class="fine">Source: <a href="/source/AfterkickToken.sol" target="_blank">AfterkickToken.sol</a> · <a href="/source/solc-input.json" target="_blank">exact compiler input</a>${c && c.repo ? ` · <a href="${esc(c.repo)}" target="_blank" rel="noopener">repository</a>` : ''}. Rebuild with the compiler in build.json and compare the runtime hash with the deployed code.</p>`;
    try {
      const ev = await HB.proof();
      $('#pfEvents').innerHTML = ev.length ? ev.slice(0, 200).map(e => `<li><time>${new Date(e.at).toISOString().slice(0, 16).replace('T', ' ')}</time><span>${feedLine(e)} ${proofLink(e)}${e.outTx ? ` <a class="pl" href="${txUrl(e.outTx)}" target="_blank" rel="noopener">${e.kind === 'fees' ? 'hl' : 'tx'}</a>` : ''}</span></li>`).join('') : '<li>Nothing yet. The first launch starts the record.</li>';
    } catch (err) { $('#pfEvents').innerHTML = '<li>' + esc(err.message) + '</li>'; }
  }
  async function runLive() {
    const el = $('#pfLive'); el.innerHTML = '<p class="dim">Running…</p>';
    try {
      const r = await HB.live();
      el.innerHTML = r.checks.map(k => `<details class="lc ${k.ok ? 'ok' : 'no'}"><summary><b>${k.ok ? 'OK' : 'NO'}</b> ${esc(k.name)} <span>${k.ms} ms</span></summary><pre>${esc(JSON.stringify(k.ok ? k.result : k.error, null, 2))}</pre></details>`).join('') + `<p class="fine">Checked ${new Date(r.at).toLocaleTimeString()}. Results are cached for 30 seconds.</p>`;
    } catch (err) { el.innerHTML = '<p>' + esc(err.message) + '</p>'; }
  }
  $('#pfRerun').addEventListener('click', runLive);

  // ================================================================ boot
  route();
  paintTick(); setInterval(() => { if (views.home.hidden) paintTick(); }, 30000);
  config().then(() => { paintNotice(); paintCa(); paintFoot(); paintRules(); if (homeReady) loadBoard(); validateLaunch(); if (!views.proof.hidden) showProof(); });
  HB.ready.then(paintWallet).catch(() => { });
  HB.on('change', paintWallet); HB.on('coins', () => { if (homeReady) loadBoard(); });
  HB.resume().then(r => { if (r) toast('Your launch went through: $' + r.token.slice(0, 8)); }).catch(() => { });
})();
