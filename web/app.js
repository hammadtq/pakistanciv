/* Pakistan as a strategy game. Static hex map; all data in ./data, built by ../pipeline. */
(async function () {
'use strict';
const $ = (id) => document.getElementById(id);
const [grid, vec, dd] = await Promise.all(['grid', 'vectors', 'districts'].map((n) => fetch(`data/${n}.json`).then((r) => r.json())));
const shade = await new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = 'data/shade.jpg'; });

// ───────────────────────────────────────────────────────────── grid
const COLS = grid.cols, ROWS = grid.rows, N = COLS * ROWS, HW = grid.hexW, HS = grid.hexS, RH = grid.rowH;
const WORLD_W = COLS * HW + HW / 2, WORLD_H = (ROWS - 1) * RH + 2 * HS;
const dec = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
const L = grid.layers;
const zone = dec(L.zone, Uint8Array), dist = dec(L.dist, Uint8Array), prov = dec(L.prov, Uint8Array), country = dec(L.country, Uint8Array),
  biome = dec(L.biome, Uint8Array), relief = dec(L.relief, Uint8Array), elev = dec(L.elev, Int16Array), emax = dec(L.emax, Int16Array),
  tree = dec(L.tree, Uint8Array), crop = dec(L.crop, Uint8Array), snow = dec(L.snow, Uint8Array),
  temp = dec(L.temp, Int16Array), rain = dec(L.rain, Uint16Array), pop = dec(L.pop, Uint32Array);
const CHN = grid.countries.indexOf('CHN');
const HX = new Float32Array(N), HY = new Float32Array(N);
for (let i = 0; i < N; i++) { const c = i % COLS, r = (i / COLS) | 0; HX[i] = HW * (c + 0.5 * (r & 1)) + HW / 2; HY[i] = RH * r + HS; }
const CORN = [[HW / 2, -HS / 2], [HW / 2, HS / 2], [0, HS], [-HW / 2, HS / 2], [-HW / 2, -HS / 2], [0, -HS]];
function nb(i, k) { // 0 E, 1 SE, 2 SW, 3 W, 4 NW, 5 NE
  const c = i % COLS, r = (i / COLS) | 0, o = r & 1; let cc, rr;
  switch (k) { case 0: cc = c + 1; rr = r; break; case 1: cc = c + o; rr = r + 1; break; case 2: cc = c - 1 + o; rr = r + 1; break;
    case 3: cc = c - 1; rr = r; break; case 4: cc = c - 1 + o; rr = r - 1; break; default: cc = c + o; rr = r - 1; }
  return cc < 0 || rr < 0 || cc >= COLS || rr >= ROWS ? -1 : rr * COLS + cc;
}
function hexAt(wx, wy) {
  const x = wx - HW / 2, y = wy - HS; let q = (Math.sqrt(3) / 3 * x - y / 3) / HS, r = (2 / 3 * y) / HS;
  let cx = q, cz = r, cy = -cx - cz, rx = Math.round(cx), ry = Math.round(cy), rz = Math.round(cz);
  const dx = Math.abs(rx - cx), dy = Math.abs(ry - cy), dz = Math.abs(rz - cz);
  if (dx > dy && dx > dz) rx = -ry - rz; else if (dy <= dz) rz = -rx - ry;
  const col = rx + ((rz - (rz & 1)) >> 1);
  return col < 0 || rz < 0 || col >= COLS || rz >= ROWS ? -1 : rz * COLS + col;
}
const sea = (i) => biome[i] === 0;
// distance from land, for shallow-water tint
const coastD = new Uint8Array(N).fill(9);
{ let q = []; for (let i = 0; i < N; i++) if (!sea(i)) { coastD[i] = 0; q.push(i); }
  for (let d = 1; d <= 5; d++) { const n = []; for (const i of q) for (let k = 0; k < 6; k++) { const j = nb(i, k); if (j >= 0 && coastD[j] === 9) { coastD[j] = d; n.push(j); } } q = n; } }

// ───────────────────────────────────────────────────────────── districts
const D = dd.districts, NAT = dd.summary.national;
const PROV_NAME = { 'Azad Kashmir': 'Azad Jammu & Kashmir', 'Gilgit Baltistan': 'Gilgit-Baltistan', 'Islamabad': 'Islamabad Capital Territory' };
const provName = (p) => PROV_NAME[p] || p;
D.forEach((d) => { d.elevSum = 0; d.emax = 0; d.cropSum = 0; d.treeSum = 0; d.n = 0; });
const provAcc = grid.provinces.map((p) => ({ name: p, x: 0, y: 0, n: 0 }));
for (let i = 0; i < N; i++) if (zone[i] === 1) { const d = D[dist[i]]; d.n++; d.elevSum += elev[i]; d.emax = Math.max(d.emax, emax[i]); d.cropSum += crop[i]; d.treeSum += tree[i];
  const p = provAcc[prov[i]]; p.x += HX[i]; p.y += HY[i]; p.n++; }

