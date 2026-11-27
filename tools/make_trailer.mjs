// Renders the 30 s trailer frame by frame from the running app, through Chrome's DevTools protocol (no dependencies).
// Usage: node tools/make_trailer.mjs <frames_dir> [url]      then encode with ffmpeg (see README).
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const OUT = process.argv[2], URL_ = process.argv[3] || 'http://127.0.0.1:8791/index.html', W = 1280, H = 720, DSF = 1.5, FPS = 30, DUR = 30, PORT = 9337;   // 1280x720 CSS px at 1.5x = 1920x1080, so labels and icons read at video size
mkdirSync(OUT, { recursive: true });
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', `--remote-debugging-port=${PORT}`, `--window-size=${W},${H}`, '--hide-scrollbars', '--user-data-dir=' + OUT + '/../chrome-profile', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target; for (let i = 0; i < 40 && !target; i++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t) => t.type === 'page'); } catch (e) {} }
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pend = new Map(); ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } });
const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend.set(i, (d) => d.error ? rej(new Error(method + ': ' + d.error.message)) : res(d.result)); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expression) => { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
await cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DSF, mobile: false });
await cdp('Page.enable'); await cdp('Page.navigate', { url: URL_ });
for (let i = 0; i < 80; i++) { await sleep(250); if (await ev('!!window.__ready')) break; }
await sleep(800);

