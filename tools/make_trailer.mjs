// Renders the 30 s trailer frame by frame from the running app, through Chrome's DevTools protocol (no dependencies).
// Usage: node tools/make_trailer.mjs <frames_dir> [url]      then encode with ffmpeg (see README).
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const OUT = process.argv[2], URL_ = process.argv[3] || 'http://127.0.0.1:8791/index.html', W = 1920, H = 1080, FPS = 30, DUR = 30, PORT = 9337;
mkdirSync(OUT, { recursive: true });
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', `--remote-debugging-port=${PORT}`, `--window-size=${W},${H}`, '--hide-scrollbars', '--user-data-dir=' + OUT + '/../chrome-profile', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target; for (let i = 0; i < 40 && !target; i++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t) => t.type === 'page'); } catch (e) {} }
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pend = new Map(); ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } });
const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend.set(i, (d) => d.error ? rej(new Error(method + ': ' + d.error.message)) : res(d.result)); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expression) => { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
await cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await cdp('Page.enable'); await cdp('Page.navigate', { url: URL_ });
for (let i = 0; i < 80; i++) { await sleep(250); if (await ev('!!window.__ready')) break; }
await sleep(800);

// ---- everything below runs in the page
const PAGE = () => {
  const pk = window.__pk, { view, S } = pk, [VW, VH] = pk.size();
  const SERIF = '"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif';
  const css = document.createElement('style'); css.textContent = `
    #bar,#lenses,#mini,#layers,#foot,#tip,#cityBadge,#loading{display:none!important}
    #panel{top:44px;right:56px;transform:scale(1.5);transform-origin:top right;max-height:660px;overflow:hidden;transition:none}
    body:not(.tr-panel) #panel{display:none!important}
    #legend{left:auto;right:64px;top:56px;bottom:auto;transform:scale(1.9);transform-origin:top right;width:290px;z-index:70}
    #panel{z-index:70}
    #legend .src,#legend .nd{display:none}
    #tr{position:fixed;inset:0;pointer-events:none;z-index:60;font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue",Arial,sans-serif}
    #tr>div{position:absolute}
    #tr .tr-vl,#tr .tr-vr{top:0;bottom:0;width:190px}
    #tr .tr-vl{background:linear-gradient(90deg,#081820 12%,rgba(8,24,32,0))} #tr .tr-vr{background:linear-gradient(270deg,#081820 12%,rgba(8,24,32,0))}
    #tr .tr-dim{inset:0;background:radial-gradient(ellipse at center,rgba(4,14,11,.5),rgba(3,10,8,.84))}
    #tr .tr-grad{left:0;right:0;bottom:0;height:50%;background:linear-gradient(rgba(3,10,8,0),rgba(3,10,8,.9))}
    #tr .tr-black{inset:0;background:#040c0a}
    #tr .tr-cap{left:96px;bottom:78px;text-shadow:0 2px 14px rgba(0,0,0,.85)}
    #tr .tr-eb{display:flex;align-items:center;gap:16px;font-size:26px;font-weight:700;letter-spacing:.2em;color:#f1e7c9}
    #tr .tr-eb:before{content:"";width:48px;height:2px;background:#d9b662}
    #tr .tr-ti{font-family:${SERIF};font-weight:700;font-size:72px;line-height:1.12;color:#f1d892;margin:10px 0 8px;letter-spacing:.02em}
    #tr .tr-li{font-size:39px;font-weight:700;color:#fffdf4}
    #tr .tr-so{font-size:26px;color:#e3dcc6;margin-top:13px}
    #tr .tr-card{inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;text-shadow:0 3px 24px rgba(0,0,0,.9)}
    #tr .tr-card svg{margin-bottom:26px}
    #tr .tr-big{font-family:${SERIF};font-weight:700;font-size:124px;letter-spacing:.2em;margin-right:-.2em;color:#f1d892;line-height:1}
    #tr .tr-rule{width:120px;height:2px;background:#d9b662;margin:32px 0 24px;opacity:.8}
    #tr .tr-sub{font-family:${SERIF};font-style:italic;font-size:42px;color:#f3ecd8}
    #tr .tr-l3{font-size:31px;font-weight:700;color:#fffdf4;margin-top:36px} #tr .tr-l4{font-size:42px;font-weight:700;color:#fff;margin-top:18px}
    #tr .tr-chips{left:60px;top:54px;display:flex;flex-direction:column;align-items:flex-start;gap:13px}
    #tr .tr-chip{background:rgba(11,34,27,.94);border:1.5px solid rgba(214,178,98,.6);border-radius:44px;padding:11px 30px 12px 24px;color:#f1d892;font-family:${SERIF};font-weight:700;font-size:30px;box-shadow:0 8px 30px rgba(0,0,0,.45)}
    #tr .tr-chip small{display:block;font-family:-apple-system,Helvetica,Arial,sans-serif;font-weight:400;font-size:18px;color:#c9c3ac;margin-top:1px}`;
  document.head.appendChild(css);
  const star = '<svg viewBox="0 0 20 20" width="66" height="66"><circle cx="10" cy="10" r="9.2" fill="#0d2a21" stroke="#d9b662" stroke-width=".8"/><path d="M10 4l1.7 3.7 4 .5-3 2.8.8 4L10 13l-3.5 2 .8-4-3-2.8 4-.5z" fill="#f1d892"/></svg>';
  const head = `${star}<div class="tr-big">PAKISTAN</div><div class="tr-rule"></div><div class="tr-sub">as a strategy game · built from real public data</div>`;
  const tr = document.createElement('div'); tr.id = 'tr'; tr.innerHTML = `<div class="tr-vl"></div><div class="tr-vr"></div><div class="tr-dim"></div><div class="tr-grad"></div>
    <div class="tr-card" id="c1">${head}</div>
    <div class="tr-card" id="c2">${head}<div class="tr-l3">13 public data sources · every number traceable</div><div class="tr-l4">hammadtariq.com/pakistanciv</div></div>
    <div class="tr-chips"></div>
    <div class="tr-cap"><div class="tr-eb"></div><div class="tr-ti"></div><div class="tr-li"></div><div class="tr-so"></div></div><div class="tr-black"></div>`;
  document.body.appendChild(tr);
  const q = (s) => tr.querySelector(s), city = (n) => pk.cities.find((c) => c.n === n), dist = (n) => pk.D.find((d) => d.name === n), mark = (n) => pk.vec.landmarks.find((m) => m.n === n);
  pk.home(true); const k0 = view.k, HX = view.x + VW / k0 / 2, HY = view.y + VH / k0 / 2, HK = k0 * 1.13;
  const LHR = city('Lahore'), ISB = city('Islamabad'), GIL = city('Gilgit'), K2 = mark('K2'), MOH = mark('Mohenjo-daro'), FD = dist('Faisalabad'), FSD = city('Faisalabad');
  // camera keyframes: [time, centre x, centre y, px per km]; a pair 0.01 s apart is a cut
  const CAM = [[0, HX, HY, HK * 0.97], [3.9, HX, HY, HK * 1.04],
    [3.91, ISB.x - 20, ISB.y - 60, 5.4], [6.6, ISB.x - 105, ISB.y - 150, 6.2],
    [6.61, FSD.x + 60, FSD.y - 10, 4.9], [8.4, LHR.x - 40, LHR.y + 10, 6.4], [9.3, LHR.x + 6, LHR.y + 22, 11.5], [10.5, LHR.x + 8, LHR.y + 24, 12.2],
    [10.51, HX + 150, HY, HK], [16.5, HX + 150, HY, HK * 1.04],
    [16.51, ISB.x - 95, ISB.y + 5, 6.2], [20.5, ISB.x - 35, ISB.y + 30, 6.9],
    [20.51, FD.x + 62, FD.y + 14, 5.6], [25, FD.x + 66, FD.y + 10, 6.0],
    [25.01, MOH.x + 20, MOH.y + 30, 5.2], [27.7, MOH.x + 75, MOH.y - 55, 6.0],
    [27.71, HX, HY, HK * 1.05], [30, HX, HY, HK * 0.99]];
  const ease = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2, lin = (a, b, t) => a + (b - a) * t;
  const LENS = [['litF', 'Women’s literacy: Census 2023, table 12'], ['popd', 'Population density: WorldPop 2020 scaled to Census 2023 (estimate)'], ['waterIn', 'Drinking water at home: Census 2023, table 23']];
  const CAPS = [[4.2, 6.5, 'Terrain', 'Every hex from real data', 'Elevation and land cover paint 10,191 hexes', 'AWS Terrain Tiles · ESA WorldCover 2021'],
    [6.9, 10.4, 'Cities', 'Lahore', '13.0 million people · 193 cities and towns', 'Census 2023, table 2 · hex figures are modelled estimates'],
    [10.8, 16.4, 'Lenses', '29 lenses', 'Colour the map by literacy, people, power, water…', ''],
    [21.0, 24.9, 'Districts', '135 districts', 'Ranks, generations and workforce for each', 'Census 2023, Pakistan Bureau of Statistics'],
    [25.3, 27.6, 'Landmarks', 'From K2 to Mohenjo-daro', '40 landmarks across the map', 'Coordinates: Wikipedia · Elevation: AWS Terrain Tiles']];
  const CHIPS = [[16.9, 'Motorways, roads & railways', '© OpenStreetMap contributors'], [17.7, '57 power plants', 'WRI Global Power Plant Database, 2021'], [18.5, '19 airports · 3 seaports', 'OurAirports'], [19.3, '40 landmarks', 'Heritage sites, peaks and great works']];
  q('.tr-chips').innerHTML = CHIPS.map((c) => `<div class="tr-chip">${c[1]}<small>${c[2]}</small></div>`).join('');
  const fade = (t, a, b, f = 0.4) => Math.max(0, Math.min(1, (t - a) / f, (b - t) / f));
  const CUTS = [3.9, 6.6, 10.5, 16.5, 20.5, 25, 27.7];
  let state = '';
  const set = (name, fn) => { if (state !== name) { state = name; fn(); } };
  window.__frame = (t) => {
    if (t < 8.9) set('a', () => { pk.setLens(null, true); pk.select(null, true); document.body.classList.remove('tr-panel'); });
    else if (t < 10.5) set('c', () => { pk.select({ t: 'city', o: LHR }, true); });
    else if (t < 16.5) { const i = Math.min(2, Math.floor((t - 10.5) / 2)); set('l' + i, () => { pk.select(null, true); pk.setLens(LENS[i][0], true); q('.tr-so').textContent = LENS[i][1]; }); }
    else if (t < 20.5) set('e', () => { pk.setLens(null, true); });
    else if (t < 25) { const tab = t < 22 ? 'over' : t < 23.5 ? 'people' : 'work'; set('d' + tab, () => { S.tab = tab; pk.select({ t: 'dist', o: FD }, true); document.body.classList.add('tr-panel'); }); }
    else set('z', () => { pk.select(null, true); document.body.classList.remove('tr-panel'); });
    let i = 0; while (i < CAM.length - 2 && t >= CAM[i + 1][0]) i++; const a = CAM[i], b = CAM[i + 1], u = ease(Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))));
    const k = Math.exp(lin(Math.log(a[3]), Math.log(b[3]), u)), cx = lin(a[1], b[1], u), cy = lin(a[2], b[2], u);
    view.k = k; view.x = cx - VW / k / 2; view.y = cy - VH / k / 2; pk.draw();
    // soft side vignette where the edge of the mapped area is on screen
    const x0 = -view.x * k, x1 = x0 + 2035 * k; q('.tr-vl').style.left = (x0 - 12) + 'px'; q('.tr-vr').style.left = (x1 - 178) + 'px';
    const o1 = fade(t, 0.15, 3.75, 0.6), o2 = fade(t, 27.9, 31, 0.6);
    q('#c1').style.opacity = o1; q('#c2').style.opacity = o2; q('.tr-dim').style.opacity = t < 3.9 ? 1 : t > 27.7 ? 1 : 0;
    let cap = null; for (const c of CAPS) if (t >= c[0] && t <= c[1]) cap = c;
    const co = cap ? fade(t, cap[0], cap[1]) : 0; q('.tr-cap').style.opacity = co; q('.tr-grad').style.opacity = co;
    if (cap) { q('.tr-eb').textContent = cap[2].toUpperCase(); q('.tr-ti').textContent = cap[3]; q('.tr-li').textContent = cap[4]; if (cap[5]) q('.tr-so').textContent = cap[5]; }
    q('.tr-cap').style.transform = `translateY(${(1 - co) * 14}px)`;
    [...q('.tr-chips').children].forEach((el, n) => { const o = fade(t, CHIPS[n][0], 20.5, 0.35); el.style.opacity = o; el.style.transform = `translateX(${(1 - o) * -24}px)`; });
    const lg = document.getElementById('legend'); if (lg) lg.style.opacity = t >= 10.5 && t < 16.5 ? fade(t, 10.6, 16.5, 0.3) : 0;
    const pn = document.getElementById('panel'); if (pn) pn.style.opacity = fade(t, 20.6, 25, 0.3);
    // dip to black around each cut, and at the very start and end
    let bl = Math.max(1 - t / 0.5, (t - 29.6) / 0.4, 0); for (const c of CUTS) bl = Math.max(bl, 1 - Math.abs(t - c) / 0.16);
    q('.tr-black').style.opacity = Math.max(0, Math.min(1, bl));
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