// ───────────────────────────────────────────────────────────── colour helpers
const hex2rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c, a) => a == null ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const hash = (i) => { let t = (i + 0x6D2B79F5) | 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function rng(seed) { let a = seed | 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const RAMPS = {
  magma: ['#140b34', '#56147d', '#b0347c', '#f66f5c', '#fedb9c'], gold: ['#2a1c0c', '#74460f', '#c38427', '#efd070', '#fff7d2'],
  green: ['#0e2a1c', '#1d6a44', '#5cab58', '#c4de86', '#fbffd8'], blue: ['#0c1a38', '#1c4d8c', '#3d8cc2', '#9bd1e5', '#f0fbff'],
  red: ['#fff0cf', '#f5b877', '#d9643f', '#8f2230', '#350d18'], teal: ['#0b2530', '#11606b', '#2fa39a', '#9adcc0', '#f2fff0'],
  elev: ['#3e7a4c', '#a7b76a', '#d7c389', '#a58a69', '#ffffff'], temp: ['#2c4c9c', '#80b1d9', '#f3eec0', '#ef9f4b', '#b0261f'],
  rain: ['#e9dcae', '#b9d58f', '#5fb39a', '#2c7cb0', '#1b3f8a'],
};
const rampRGB = {}; for (const k in RAMPS) rampRGB[k] = RAMPS[k].map(hex2rgb);
function ramp(name, t) { const r = rampRGB[name]; t = clamp(t, 0, 1) * (r.length - 1); const i = Math.min(r.length - 2, t | 0); return mix(r[i], r[i + 1], t - i); }

// ───────────────────────────────────────────────────────────── lenses
const C23 = (t) => `Census 2023, Pakistan Bureau of Statistics, table ${t}`;
const pc = (v) => v == null ? '–' : v.toFixed(1) + '%';
const LENSES = [
  { g: 'People', id: 'popd', name: 'Population density', unit: 'people per km², per hex', ramp: 'magma', hexFn: (i) => pop[i] / grid.hexArea, lo: 2, hi: 6000, log: true, est: true,
    src: 'Modelled: WorldPop 2020 1 km grid, rescaled so each district sums to its Census 2023 total. Gilgit-Baltistan uses WorldPop 2020 unscaled.', fmt: (v) => v >= 100 ? Math.round(v).toLocaleString() : v.toFixed(1), natKey: 'density' },
  { g: 'People', id: 'urban', name: 'Urban share', unit: '% of population living in urban areas', ramp: 'gold', key: 'urban', src: C23(1) },
  { g: 'People', id: 'growth', name: 'Population growth', unit: 'average annual growth 2017–2023, %', ramp: 'teal', key: 'growth', src: C23(1), fmt: (v) => v.toFixed(2) + '%' },
  { g: 'People', id: 'hhSize', name: 'Household size', unit: 'people per household', ramp: 'blue', key: 'hhSize', src: C23(1), fmt: (v) => v.toFixed(1) },
  { g: 'People', id: 'mig', name: 'Migrants', unit: '% of residents who moved in from another district or abroad', ramp: 'teal', key: 'mig', src: C23(18) },
  { g: 'People', id: 'u15', name: 'Children', unit: '% of people under 15', ramp: 'magma', key: 'u15', src: C23(5) },
  { g: 'People', id: 'old', name: 'Elders', unit: '% of people aged 65 and over', ramp: 'blue', key: 'old', src: C23(5) },
  { g: 'Education', id: 'lit', name: 'Literacy', unit: '% literate, age 10 and over', ramp: 'green', key: 'lit', src: C23(12) },
  { g: 'Education', id: 'litF', name: 'Women’s literacy', unit: '% of women literate, age 10 and over', ramp: 'green', key: 'litF', src: C23(12) },
  { g: 'Education', id: 'litGap', name: 'Literacy gender gap', unit: 'men’s minus women’s literacy, percentage points', ramp: 'red', key: 'litGap', src: C23(12), fmt: (v) => v.toFixed(1) + ' pts' },
  { g: 'Education', id: 'never', name: 'Never attended school', unit: '% of people age 5 and over', ramp: 'red', key: 'never', src: C23(12) },
  { g: 'Work', id: 'emp', name: 'Employment', unit: '% of people age 10 and over who are employed', ramp: 'gold', key: 'emp', src: C23(14) },
  { g: 'Work', id: 'empWomen', name: 'Women in the workforce', unit: '% of employed people who are women', ramp: 'teal', key: 'empWomen', src: C23(14) },
  { g: 'Work', id: 'agri', name: 'Farm work', unit: '% of employed people working their own or family farm', ramp: 'green', key: 'agri', src: C23(14) },
  { g: 'Work', id: 'wPaid', name: 'Paid employees', unit: '% of employed people working for a wage or salary', ramp: 'blue', key: 'wPaid', src: C23(14) },
  { g: 'Work', id: 'wSelf', name: 'Self-employed', unit: '% of employed people working for themselves outside farming', ramp: 'gold', key: 'wSelf', src: C23(14) },
  { g: 'Work', id: 'unemp', name: 'Unemployment', unit: '% of the labour force (employed plus unemployed) without work, as recorded by the census', ramp: 'red', key: 'unemp', src: C23(14) + '. The census counts this differently from the Labour Force Survey, which reports a much lower national rate.' },
  { g: 'Home', id: 'pakka', name: 'Pakka housing', unit: '% of homes built of brick or concrete', ramp: 'gold', key: 'pakka', src: C23(20) },
  { g: 'Home', id: 'elec', name: 'Grid electricity', unit: '% of households lighting with grid electricity', ramp: 'gold', key: 'elec', src: C23(22) },
  { g: 'Home', id: 'solar', name: 'Solar lighting', unit: '% of households lighting with solar panels', ramp: 'gold', key: 'solar', src: C23(22) },
  { g: 'Home', id: 'gas', name: 'Gas for cooking', unit: '% of households cooking with piped gas or LPG', ramp: 'blue', key: 'gas', src: C23(22) },
  { g: 'Home', id: 'waterIn', name: 'Water at home', unit: '% of households with drinking water inside the home', ramp: 'blue', key: 'waterIn', src: C23(23) },
  { g: 'Home', id: 'flush', name: 'Flush toilets', unit: '% of households with a flush toilet', ramp: 'teal', key: 'flush', src: C23(24) },
  { g: 'Home', id: 'rented', name: 'Renting', unit: '% of households in rented homes', ramp: 'magma', key: 'rented', src: C23(25) },
  { g: 'Land', id: 'elev', name: 'Elevation', unit: 'metres above sea level, hex average', ramp: 'elev', hexFn: (i) => elev[i], lo: 0, hi: 5500, src: 'Mapzen / AWS Terrain Tiles (SRTM and other open elevation data).', fmt: (v) => Math.round(v).toLocaleString() + ' m' },
  { g: 'Land', id: 'rain', name: 'Rainfall', unit: 'mm per year, 1970–2000 average', ramp: 'rain', hexFn: (i) => rain[i] === 65535 ? null : rain[i], lo: 50, hi: 1300, src: 'WorldClim 2.1, annual precipitation (BIO12).', fmt: (v) => Math.round(v) + ' mm' },
  { g: 'Land', id: 'temp', name: 'Temperature', unit: 'annual mean °C, 1970–2000 average', ramp: 'temp', hexFn: (i) => temp[i] === -9999 ? null : temp[i] / 10, lo: -8, hi: 28, src: 'WorldClim 2.1, annual mean temperature (BIO1).', fmt: (v) => v.toFixed(1) + ' °C' },
  { g: 'Land', id: 'crop', name: 'Cropland', unit: '% of each hex under crops (2021 satellite land cover)', ramp: 'green', hexFn: (i) => crop[i] / 2.55, lo: 0, hi: 95, src: 'ESA WorldCover 2021 v200.', fmt: (v) => Math.round(v) + '%' },
  { g: 'Land', id: 'tree', name: 'Tree cover', unit: '% of each hex under trees (2021 satellite land cover)', ramp: 'green', hexFn: (i) => tree[i] / 2.55, lo: 0, hi: 60, src: 'ESA WorldCover 2021 v200.', fmt: (v) => Math.round(v) + '%' },
];
for (const l of LENSES) {
  if (!l.fmt) l.fmt = pc;
  if (l.key) {
    const v = D.filter((d) => d.d && d.d[l.key] != null).map((d) => d.d[l.key]).sort((a, b) => a - b);
    l.lo = v[Math.floor(v.length * 0.04)]; l.hi = v[Math.ceil(v.length * 0.96) - 1]; l.nat = NAT[l.key];
  } else if (l.natKey) l.nat = NAT[l.natKey];
  l.t = (v) => l.log ? (Math.log(Math.max(v, l.lo)) - Math.log(l.lo)) / (Math.log(l.hi) - Math.log(l.lo)) : (v - l.lo) / (l.hi - l.lo);
  l.value = (i) => { if (zone[i] !== 1) return null; if (!l.key) return l.hexFn(i); const x = D[dist[i]]; return x.d ? x.d[l.key] : x.p && x.p[l.key] != null ? x.p[l.key] : null; };
}
const lensById = Object.fromEntries(LENSES.map((l) => [l.id, l]));

// ───────────────────────────────────────────────────────────── terrain colours
const BIO = ['#1d4b72', '#3c86a9', '#eef3f6', '#4c8749', '#b1a868', '#9db566', '#93b04d', '#c9b89c', '#dcc487', '#b39f7d', '#6ea588'].map(hex2rgb);
const SEA = ['#000000', '#4a93b0', '#357aa0', '#2a6690', '#215680', '#1b4a72'].map(hex2rgb);
const PARCH = hex2rgb('#cbbf9f');
const colT = new Uint8Array(N * 3), colL = new Uint8Array(N * 3);
for (let i = 0; i < N; i++) {
  let c;
  if (sea(i)) c = mix(SEA[Math.min(5, coastD[i])], [20, 60, 96], hash(i) * 0.12);
  else {
    c = BIO[biome[i]].slice();
    if (biome[i] === 6) c = mix(c, hex2rgb('#b9bf55'), hash(i * 7) * 0.5);
    if (elev[i] > 2600 && biome[i] !== 2) c = mix(c, [176, 168, 156], clamp((elev[i] - 2600) / 2600, 0, 0.5));
    c = mix(c, [240, 244, 248], clamp(snow[i] / 255 * 1.3, 0, 0.8));
    const a = nb(i, 4), b = nb(i, 1), sh = shade ? 0 : a >= 0 && b >= 0 ? clamp((elev[b] - elev[a]) / 900, -1, 1) : 0;
    const f = 1 + sh * 0.16 + (hash(i) - 0.5) * 0.07; c = [c[0] * f, c[1] * f, c[2] * f];
    if (zone[i] === 0) { c = mix(c, PARCH, 0.62); c = [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8]; }
    else if (zone[i] === 2) { c = mix(c, PARCH, 0.45); c = [c[0] * 0.86, c[1] * 0.86, c[2] * 0.86]; }
  }
  colT[i * 3] = clamp(c[0], 0, 255); colT[i * 3 + 1] = clamp(c[1], 0, 255); colT[i * 3 + 2] = clamp(c[2], 0, 255);
}
function computeLensColours(l) {
  for (let i = 0; i < N; i++) {
    let c;
    if (sea(i)) c = [14, 32, 46];
    else if (zone[i] !== 1) c = zone[i] === 2 ? [58, 64, 60] : [40, 46, 43];
    else { const v = l.value(i); c = v == null ? [104, 110, 106] : ramp(l.ramp, l.t(v)); }
    colL[i * 3] = c[0]; colL[i * 3 + 1] = c[1]; colL[i * 3 + 2] = c[2];
  }
}

// ───────────────────────────────────────────────────────────── border paths (hex edges)
const P = { intl: new Path2D(), loc: new Path2D(), claim: new Path2D(), prov: new Path2D(), dist: new Path2D(), coast: new Path2D(), ctx: new Path2D() };
const locPts = [], undefPts = [];
for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) {
  const j = nb(i, k); if (j < 0) continue;
  const si = sea(i), sj = sea(j); if (si && sj) continue;
  const a = zone[i], b = zone[j]; let t = null;
  if (si !== sj) t = 'coast';
  else if (a === 1 && b === 1) t = prov[i] !== prov[j] ? 'prov' : dist[i] !== dist[j] ? 'dist' : null;
  else if (a + b === 3 && a !== b) t = 'loc';
  else if (a + b === 1) t = 'intl';
  else if (a + b === 2 && a !== b) { const o = a === 0 ? i : j; if (country[o] === CHN) { undefPts.push(i); } else t = 'claim'; }
  else if (a === 0 && b === 0 && country[i] !== country[j]) t = 'ctx';
  if (!t) continue;
  const c0 = CORN[k], c1 = CORN[k + 1];
  P[t].moveTo(HX[i] + c0[0], HY[i] + c0[1]); P[t].lineTo(HX[i] + c1[0], HY[i] + c1[1]);
  if (t === 'loc') locPts.push(i);
}
function outlineOf(test) { const p = new Path2D(); for (let i = 0; i < N; i++) if (test(i)) for (let k = 0; k < 6; k++) { const j = nb(i, k); if (j < 0 || !test(j)) { const c0 = CORN[k], c1 = CORN[(k + 1) % 6]; p.moveTo(HX[i] + c0[0], HY[i] + c0[1]); p.lineTo(HX[i] + c1[0], HY[i] + c1[1]); } } return p; }

// ───────────────────────────────────────────────────────────── vector paths
const OX = HW / 2, OY = HS;   // pipeline map space -> world space (hex centres here sit half a hex in from the origin)
const poly = (arr, close) => { const p = new Path2D(); for (const f of arr) { const a = f.p; p.moveTo(a[0] / 10 + OX, a[1] / 10 + OY); for (let i = 2; i < a.length; i += 2) p.lineTo(a[i] / 10 + OX, a[i + 1] / 10 + OY); if (close) p.closePath(); } return p; };
const VP = { riverA: poly(vec.rivers.filter((r) => r.r <= 5)), riverB: poly(vec.rivers.filter((r) => r.r > 5 && r.r <= 7)), riverC: poly(vec.rivers.filter((r) => r.r > 7)),
  lakes: poly(vec.lakes, true), roadA: poly(vec.roads.filter((r) => r.t === 0)), roadB: poly(vec.roads.filter((r) => r.t === 1)), roadC: poly(vec.roads.filter((r) => r.t > 1)), rails: poly(vec.rails) };
vec.plants = vec.plants || [];
for (const k of ['airports', 'ports', 'landmarks', 'labels', 'plants']) for (const o of vec[k]) { o.x = o.xy[0] / 10 + OX; o.y = o.xy[1] / 10 + OY; }
for (const c of vec.cities) { c.x = c.xy[0] + OX; c.y = c.xy[1] + OY; }
const CAPW = { national: 3, provincial: 2, territory: 1 };
const cities = vec.cities.slice().sort((a, b) => (CAPW[b.cap] || 0) - (CAPW[a.cap] || 0) || (b.pop || 0) - (a.pop || 0));

// ───────────────────────────────────────────────────────────── state
const cv = $('map'), ctx = cv.getContext('2d');
let dpr = 1, VW = 0, VH = 0;
const view = { x: 0, y: 0, k: 1 };               // world km at screen top-left, css px per km
const S = { lens: null, sel: null, tab: 'over', city: null, layers: { rivers: true, roads: true, rail: true, power: true, air: true, marks: true, labels: true } };
let selPath = null, hover = -1, needs = true;
const CACHE_K = 2;                                // px per km in the overview bitmap
const cache = document.createElement('canvas'); cache.width = Math.ceil(WORLD_W * CACHE_K); cache.height = Math.ceil(WORLD_H * CACHE_K);
const hatch = (() => { const c = document.createElement('canvas'); c.width = c.height = 7; const g = c.getContext('2d'); g.strokeStyle = 'rgba(20,24,22,.6)'; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(-1, 8); g.lineTo(8, -1); g.moveTo(-1, 1); g.lineTo(1, -1); g.moveTo(6, 8); g.lineTo(8, 6); g.stroke(); return c; })();

// ───────────────────────────────────────────────────────────── hex painter
function glyphs(g, i, x, y, w, landOnly) {
  const z = zone[i]; if (sea(i)) return;
  const R = rng(i * 9973 + 11), rel = relief[i];
  g.globalAlpha = z === 1 ? 1 : 0.42;
  const big = pop[i];
  if (rel >= 2) {
    const n = rel === 3 ? 3 : 2, snowy = elev[i] > 3600 || snow[i] > 50;
    const pk = []; for (let m = 0; m < n; m++) pk.push([(R() - 0.5) * w * 0.62, (R() - 0.35) * w * 0.34, w * (0.3 + R() * 0.2) * (rel === 3 ? 1.2 : 0.95)]);
    pk.sort((a, b) => a[1] - b[1]);
    for (const [dx, dy, h] of pk) {
      const bx = x + dx, by = y + dy + h * 0.45, hw = h * 0.62;
      g.fillStyle = snowy ? '#aab1b8' : '#a39072'; g.beginPath(); g.moveTo(bx - hw, by); g.lineTo(bx, by - h); g.lineTo(bx + hw * 0.18, by); g.fill();
      g.fillStyle = snowy ? '#6f7882' : '#75644e'; g.beginPath(); g.moveTo(bx, by - h); g.lineTo(bx + hw, by); g.lineTo(bx + hw * 0.18, by); g.fill();
      if (snowy) { g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(bx, by - h); g.lineTo(bx - hw * 0.42, by - h * 0.56); g.lineTo(bx - hw * 0.1, by - h * 0.66); g.lineTo(bx + hw * 0.12, by - h * 0.5); g.lineTo(bx + hw * 0.4, by - h * 0.6); g.fill(); }
    }
  } else if (rel === 1) {
    for (let m = 0; m < 2; m++) { const bx = x + (R() - 0.5) * w * 0.5, by = y + (R() - 0.3) * w * 0.3, r = w * (0.16 + R() * 0.08);
      g.fillStyle = 'rgba(60,50,30,.22)'; g.beginPath(); g.ellipse(bx, by, r * 1.5, r, 0, Math.PI, 0); g.fill();
      g.strokeStyle = 'rgba(255,250,225,.3)'; g.lineWidth = Math.max(1, w * 0.035); g.beginPath(); g.ellipse(bx, by, r * 1.5, r, 0, Math.PI * 1.1, Math.PI * 1.6); g.stroke(); }
  }
  if (landOnly) { if (biome[i] === 8 && rel === 0) { g.strokeStyle = 'rgba(255,244,200,.5)'; g.lineWidth = Math.max(1, w * 0.02); for (let m = 0; m < 5; m++) { const bx = x + (R() - 0.5) * w * 0.7, by = y + (R() - 0.5) * w * 0.6; g.beginPath(); g.arc(bx, by + w * 0.12, w * 0.14, Math.PI * 1.2, Math.PI * 1.8); g.stroke(); } } g.globalAlpha = 1; return; }
  if (z === 1 && big < 60000) {
    if (tree[i] > 45 && rel < 3) {
      const n = Math.min(7, 2 + (tree[i] / 40 | 0)), con = elev[i] > 1400;
      for (let m = 0; m < n; m++) { const bx = x + (R() - 0.5) * w * 0.7, by = y + (R() - 0.5) * w * 0.6, r = w * 0.085;
        g.fillStyle = con ? '#27583a' : '#356f3b';
        if (con) { g.beginPath(); g.moveTo(bx, by - r * 2); g.lineTo(bx - r, by + r * 0.6); g.lineTo(bx + r, by + r * 0.6); g.fill(); }
        else { g.beginPath(); g.arc(bx, by, r, 0, 7); g.fill(); g.fillStyle = 'rgba(190,225,140,.35)'; g.beginPath(); g.arc(bx - r * 0.3, by - r * 0.3, r * 0.45, 0, 7); g.fill(); } }
    } else if (biome[i] === 6 && rel === 0 && w >= 14) {
      const a = R() * Math.PI, ca = Math.cos(a), sa = Math.sin(a); g.lineWidth = Math.max(1, w * 0.045);
      for (let m = -2; m <= 2; m++) { g.strokeStyle = m & 1 ? 'rgba(70,105,35,.4)' : 'rgba(235,225,130,.42)'; const ox = -sa * m * w * 0.13, oy = ca * m * w * 0.13, len = w * (0.3 - Math.abs(m) * 0.045);
        g.beginPath(); g.moveTo(x + ox - ca * len, y + oy - sa * len); g.lineTo(x + ox + ca * len, y + oy + sa * len); g.stroke(); }
    } else if (biome[i] === 8 && rel === 0 && w >= 14) {
      g.strokeStyle = 'rgba(255,244,200,.55)'; g.lineWidth = Math.max(1, w * 0.04);
      for (let m = 0; m < 2; m++) { const bx = x + (R() - 0.5) * w * 0.5, by = y + (R() - 0.5) * w * 0.4; g.beginPath(); g.arc(bx, by + w * 0.2, w * 0.24, Math.PI * 1.2, Math.PI * 1.8); g.stroke(); }
    }
  }
  if (z === 1 && big >= 60000) {
    const n = big > 1500000 ? 11 : big > 500000 ? 8 : big > 180000 ? 5 : 3, tall = big > 500000 ? 1.5 : 1;
    const bs = []; for (let m = 0; m < n; m++) bs.push([(R() - 0.5) * w * 0.66, (R() - 0.5) * w * 0.5, w * (0.07 + R() * 0.05), w * (0.09 + R() * 0.1) * tall]);
    bs.sort((a, b) => a[1] - b[1]);
    for (const [dx, dy, bw, bh] of bs) { const bx = x + dx, by = y + dy;
      g.fillStyle = 'rgba(40,30,20,.3)'; g.fillRect(bx - bw + bw * 0.5, by - bh * 0.15, bw * 2, bh * 0.4);
      g.fillStyle = '#efe6d2'; g.fillRect(bx - bw, by - bh, bw * 2, bh);
      g.fillStyle = '#c9bca3'; g.fillRect(bx, by - bh, bw, bh);
      g.fillStyle = tall > 1 && bh > w * 0.2 ? '#5d7f93' : '#b3563a'; g.fillRect(bx - bw, by - bh, bw * 2, Math.max(1, bh * 0.2)); }
  }
  g.globalAlpha = 1;
}
function paint(g, k, ox, oy, c0, c1, r0, r1, detail) {
  const col = S.lens ? colL : colT, w = HW * k, e = 1 + 0.9 / w;
  const cx = CORN.map((c) => c[0] * k * e), cy = CORN.map((c) => c[1] * k * e);
  const pat = g.createPattern(hatch, 'repeat');
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    const i = r * COLS + c, x = (HX[i] - ox) * k, y = (HY[i] - oy) * k;
    g.beginPath(); g.moveTo(x + cx[0], y + cy[0]); for (let m = 1; m < 6; m++) g.lineTo(x + cx[m], y + cy[m]); g.closePath();
    g.fillStyle = `rgb(${col[i * 3]},${col[i * 3 + 1]},${col[i * 3 + 2]})`; g.fill();
    if (!sea(i) && zone[i] === 2) { g.fillStyle = pat; g.fill(); }
  }
  if (shade && !S.lens) { // hillshade, one image pixel per km of world space
    const x0 = clamp(HX[r0 * COLS + c0] - HW * 1.5, 0, shade.width), y0 = clamp(HY[r0 * COLS] - HW, 0, shade.height), x1 = clamp(HX[r0 * COLS + c1] + HW * 1.5, 0, shade.width), y1 = clamp(HY[r1 * COLS] + HW, 0, shade.height);
    if (x1 > x0 && y1 > y0) { g.save(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.9; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.drawImage(shade, x0, y0, x1 - x0, y1 - y0, (x0 - ox) * k, (y0 - oy) * k, (x1 - x0) * k, (y1 - y0) * k); g.restore(); } }
  if (!S.lens && detail && w >= 9) { const big = w >= 46 * (g === ctx ? dpr : 1);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const i = r * COLS + c, x = (HX[i] - ox) * k, y = (HY[i] - oy) * k; if (big) glyphsBig(g, i, x, y, w, cx, cy); else glyphs(g, i, x, y, w); } }
}
// close-up art for the city view: fields, woods, villages and city blocks, all drawn from the hex's own data
const FIELD = ['#a9c25a', '#c9cf6a', '#8fb04a', '#d8cf7c', '#9bbb55', '#bcc765', '#7fa544', '#e0d58a'];
function house(g, bx, by, bw, bh, roof, wall) {
  g.fillStyle = 'rgba(30,25,15,.28)'; g.fillRect(bx - bw * 0.2, by - bh * 0.12, bw * 2.3, bh * 0.3);
  g.fillStyle = wall; g.fillRect(bx - bw, by - bh, bw * 2, bh); g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(bx, by - bh, bw, bh);
  g.fillStyle = roof; g.beginPath(); g.moveTo(bx - bw * 1.15, by - bh); g.lineTo(bx, by - bh - bw * 0.9); g.lineTo(bx + bw * 1.15, by - bh); g.fill();
}
function tower(g, bx, by, bw, bh, glass) {
  g.fillStyle = 'rgba(30,25,15,.3)'; g.beginPath(); g.moveTo(bx - bw, by); g.lineTo(bx + bw * 1.9, by); g.lineTo(bx + bw * 2.5, by - bh * 0.22); g.lineTo(bx + bw, by - bh * 0.22); g.fill();
  g.fillStyle = glass ? '#9db7c6' : '#eadfc8'; g.fillRect(bx - bw, by - bh, bw * 1.2, bh);
  g.fillStyle = glass ? '#6f8c9e' : '#c2b497'; g.fillRect(bx + bw * 0.2, by - bh, bw * 0.8, bh);
  g.fillStyle = glass ? '#c8dde8' : '#b65a3c'; g.fillRect(bx - bw, by - bh - 1, bw * 2, Math.max(1.5, bw * 0.22));
  if (bw > 3.2) { g.fillStyle = glass ? 'rgba(240,250,255,.55)' : 'rgba(70,55,40,.45)'; const st = Math.max(3, bw * 0.55); for (let yy = by - bh + st; yy < by - st * 0.6; yy += st) g.fillRect(bx - bw * 0.78, yy, bw * 0.78, Math.max(1, st * 0.3)); }
}
function glyphsBig(g, i, x, y, w, cx, cy) {
  if (sea(i)) return; const z = zone[i]; if (z !== 1) { glyphs(g, i, x, y, w); return; }
  const R = rng(i * 9973 + 11), rel = relief[i], p = pop[i], cr = crop[i] / 255, tr = tree[i] / 255;
  if (cr > 0.25 && rel < 2) { // patchwork of fields, clipped to the hex
    g.save(); g.beginPath(); g.moveTo(x + cx[0], y + cy[0]); for (let m = 1; m < 6; m++) g.lineTo(x + cx[m], y + cy[m]); g.closePath(); g.clip();
    const a = R() * Math.PI; g.translate(x, y); g.rotate(a); const rows = 5, hh = w * 1.2 / rows; g.globalAlpha = clamp(cr * 1.1, 0.35, 0.85);
    for (let m = 0; m < rows; m++) { let xx = -w * 0.62; while (xx < w * 0.62) { const ww = w * (0.14 + R() * 0.26); g.fillStyle = FIELD[(R() * FIELD.length) | 0]; g.fillRect(xx, -w * 0.6 + m * hh, ww - 1, hh - 1);
        if (R() < 0.45 && w > 70) { g.strokeStyle = 'rgba(60,90,30,.28)'; g.lineWidth = 1; for (let q = 1; q < 4; q++) { g.beginPath(); g.moveTo(xx, -w * 0.6 + m * hh + q * hh / 4); g.lineTo(xx + ww - 1, -w * 0.6 + m * hh + q * hh / 4); g.stroke(); } } xx += ww; } }
    g.restore();
  }
  if (rel >= 1 || biome[i] === 8) glyphs(g, i, x, y, w, true);
  if (tr > 0.12 && rel < 3) { const n = Math.min(26, 3 + (tr * 40 | 0)), con = elev[i] > 1400;
    for (let m = 0; m < n; m++) { const an = R() * 6.283, rr = Math.sqrt(R()) * w * 0.42, bx = x + Math.cos(an) * rr, by = y + Math.sin(an) * rr * 0.9, r = w * 0.035 * (0.8 + R() * 0.5);
      g.fillStyle = 'rgba(25,40,20,.25)'; g.beginPath(); g.ellipse(bx + r * 0.5, by + r * 0.9, r, r * 0.4, 0, 0, 7); g.fill(); g.fillStyle = con ? '#255637' : '#34703a';
      if (con) { g.beginPath(); g.moveTo(bx, by - r * 2.2); g.lineTo(bx - r, by + r * 0.7); g.lineTo(bx + r, by + r * 0.7); g.fill(); }
      else { g.beginPath(); g.arc(bx, by, r, 0, 7); g.fill(); g.fillStyle = 'rgba(190,225,140,.4)'; g.beginPath(); g.arc(bx - r * 0.3, by - r * 0.3, r * 0.45, 0, 7); g.fill(); } } }
  if (p >= 6000) { // settlements: villages below 60,000 people in the hex, city blocks above
    const bs = [], urban = p >= 60000, n = urban ? clamp(Math.round(6 + Math.sqrt(p / 1500)), 8, 46) : clamp(Math.round(p / 9000), 1, 6), spread = urban ? clamp(0.16 + Math.sqrt(p / 4e6) * 0.4, 0.18, 0.42) : 0.36;
    for (let m = 0; m < n; m++) { const an = R() * 6.283, rr = Math.pow(R(), urban ? 0.8 : 0.5) * w * spread; bs.push([Math.cos(an) * rr, Math.sin(an) * rr * 0.8, rr / (w * spread), R(), R()]); }
    bs.sort((a, b) => a[1] - b[1]);
    if (urban) { g.fillStyle = 'rgba(205,196,178,.5)'; g.beginPath(); g.ellipse(x, y, w * spread * 1.15, w * spread * 0.95, 0, 0, 7); g.fill(); }
    for (const [dx, dy, cen, r1, r2] of bs) { const bx = x + dx, by = y + dy;
      if (!urban) house(g, bx, by, w * 0.022, w * 0.026, r1 < 0.5 ? '#a8553a' : '#8b6a4a', '#efe6d0');
      else { const core = 1 - cen, tall = p > 900000 ? 2.6 : p > 300000 ? 1.8 : 1.15, bh = w * (0.035 + core * core * 0.07 * tall + r1 * 0.02), bw = w * (0.02 + r2 * 0.012);
        if (bh < w * 0.055) house(g, bx, by, bw, bh * 0.8, r2 < 0.5 ? '#a8553a' : '#7d8a93', '#efe6d0'); else tower(g, bx, by, bw, bh, p > 900000 && core > 0.55 && r1 > 0.35); } }
  }
}
function rebuildCache() { const g = cache.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); paint(g, CACHE_K, 0, 0, 0, COLS - 1, 0, ROWS - 1, true); needs = true; if (typeof buildMini === 'function') buildMini(); }