// ---- everything below runs in the page
const PAGE = () => {
  const pk = window.__pk, { view, S } = pk, [VW, VH] = pk.size();
  const SERIF = '"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif';
  const css = document.createElement('style'); css.textContent = `
    #bar,#lenses,#mini,#layers,#foot,#tip,#cityBadge,#loading{display:none!important}
    #panel{top:28px;right:36px;max-height:560px;overflow:hidden;transition:none;z-index:70}
    body:not(.tr-panel) #panel{display:none!important}
    #legend{left:auto;right:40px;top:36px;bottom:auto;transform:scale(1.25);transform-origin:top right;width:290px;z-index:70}
    #legend .src,#legend .nd{display:none}
    #tr{position:fixed;inset:0;pointer-events:none;z-index:60;font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue",Arial,sans-serif}
    #tr>div{position:absolute}
    #tr .tr-vl,#tr .tr-vr{top:0;bottom:0;width:130px}
    #tr .tr-vl{background:linear-gradient(90deg,#081820 12%,rgba(8,24,32,0))} #tr .tr-vr{background:linear-gradient(270deg,#081820 12%,rgba(8,24,32,0))}
    #tr .tr-dim{inset:0;background:radial-gradient(ellipse at center,rgba(4,14,11,.38),rgba(3,10,8,.78))}
    #tr .tr-grad{left:0;right:0;bottom:0;height:50%;background:linear-gradient(rgba(3,10,8,0),rgba(3,10,8,.9))}
    #tr .tr-cap{left:64px;bottom:52px;text-shadow:0 2px 10px rgba(0,0,0,.85)}
    #tr .tr-eb{display:flex;align-items:center;gap:11px;font-size:17.5px;font-weight:700;letter-spacing:.2em;color:#f1e7c9}
    #tr .tr-eb:before{content:"";width:32px;height:1.5px;background:#d9b662}
    #tr .tr-ti{font-family:${SERIF};font-weight:700;font-size:48px;line-height:1.12;color:#f1d892;margin:7px 0 5px;letter-spacing:.02em}
    #tr .tr-li{font-size:26px;font-weight:700;color:#fffdf4}
    #tr .tr-so{font-size:17.5px;color:#e3dcc6;margin-top:9px}
    #tr .tr-card{inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;text-shadow:0 2px 16px rgba(0,0,0,.9)}
    #tr .tr-card svg{margin-bottom:17px}
    #tr .tr-big{font-family:${SERIF};font-weight:700;font-size:83px;letter-spacing:.2em;margin-right:-.2em;color:#f1d892;line-height:1}
    #tr .tr-rule{width:80px;height:1.5px;background:#d9b662;margin:21px 0 16px;opacity:.8}
    #tr .tr-sub{font-family:${SERIF};font-style:italic;font-size:28px;color:#f3ecd8}
    #tr .tr-l3{font-size:21px;font-weight:700;color:#fffdf4;margin-top:24px} #tr .tr-l4{font-size:28px;font-weight:700;color:#fff;margin-top:12px}
    #tr .tr-chips{left:40px;top:36px;display:flex;flex-direction:column;align-items:flex-start;gap:9px}
    #tr .tr-chip{background:rgba(11,34,27,.94);border:1px solid rgba(214,178,98,.6);border-radius:30px;padding:7px 20px 8px 16px;color:#f1d892;font-family:${SERIF};font-weight:700;font-size:20px;box-shadow:0 6px 20px rgba(0,0,0,.45)}
    #tr .tr-chip small{display:block;font-family:-apple-system,Helvetica,Arial,sans-serif;font-weight:400;font-size:12px;color:#c9c3ac;margin-top:1px}
    #tr .tr-ring{width:0;height:0}
    #tr .tr-ring i{position:absolute;border-radius:50%;border:2.5px solid #ffe9a0;box-shadow:0 0 14px rgba(255,225,130,.8),inset 0 0 14px rgba(255,225,130,.35);transform:translate(-50%,-50%)}
    #tr .tr-ring b{position:absolute;left:0;transform:translate(-50%,0);white-space:nowrap;background:rgba(11,34,27,.95);border:1px solid #d9b662;border-radius:7px;padding:5px 12px 6px;color:#f1d892;font-family:${SERIF};font-size:19px;font-weight:700;box-shadow:0 6px 20px rgba(0,0,0,.5);text-align:center}
    #tr .tr-ring b small{display:block;font-family:-apple-system,Helvetica,Arial,sans-serif;font-weight:400;font-size:12.5px;color:#e3dcc6}`;
  document.head.appendChild(css);
  const star = '<svg viewBox="0 0 20 20" width="44" height="44"><circle cx="10" cy="10" r="9.2" fill="#0d2a21" stroke="#d9b662" stroke-width=".8"/><path d="M10 4l1.7 3.7 4 .5-3 2.8.8 4L10 13l-3.5 2 .8-4-3-2.8 4-.5z" fill="#f1d892"/></svg>';
  const head = `${star}<div class="tr-big">PAKISTAN</div><div class="tr-rule"></div><div class="tr-sub">as a strategy game · built from real public data</div>`;
  const q0 = (o) => pk.vec.plants.find((p) => p.n === o), city = (n) => pk.cities.find((c) => c.n === n), dist = (n) => pk.D.find((d) => d.name === n), mark = (n) => pk.vec.landmarks.find((m) => m.n === n);
  const LHR = city('Lahore'), ISB = city('Islamabad'), K2 = mark('K2'), MOH = mark('Mohenjo-daro'), TAX = mark('Taxila'), FD = dist('Faisalabad'), TARB = q0('Tarbela'), AIR = pk.vec.airports.find((a) => a.iata === 'ISB');
  // callouts: [from, to, object, screen offset x, y, ring radius, title, subtitle]
  const RINGS = [[8.0, 9.2, LHR, 0, -14, 34, '', ''],
    [17.6, 20.4, TARB, -11, 11, 22, 'Tarbela · 3.5 GW', 'hydropower'], [18.4, 20.4, AIR, 12, -12, 20, 'Islamabad International', 'airport'], [19.2, 20.4, TAX, 0, 0, 20, 'Taxila', 'ancient Gandharan city'],
    [24.4, 25.45, K2, 0, 0, 30, 'K2 · 8,611 m', 'second-highest mountain on Earth'], [26.2, 27.95, MOH, 0, 0, 30, 'Mohenjo-daro', 'Indus Valley Civilisation · about 2500 BCE']];
  const tr = document.createElement('div'); tr.id = 'tr'; tr.innerHTML = `<div class="tr-vl"></div><div class="tr-vr"></div><div class="tr-dim"></div><div class="tr-grad"></div>
    ${RINGS.map((r) => `<div class="tr-ring"><i></i><i></i>${r[6] ? `<b>${r[6]}<small>${r[7]}</small></b>` : ''}</div>`).join('')}
    <div class="tr-card" id="c1">${head}</div>
    <div class="tr-card" id="c2">${head}<div class="tr-l3">13 public data sources · every number traceable</div><div class="tr-l4">hammadtariq.com/pakistanciv</div></div>
    <div class="tr-chips"></div>
    <div class="tr-cap"><div class="tr-eb"></div><div class="tr-ti"></div><div class="tr-li"></div><div class="tr-so"></div></div>`;
  document.body.appendChild(tr);
  const q = (s) => tr.querySelector(s), ringEls = [...tr.querySelectorAll('.tr-ring')];
  pk.home(true); const k0 = view.k, HX = view.x + VW / k0 / 2, HY = view.y + VH / k0 / 2, HK = k0 * 1.13;
  // camera keyframes: [time, centre x, centre y, css px per km]. The camera flies between them, pulling back on long hops.
  const CAM = [[0, HX, HY, HK * 0.97], [3.5, HX, HY, HK * 1.03],
    [4.7, ISB.x - 30, ISB.y - 75, 5.2], [6.6, ISB.x - 85, ISB.y - 130, 5.9],                                  // terrain: hills north of Islamabad
    [8.1, LHR.x - 55, LHR.y - 5, 4.6], [9.4, LHR.x + 4, LHR.y + 14, 7.6], [10.5, LHR.x + 6, LHR.y + 16, 8.0],  // cities: Lahore
    [11.4, HX + 95, HY, HK], [16.5, HX + 95, HY, HK * 1.04],                                                   // lenses: whole country
    [17.5, ISB.x - 42, ISB.y - 8, 6.1], [20.5, ISB.x - 30, ISB.y - 2, 6.5],                                    // layers: Islamabad, Tarbela, Taxila
    [21.5, FD.x + 42, FD.y + 10, 3.75], [23.7, FD.x + 44, FD.y + 8, 3.95],                                     // district panel
    [24.5, K2.x - 30, K2.y + 22, 6.2], [25.4, K2.x - 33, K2.y + 25, 6.5],                                      // landmarks: K2 ...
    [26.35, MOH.x + 10, MOH.y + 12, 6.0], [27.95, MOH.x + 13, MOH.y + 9, 6.5],                                 // ... to Mohenjo-daro
    [28.7, HX, HY, HK * 1.05], [30, HX, HY, HK]];
  const ease = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2, lin = (a, b, t) => a + (b - a) * t;
  const LENS = [['litF', 'Women’s literacy: Census 2023, table 12'], ['popd', 'Population density: WorldPop 2020 scaled to Census 2023 (estimate)'], ['waterIn', 'Drinking water at home: Census 2023, table 23']];
  const CAPS = [[4.4, 6.5, 'Terrain', 'Every hex from real data', 'Elevation and land cover paint 10,191 hexes', 'AWS Terrain Tiles · ESA WorldCover 2021'],
    [7.6, 10.4, 'Cities', 'Lahore', '13.0 million people · 193 cities and towns', 'Census 2023, table 2 · hex figures are modelled estimates'],
    [11.3, 16.4, 'Lenses', '29 lenses', 'Colour the map by literacy, people, power, water…', ''],
    [21.3, 23.7, 'Districts', '135 districts', 'Ranks, generations and workforce for each', 'Census 2023, Pakistan Bureau of Statistics'],
    [24.3, 27.95, 'Landmarks', 'From K2 to Mohenjo-daro', '40 landmarks, from the peaks to the Indus cities', 'Coordinates: Wikipedia · Elevation: AWS Terrain Tiles']];
  const CHIPS = [[16.9, 'Motorways, roads & railways', '© OpenStreetMap contributors'], [17.6, '57 power plants', 'WRI Global Power Plant Database, 2021'], [18.4, '19 airports · 3 seaports', 'OurAirports'], [19.2, '40 landmarks', 'Heritage sites, peaks and great works']];
  q('.tr-chips').innerHTML = CHIPS.map((c) => `<div class="tr-chip">${c[1]}<small>${c[2]}</small></div>`).join('');
  const fade = (t, a, b, f = 0.35) => Math.max(0, Math.min(1, (t - a) / f, (b - t) / f));
  let state = '', stash = null;
  const set = (name, fn) => { if (state !== name) { state = name; fn(); } };
  window.__frame = (t) => {
    if (t < 9.0) set('a', () => { pk.setLens(null, true); pk.select(null, true); document.body.classList.remove('tr-panel'); });
    else if (t < 10.85) set('c', () => { pk.select({ t: 'city', o: LHR }, true); });
    else if (t < 16.75) { const i = Math.min(2, Math.max(0, Math.floor((t - 10.85) / 1.9))); set('l' + i, () => { pk.select(null, true); pk.setLens(LENS[i][0], true); q('.tr-so').textContent = LENS[i][1]; }); }
    else if (t < 21.0) set('e', () => { pk.setLens(null, true); });
    else if (t < 23.95) { const tab = t < 22.0 ? 'over' : t < 22.9 ? 'people' : 'work'; set('d' + tab, () => { S.tab = tab; pk.select({ t: 'dist', o: FD }, true); document.body.classList.add('tr-panel'); }); }
    else set('z', () => { pk.select(null, true); document.body.classList.remove('tr-panel'); });
    // no city banners behind the title and end cards
    const card = t < 3.55 || t > 28.45; if (card && pk.cities.length) stash = pk.cities.splice(0); else if (!card && stash) { pk.cities.push(...stash); stash = null; }
    // camera
    let i = 0; while (i < CAM.length - 2 && t >= CAM[i + 1][0]) i++; const a = CAM[i], b = CAM[i + 1], u = ease(Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))));
    const hop = Math.hypot(b[1] - a[1], b[2] - a[2]) * Math.min(a[3], b[3]) / VW, arc = Math.max(0, Math.min(1.5, Math.log(hop / 0.9)));
    const k = Math.exp(lin(Math.log(a[3]), Math.log(b[3]), u) - arc * Math.sin(Math.PI * u)), cx = lin(a[1], b[1], u), cy = lin(a[2], b[2], u);
    view.k = k; view.x = cx - VW / k / 2; view.y = cy - VH / k / 2; pk.draw();
    const x0 = -view.x * k, x1 = x0 + 2035 * k; q('.tr-vl').style.left = (x0 - 8) + 'px'; q('.tr-vr').style.left = (x1 - 122) + 'px';
    // title and end cards: visible from the first frame to the last, no fade from or to black
    const o1 = Math.min(1, (3.75 - t) / 0.5), o2 = Math.min(1, (t - 28.35) / 0.5);
    q('#c1').style.opacity = Math.max(0, o1); q('#c2').style.opacity = Math.max(0, o2); q('.tr-dim').style.opacity = Math.max(0, Math.min(1, (4.0 - t) / 0.6), Math.min(1, (t - 28.15) / 0.6));
    let cap = null; for (const c of CAPS) if (t >= c[0] && t <= c[1]) cap = c;
    const co = cap ? fade(t, cap[0], cap[1]) : 0; q('.tr-cap').style.opacity = co; q('.tr-grad').style.opacity = co;
    if (cap) { q('.tr-eb').textContent = cap[2].toUpperCase(); q('.tr-ti').textContent = cap[3]; q('.tr-li').textContent = cap[4]; if (cap[5]) q('.tr-so').textContent = cap[5]; }
    q('.tr-cap').style.transform = `translateY(${(1 - co) * 10}px)`;
    [...q('.tr-chips').children].forEach((el, n) => { const o = fade(t, CHIPS[n][0], 20.6, 0.3); el.style.opacity = o; el.style.transform = `translateX(${(1 - o) * -16}px)`; });
    RINGS.forEach((r, n) => { const el = ringEls[n], o = fade(t, r[0], r[1], 0.25); el.style.opacity = o; if (!o) return;
      el.style.left = ((r[2].x - view.x) * k + r[3]) + 'px'; el.style.top = ((r[2].y - view.y) * k + r[4]) + 'px';
      const ph = ((t - r[0]) % 1.1) / 1.1, [i1, i2] = el.querySelectorAll('i'); i1.style.width = i1.style.height = r[5] * 2 + 'px';
      i2.style.width = i2.style.height = r[5] * 2 * (1 + ph * 0.9) + 'px'; i2.style.opacity = 1 - ph; const lb = el.querySelector('b'); if (lb) lb.style.top = (r[5] + 10) + 'px'; });
    const lg = document.getElementById('legend'); if (lg) lg.style.opacity = fade(t, 11.2, 16.6, 0.3);
    const pn = document.getElementById('panel'); if (pn) pn.style.opacity = fade(t, 21.2, 23.9, 0.3);
    return true;
  };
};
await ev(`(${PAGE.toString()})()`);
const N = FPS * DUR, t0 = Date.now();
for (let f = 0; f < N; f++) {
  await ev(`window.__frame(${f / FPS})`);
  await ev('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
  const shot = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 93 });
  writeFileSync(`${OUT}/f${String(f).padStart(4, '0')}.jpg`, Buffer.from(shot.data, 'base64'));
  if (f % 90 === 0) console.log('frame', f, 'of', N, Math.round((Date.now() - t0) / 1000) + 's');
}
ws.close(); chrome.kill(); console.log('done', N, 'frames');
process.exit(0);
