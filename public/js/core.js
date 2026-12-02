/* Afterkick core: EVM wallets (EIP-6963 discovery, window.ethereum fallback) on Elysium, the public data API, launches,
 * trades and opt-outs. Plain script, no build step. Attaches window.HB. Every error is an HB.Error with .code:
 * needWallet, noWallet (+ .links), rejected, wrongChain, funds, invalid (+ .field), network, rate, launch, notFound.
 * The wallet signs every transaction; the server never holds a user's key. */
(function () {
  'use strict';
  if (window.HB) return;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (_) { return d; } },
    set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (_) { } }
  };
  class HBError extends Error { constructor(code, message, extra) { super(message); this.name = 'HBError'; this.code = code; if (extra) Object.assign(this, extra); } }
  const fail = (code, message, extra) => { throw new HBError(code, message, extra); };
  const msgOf = e => String((e && (e.shortMessage || e.message || e.error)) || e || 'unknown error').slice(0, 200);
  const isReject = e => !!e && (e.code === 4001 || e.code === 'ACTION_REJECTED' || /reject|denied|cancel|declin/i.test(msgOf(e)));
  const ADDR = /^0x[0-9a-fA-F]{40}$/;

  // ---------------------------------------------------------------- server calls
  async function api(path, opt) {
    opt = Object.assign({ credentials: 'same-origin', cache: 'no-store' }, opt || {});
    let r; try { r = await fetch(path, opt); } catch (_) { return { ok: false, status: 0, j: { error: 'The connection dropped. Check your internet and try again.' } }; }
    let j = {}; try { j = await r.json(); } catch (_) { }
    return { ok: r.ok, status: r.status, j: j || {} };
  }
  const post = (path, body) => api(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
  const httpFail = (r, code, text) => fail(r.status === 0 ? 'network' : r.status === 429 ? 'rate' : r.status === 404 ? 'notFound' : r.status === 402 ? 'funds' : code, r.j.error || text, r.j.field ? { field: r.j.field } : undefined);
  let CFG = null, CFG_AT = 0;
  async function config(force) {
    if (CFG && !force && Date.now() - CFG_AT < 60000) return CFG;
    const r = await api('/api/config'); if (!r.ok) httpFail(r, 'network', 'The site did not answer. Try again in a moment.');
    CFG = r.j; CFG_AT = Date.now(); return CFG;
  }

  // ---------------------------------------------------------------- wallets
  const W = { list: [], prov: null, info: null, address: null, chainId: null, subs: { change: new Set(), wallets: new Set(), coins: new Set() } };
  const emit = (ev, v) => W.subs[ev].forEach(fn => { try { fn(v); } catch (_) { } });
  window.addEventListener('eip6963:announceProvider', e => {
    const d = e.detail; if (!d || !d.provider || !d.info) return;
    if (W.list.some(x => x.info.uuid === d.info.uuid || x.info.rdns === d.info.rdns)) return;
    W.list.push(d); emit('wallets', wallets()); autoConnect();
  });
  try { window.dispatchEvent(new Event('eip6963:requestProvider')); } catch (_) { }
  function wallets() {
    const L = W.list.map(d => ({ id: d.info.uuid, name: d.info.name, icon: d.info.icon, rdns: d.info.rdns }));
    if (!L.length && window.ethereum) L.push({ id: 'injected', name: window.ethereum.isMetaMask ? 'MetaMask' : window.ethereum.isRabby ? 'Rabby' : 'Browser wallet', icon: '' });
    return L;
  }
  const provOf = id => { const d = W.list.find(x => x.info.uuid === id); return d ? { prov: d.provider, info: d.info } : id === 'injected' && window.ethereum ? { prov: window.ethereum, info: { name: 'Browser wallet', rdns: 'injected', uuid: 'injected' } } : null; };
  function setAddr(a) {
    const prev = W.address; W.address = a ? a : null;
    LS.set('ak:wallet', W.address ? { addr: W.address, rdns: W.info && W.info.rdns } : null);
    if (prev !== W.address) emit('change', W.address);
  }
  function listen() {
    const p = W.prov; if (!p || !p.on || p.__ak) return; p.__ak = true;
    p.on('accountsChanged', a => { if (p !== W.prov) return; setAddr(a && a[0] ? a[0] : null); });
    p.on('chainChanged', c => { if (p !== W.prov) return; W.chainId = parseInt(c, 16); emit('change', W.address); });
  }
  const links = () => {
    const here = location.host + location.pathname;
    return [{ label: 'Open in MetaMask', url: 'https://metamask.app.link/dapp/' + here }, { label: 'Get Rabby', url: 'https://rabby.io' }, { label: 'Get MetaMask', url: 'https://metamask.io/download/' }];
  };
  async function connect(id) {
    const list = wallets(); if (!list.length) fail('noWallet', 'No EVM wallet found in this browser. Install Rabby or MetaMask, or open this page in your wallet app.', { links: links() });
    const pick = provOf(id || list[0].id); if (!pick) fail('noWallet', 'That wallet is not available in this browser.');
    try {
      const a = await pick.prov.request({ method: 'eth_requestAccounts' });
      if (!a || !a[0]) fail('noWallet', 'The wallet did not share an account.');
      W.prov = pick.prov; W.info = pick.info; W.chainId = parseInt(await pick.prov.request({ method: 'eth_chainId' }), 16);
      listen(); setAddr(a[0]);
    } catch (e) { if (e instanceof HBError) throw e; if (isReject(e)) fail('rejected', 'You cancelled in the wallet.'); fail('noWallet', 'The wallet did not connect: ' + msgOf(e)); }
    return W.address;
  }
  function disconnect() { W.prov = null; W.info = null; setAddr(null); }
  let tried = false;
  async function autoConnect() {             // silent: eth_accounts never opens a popup
    if (W.address || tried) return; const s = LS.get('ak:wallet', null); if (!s || !s.addr) return;
    const d = W.list.find(x => x.info.rdns === s.rdns) || (s.rdns === 'injected' && window.ethereum ? { provider: window.ethereum, info: { name: 'Browser wallet', rdns: 'injected', uuid: 'injected' } } : null);
    if (!d) return; tried = true;
    try { const a = await d.provider.request({ method: 'eth_accounts' }); if (a && a[0] && a[0].toLowerCase() === s.addr.toLowerCase()) { W.prov = d.provider; W.info = d.info; W.chainId = parseInt(await d.provider.request({ method: 'eth_chainId' }), 16); listen(); setAddr(a[0]); } } catch (_) { }
  }
  setTimeout(() => { if (!W.list.length && window.ethereum) { const s = LS.get('ak:wallet', null); if (s && s.rdns === 'injected') autoConnect(); } }, 400);

  async function ensureChain() {
    const c = await config(), want = c.chain.id, hex = '0x' + want.toString(16);
    if (!W.prov) fail('needWallet', 'Connect a wallet first.');
    const now = parseInt(await W.prov.request({ method: 'eth_chainId' }), 16); W.chainId = now;
    if (now === want) return;
    try { await W.prov.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: hex }] }); }
    catch (e) {
      if (isReject(e)) fail('rejected', 'You stayed on another network. Switch to Elysium to continue.');
      try {
        await W.prov.request({ method: 'wallet_addEthereumChain', params: [{ chainId: hex, chainName: 'Elysium', nativeCurrency: { name: 'HYPE', symbol: 'HYPE', decimals: 18 }, rpcUrls: [c.chain.rpc], blockExplorerUrls: [c.chain.explorer] }] });
      } catch (e2) { if (isReject(e2)) fail('rejected', 'You did not add Elysium to the wallet.'); fail('wrongChain', 'Switch your wallet to Elysium (chain 99901) and try again.'); }
    }
    W.chainId = parseInt(await W.prov.request({ method: 'eth_chainId' }), 16);
    if (W.chainId !== want) fail('wrongChain', 'Switch your wallet to Elysium (chain 99901) and try again.');
  }
  async function sendTx(tx) {
    await ensureChain();
    const from = W.address, params = [{ from, to: tx.to, data: tx.data, value: tx.value || '0x0' }];
    // Uniswap swaps on Elysium can need slightly more gas than eth_estimateGas says, so every transaction carries a 30%
    // margin (unused gas is not charged). If the estimate itself fails, the wallet shows its own warning.
    if (tx.gas) params[0].gas = tx.gas;
    else { try { const g = BigInt(await W.prov.request({ method: 'eth_estimateGas', params: [params[0]] })); params[0].gas = '0x' + (g * 13n / 10n).toString(16); } catch (_) { } }
    try { return await W.prov.request({ method: 'eth_sendTransaction', params }); }
    catch (e) {
      if (isReject(e)) fail('rejected', 'You cancelled in the wallet. Nothing was sent.');
      if (/insufficient/i.test(msgOf(e))) fail('funds', 'Not enough HYPE on Elysium for this and the gas.');
      fail('wallet', 'The wallet could not send it: ' + msgOf(e));
    }
  }
  async function receipt(hash, tries) {
    for (let i = 0; i < (tries || 120); i++) {
      try { const r = await W.prov.request({ method: 'eth_getTransactionReceipt', params: [hash] }); if (r) return r; } catch (_) { }
      await wait(1000);
    }
    return null;
  }
  async function signMessage(text) {
    if (!W.address) fail('needWallet', 'Connect a wallet first.');
    const hex = '0x' + Array.from(new TextEncoder().encode(text), b => b.toString(16).padStart(2, '0')).join('');   // wallets show it as text
    try { return await W.prov.request({ method: 'personal_sign', params: [hex, W.address] }); }
    catch (e) { if (isReject(e)) fail('rejected', 'You cancelled in the wallet. Nothing was signed.'); fail('wallet', 'The wallet could not sign: ' + msgOf(e)); }
  }

  // ---------------------------------------------------------------- the image: resized here so uploads stay under ~900 KB
  const MAX_SIDE = 1000, MAX_BYTES = 900 * 1024, EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' };
  const named = (b, type) => { try { return new File([b], 'coin.' + (EXT[type] || 'png'), { type }); } catch (_) { return b; } };
  const toBlob = (cv, type, q) => new Promise(res => { try { cv.toBlob(b => res(b || null), type, q); } catch (_) { res(null); } });
  async function prepImage(file) {
    const type = String(file.type || '').toLowerCase();
    if (!EXT[type]) fail('invalid', 'Use a PNG, JPG, GIF or WebP image.', { field: 'image' });
    if (type === 'image/gif') { if (file.size <= MAX_BYTES) return file; fail('invalid', 'GIFs can be up to 900 KB.', { field: 'image' }); }
    let bm; try { bm = await createImageBitmap(file); } catch (_) { fail('invalid', 'This image could not be read.', { field: 'image' }); }
    try {
      if (file.size <= MAX_BYTES && Math.max(bm.width, bm.height) <= MAX_SIDE) return file;
      for (const side of [MAX_SIDE, 800, 640, 512]) {
        const s = Math.min(1, side / Math.max(bm.width, bm.height)), w = Math.round(bm.width * s), h = Math.round(bm.height * s);
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(bm, 0, 0, w, h);
        for (const [t, q] of [['image/webp', 0.9], ['image/webp', 0.78], ['image/png'], ['image/jpeg', 0.85]]) {
          const b = await toBlob(cv, t, q); if (b && b.type === t && b.size <= MAX_BYTES) return named(b, t);
        }
      }
    } finally { try { bm.close(); } catch (_) { } }
    fail('invalid', 'This image is too large even after resizing. Try a smaller one.', { field: 'image' });
  }

  // ---------------------------------------------------------------- launch: the server prepares and checks, the wallet signs
  async function launch(f, onStep) {
    const step = (s, i) => { try { onStep && onStep(s, i || {}); } catch (_) { } };
    if (!W.address) fail('needWallet', 'Connect a wallet to launch.');
    const c = await config(true); if (!c.live) fail('launch', 'Launches are not open yet.');
    step('resize');
    const img = await prepImage(f.image);
    step('prepare');
    const fd = new FormData();
    fd.append('wallet', W.address); fd.append('image', img, img.name || 'coin.png');
    for (const k of ['name', 'symbol', 'description', 'twitter', 'telegram', 'website']) fd.append(k, f[k] || '');
    fd.append('firstBuy', String(f.firstBuy || 0)); fd.append('lineup', JSON.stringify(f.lineup || []));
    const p = await api('/api/launch/prepare', { method: 'POST', body: fd });
    if (!p.ok) httpFail(p, p.status === 400 ? 'invalid' : 'launch', 'The launch could not start. Try again.');
    step('sign', p.j);
    const hash = await sendTx(p.j);
    LS.set('ak:pending', { tx: hash, token: p.j.token, at: Date.now() });
    step('confirm', { tx: hash });
    for (let i = 0; i < 40; i++) {
      const r = await post('/api/launch/confirm', { tx: hash });
      if (r.ok && r.j.status === 'live') { LS.set('ak:pending', null); emit('coins', null); step('done', { token: r.j.token, tx: hash }); return { token: r.j.token, tx: hash }; }
      if (r.status === 400) { LS.set('ak:pending', null); fail('launch', r.j.error || 'The launch transaction failed.', { tx: hash }); }
      await wait(2500);
    }
    fail('launch', 'The launch is taking longer than usual. It is saved; this page picks it up when you come back.', { tx: hash });
  }
  async function resume() {
    const p = LS.get('ak:pending', null); if (!p || !p.tx || Date.now() - p.at > 864e5) return null;
    const r = await post('/api/launch/confirm', { tx: p.tx });
    if (r.ok && r.j.status === 'live') { LS.set('ak:pending', null); return { token: r.j.token, tx: p.tx }; }
    if (r.status === 400) LS.set('ak:pending', null);
    return null;
  }

  // ---------------------------------------------------------------- trading a coin (Uniswap v3 on Elysium)
  async function quote(token, side, amount) {
    const r = await api(`/api/trade?token=${token}&side=${side}&amount=${encodeURIComponent(amount)}&wallet=${W.address || '0x0000000000000000000000000000000000000001'}`);
    if (!r.ok) httpFail(r, 'invalid', 'No quote right now.');
    return r.j;
  }
  async function trade(token, side, amount, onStep) {
    if (!W.address) fail('needWallet', 'Connect a wallet to trade.');
    const q = await quote(token, side, amount);
    if (q.approve) { onStep && onStep('approve'); const h = await sendTx(q.approve); const rc = await receipt(h); if (!rc || rc.status !== '0x1') fail('wallet', 'The approval did not go through.'); }
    onStep && onStep('swap', q);
    const fresh = q.approve ? await quote(token, side, amount) : q;
    const h = await sendTx(fresh.tx); onStep && onStep('confirm', { tx: h });
    const rc = await receipt(h);
    if (!rc) fail('network', 'The trade was sent but not confirmed yet. Check the explorer.', { tx: h });
    if (rc.status !== '0x1') fail('wallet', 'The trade reverted on Elysium, so nothing was swapped; only gas was spent. If the price moved more than 3%, try again.', { tx: h });
    return { tx: h, out: fresh.out };
  }
  async function balance(token) {
    if (!W.address || !W.prov) return null;
    try {
      if (!token) return parseInt(await W.prov.request({ method: 'eth_getBalance', params: [W.address, 'latest'] }), 16) / 1e18;
      const data = '0x70a08231' + W.address.slice(2).toLowerCase().padStart(64, '0');
      return Number(BigInt(await W.prov.request({ method: 'eth_call', params: [{ to: token, data }, 'latest'] }))) / 1e18;
    } catch (_) { return null; }
  }

  // ---------------------------------------------------------------- data
  async function get(path, what) { const r = await api(path); if (!r.ok) httpFail(r, 'network', what + ' did not load.'); return r.j; }
  const markets = async () => (await get('/api/markets', 'The markets')).markets || [];
  const candles = async (coin, i) => (await get('/api/markets/' + encodeURIComponent(coin) + '/candles?i=' + (i || '1h'), 'The chart')).candles || [];
  let COINS_SIG = '';
  async function coins() {
    const L = (await get('/api/coins', 'The coins')).coins || [];
    const sig = L.map(c => c.token + c.rounds + c.reached + (c.leg ? c.leg.id : '')).join('|'); if (COINS_SIG && sig !== COINS_SIG) emit('coins', L); COINS_SIG = sig;
    return L;
  }
  const coin = async token => { if (!ADDR.test(String(token))) fail('invalid', 'That is not a coin address.'); return get('/api/coin/' + token, 'The coin'); };
  const feed = async () => (await get('/api/feed', 'The play-by-play')).feed || [];
  const proof = async () => (await get('/api/proof', 'The proof')).events || [];
  const live = async () => get('/api/live', 'The live check');
  async function lookup(w) { w = String(w || '').trim(); if (!ADDR.test(w)) fail('invalid', 'That is not an Elysium (0x…) address.', { field: 'wallet' }); return get('/api/lookup?wallet=' + w, 'The wallet check'); }
  async function optOut() {
    if (!W.address) fail('needWallet', 'Connect the wallet that opts out.');
    const minute = new Date().toISOString().slice(0, 16) + 'Z', msg = `Afterkick: switch drops off for ${W.address} · ${minute}`;
    const sig = await signMessage(msg), r = await post('/api/optout', { wallet: W.address, msg, sig });
    if (!r.ok) httpFail(r, 'invalid', 'The opt-out did not go through.');
    return r.j;
  }

  window.HB = Object.freeze({
    Error: HBError, config, markets, candles, coins, coin, feed, proof, live, lookup, optOut, launch, resume, quote, trade, balance,
    wallets, connect, disconnect, get address() { return W.address; }, get walletName() { return W.info ? W.info.name : ''; },
    on(ev, fn) { if (W.subs[ev]) W.subs[ev].add(fn); return () => W.subs[ev] && W.subs[ev].delete(fn); },
    ready: Promise.resolve().then(() => wait(450)).then(autoConnect)
  });
})();