// ───────────────────────────────────────────────────────────── drawing
const num = (n) => n == null ? '–' : Math.round(n).toLocaleString('en-US');
const short = (n) => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : '' + n;
const sx = (x) => (x - view.x) * view.k, sy = (y) => (y - view.y) * view.k;
function text(str, x, y, o) {
  ctx.font = o.font; ctx.textAlign = o.align || 'center'; ctx.textBaseline = o.base || 'middle';
  if (o.ls) { try { ctx.letterSpacing = o.ls; } catch (e) {} }
  if (o.halo) { ctx.lineJoin = 'round'; ctx.lineWidth = o.hw || 3; ctx.strokeStyle = o.halo; ctx.strokeText(str, x, y); }
  ctx.fillStyle = o.fill; ctx.fillText(str, x, y);
  if (o.ls) { try { ctx.letterSpacing = '0px'; } catch (e) {} }
}
const SERIF = '"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif', SANS = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';
let placed = [];
const free = (x, y, w, h) => { for (const p of placed) if (x < p[0] + p[2] && x + w > p[0] && y < p[1] + p[3] && y + h > p[1]) return false; placed.push([x, y, w, h]); return true; };
function roundel(x, y, r, fill, glyph, stroke) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 1.4; ctx.strokeStyle = stroke || '#f1d892'; ctx.stroke();
  ctx.fillStyle = stroke || '#f1d892'; ctx.beginPath();
  if (glyph === 'peak') { ctx.moveTo(x - r * 0.6, y + r * 0.45); ctx.lineTo(x, y - r * 0.6); ctx.lineTo(x + r * 0.6, y + r * 0.45); }
  else if (glyph === 'air') { ctx.moveTo(x, y - r * 0.65); ctx.lineTo(x + r * 0.18, y - r * 0.1); ctx.lineTo(x + r * 0.7, y + r * 0.25); ctx.lineTo(x + r * 0.15, y + r * 0.2); ctx.lineTo(x + r * 0.3, y + r * 0.65); ctx.lineTo(x, y + r * 0.45); ctx.lineTo(x - r * 0.3, y + r * 0.65); ctx.lineTo(x - r * 0.15, y + r * 0.2); ctx.lineTo(x - r * 0.7, y + r * 0.25); ctx.lineTo(x - r * 0.18, y - r * 0.1); }
  else if (glyph === 'port') { ctx.rect(x - r * 0.12, y - r * 0.6, r * 0.24, r * 1.1); ctx.rect(x - r * 0.45, y - r * 0.3, r * 0.9, r * 0.2); ctx.fill(); ctx.beginPath(); ctx.arc(x, y + r * 0.1, r * 0.55, 0.15, Math.PI - 0.15); ctx.lineWidth = r * 0.22; ctx.stroke(); return; }
  else if (glyph === 'bolt') { ctx.moveTo(x + r * 0.15, y - r * 0.7); ctx.lineTo(x - r * 0.45, y + r * 0.12); ctx.lineTo(x - r * 0.02, y + r * 0.12); ctx.lineTo(x - r * 0.18, y + r * 0.7); ctx.lineTo(x + r * 0.45, y - r * 0.15); ctx.lineTo(x + r * 0.02, y - r * 0.15); }
  else if (glyph === 'works') { ctx.rect(x - r * 0.6, y - r * 0.15, r * 1.2, r * 0.3); ctx.rect(x - r * 0.45, y - r * 0.5, r * 0.2, r * 1); ctx.rect(x + r * 0.25, y - r * 0.5, r * 0.2, r * 1); }
  else if (glyph === 'nature') { ctx.moveTo(x, y - r * 0.65); ctx.quadraticCurveTo(x + r * 0.75, y, x, y + r * 0.65); ctx.quadraticCurveTo(x - r * 0.75, y, x, y - r * 0.65); }
  else if (glyph === 'pass') { ctx.moveTo(x - r * 0.65, y + r * 0.4); ctx.lineTo(x - r * 0.25, y - r * 0.5); ctx.lineTo(x, y + r * 0.1); ctx.lineTo(x + r * 0.25, y - r * 0.5); ctx.lineTo(x + r * 0.65, y + r * 0.4); }
  else { ctx.moveTo(x - r * 0.6, y + r * 0.5); ctx.lineTo(x - r * 0.6, y - r * 0.05); ctx.lineTo(x, y - r * 0.6); ctx.lineTo(x + r * 0.6, y - r * 0.05); ctx.lineTo(x + r * 0.6, y + r * 0.5); }
  ctx.fill();
}
const cityMin = () => { const k = view.k; return k < 0.5 ? 1.5e6 : k < 0.8 ? 7e5 : k < 1.4 ? 3e5 : k < 2.6 ? 1.3e5 : k < 4.5 ? 6e4 : 0; };
const FUEL = { Hydro: ['Hydropower', '#1f5f8f'], Gas: ['Gas', '#8a4a2a'], Oil: ['Oil', '#5a4636'], Coal: ['Coal', '#3a3a3e'], Nuclear: ['Nuclear', '#5d3f8a'], Solar: ['Solar', '#a8781a'], Wind: ['Wind', '#2a7f79'], Biomass: ['Biomass', '#4d7030'] };
const mwFmt = (v) => v >= 1000 ? (v / 1000).toFixed(v >= 10000 ? 0 : 1).replace(/\.0$/, '') + ' GW' : Math.round(v) + ' MW';
const KIND = { peak: 'Peak', nature: 'Natural wonder', pass: 'Mountain pass', heritage: 'Heritage site', monument: 'National monument', works: 'Great work' };

function draw() {
  needs = false; placed = [];
  const k = view.k, K = k * dpr, lens = S.lens;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = lens ? '#0e202e' : '#1b4a72'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (K <= CACHE_K * 1.7) { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(cache, -view.x * K, -view.y * K, cache.width * K / CACHE_K, cache.height * K / CACHE_K); }
  else { const c0 = clamp(Math.floor(view.x / HW) - 1, 0, COLS - 1), c1 = clamp(Math.ceil((view.x + VW / k) / HW) + 1, 0, COLS - 1), r0 = clamp(Math.floor(view.y / RH) - 1, 0, ROWS - 1), r1 = clamp(Math.ceil((view.y + VH / k) / RH) + 1, 0, ROWS - 1);
    paint(ctx, K, view.x, view.y, c0, c1, r0, r1, true); }
  { const x0 = -view.x * K, y0 = -view.y * K, x1 = x0 + WORLD_W * K, y1 = y0 + (WORLD_H - HS) * K, f = Math.max(30, 70 * K), dark = '#081820';
    const edge = (gx0, gy0, gx1, gy1, rx, ry, rw, rh) => { const gr = ctx.createLinearGradient(gx0, gy0, gx1, gy1); gr.addColorStop(0, dark); gr.addColorStop(1, 'rgba(8,24,32,0)'); ctx.fillStyle = gr; ctx.fillRect(rx, ry, rw, rh); };
    edge(x0, 0, x0 + f, 0, x0 - 2, y0, f + 2, y1 - y0); edge(x1, 0, x1 - f, 0, x1 - f, y0, f + 2, y1 - y0); edge(0, y0, 0, y0 + f, x0, y0 - 2, x1 - x0, f + 2); edge(0, y1, 0, y1 - f, x0, y1 - f, x1 - x0, f + 2);
    ctx.fillStyle = dark; ctx.fillRect(0, 0, x0, cv.height); ctx.fillRect(x1, 0, cv.width - x1, cv.height); ctx.fillRect(0, 0, cv.width, y0); ctx.fillRect(0, y1, cv.width, cv.height - y1); }
  // world-space strokes
  ctx.setTransform(K, 0, 0, K, -view.x * K, -view.y * K);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, WORLD_W, WORLD_H - HS); ctx.clip();
  const lw = (px) => { ctx.lineWidth = px / k; }; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const zf = clamp(Math.pow(k, 0.45), 0.7, 2.6);
  if (S.layers.rivers) {
    ctx.fillStyle = lens ? 'rgba(90,150,190,.5)' : '#4a93b0'; ctx.fill(VP.lakes);
    ctx.strokeStyle = lens ? 'rgba(120,180,220,.45)' : '#3f8fb5';
    lw(2.3 * zf); ctx.stroke(VP.riverA); lw(1.5 * zf); ctx.stroke(VP.riverB); if (k > 0.8) { lw(1 * zf); ctx.stroke(VP.riverC); }
    if (!lens) { ctx.strokeStyle = 'rgba(200,235,250,.5)'; lw(0.7 * zf); ctx.stroke(VP.riverA); }
  }
  ctx.strokeStyle = lens ? 'rgba(255,255,255,.12)' : 'rgba(240,250,255,.35)'; lw(1); ctx.stroke(P.coast);
  if (k > 2.2) { ctx.strokeStyle = lens ? 'rgba(0,0,0,.35)' : 'rgba(60,45,20,.34)'; lw(1); ctx.stroke(P.dist); }
  const rz = clamp(Math.pow(k, 0.62), 0.7, 5.5);
  if (S.layers.roads && k > 0.9) {
    if (k > 3) { ctx.strokeStyle = lens ? 'rgba(255,255,255,.1)' : 'rgba(90,60,35,.55)'; lw(1.5 * rz); ctx.stroke(VP.roadC); if (!lens) { ctx.strokeStyle = 'rgba(245,236,205,.85)'; lw(0.8 * rz); ctx.stroke(VP.roadC); } }
    if (k > 1.5) { ctx.strokeStyle = lens ? 'rgba(255,255,255,.14)' : 'rgba(96,58,30,.7)'; lw(1.7 * rz); ctx.stroke(VP.roadB); if (!lens) { ctx.strokeStyle = 'rgba(250,228,150,.9)'; lw(0.9 * rz); ctx.stroke(VP.roadB); } }
    ctx.strokeStyle = lens ? 'rgba(255,255,255,.22)' : 'rgba(70,35,20,.85)'; lw(2.2 * rz); ctx.stroke(VP.roadA);
    if (!lens) { ctx.strokeStyle = '#f4a94a'; lw(1.2 * rz); ctx.stroke(VP.roadA); } }
  if (S.layers.rail && k > 1.2) { ctx.lineCap = 'butt'; ctx.strokeStyle = lens ? 'rgba(255,255,255,.4)' : 'rgba(28,24,22,.9)'; lw(1.5 * rz); ctx.stroke(VP.rails);
    ctx.strokeStyle = lens ? 'rgba(20,30,40,.8)' : 'rgba(240,236,224,.95)'; lw(0.8 * rz); ctx.setLineDash([4 * rz / k, 4 * rz / k]); ctx.stroke(VP.rails); ctx.setLineDash([]); ctx.lineCap = 'round'; }
  ctx.strokeStyle = 'rgba(255,255,255,.16)'; lw(1); ctx.stroke(P.ctx);
  ctx.strokeStyle = lens ? 'rgba(255,255,255,.55)' : 'rgba(70,38,96,.6)'; lw(1.7 * zf); ctx.stroke(P.prov);
  ctx.strokeStyle = lens ? 'rgba(255,255,255,.4)' : 'rgba(40,30,20,.55)'; lw(1.2 * zf); ctx.setLineDash([1 / k, 4 / k]); ctx.stroke(P.claim); ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(20,16,12,.55)'; lw(4.2 * zf); ctx.stroke(P.intl);
  ctx.strokeStyle = lens ? '#fff3cf' : '#f6e3a6'; lw(1.8 * zf); ctx.stroke(P.intl);
  ctx.lineCap = 'butt'; ctx.strokeStyle = 'rgba(20,16,12,.6)'; lw(3.6 * zf); ctx.setLineDash([7 / k, 5 / k]); ctx.stroke(P.loc);
  ctx.strokeStyle = '#ff8a6a'; lw(1.7 * zf); ctx.stroke(P.loc); ctx.setLineDash([]); ctx.lineCap = 'round';
  if (selPath) { ctx.strokeStyle = 'rgba(0,0,0,.6)'; lw(6); ctx.stroke(selPath); ctx.strokeStyle = '#ffffff'; lw(2.6); ctx.stroke(selPath); }
  if (S.city) { ctx.fillStyle = 'rgba(8,18,14,.42)'; ctx.fill(S.city.mask, 'evenodd'); ctx.strokeStyle = 'rgba(20,14,4,.7)'; lw(6); ctx.stroke(S.city.path); ctx.strokeStyle = '#ffd96a'; lw(2.6); ctx.stroke(S.city.path); }
  if (hover >= 0 && zone[hover] === 1) { ctx.beginPath(); CORN.forEach((c, m) => m ? ctx.lineTo(HX[hover] + c[0], HY[hover] + c[1]) : ctx.moveTo(HX[hover] + c[0], HY[hover] + c[1])); ctx.closePath(); ctx.strokeStyle = 'rgba(255,255,255,.9)'; lw(1.5); ctx.stroke(); }

  ctx.restore();
  // screen-space symbols and labels
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const on = (o) => { const x = sx(o.x), y = sy(o.y); return x > -80 && y > -40 && x < VW + 80 && y < VH + 40; };
  if (S.layers.labels) {
    for (const l of vec.labels) { if (!on(l)) continue; const x = sx(l.x), y = sy(l.y);
      if (l.k === 'country') text(l.n, x, y, { font: `${clamp(13 * Math.sqrt(k) + 6, 12, 30)}px ${SERIF}`, fill: 'rgba(245,238,215,.5)', ls: '0.3em' });
      else if (l.k === 'sea') text(l.n, x, y, { font: `italic ${clamp(12 * Math.sqrt(k) + 6, 12, 28)}px ${SERIF}`, fill: 'rgba(190,225,245,.6)', ls: '0.25em' });
      else if (k > 0.75 && k < 6 && !lens) text(l.n, x, y, { font: `italic ${clamp(10 + k * 1.4, 11, 17)}px ${SERIF}`, fill: 'rgba(40,30,15,.62)', halo: 'rgba(255,250,225,.28)', hw: 2.5 }); }
    for (const z of ZL) { const x = sx(z.x), y = sy(z.y); if (k < z.min) continue;
      const fs = clamp(9.5 + k * 1.5, 10, 15); z.lines.forEach((t, m) => text(t, x, y + m * (fs + 3), { font: `${m ? 'italic ' : ''}${m ? fs - 1 : fs}px ${m ? SANS : SERIF}`, fill: z.fill || 'rgba(255,246,222,.92)', halo: 'rgba(15,18,16,.7)', hw: 3, ls: m ? '0px' : '0.08em' })); }
    if (k < 1.5) for (const p of provAcc) { if (!p.n) continue; const x = sx(p.x / p.n), y = sy(p.y / p.n); if (p.n < 400 && k < 0.95) continue;
      text(provName(p.name).toUpperCase().replace('ISLAMABAD CAPITAL TERRITORY', ''), x, y, { font: `${clamp(8 + k * 9, 10, 17)}px ${SERIF}`, fill: lens ? 'rgba(255,255,255,.8)' : 'rgba(52,26,70,.78)', halo: lens ? 'rgba(0,0,0,.5)' : 'rgba(255,248,220,.4)', hw: 3, ls: '0.22em' }); }
    if (k > 3.3) for (const d of D) { if (!d.hexes || d.x == null) continue; const x = sx(d.x + HW / 2), y = sy(d.y + HS); if (x < 0 || y < 0 || x > VW || y > VH) continue;
      text(d.name.toUpperCase(), x, y + HW * k * 0.62, { font: `${clamp(8 + k * 0.6, 9.5, 13)}px ${SANS}`, fill: lens ? 'rgba(255,255,255,.75)' : 'rgba(45,30,15,.7)', halo: lens ? 'rgba(0,0,0,.45)' : 'rgba(255,250,225,.45)', hw: 2.5, ls: '0.14em' }); }
  }
  if (S.layers.marks && k > 0.75) for (const m of vec.landmarks) { if (!on(m)) continue; const x = sx(m.x), y = sy(m.y), r = clamp(5 + k, 6, 10); roundel(x, y, r, '#17382d', m.k === 'monument' ? 'heritage' : m.k);
    if (k > 2.4 && S.layers.labels) text(m.n, x, y + r + 8, { font: `italic 11px ${SERIF}`, fill: '#fff4cf', halo: 'rgba(15,25,20,.8)', hw: 3 }); }
  if (S.layers.air && k > 1.1) { for (const a of vec.airports) { if (!on(a)) continue; const x = sx(a.x), y = sy(a.y), r = a.big ? 8 : 6.5; roundel(x + 12, y - 12, r, '#233f59', 'air', '#cfe6f7');
      if (k > 3 && S.layers.labels) text(a.iata, x + 12, y - 12 - r - 6, { font: `600 9.5px ${SANS}`, fill: '#dff0fb', halo: 'rgba(10,25,40,.8)', hw: 2.5 }); }
    for (const p of vec.ports) { if (!on(p)) continue; roundel(sx(p.x), sy(p.y) + 12, 7.5, '#1c4a66', 'port', '#cfe6f7'); } }
  const plantLabels = [];
  if (S.layers.power && k > 1.5) for (const q of vec.plants) { if (!(q.mw >= 900 || (k > 2.6 && q.mw >= 250) || k > 4.5) || !on(q)) continue; const x = sx(q.x), y = sy(q.y), r = clamp(4.5 + Math.sqrt(q.mw) / 14 + k * 0.25, 6, 12);
    roundel(x - 11, y + 11, r, FUEL[q.f] ? FUEL[q.f][1] : '#4a4038', 'bolt', '#fff3c4'); q._at = [x - 11, y + 11, r];
    if (k > 5.5 && S.layers.labels) plantLabels.push([q, x - 11, y + 11 + r + 8]); }
  if (S.city && k > 4) for (const i of S.city.hexes) { const x = sx(HX[i]), y = sy(HY[i]) + HS * k * 0.62; if (x < -60 || y < -20 || x > VW + 60 || y > VH + 20) continue;
    const t = '≈' + short(pop[i]); ctx.font = `600 11px ${SANS}`; const tw = ctx.measureText(t).width + 12; ctx.beginPath(); ctx.roundRect(x - tw / 2, y - 9, tw, 18, 9); ctx.fillStyle = 'rgba(12,30,24,.88)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,217,106,.55)'; ctx.lineWidth = 1; ctx.stroke();
    text(t, x, y + 0.5, { font: `600 11px ${SANS}`, fill: '#fff3c4' }); }
  // cities
  const minPop = cityMin();
  for (const c of cities) {
    if (!on(c)) continue; if (!(c.cap || (c.pop || 0) >= minPop || (c.src === 'geonames' && k > 1.4))) continue;
    const x = sx(c.x), y = sy(c.y), isCap = c.cap === 'national';
    const fs = c.pop > 3e6 ? 14 : c.pop > 8e5 ? 12.5 : 11.5; ctx.font = `600 ${fs}px ${SANS}`;
    const label = c.n, pill = c.pop ? short(c.pop) : '', tw = ctx.measureText(label).width; ctx.font = `700 ${fs - 2}px ${SANS}`; const pw = pill ? ctx.measureText(pill).width + 12 : 0;
    const bw = tw + pw + 15 + (c.cap ? 12 : 0), bh = fs + 8, bx = x - bw / 2, by = y - bh - 9;
    if (!free(bx - 2, by - 2, bw + 4, bh + 13)) { ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 7); ctx.fillStyle = '#fff6d6'; ctx.fill(); ctx.strokeStyle = '#2a1c0c'; ctx.lineWidth = 1; ctx.stroke(); c._box = null; continue; }
    c._box = [bx, by, bw, bh + 9];
    ctx.beginPath(); ctx.moveTo(x - 4, by + bh - 0.5); ctx.lineTo(x, y - 2); ctx.lineTo(x + 4, by + bh - 0.5); ctx.fillStyle = 'rgba(12,30,24,.92)'; ctx.fill();
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 5); ctx.fillStyle = 'rgba(12,30,24,.92)'; ctx.fill(); ctx.strokeStyle = isCap ? '#f1d892' : 'rgba(217,182,98,.6)'; ctx.lineWidth = isCap ? 1.6 : 1; ctx.stroke();
    let tx = bx + 8;
    if (pill) { ctx.save(); ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 5); ctx.clip(); ctx.fillStyle = PROVCOL[c.prov] || '#6b5a2a'; ctx.fillRect(bx, by, pw + 3, bh); ctx.restore(); text(pill, bx + (pw + 3) / 2, by + bh / 2 + 0.5, { font: `700 ${fs - 2}px ${SANS}`, fill: '#fffbe8' }); tx = bx + pw + 9; }
    if (c.cap) { ctx.fillStyle = '#f1d892'; ctx.beginPath(); const sxs = tx + 4, sys = by + bh / 2; for (let m = 0; m < 10; m++) { const a = -Math.PI / 2 + m * Math.PI / 5, rr = m & 1 ? 2 : 4.6; ctx.lineTo(sxs + Math.cos(a) * rr, sys + Math.sin(a) * rr); } ctx.fill(); tx += 12; }
    text(label, tx, by + bh / 2 + 0.5, { font: `600 ${fs}px ${SANS}`, fill: '#fbf5e2', align: 'left' });
  }
  for (const [q, x, y] of plantLabels) if (free(x - 60, y - 8, 120, 15)) text(`${q.n} · ${mwFmt(q.mw)}`, x, y, { font: `600 10.5px ${SANS}`, fill: '#fff3c4', halo: 'rgba(20,16,8,.85)', hw: 3 });
  drawMini();
}
const PROVCOL = { Punjab: '#2f7d4f', Sindh: '#2f6f9a', 'Khyber Pakhtunkhwa': '#8a5a2b', Balochistan: '#a2562f', Islamabad: '#7a4f9a', 'Azad Kashmir': '#4f6f3a', 'Gilgit Baltistan': '#4a6f86' };
// ───────────────────────────────────────────────────────────── minimap
const mini = $('mini'), mctx = mini.getContext('2d'), miniBg = document.createElement('canvas');
const MW = 176, MH = Math.round(MW * (WORLD_H - HS) / WORLD_W);
function buildMini() { miniBg.width = MW * 2; miniBg.height = MH * 2; const g = miniBg.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(cache, 0, 0, cache.width, (WORLD_H - HS) * CACHE_K, 0, 0, MW * 2, MH * 2); }
function drawMini() { if (mini.width !== MW * 2) { mini.width = MW * 2; mini.height = MH * 2; mini.style.width = MW + 'px'; mini.style.height = MH + 'px'; }
  mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.drawImage(miniBg, 0, 0); const f = MW * 2 / WORLD_W, x = view.x * f, y = view.y * f, w = VW / view.k * f, h = VH / view.k * f;
  mctx.fillStyle = 'rgba(255,255,255,.12)'; mctx.fillRect(x, y, w, h); mctx.strokeStyle = '#fff3c4'; mctx.lineWidth = 2.5; mctx.strokeRect(x, y, w, h); }
{ let down = false; const jump = (e) => { const r = mini.getBoundingClientRect(), wx = (e.clientX - r.left) / r.width * WORLD_W, wy = (e.clientY - r.top) / r.height * (WORLD_H - HS); anim = null; view.x = wx - VW / view.k / 2; view.y = wy - VH / view.k / 2; clampView(); needs = true; };
  mini.addEventListener('pointerdown', (e) => { down = true; try { mini.setPointerCapture(e.pointerId); } catch (err) {} jump(e); }); mini.addEventListener('pointermove', (e) => { if (down) jump(e); });
  mini.addEventListener('pointerup', () => { down = false; saveHash(); }); mini.addEventListener('pointercancel', () => { down = false; }); }
// disputed-area labels, positioned from the data
const ZL = [];
{ const acc = (pts) => { let x = 0, y = 0; for (const i of pts) { x += HX[i]; y += HY[i]; } return { x: x / pts.length, y: y / pts.length }; };
  const mid = WORLD_H * 0.6, nz = [], szn = []; for (let i = 0; i < N; i++) if (zone[i] === 2) (HY[i] < mid ? nz : szn).push(i);
  if (nz.length) ZL.push({ ...acc(nz), min: 0.3, lines: ['JAMMU & KASHMIR', 'disputed territory · final status undecided'] });
  if (szn.length > 3) ZL.push({ ...acc(szn), min: 1, lines: ['JUNAGADH & MANAVADAR', 'shown on Pakistan’s official map · not administered'] });
  if (locPts.length) { const p = acc(locPts.filter((i) => HY[i] < mid)); ZL.push({ x: p.x - 18, y: p.y + 34, min: 1.3, fill: '#ffb39c', lines: ['Line of Control'] }); }
  if (undefPts.length) { const p = acc(undefPts); ZL.push({ x: p.x + 30, y: p.y, min: 0.9, fill: 'rgba(255,246,222,.75)', lines: ['frontier undefined'] }); } }

// ───────────────────────────────────────────────────────────── view control
function resize() { dpr = Math.min(window.devicePixelRatio || 1, 2); VW = innerWidth; VH = innerHeight; cv.width = VW * dpr; cv.height = VH * dpr; needs = true; }
const KMIN = () => Math.min(VW / WORLD_W, VH / WORLD_H) * 0.9, KMAX = 26;
function clampView() { view.k = clamp(view.k, KMIN(), KMAX); const mx = VW / view.k * 0.5, my = VH / view.k * 0.5; view.x = clamp(view.x, -mx, WORLD_W - mx); view.y = clamp(view.y, -my, WORLD_H - my); }
function zoomAt(px, py, f) { const wx = view.x + px / view.k, wy = view.y + py / view.k; view.k = clamp(view.k * f, KMIN(), KMAX); view.x = wx - px / view.k; view.y = wy - py / view.k; clampView(); needs = true; }
let anim = null;
function fly(cx, cy, k, inst) { if (inst) { k = clamp(k, KMIN(), KMAX); anim = null; view.k = k; view.x = cx - VW / k / 2; view.y = cy - VH / k / 2; clampView(); needs = true; return; } const a = { x: view.x + VW / view.k / 2, y: view.y + VH / view.k / 2, k: view.k }, t0 = performance.now(); k = clamp(k, KMIN(), KMAX);
  anim = (now) => { let t = clamp((now - t0) / 700, 0, 1); t = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; const kk = Math.exp(Math.log(a.k) + (Math.log(k) - Math.log(a.k)) * t), x = a.x + (cx - a.x) * t, y = a.y + (cy - a.y) * t;
    view.k = kk; view.x = x - VW / kk / 2; view.y = y - VH / kk / 2; needs = true; if (t >= 1) anim = null; }; }
function home(instant) { let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0; for (let i = 0; i < N; i++) if (zone[i] === 1) { x0 = Math.min(x0, HX[i]); x1 = Math.max(x1, HX[i]); y0 = Math.min(y0, HY[i]); y1 = Math.max(y1, HY[i]); }
  const k = Math.min(VW / (x1 - x0), (VH - 60) / (y1 - y0)) * 0.86; if (instant) { view.k = k; view.x = (x0 + x1) / 2 - VW / k / 2; view.y = (y0 + y1) / 2 - VH / k / 2; clampView(); needs = true; } else fly((x0 + x1) / 2, (y0 + y1) / 2, k); }

const ptrs = new Map(); let moved = 0, pinch = 0;
cv.addEventListener('pointerdown', (e) => { try { cv.setPointerCapture(e.pointerId); } catch (err) {} ptrs.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; anim = null; cv.classList.add('drag'); if (ptrs.size === 2) { const p = [...ptrs.values()]; pinch = Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]); } });
cv.addEventListener('pointermove', (e) => {
  const p = ptrs.get(e.pointerId);
  if (!p) { onHover(e); return; }
  const dx = e.clientX - p[0], dy = e.clientY - p[1]; ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptrs.size === 1) { view.x -= dx / view.k; view.y -= dy / view.k; moved += Math.abs(dx) + Math.abs(dy); clampView(); needs = true; }
  else if (ptrs.size === 2) { const q = [...ptrs.values()], d = Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]); if (pinch) zoomAt((q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2, d / pinch); pinch = d; moved = 99; }
});
const up = (e) => { if (ptrs.has(e.pointerId)) { ptrs.delete(e.pointerId); if (!ptrs.size) { cv.classList.remove('drag'); if (moved < 6 && e.type === 'pointerup') click(e.clientX, e.clientY); saveHash(); } pinch = 0; } };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('pointerleave', () => { hover = -1; $('tip').hidden = true; needs = true; });
cv.addEventListener('wheel', (e) => { e.preventDefault(); anim = null; zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0016))); saveHashSoon(); }, { passive: false });
cv.addEventListener('dblclick', (e) => { const wx = view.x + e.clientX / view.k, wy = view.y + e.clientY / view.k; fly(wx, wy, view.k * 2); });
addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') { return; } if (e.key === '+' || e.key === '=') zoomAt(VW / 2, VH / 2, 1.4); else if (e.key === '-') zoomAt(VW / 2, VH / 2, 1 / 1.4); else if (e.key === '0') home(); else if (e.key === '/') { e.preventDefault(); $('q').focus(); }
  else if (e.key === 'Escape') { if (!$('alm').hidden) $('alm').hidden = true; else if (!$('about').hidden) $('about').hidden = true; else select(null); } });
addEventListener('resize', () => { resize(); clampView(); });

// ───────────────────────────────────────────────────────────── picking, tooltip
function pick(px, py) {
  for (const c of cities) if (c._box && px >= c._box[0] && px <= c._box[0] + c._box[2] && py >= c._box[1] && py <= c._box[1] + c._box[3] && (c.cap || (c.pop || 0) >= cityMin() || c.src === 'geonames')) return { t: 'city', o: c };
  if (S.layers.marks && view.k > 0.75) for (const m of vec.landmarks) if (Math.hypot(sx(m.x) - px, sy(m.y) - py) < 11) return { t: 'mark', o: m };
  if (S.layers.power && view.k > 1.5) for (const q of vec.plants) if (q._at && (q.mw >= 900 || (view.k > 2.6 && q.mw >= 250) || view.k > 4.5) && Math.hypot(sx(q.x) - 11 - px, sy(q.y) + 11 - py) < q._at[2] + 2) return { t: 'plant', o: q };
  if (S.layers.air && view.k > 1.1) { for (const a of vec.airports) if (Math.hypot(sx(a.x) + 12 - px, sy(a.y) - 12 - py) < 10) return { t: 'air', o: a }; for (const p of vec.ports) if (Math.hypot(sx(p.x) - px, sy(p.y) + 12 - py) < 10) return { t: 'port', o: p }; }
  const i = hexAt(view.x + px / view.k, view.y + py / view.k); if (i < 0 || sea(i)) return null;
  if (zone[i] === 1) return { t: 'dist', o: D[dist[i]], i }; if (zone[i] === 2) return { t: 'disputed', i }; return null;
}
function click(px, py) { const p = pick(px, py); if (p && p.t === 'city') goCity(p.o); else select(p); }
const BIOME_NAME = ['Sea', 'Water', 'Snow and ice', 'Forest', 'Shrubland', 'Grassland', 'Cropland', 'Built-up', 'Desert', 'Bare rock', 'Wetland'];
function onHover(e) {
  if (e.pointerType === 'touch') return; const tip = $('tip'), p = pick(e.clientX, e.clientY); let h = -1, html = '';
  if (p && p.t === 'dist') { h = p.i; const d = p.o, l = S.lens, v = l ? l.value(p.i) : null;
    html = `<b>${d.name}</b> <span>· ${provName(d.prov)}</span><br>${BIOME_NAME[biome[p.i]]} · ${num(elev[p.i])} m` +
      (l ? `<br>${l.name}: <b>${v == null ? 'no data' : l.fmt(v)}</b>` : `<br>About ${pop[p.i] >= 1000 ? short(pop[p.i]) : pop[p.i] < 50 ? 'under 50' : num(pop[p.i])} people in this hex <span>(estimate)</span>`); }
  else if (p && p.t === 'city') html = `<b>${p.o.n}</b>${p.o.pop ? ` <span>· ${num(p.o.pop)} people (2023)</span>` : ''}`;
  else if (p && p.t === 'mark') html = `<b>${p.o.n}</b> <span>· ${KIND[p.o.k]}</span>`;
  else if (p && p.t === 'air') html = `<b>${p.o.n}</b> <span>· ${p.o.iata}</span>`;
  else if (p && p.t === 'plant') html = `<b>${esc(p.o.n)}</b> <span>· ${(FUEL[p.o.f] || [p.o.f])[0]} · ${mwFmt(p.o.mw)}</span>`;
  else if (p && p.t === 'port') html = `<b>${p.o.n}</b>`;
  else if (p && p.t === 'disputed') html = `<b>Disputed territory</b><br><span>Not administered by Pakistan. No data shown.</span>`;
  if (h !== hover) { hover = h; needs = true; }
  cv.style.cursor = p && p.t !== 'disputed' ? 'pointer' : '';
  if (!html) { tip.hidden = true; return; }
  tip.innerHTML = html; tip.hidden = false; const w = tip.offsetWidth, hh = tip.offsetHeight; tip.style.left = clamp(e.clientX + 14, 4, VW - w - 4) + 'px'; tip.style.top = clamp(e.clientY + 16, 4, VH - hh - 40) + 'px';
}

// ───────────────────────────────────────────────────────────── panels
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function row(label, v, key, max, fmt) { if (v == null) return ''; const m = max || 100, nat = NAT[key];
  return `<div class="row"><div class="l"><span>${label}</span><b>${(fmt || pc)(v)}</b></div><div class="meter"><i style="width:${clamp(v / m * 100, 0, 100)}%"></i>${nat != null ? `<u style="left:${clamp(nat / m * 100, 0, 100)}%"></u>` : ''}</div></div>`; }
function titles(d) { // playful labels, each a fixed rule on the data
  const t = [], x = d.d, me = d.n ? d.elevSum / d.n : 0, cr = d.n ? d.cropSum / d.n / 2.55 : 0;
  if (x) { if (x.urban >= 80) t.push(['Metropolis', 'urban share of 80% or more']); else if (x.agri >= 50 && cr >= 35) t.push(['Breadbasket', 'half of workers on farms and over a third of the land under crops']);
    if (x.lit >= 75) t.push(['Seat of learning', 'literacy of 75% or more']); if (x.solar >= 30) t.push(['Sun-powered', '30% or more of homes lit by solar panels']);
    if (x.growth >= 4) t.push(['Boomtown', 'population growing 4% a year or faster']); if (x.density < 25) t.push(['Open frontier', 'fewer than 25 people per km²']); }
  if (me >= 2500) t.push(['Roof of the world', 'average elevation above 2,500 m']); else if (me >= 1200) t.push(['Highland', 'average elevation above 1,200 m']);
  return t.slice(0, 3);
}
// ranks among districts with census tables (a district the census folds into another is not counted twice)
const RANKED = D.filter((d, i) => d.d && d.group === i), rankCache = {};
function rankOf(key, d) { if (!rankCache[key]) { const a = RANKED.slice().sort((x, y) => y.d[key] - x.d[key]); rankCache[key] = new Map(a.map((x, i) => [x, i + 1])); } return rankCache[key].get(D[d.group]) || null; }
const medal = (r, n, label) => r ? `<div class="medal ${r <= 3 ? 'g' : r <= Math.ceil(n * 0.1) ? 's' : r <= Math.ceil(n * 0.5) ? 'b' : 'n'}" title="Rank ${r} of ${n}"><b>#${r}</b><span>${label}</span></div>` : '';
const STAND = [['solar', 'Solar-lit homes', '% of homes'], ['mig', 'Newcomers', '% of residents moved in from elsewhere'], ['rented', 'Renters', '% of households rent'], ['gas', 'Gas kitchens', '% of homes cook with gas'],
  ['tap', 'Tap water', '% of homes drink tap water'], ['agri', 'Farm work', '% of workers on their own or family farm'], ['wSelf', 'Self-employment', '% of workers self-employed outside farming'], ['wBoss', 'Employers', '% of workers are employers'],
  ['wPaid', 'Wage work', '% of workers on a wage or salary'], ['empWomen', 'Women at work', '% of the employed are women'], ['old', 'Elders', '% of people are 65 or over'], ['urban', 'City living', '% of people live in urban areas'],
  ['litF', 'Women’s literacy', '% of women can read'], ['u15', 'Children', '% of people are under 15'], ['never', 'Never at school', '% of people aged 5+ never attended school'], ['unemp', 'Unemployment', '% of the labour force without work']];
function standout(x) { let best = null; for (const [k, t, u] of STAND) { const v = x[k], n = NAT[k]; if (v == null || !n || v < 3) continue; const r = v / n; if (!best || r > best.r) best = { k, t, u, v, n, r }; }
  return best && best.r >= 1.2 ? `<div class="stand"><span>Stands out for</span><b>${best.t}</b><p>${best.v.toFixed(1)}${best.u} here, ${best.n.toFixed(1)}% across Pakistan: ${best.r.toFixed(1)}× the national share.</p></div>` : ''; }
const PERSON = '<svg viewBox="0 0 10 17" width="11" height="19"><circle cx="5" cy="3.3" r="3"/><path d="M0.8 17v-6.2a4.2 4.2 0 0 1 8.4 0V17z"/></svg>';
function figures(title, by, parts, total, unit, natParts) { // isotype row: each figure stands for an equal share
  const n = 20, raw = parts.map((p) => (p.v || 0) / 100 * n), cnt = raw.map(Math.floor); let left = n - cnt.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - cnt[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { cnt[i]++; left--; } });
  let h = `<div class="figs"><div class="ft">${title} <span>${by}</span></div><div class="fr">` + parts.map((p, i) => `<span style="color:${p.c}">${PERSON.repeat(Math.max(0, cnt[i]))}</span>`).join('') + '</div>';
  if (natParts) h += `<div class="fb"><em>Pakistan</em><div>${natParts.map((v, i) => `<i style="width:${v}%;background:${parts[i].c}"></i>`).join('')}</div></div>`;
  h += `<div class="fk">Each figure ≈ ${short(Math.round(total / n))} ${unit} · ${short(total)} in all</div><div class="fl">` + parts.map((p) => `<span><i style="background:${p.c}"></i>${p.l} <b>${p.v == null ? '–' : p.v.toFixed(0) + '%'}</b></span>`).join('') + '</div></div>';
  return h; }
const WORKP = [['wPaid', 'Wage or salary', '#6aa5d8'], ['wSelf', 'Self-employed', '#e3b85a'], ['wBoss', 'Employers', '#b78ad6'], ['wFarmOwn', 'Own farm', '#7fbf6a'], ['wFarmFam', 'Family farm help', '#b9d98a'], ['wHelp', 'Family business help', '#e08f5a']];
const AGEP = [['u15', 'Under 15', '#7fd0c0'], ['working', '15–64', '#e3b85a'], ['old', '65 and over', '#c9a0dc']];
const TABS = [['over', 'Overview'], ['people', 'People'], ['learn', 'Learning'], ['work', 'Work'], ['home', 'Home'], ['land', 'Land']];
function panelDistrict(d) {
  const x = d.d, me = d.n ? Math.round(d.elevSum / d.n) : null, cr = d.n ? d.cropSum / d.n / 2.55 : null, tr = d.n ? d.treeSum / d.n / 2.55 : null, NR = RANKED.length;
  let tab = S.tab; if (!x && tab !== 'land') tab = 'over';
  let h = `<h2>${esc(d.name)}</h2><div class="sub">District · ${esc(provName(d.prov))}</div>` + titles(d).map((t) => `<span class="tag" title="Awarded for: ${t[1]}">${t[0]}</span>`).join('');
  const plants = vec.plants.filter((q) => D[q.dist] === d), gw = plants.reduce((a, q) => a + q.mw, 0);
  if (x) {
    h += `<div class="big"><div><b>${short(x.pop)}</b><span>People · 2023</span></div><div><b>${num(x.density)}</b><span>per km²</span></div><div><b>${x.urban.toFixed(0)}%</b><span>Urban</span></div></div>`;
    h += `<div class="tabs">${TABS.map((t) => `<button data-tab="${t[0]}" class="${t[0] === tab ? 'on' : ''}">${t[1]}</button>`).join('')}</div>`;
    if (tab === 'over') {
      h += `<div class="medals">${medal(rankOf('pop', d), NR, 'People')}${medal(rankOf('lit', d), NR, 'Literacy')}${medal(rankOf('urban', d), NR, 'Urban')}${medal(rankOf('growth', d), NR, 'Growth')}</div><div class="key">Rank among ${NR} districts with Census 2023 tables.</div>` + standout(x);
      h += `<div class="sec">At a glance</div>` + row('Literacy, age 10+', x.lit, 'lit') + row('Employed, age 10+', x.emp, 'emp', 70) + row('Lit by grid electricity', x.elec, 'elec') + row('Drinking water inside the home', x.waterIn, 'waterIn') + row('Children under 15', x.u15, 'u15', 60);
      if (plants.length) h += `<div class="sec">Power</div><div class="key" style="margin-bottom:4px">${plants.length} mapped plant${plants.length > 1 ? 's' : ''}, ${mwFmt(gw)} in all (2021 list)</div>` + plants.slice(0, 5).map((q) => `<button class="lens" data-plant="${vec.plants.indexOf(q)}" style="padding-left:0">${esc(q.n)} · ${mwFmt(q.mw)} ${(FUEL[q.f] || [q.f])[0].toLowerCase()} →</button>`).join('');
    } else if (tab === 'people') {
      h += figures('Generations', 'by age', AGEP.map(([k, l, c]) => ({ l, c, v: x[k] })), x.pop, 'residents', AGEP.map(([k]) => NAT[k]));
      h += `<div class="sec">People</div>` + row('Growth per year, 2017–23', x.growth, 'growth', 6, (v) => v.toFixed(2) + '%') + row('People per household', x.hhSize, 'hhSize', 10, (v) => v.toFixed(1)) + row('Moved in from elsewhere', x.mig, 'mig', 25) + row('Living in urban areas', x.urban, 'urban');
      h += `<div class="key">${num(x.pop)} people in 2023, ${num(x.pop2017)} in 2017 · ${num(x.households)} households · ${num(x.area)} km²</div>`;
    } else if (tab === 'learn') {
      h += `<div class="sec">Education</div>` + row('Literacy, age 10+', x.lit, 'lit') + row('Women’s literacy', x.litF, 'litF') + row('Men’s literacy', x.litM, 'litM') + row('Literacy in urban areas', x.litUrban, 'litUrban') + row('Never attended school, age 5+', x.never, 'never') + `<div class="key">${num(x.oosc)} children aged 5–16 out of school${x.ooscUrban ? `, ${num(x.ooscUrban)} of them in urban areas` : ''}</div>`;
    } else if (tab === 'work') {
      h += figures('Workforce', 'by employment status', WORKP.map(([k, l, c]) => ({ l, c, v: x[k] })), x.employed, 'workers', WORKP.map(([k]) => NAT[k]));
      h += `<div class="sec">Work</div>` + row('Employed, age 10+', x.emp, 'emp', 70) + row('Unemployed, share of labour force (census count)', x.unemp, 'unemp', 50) + row('Women among the employed', x.empWomen, 'empWomen', 60) + row('Working own or family farm', x.agri, 'agri');
      h += `<div class="key">The census records employment status, not occupation or industry, for districts. Its unemployment count is much higher than the Labour Force Survey’s rate, which is measured differently.</div>`;
    } else if (tab === 'home') {
      h += `<div class="sec">Home</div>` + row('Pakka (brick or concrete) homes', x.pakka, 'pakka') + row('Lit by grid electricity', x.elec, 'elec') + row('Lit by solar panels', x.solar, 'solar') + row('Cook with gas', x.gas, 'gas') + row('Cook with wood', x.wood, 'wood') + row('Drinking water inside the home', x.waterIn, 'waterIn') + row('Tap water', x.tap, 'tap') + row('Flush toilet', x.flush, 'flush') + row('No toilet', x.noToilet, 'noToilet', 60) + row('Renting', x.rented, 'rented', 50) + row('One-room homes', x.oneRoom, 'oneRoom');
    }
  } else if (d.p && d.p.src === 'ajk23') { const q = d.p;
    h += `<div class="big"><div><b>${short(q.pop)}</b><span>People · 2023</span></div><div><b>${q.urban.toFixed(0)}%</b><span>Urban</span></div><div><b>${(q.growth >= 0 ? '+' : '') + q.growth.toFixed(2)}%</b><span>Growth / year</span></div></div>`;
    h += `<div class="sec">People</div>` + row('Living in urban areas', q.urban, 'urban') + row('Growth per year, 2017–23', Math.max(0, q.growth), 'growth', 6, () => q.growth.toFixed(2) + '%') + `<div class="key">${num(q.pop)} people in 2023 (${num(q.male)} men, ${num(q.female)} women) · about ${short(q.pop2017)} in 2017</div>`;
    h += `<div class="note">Census 2023 district figures for Azad Jammu &amp; Kashmir, as published by the AJ&amp;K Bureau of Statistics. Only population is available by district; literacy, work and housing tables have not been published, so those lenses are grey here.</div>`;
  } else if (d.p && d.p.src === 'gb17') { const q = d.p;
    h += `<div class="big"><div><b>${short(q.pop2017)}</b><span>People · 2017</span></div><div><b>${num(q.area)}</b><span>km²</span></div><div><b>${q.density2017.toFixed(0)}</b><span>per km² · 2017</span></div></div>`;
    h += `<div class="note">${q.parent ? `In 2017 ${esc(d.name)} was part of ${esc(q.parent)} district; these are ${esc(q.parent)}’s figures. ` : ''}Census 2017 figures, as published by the Gilgit-Baltistan Planning &amp; Development Department. Census 2023 district figures for Gilgit-Baltistan have not been published in a source that could be verified, so the census lenses are grey here. Hex populations are a WorldPop 2020 model estimate (${short(d.popWorldPop2020)} for this district’s hexes).</div>`;
  } else {
    h += `<div class="big"><div><b>${short(d.popWorldPop2020)}</b><span>People · 2020 est.</span></div><div><b>${num(d.hexes * grid.hexArea)}</b><span>km² (hex area)</span></div><div><b>${num(d.emax)} m</b><span>Highest point</span></div></div>`;
    h += `<div class="note">District tables from Census 2023 have not been published for ${esc(provName(d.prov))}, so the census lenses show no data here. The population figure is a WorldPop 2020 model estimate, not a census count.</div>`;
  }
  if (!x || tab === 'land') h += `<div class="sec">Land</div>` + row('Average elevation', me, '', 5500, (v) => num(v) + ' m') + row('Under crops', cr, '', 100, (v) => v.toFixed(0) + '%') + row('Under trees', tr, '', 100, (v) => v.toFixed(0) + '%') + (d.hexes ? `<div class="key">Highest point about ${num(d.emax)} m · ${d.hexes} hexes of ${Math.round(grid.hexArea)} km²</div>` : '');
  if (d.note) h += `<div class="note">${esc(d.note)}</div>`;
  h += `<div class="key"><u></u>White tick marks the Pakistan average.</div><div class="cite">${x ? 'Census 2023, Pakistan Bureau of Statistics, tables 1, 5, 12, 14, 18, 20 and 22–25. ' : ''}Land: ESA WorldCover 2021 and AWS Terrain Tiles, averaged over ${d.hexes} hexes. Titles are playful labels awarded by fixed rules; hover one to see its rule.</div>`;
  return h;
}
// ───────────────────────────────────────────────────────────── city view
function cityHexes(c) { // grow outward from the city's hex, densest neighbour first, until the modelled people match the census city
  const st = c.hex; if (st == null || st < 0 || zone[st] !== 1 || !c.pop) return null; const inS = new Set([st]), fr = new Set(); let sum = pop[st];
  const add = (i) => { for (let k = 0; k < 6; k++) { const j = nb(i, k); if (j >= 0 && zone[j] === 1 && !inS.has(j)) fr.add(j); } }; add(st);
  while (sum < c.pop && inS.size < 40) { let b = -1; for (const j of fr) if (b < 0 || pop[j] > pop[b]) b = j; if (b < 0 || pop[b] < 45000) break; fr.delete(b); inS.add(b); sum += pop[b]; add(b); }
  const hexes = [...inS], mask = new Path2D(); mask.rect(-50, -50, WORLD_W + 100, WORLD_H + 100);
  for (const i of hexes) { CORN.forEach((q, m) => m ? mask.lineTo(HX[i] + q[0], HY[i] + q[1]) : mask.moveTo(HX[i] + q[0], HY[i] + q[1])); mask.closePath(); }
  return { c, hexes, sum, mask, path: outlineOf((i) => inS.has(i)) }; }
const CITYR = vec.cities.filter((c) => c.pop).sort((a, b) => b.pop - a.pop), CITYG = CITYR.filter((c) => c.pop2017 > 20000).sort((a, b) => b.pop / b.pop2017 - a.pop / a.pop2017);
const km = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function panelCity(c) {
  const sz = !c.pop ? 'Town' : c.pop >= 1e7 ? 'Megacity' : c.pop >= 1e6 ? 'Metropolis' : c.pop >= 3e5 ? 'Large city' : c.pop >= 1e5 ? 'City' : 'Town';
  const cap = { national: 'National capital', provincial: 'Provincial capital', territory: 'Territory capital' }[c.cap];
  let h = `<div class="eyebrow">City view</div><h2>${esc(c.n)}</h2><div class="sub">${c.n === 'Karachi' ? 'Seven districts · ' : c.district ? esc(c.district) + ' district · ' : ''}${esc(provName(c.prov))}</div>` + (cap ? `<span class="tag">${cap}</span>` : '') + `<span class="tag">${sz}</span>`;
  const d = c.dist != null ? D[c.dist] : null, x = d && d.d;
  if (c.pop) { const ch = c.pop2017 ? (c.pop / c.pop2017 - 1) * 100 : null, cv = S.city;
    h += `<div class="big"><div><b>${short(c.pop)}</b><span>People · 2023</span></div><div><b>${c.pop2017 ? short(c.pop2017) : '–'}</b><span>People · 2017</span></div><div><b>${ch == null ? '–' : (ch >= 0 ? '+' : '') + ch.toFixed(0) + '%'}</b><span>Change</span></div></div>`;
    h += `<div class="medals">${medal(CITYR.indexOf(c) + 1, CITYR.length, 'People')}${medal(CITYG.indexOf(c) + 1 || null, CITYG.length, 'Growth')}</div><div class="key">Rank among ${CITYR.length} census cities and towns on this map.</div>`;
    if (cv) h += `<div class="note">On the map: ${cv.hexes.length} hex${cv.hexes.length > 1 ? 'es' : ''} holding about ${short(Math.round(cv.sum))} people. Hex figures are modelled estimates and include nearby villages; the census city figure is ${num(c.pop)}.</div>`;
    if (c.locs && c.locs.length > 1) { const mx = c.locs[0][1]; h += `<div class="sec">Made up of</div>` + c.locs.map((l) => `<div class="row"><div class="l"><span>${esc(l[0])}</span><b>${short(l[1])}</b></div><div class="meter"><i style="width:${l[1] / mx * 100}%"></i></div></div>`).join('') + ((c.nlocs || 0) > c.locs.length ? `<div class="key">and ${c.nlocs - c.locs.length} smaller urban localities</div>` : ''); }
    if (x && c.n !== 'Karachi') h += `<div class="sec">Urban ${esc(d.name)} district</div>` + row('Literacy in urban areas', x.litUrban, 'litUrban') + row('Employed in urban areas, age 10+', x.empUrban, 'empUrban', 70) + row('Children under 15 in urban areas', x.u15Urban, 'u15Urban', 60) + `<div class="key"><u></u>White tick: all urban Pakistan. These figures cover every urban area of the district, not this city alone.</div>`;
    if (ch != null && Math.abs(ch) > 60) h += `<div class="note">A change this large usually reflects redrawn urban boundaries between the two censuses as well as real growth.</div>`;
  } else h += `<div class="note">No Census 2023 city figure has been published for towns in ${esc(provName(c.prov))}, so no population is shown. Location from GeoNames.</div>`;
  const near = []; for (const q of vec.plants) { const dk = km(q, c); if (dk < 70) near.push([dk, `<button class="lens" data-plant="${vec.plants.indexOf(q)}" style="padding-left:0">${esc(q.n)} · ${mwFmt(q.mw)} ${(FUEL[q.f] || [q.f])[0].toLowerCase()} · ${Math.round(dk)} km →</button>`, q.mw]); }
  near.sort((a, b) => b[2] - a[2]); const ap = vec.airports.map((a) => [km(a, c), a]).filter((a) => a[0] < 50).sort((a, b) => a[0] - b[0])[0], lm = vec.landmarks.map((m) => [km(m, c), m]).filter((a) => a[0] < 45).sort((a, b) => a[0] - b[0]).slice(0, 4);
  if (near.length || ap || lm.length) { h += `<div class="sec">Nearby</div>`; if (ap) h += `<div class="key" style="font-size:12px;color:var(--ink)">✈ ${esc(ap[1].n)} (${ap[1].iata}) · ${Math.round(ap[0])} km</div>`;
    h += near.slice(0, 4).map((n) => n[1]).join('') + lm.map((m) => `<button class="lens" data-mark="${vec.landmarks.indexOf(m[1])}" style="padding-left:0">${esc(m[1].n)} · ${KIND[m[1].k].toLowerCase()} · ${Math.round(m[0])} km →</button>`).join(''); }
  if (d) h += `<div class="sec">District</div><div class="row"><button class="lens" data-d="${c.dist}" style="padding-left:0">Open ${esc(d.name)} district →</button></div>`;
  if (c.pop) h += `<div class="cite">${num(c.pop)} people. Census 2023, Pakistan Bureau of Statistics, table 2 (urban localities). ` +
      (c.n === 'Karachi' ? 'Karachi here is every urban locality in its seven districts.' : c.n === 'Lahore' ? 'Lahore here is every urban locality in Lahore district.' : c.parts > 1 ? `The city figure adds up ${c.parts} urban localities that carry its name (municipal and cantonment areas).` : 'One urban locality.') +
      ' Other definitions of the city give other totals. Location from GeoNames. Distances are straight lines.</div>';
  return h;
}
function select(p, quiet) {
  S.sel = p; selPath = null; S.city = null; const body = $('panelBody'); let h = '';
  $('cityBadge').hidden = true;
  if (!p) { $('panel').hidden = true; needs = true; saveHash(); return; }
  if (p.t === 'dist') { const di = D.indexOf(p.o); selPath = outlineOf((i) => zone[i] === 1 && dist[i] === di); h = panelDistrict(p.o); }
  else if (p.t === 'city') { S.city = cityHexes(p.o); h = panelCity(p.o);
    if (S.city) { const b = $('cityBadge'); b.innerHTML = `<b>${esc(p.o.n)}</b> · ${S.city.hexes.length} hex${S.city.hexes.length > 1 ? 'es' : ''}<span>Hex figures are modelled estimates</span>`; b.hidden = false; } }
  else if (p.t === 'mark') h = `<h2>${esc(p.o.n)}</h2><div class="sub">${KIND[p.o.k]}</div><p style="line-height:1.5;margin:12px 0 0">${esc(p.o.d)}</p><div class="cite">${p.o.lat.toFixed(3)}° N, ${p.o.lon.toFixed(3)}° E. Coordinates from Wikipedia (“${esc(p.o.wiki)}”).</div>`;
  else if (p.t === 'plant') { const q = p.o, d = D[q.dist]; h = `<div class="eyebrow">Power plant</div><h2>${esc(q.n)}</h2><div class="sub">${d ? esc(d.name) + ' district · ' + esc(provName(d.prov)) : ''}</div><span class="tag">${(FUEL[q.f] || [q.f])[0]}</span>` +
      `<div class="big"><div><b>${mwFmt(q.mw)}</b><span>Capacity</span></div><div><b>${q.y || '–'}</b><span>Opened</span></div><div><b>#${vec.plants.indexOf(q) + 1}</b><span>of ${vec.plants.length} by size</span></div></div>` +
      (d ? `<div class="row"><button class="lens" data-d="${q.dist}" style="padding-left:0">Open ${esc(d.name)} district →</button></div>` : '') +
      `<div class="cite">World Resources Institute, Global Power Plant Database v1.3.0 (2021). The list stops in 2021, so newer plants are missing and some capacities are out of date or understated. Position as listed there.${q.fixed ? ' Fuel corrected here: the database lists this plant as hydro.' : ''}</div>`; }
  else if (p.t === 'air') h = `<h2>${esc(p.o.c || p.o.n)}</h2><div class="sub">${esc(p.o.n)}</div><span class="tag">${p.o.iata}</span><span class="tag">${p.o.big ? 'Large airport' : 'Airport'}</span><div class="cite">Civil airport with scheduled service. Source: OurAirports.</div>`;
  else if (p.t === 'port') h = `<h2>${esc(p.o.n)}</h2><div class="sub">Seaport</div>`;
  else if (p.t === 'disputed') h = `<h2>Disputed territory</h2><div class="sub">Hatched area</div><p style="line-height:1.55;margin:12px 0 0">This area appears on Pakistan’s official map but is not administered by Pakistan, so the map shows no data for it. Jammu &amp; Kashmir is disputed between Pakistan and India and its final status is undecided. The dashed line is the Line of Control.</p><div class="row"><button class="lens" id="openAbout" style="padding-left:0">How borders are drawn here →</button></div>`;
  body.innerHTML = h; $('panel').hidden = false; $('panel').scrollTop = 0; needs = true; if (!quiet) saveHash();
  body.querySelectorAll('[data-d]').forEach((b) => b.onclick = () => goDistrict(D[+b.dataset.d]));
  body.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { S.tab = b.dataset.tab; const st = $('panel').scrollTop; select(p, true); $('panel').scrollTop = st; });
  body.querySelectorAll('[data-plant]').forEach((b) => b.onclick = () => { const q = vec.plants[+b.dataset.plant]; select({ t: 'plant', o: q }); fly(q.x, q.y, Math.max(view.k, 6)); });
  body.querySelectorAll('[data-mark]').forEach((b) => b.onclick = () => { const m = vec.landmarks[+b.dataset.mark]; select({ t: 'mark', o: m }); fly(m.x, m.y, Math.max(view.k, 5)); });
  const oa = $('openAbout'); if (oa) oa.onclick = () => openAbout();
}
function goDistrict(d, inst) { select({ t: 'dist', o: d }); fly(d.x + HW / 2, d.y + HS, clamp(260 / Math.sqrt(d.hexes * grid.hexArea), 1.6, 7), inst); }
function goCity(c, inst) { select({ t: 'city', o: c }); const cv = S.city; if (!cv) { fly(c.x, c.y, Math.max(view.k, 5), inst); return; }
  let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0; for (const i of cv.hexes) { x0 = Math.min(x0, HX[i]); x1 = Math.max(x1, HX[i]); y0 = Math.min(y0, HY[i]); y1 = Math.max(y1, HY[i]); }
  const pw = VW > 760 ? 340 : 0, k = clamp(Math.min((VW - pw) * 0.62 / (x1 - x0 + HW * 2), VH * 0.6 / (y1 - y0 + HW * 2)), 4.5, 13); fly((x0 + x1) / 2 + pw / 2 / k, (y0 + y1) / 2, k, inst); }
$('panelClose').onclick = () => select(null);

// ───────────────────────────────────────────────────────────── lens UI
function setLens(id, quiet) {
  S.lens = id ? lensById[id] : null; if (S.lens) computeLensColours(S.lens); rebuildCache();
  document.querySelectorAll('#lensList .lens').forEach((b) => b.classList.toggle('on', b.dataset.id === (id || '')));
  const lg = $('legend'), l = S.lens; if (!l) { lg.hidden = true; } else {
    const grad = `linear-gradient(90deg,${[0, .25, .5, .75, 1].map((t) => css(ramp(l.ramp, t))).join(',')})`, mid = l.log ? Math.exp((Math.log(l.lo) + Math.log(l.hi)) / 2) : (l.lo + l.hi) / 2;
    const natT = l.nat != null ? clamp(l.t(l.nat), 0, 1) : null;
    lg.innerHTML = `<h3>${l.name}${l.est ? '<span class="est">estimate</span>' : ''}</h3><div class="u">${l.unit}</div><div class="bar" style="background:${grad}">${natT != null ? `<b style="left:calc(${natT * 100}% - 1px)"></b>` : ''}</div>` +
      `<div class="ticks"><span>≤ ${l.fmt(l.lo)}</span><span>${l.fmt(mid)}</span><span>≥ ${l.fmt(l.hi)}</span></div>` + (l.nat != null ? `<div class="nat">Pakistan: <b>${l.fmt(l.nat)}</b> (white tick)</div>` : '') +
      (l.key ? `<div class="nd"><i></i>Grey: no published district figure (${l.key === 'urban' || l.key === 'growth' ? 'Gilgit-Baltistan' : 'Azad J&amp;K, Gilgit-Baltistan'})</div>` : '') + `<div class="src">${l.key ? 'By district. ' : ''}${l.src}</div>`;
    lg.hidden = false; }
  if (!quiet) saveHash();
}
{ let h = `<button class="lens on" data-id=""><i style="background:linear-gradient(135deg,#93b04d,#dcc487)"></i>Terrain</button>`, g = '';
  for (const l of LENSES) { if (l.g !== g) { g = l.g; h += `<div class="lg">${g}</div>`; } h += `<button class="lens" data-id="${l.id}"><i style="background:${RAMPS[l.ramp][l.ramp === 'red' ? 2 : 3]}"></i>${l.name}</button>`; }
  $('lensList').innerHTML = h; $('lensCount').textContent = LENSES.length + ' + terrain';
  $('lensList').onclick = (e) => { const b = e.target.closest('.lens'); if (b) setLens(b.dataset.id || null); };
  $('lensToggle').onclick = () => $('lenses').classList.toggle('closed'); if (innerWidth < 760) $('lenses').classList.add('closed'); }
{ const names = { rivers: 'Rivers', roads: 'Roads', rail: 'Railways', power: 'Power plants', air: 'Airports & ports', marks: 'Landmarks', labels: 'Labels' };
  $('layers').innerHTML = Object.keys(names).map((k) => `<button data-k="${k}" class="${S.layers[k] ? 'on' : ''}">${names[k]}</button>`).join('');
  $('layers').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; S.layers[b.dataset.k] = !S.layers[b.dataset.k]; b.classList.toggle('on'); needs = true; }; }

// ───────────────────────────────────────────────────────────── search
{ const opts = [...cities.map((c) => c.n), ...D.map((d) => d.name + ' district')]; $('places').innerHTML = [...new Set(opts)].map((o) => `<option value="${esc(o)}">`).join('');
  const go = () => { const q = $('q').value.trim().toLowerCase(); if (!q) return; const dq = q.replace(/ district$/, '');
    const c = !q.endsWith(' district') && cities.find((c) => c.n.toLowerCase() === q); if (c) return goCity(c);
    const d = D.find((d) => d.name.toLowerCase() === dq) || D.find((d) => d.name.toLowerCase().startsWith(dq)); if (d) return goDistrict(d);
    const c2 = cities.find((c) => c.n.toLowerCase().startsWith(q)); if (c2) goCity(c2); };
  $('q').addEventListener('change', go); $('q').addEventListener('keydown', (e) => { if (e.key === 'Enter') { go(); $('q').blur(); } }); }

// ───────────────────────────────────────────────────────────── about / sources
const SOURCES = [
  ['Census 2023', 'Pakistan Bureau of Statistics. 7th Population and Housing Census, province and district tables 1, 2, 5, 12, 14, 18, 20, 22–25 (retrieved from archived copies of pbs.gov.pk).', 'Population, growth, urban share, cities, age groups, literacy, schooling, work, migration, housing', 'Official statistics'],
  ['Azad J&K districts', 'AJ&K Bureau of Statistics, “Azad Jammu & Kashmir at a Glance 2025”, citing Census 2023.', 'District population, urban share and growth in Azad J&K', 'Official statistics'],
  ['Gilgit-Baltistan districts', 'Planning & Development Department, Government of Gilgit-Baltistan, “Gilgit-Baltistan at a Glance 2022”, citing Census 2017 (archived copy).', 'District population and area in Gilgit-Baltistan', 'Official statistics'],
  ['District boundaries', 'OCHA / World Food Programme, Pakistan subnational administrative boundaries (2022), via the Humanitarian Data Exchange.', '160 districts and seven provinces and territories', 'CC BY-IGO'],
  ['Outer outline', 'Natural Earth 10 m, Pakistan point-of-view boundary set.', 'Extent of the hatched areas', 'Public domain'],
  ['Neighbours, rivers, lakes', 'Natural Earth 10 m cultural and physical vectors.', 'Context map and water', 'Public domain'],
  ['Roads and railways', vec.roadSrc === 'osm' ? '© OpenStreetMap contributors. Motorways, trunk and primary roads, and railway lines inside Pakistan, simplified.' : 'Natural Earth 10 m roads and railroads.', 'Transport layers', vec.roadSrc === 'osm' ? 'ODbL 1.0' : 'Public domain'],
  ['Power plants', 'World Resources Institute, Global Power Plant Database v1.3.0 (2021). Plants of 20 MW and over. One correction: Kot Addu is shown as gas-fired; the database lists it as hydro.', `${vec.plants.length} plants; the list stops in 2021`, 'CC BY 4.0'],
  ['Elevation', 'AWS Terrain Tiles (Mapzen), built from SRTM and other open elevation data.', 'Hillshading, mountains, elevation lens', 'Open, attribution required'],
  ['Land cover', 'ESA WorldCover 2021 v200, 10 m, resampled to 1 km.', 'Terrain type, cropland and tree-cover lenses', 'CC BY 4.0'],
  ['Population grid', 'WorldPop 2020, 1 km, UN-adjusted.', 'Where people live inside each district (modelled)', 'CC BY 4.0'],
  ['Climate', 'WorldClim 2.1 bioclimatic variables, 10 arc-minutes, 1970–2000.', 'Rainfall and temperature lenses', 'Free for research use'],
  ['Place names', 'GeoNames gazetteer for Pakistan.', 'City coordinates', 'CC BY 4.0'],
  ['Airports', 'OurAirports. Civil airports with scheduled service only.', 'Airport markers', 'Public domain'],
  ['Landmarks', 'Hand-picked list; coordinates from English Wikipedia.', `${vec.landmarks.length} landmarks`, 'CC BY-SA'],
];
function openAbout() {
  const c = dd.counts;
  $('aboutBody').innerHTML = `<h2>Borders, sources &amp; method</h2><p>An explorable map of Pakistan drawn as a strategy-game board. ${num(c.hexAdmin)} hexes, each 10 km across; ${c.districts} districts; ${LENSES.length} lenses; ${c.cities} cities and towns. It is a way of looking at public data, not an official product, and it is not affiliated with any game or publisher. Inspired by Andrej Karpathy’s map of the United States.</p>
  <h3>How borders are drawn</h3><ul>
  <li><b>Data covers what Pakistan administers:</b> Punjab, Sindh, Khyber Pakhtunkhwa, Balochistan, Islamabad Capital Territory, Azad Jammu &amp; Kashmir and Gilgit-Baltistan.</li>
  <li><b>The outer outline follows Pakistan’s official map</b> as published by the Survey of Pakistan, approximated here from Natural Earth’s Pakistan point-of-view boundaries.</li>
  <li><b>Jammu &amp; Kashmir is disputed</b> between Pakistan and India, and its final status is undecided. The part Pakistan does not administer is hatched and carries no data. The dashed red line is the Line of Control (and, further south, the Working Boundary). Junagadh &amp; Manavadar appear on the official map and are hatched in the same way.</li>
  <li><b>The frontier with China</b> east of the Karakoram Pass is undefined and no line is drawn there.</li>
  <li>Borders follow hex edges, so every line is approximate to within about 5 km. Nothing here is an authoritative statement on any boundary. Other countries publish different maps of this region.</li></ul>
  <h3>What is measured and what is estimated</h3><ul>
  <li><b>Measured:</b> every district figure comes straight from Census 2023 tables. District values were added up and checked against the province totals printed in the same tables; all of them match. National checks: ${num(NAT.pop)} people, literacy ${NAT.lit}%, ${num(NAT.oosc)} children out of school.</li>
  <li><b>Estimated:</b> the population of a single hex. The census gives totals per district; a satellite-based model (WorldPop 2020) spreads each district’s 2023 total across its hexes. Treat hex figures as rough.</li>
  <li><b>Azad Jammu &amp; Kashmir and Gilgit-Baltistan</b> are part of the map and are not in the Bureau of Statistics’ published 2023 district tables. For Azad J&amp;K the map uses the Census 2023 district populations published by the AJ&amp;K Bureau of Statistics (population, urban share and growth only). For Gilgit-Baltistan it shows Census 2017 district populations from the Gilgit-Baltistan government; four districts created since then show their 2017 parent’s figures. Where no district figure exists a lens is plain grey. Grey means missing data, not a different status; only hatching marks areas Pakistan does not administer.</li>
  <li><b>City view:</b> selecting a city highlights the hexes it most plausibly fills, growing outward from its centre through the most populated neighbouring hexes until the modelled people match the census figure. The buildings, fields and trees are drawn from each hex’s data and are not a street map.</li>
  <li><b>Workforce</b> is by employment status (wage, self-employed, employer, farm, family help). The census does not publish occupation or industry for districts.</li>
  <li><b>Power plants</b> come from a 2021 global list, so recent plants are missing and some capacities are understated. It is the weakest layer here.</li>
  <li><b>Central Karachi</b> is smaller than one hex, so it has no hex of its own; its people are counted in the hex under its centre. It is in the Almanac and the search.</li>
  <li><b>Towns:</b> a town is placed only where a gazetteer point lies inside the district the census lists it under. Sixteen census towns of 60,000 to 180,000 people have no such match and are not on the map.</li>
  <li><b>Cities</b> use Census 2023 table 2, which lists urban localities. A city here is the sum of the localities that carry its name, so cantonments count with their city; Karachi and Lahore are all urban localities of their districts. Other definitions give other totals.</li>
  <li><b>District matching:</b> the boundary file predates two changes. Keamari (split from Karachi West in 2020) is shown with West Karachi, and Lehri is shown with Sibi, as the census reports it.</li>
  <li><b>Not included:</b> there are no official GDP or income figures for districts or cities in Pakistan, so none are shown. The census tables on religion and mother tongue are not used. No military sites are mapped.</li>
  <li>District “titles” such as Breadbasket are playful labels awarded by fixed rules on the data; hover a title to see its rule.</li></ul>
  <h3>Sources</h3><div class="tw"><table><tr><th>Layer</th><th>Source</th><th>Used for</th><th>Licence</th></tr>${SOURCES.map((s) => `<tr><td>${s[0]}</td><td>${s[1]}</td><td>${s[2]}</td><td>${s[3]}</td></tr>`).join('')}</table></div>
  <p style="color:var(--faint);font-size:11.5px;margin-top:14px">Data built ${dd.built}. Found a wrong number? The pipeline that produced every figure is in the project’s <code>pipeline/</code> folder.</p>`;
  $('about').hidden = false;
}
$('aboutBtn').onclick = openAbout; $('aboutClose').onclick = () => { $('about').hidden = true; }; $('about').onclick = (e) => { if (e.target.id === 'about') $('about').hidden = true; };

// ───────────────────────────────────────────────────────────── top bar
{ const gw = vec.plants.reduce((a, q) => a + q.mw, 0), chips = [['People', short(NAT.pop), `${num(NAT.pop)} people. Census 2023, table 1. Excludes Azad J&K and Gilgit-Baltistan.`], ['Literacy', NAT.lit + '%', 'Literate, age 10 and over. Census 2023, table 12.'],
    ['Urban', NAT.urban + '%', 'Living in urban areas. Census 2023, table 1.'], ['Growth', NAT.growth + '%', 'Average annual growth 2017–2023. Census 2023, table 1.'], ['Under 15', NAT.u15 + '%', 'Share of people under 15. Census 2023, table 5.'],
    ['Out of school', short(NAT.oosc), `${num(NAT.oosc)} children aged 5–16. Census 2023, table 12.`], ['Mapped power', mwFmt(gw), `${vec.plants.length} mapped plants of 20 MW and over; not the national total. WRI Global Power Plant Database, 2021.`]];
  $('chips').innerHTML = chips.map((c) => `<span class="chip" title="${esc(c[2])}"><i>${c[0]}</i><b>${c[1]}</b></span>`).join(''); }
// ───────────────────────────────────────────────────────────── almanac
const ALM = { tab: 'd', sort: 2, dir: -1 };
const ALMT = {
  d: { name: 'Districts', rows: () => RANKED, go: (d) => goDistrict(d), cols: [['District', (d) => d.name], ['Province', (d) => provName(d.prov)], ['People', (d) => d.d.pop, num], ['Per km²', (d) => d.d.density, num], ['Urban', (d) => d.d.urban, pc], ['Growth', (d) => d.d.growth, (v) => v.toFixed(2) + '%'],
      ['Literacy', (d) => d.d.lit, pc], ['Women’s lit.', (d) => d.d.litF, pc], ['Employed', (d) => d.d.emp, pc], ['Under 15', (d) => d.d.u15, pc], ['Grid power', (d) => d.d.elec, pc]] },
  c: { name: 'Cities', rows: () => CITYR, go: (c) => goCity(c), cols: [['City', (c) => c.n], ['Province', (c) => provName(c.prov)], ['People 2023', (c) => c.pop, num], ['People 2017', (c) => c.pop2017, num], ['Change', (c) => c.pop2017 ? (c.pop / c.pop2017 - 1) * 100 : null, (v) => (v >= 0 ? '+' : '') + v.toFixed(0) + '%']] },
  p: { name: 'Power plants', rows: () => vec.plants, go: (q) => { select({ t: 'plant', o: q }); fly(q.x, q.y, 6); }, cols: [['Plant', (q) => q.n], ['Fuel', (q) => (FUEL[q.f] || [q.f])[0]], ['Capacity', (q) => q.mw, mwFmt], ['Opened', (q) => q.y, (v) => '' + v], ['District', (q) => D[q.dist] ? D[q.dist].name : '']] },
};
function renderAlm() { const T = ALMT[ALM.tab], col = T.cols[ALM.sort], rows = T.rows().slice().sort((a, b) => { const x = col[1](a), y = col[1](b); if (x == null) return 1; if (y == null) return -1; return (typeof x === 'string' ? x.localeCompare(y) : x - y) * ALM.dir; });
  $('almBody').innerHTML = `<h2>Almanac</h2><div class="tabs">${Object.keys(ALMT).map((k) => `<button data-at="${k}" class="${k === ALM.tab ? 'on' : ''}">${ALMT[k].name} · ${ALMT[k].rows().length}</button>`).join('')}</div>` +
    `<div class="tw"><table class="alm"><tr><th>#</th>${T.cols.map((c, i) => `<th data-s="${i}" class="${i === ALM.sort ? 'on' : ''}">${c[0]}${i === ALM.sort ? (ALM.dir < 0 ? ' ▾' : ' ▴') : ''}</th>`).join('')}</tr>` +
    rows.map((r, n) => `<tr data-r="${T.rows().indexOf(r)}"><td>${n + 1}</td>${T.cols.map((c) => { const v = c[1](r); return `<td>${v == null || v === '' ? '–' : c[2] ? c[2](v) : esc(v)}</td>`; }).join('')}</tr>`).join('') + `</table></div>` +
    `<p class="cite">${ALM.tab === 'p' ? 'World Resources Institute, Global Power Plant Database v1.3.0 (2021); plants of 20 MW and over inside the administered area.' : ALM.tab === 'c' ? 'Census 2023, table 2. A city is the sum of the urban localities that carry its name.' : 'Census 2023, tables 1, 5, 12, 14 and 22. Districts of Azad J&K and Gilgit-Baltistan have no published tables and are not listed.'} Click a column to sort, a row to go there.</p>`;
  $('almBody').querySelectorAll('[data-at]').forEach((b) => b.onclick = () => { ALM.tab = b.dataset.at; ALM.sort = 2; ALM.dir = -1; renderAlm(); });
  $('almBody').querySelectorAll('th[data-s]').forEach((b) => b.onclick = () => { const i = +b.dataset.s; if (ALM.sort === i) ALM.dir = -ALM.dir; else { ALM.sort = i; ALM.dir = typeof T.cols[i][1](T.rows()[0]) === 'string' ? 1 : -1; } renderAlm(); });
  $('almBody').querySelectorAll('tr[data-r]').forEach((b) => b.onclick = () => { $('alm').hidden = true; T.go(T.rows()[+b.dataset.r]); }); }
$('almBtn').onclick = () => { renderAlm(); $('alm').hidden = false; }; $('almClose').onclick = () => { $('alm').hidden = true; }; $('alm').onclick = (e) => { if (e.target.id === 'alm') $('alm').hidden = true; };
$('homeBtn').onclick = () => { select(null); home(); };

// ───────────────────────────────────────────────────────────── shareable state
let hashT = 0;
function saveHash() { const p = []; if (S.lens) p.push('lens=' + S.lens.id); const s = S.sel; if (s && s.t === 'dist') p.push('d=' + encodeURIComponent(s.o.name)); else if (s && s.t === 'city') p.push('c=' + encodeURIComponent(s.o.n));
  p.push(`v=${(view.x + VW / view.k / 2).toFixed(0)},${(view.y + VH / view.k / 2).toFixed(0)},${view.k.toFixed(2)}`); try { history.replaceState(null, '', '#' + p.join('&')); } catch (e) { /* sandboxed viewer */ } }
function saveHashSoon() { clearTimeout(hashT); hashT = setTimeout(saveHash, 400); }
function loadHash() { const q = new URLSearchParams(location.hash.slice(1)); let had = false;
  if (q.get('lens') && lensById[q.get('lens')]) setLens(q.get('lens'), true);
  if (q.get('v')) { const [x, y, k] = q.get('v').split(',').map(Number); if (k > 0) { view.k = k; view.x = x - VW / k / 2; view.y = y - VH / k / 2; clampView(); had = true; } }
  if (q.get('tab')) S.tab = q.get('tab');
  if (q.get('d')) { const d = D.find((d) => d.name === q.get('d')); if (d) { if (had) select({ t: 'dist', o: d }, true); else goDistrict(d, true); } }
  if (q.get('c')) { const c = cities.find((c) => c.n === q.get('c')); if (c) { if (had) select({ t: 'city', o: c }, true); else goCity(c, true); } }
  if (q.get('alm')) { renderAlm(); $('alm').hidden = false; }
  if (q.get('about')) openAbout();
  return had; }

// ───────────────────────────────────────────────────────────── go
resize(); rebuildCache(); home(true); loadHash();
(function loop(now) { if (anim) anim(now); if (needs) draw(); requestAnimationFrame(loop); })(performance.now());
$('loading').classList.add('done'); setTimeout(() => $('loading').remove(), 600);
window.__pk = { view, S, D, cities, vec, setLens, select, home, draw, size: () => [VW, VH] }; // used by tools/make_trailer.mjs
window.__ready = true;
})().catch((e) => { console.error(e); const l = document.getElementById('loading'); if (l) l.querySelector('.ld-sub').textContent = 'Could not load the map data: ' + e.message; });
