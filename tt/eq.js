// The working Parametric EQ on the home page (Keith, Dec 18). Drawn and calculated like the app's own: src/eq.h (the filters) and KBAmp3_Curve / KBAmp3_PxSlide in src/ui.mm (the look).
// Drag a dot: sideways for the frequency, up or down for more or less. Drag a fader: how narrow (Q). 
// Silent until a button is pressed. TRY IT: a drum beat plays through it only while something is held (Keith, Dec 19: scrolling past must never make a sound).
// SONG: our own funk band (render/hear_dead.cpp) plays through it until SONG is pressed again, with a button that takes the EQ out and puts it back, to compare (Keith, Dec 19).
(() => {
const box = document.querySelector('.eqlive'); if (!box || !box.getContext && !document.createElement('canvas').getContext) return;
const cv = document.createElement('canvas'), c = cv.getContext('2d'); if (!c) return;
const note = box.querySelector('.eqnote'), bar = document.querySelector('.eqtry'), tryB = bar && bar.querySelector('button'), songB = bar && bar.querySelector('.song'), eqB = bar && bar.querySelector('.eqin'), hint = bar && bar.querySelector('span'), say = box.querySelector('.eqsay'), reset = document.querySelector('.eqreset');
const SR = 48000, PI = Math.PI, clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---- the filters, as in src/eq.h: [b0, b1, b2, a1, a2]
const PEAK = 0, LOW = 1, HIGH = 2;
const raw = (B0, B1, B2, A0, A1, A2) => [B0 / A0, B1 / A0, B2 / A0, A1 / A0, A2 / A0];
function shape(kind, f, db, q) {
  const A = 10 ** (db / 40), w = 2 * PI * Math.min(f, SR * .45) / SR, k = Math.cos(w), al = Math.sin(w) / (2 * q);
  if (kind === PEAK) return raw(1 + al * A, -2 * k, 1 - al * A, 1 + al / A, -2 * k, 1 - al / A);
  const s = kind === LOW ? 1 : -1, t = 2 * Math.sqrt(A) * al, m = (A - 1) * k * s, p = (A + 1) * k * s;
  return raw(A * ((A + 1) - m + t), s * 2 * A * ((A - 1) - p), A * ((A + 1) - m - t), (A + 1) + m + t, -s * 2 * ((A - 1) + p), (A + 1) + m - t);
}
function pass(high, f, q) { const w = 2 * PI * clamp(f, 5, SR * .45) / SR, k = Math.cos(w), al = Math.sin(w) / (2 * q); return high ? raw((1 + k) / 2, -(1 + k), (1 + k) / 2, 1 + al, -2 * k, 1 - al) : raw((1 - k) / 2, 1 - k, (1 - k) / 2, 1 + al, -2 * k, 1 - al); }
function pass1(high, f) { const K = Math.tan(PI * clamp(f, 5, SR * .45) / SR); return high ? raw(1, -1, 0, 1 + K, K - 1, 0) : raw(K, K, 0, 1 + K, K - 1, 0); }
function notch(f, q) { const w = 2 * PI * clamp(f, 5, SR * .45) / SR, k = Math.cos(w), al = Math.sin(w) / (2 * q); return raw(1, -2 * k, 1, 1 + al, -2 * k, 1 - al); }
const CUTS = ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'C2', 'C4', 'C6', 'E2', 'E4', 'E6', 'E8', 'S2', 'S4', 'S6', 'R2'];
function cutFilters(lowPass, type, fc) {
  const b = [], sec = (w0, q) => { const f = lowPass ? fc * w0 : fc / w0; b.push(q <= 0 ? pass1(!lowPass, f) : pass(!lowPass, f, q)); };
  const butter = (N, m) => { for (let k = 1; k <= N >> 1; k++) sec(1, m / (2 * Math.sin(PI * (2 * k - 1) / (2 * N)))); if (N & 1) sec(1, 0); };
  const cheby = N => { const e = Math.sqrt(10 ** .05 - 1), v = Math.asinh(1 / e) / N; for (let k = 1; k <= N / 2; k++) { const th = PI * (2 * k - 1) / (2 * N), sg = Math.sinh(v) * Math.sin(th), om = Math.cosh(v) * Math.cos(th), w0 = Math.hypot(sg, om); sec(w0, w0 / (2 * sg)); } };
  if (type <= 5) butter(type + 1, 1); else if (type <= 8) cheby(2 * (type - 5));
  else if (type <= 12) { cheby(2 * (type - 8)); const k = [2, 1.55, 1.35, 1.25][type - 9]; b.push(notch(lowPass ? fc * k : fc / k, 2.5)); }
  else if (type <= 15) { const t = [[1.272, .577], [1.419, .522, 1.591, .806], [1.606, .510, 1.691, .611, 1.907, 1.023]][type - 13]; for (let k = 0; k < t.length; k += 2) sec(t[k], t[k + 1]); }
  else butter(2, 3.1);
  return b;
}
function bandFilters(b) {
  const g = b.g; if (!b.on || Math.abs(g) < .005) return [];
  if (!b.sh) { const a = Math.abs(g), k = b.qt === 0 ? b.q : b.qt === 1 ? b.q * clamp(.35 + .11 * a, .35, 2) : g < 0 ? b.q * 1.8 : b.q * .75; return [shape(PEAK, b.f, g, clamp(k, .2, 16))]; }
  const kind = b.low ? LOW : HIGH, sq = Math.min(b.q, 1.4);
  if (b.qt === 0) return [shape(kind, b.f, g, sq)]; if (b.qt === 1) return [shape(kind, b.f, g, Math.min(sq * 2.2, 4))];
  return [shape(kind, b.f, g, sq * .85), shape(PEAK, b.low ? b.f * 2.2 : b.f / 2.2, -.45 * g, 1)];
}
function dbAt(fs, f) { const w = 2 * PI * f / SR, c1 = Math.cos(w), s1 = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w); return sum(fs, c1, s1, c2, s2); }
function sum(fs, c1, s1, c2, s2) { let d = 0; for (const [b0, b1, b2, a1, a2] of fs) { const nr = b0 + b1 * c1 + b2 * c2, ni = b1 * s1 + b2 * s2, dr = 1 + a1 * c1 + a2 * c2, di = a1 * s1 + a2 * s2; d += 10 * Math.log10((nr * nr + ni * ni) / (dr * dr + di * di) + 1e-30); } return d; }

// ---- the settings
const COL = [[204, 24, 48], [245, 122, 16], [255, 242, 80], [52, 200, 120], [92, 203, 255], [70, 56, 224], [206, 120, 250]], PLAIN = [232, 236, 244];
const NAMES = ['SUB', 'LF', 'LMF', 'MF', 'HMF', 'HF', 'HAIR'], DQ = [.7, .7, 1, 1, 1, .7, .7];
const start = () => ({ b: [[40, 0, 0], [100, 3, 1], [400, -4, 0], [1000, 0, 0], [2000, 2.5, 0], [6000, 4, 1], [14000, 0, 0]].map(([f, g, sh], i) => ({ f, g, q: DQ[i], on: true, sh, qt: 0, low: i < 3 })), cut: [{ f: 80, on: false, t: 2 }, { f: 12000, on: false, t: 3 }], out: 0 });
let S = start(), AB = [null, null], ab = 0, pick = 1, held = -1, linkWas = -1, linkT = 0; const heat = [0, 0, 0, 0, 0, 0, 0];      // pick, held: 0-6 a band, 7 low cut, 8 high cut, 9 level
const copy = s => JSON.parse(JSON.stringify(s));

// ---- where everything is, in the app's own points; a phone gets a narrower layout with the same parts, bigger under a finger
let L = null, scale = 1, caps = new Image(), touched = false, want = 0; caps.src = 'img/eqcaps.png'; caps.onload = () => ask();
function layout(cssW) {
  const small = cssW < 480, W = small ? 390 : 668, l = { small, W, sx: 2, sy: 2, sw: W - 4, sh: small ? 262 : box.dataset.tall ? +box.dataset.tall : 276, r: small ? 10 : 8.5, r1: small ? 12 : 10 };
  l.rowY = l.sy + l.sh + 4; l.rowH = small ? 136 : 138; l.H = l.rowY + l.rowH + 2; l.p = [];
  const order = [7, 0, 1, 2, 3, 4, 5, 6, 8, 9]; let x = 2;
  for (const k of order) { const w = small ? (W - 4 - 18) / 10 : k === 9 ? 52 : 66, y = l.rowY; const o = { k, x, y, w, h: l.rowH };
    if (small) { o.f = { x: x + 1, y: y + 20, w: w - 2, h: 70 }; o.btn = k === 9 ? [] : [{ t: 'in', x: x + (w - 26) / 2, y: y + 94, w: 26, h: 21 }]; }
    else if (k === 9) { o.f = { x: x + 3, y: y + 18, w: 33, h: 114 }; o.btn = [{ t: 'a', x: x + w - 14, y: y + 22, w: 12, h: 19 }, { t: 'b', x: x + w - 14, y: y + 50, w: 12, h: 19 }]; }
    else if (k > 6) { o.f = { x: x + 3, y: y + 18, w: 37, h: 114 }; o.btn = [{ t: 'in', x: x + w - 24, y: y + 22, w: 22, h: 19 }, { t: 'cut', x: x + w - 24, y: y + 50, w: 22, h: 19 }]; }
    else { o.f = { x: x + 3, y: y + 18, w: 39, h: 114 }; o.btn = [{ t: 'in', x: x + w - 22, y: y + 22, w: 20, h: 19 }, { t: 'qt', x: x + w - 22, y: y + 50, w: 20, h: 19 }, { t: 'sh', x: x + w - 22, y: y + 78, w: 20, h: 19 }]; }
    l.p[k] = o; x += w + 2; }
  const n = Math.round((l.sw - 16) / .75), q = l.pts = []; for (let i = 0; i <= n; i++) { const px = 8 + (l.sw - 16) * i / n, f = 20 * 1000 ** (i / n), w = 2 * PI * f / SR; q.push([px, f, Math.cos(w), Math.sin(w), Math.cos(2 * w), Math.sin(2 * w)]); }
  l.bg = null; return l;
}
const X = f => 8 + (L.sw - 16) * Math.log(Math.max(f, 1) / 20) / Math.log(1000), F = x => 20 * 1000 ** ((x - 8) / (L.sw - 16));
const half = () => (L.sh - 14) / 2, Y = db => 4 + half() - (db - S.out) / 15 * (half() - 2), DB = y => (4 + half() - y) / (half() - 2) * 15;      // DB: without the Level, as the dots are
const dot = i => { const b = S.b[i]; return [X(b.f), clamp(Y((b.on ? b.g : 0) + S.out), 5, L.sh - 14)]; }, cutDot = h => [X(S.cut[h].f), clamp(Y(S.out), 13, L.sh - 24)];
const faders = k => k < 7 ? { lo: .3, hi: 8, log: 1, get: () => S.b[k].q, set: v => S.b[k].q = v, def: DQ[k] } : k < 9 ? { lo: k === 7 ? 20 : 1000, hi: k === 7 ? 1000 : 20000, log: 1, get: () => S.cut[k - 7].f, set: v => S.cut[k - 7].f = v, def: k === 7 ? 80 : 12000 } : { lo: -12, hi: 12, get: () => S.out, set: v => S.out = v, def: 0 };
const norm = k => { const f = faders(k), v = f.get(); return clamp(f.log ? Math.log(v / f.lo) / Math.log(f.hi / f.lo) : (v - f.lo) / (f.hi - f.lo), 0, 1); };
const put = (k, n) => { const f = faders(k); f.set(f.log ? f.lo * (f.hi / f.lo) ** n : f.lo + (f.hi - f.lo) * n); };
const capY = k => { const f = L.p[k].f; return f.y + 8 + (f.h - 18) * (1 - norm(k)); };

// ---- drawing
const rgba = (a, al = 1) => `rgba(${a[0] | 0},${a[1] | 0},${a[2] | 0},${al})`, mix = (a, b, t) => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t), WHITE = [255, 255, 255], BLACK = [0, 0, 0];
const rest = (a, h) => h >= 1 ? a : mix(a, [85, 88, 94], .3 * (1 - h)), FAR = .01;
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };
const line = (x0, y0, x1, y1, s, w, g = c) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.strokeStyle = s; g.lineWidth = w; g.stroke(); };
const text = (s, x, y, size, col, weight = 700, align = 'center', g = c) => { g.font = `${weight} ${size}px -apple-system,BlinkMacSystemFont,"Helvetica Neue",Arial,sans-serif`; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillStyle = col; g.fillText(s, x, y + size * .97); };
const glow = (col, r) => { c.shadowColor = col; c.shadowBlur = r * scale; }, noGlow = () => { c.shadowColor = 'transparent'; c.shadowBlur = 0; };
const grad = (x0, y0, x1, y1, st) => { const g = c.createLinearGradient(x0, y0, x1, y1); for (const [p, s] of st) g.addColorStop(clamp(p, 0, 1), s); return g; };
function panels() {      // the worn grey rack panels: drawn once, then kept
  const b = document.createElement('canvas'); b.width = cv.width; b.height = cv.height; const g = b.getContext('2d'); g.scale(scale, scale);
  rr(g, 0, 0, L.W, L.H, 6); g.fillStyle = '#1b1c1f'; g.fill();
  for (const o of L.p) { const { x, y, w, h, k } = o; let sd = 7919 * (k + 4) >>> 0; const rnd = () => { sd = Math.imul(sd, 1664525) + 1013904223 >>> 0; return (sd >>> 8) / 16777216; };
    const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#45474c'); gr.addColorStop(.5, '#393b3f'); gr.addColorStop(1, '#2e3034'); rr(g, x, y, w, h, 5); g.fillStyle = gr; g.fill(); g.save(); g.clip();
    for (let i = 0; i < 9; i++) { const cx = x + rnd() * w, cy = y + rnd() * h, r = 4 + rnd() * 14, q = g.createRadialGradient(cx, cy, 0, cx, cy, r), l = rnd() > .5 ? '255,255,255' : '24,25,28'; q.addColorStop(0, `rgba(${l},${.05 + .04 * rnd()})`); q.addColorStop(1, `rgba(${l},0)`); g.fillStyle = q; g.fillRect(cx - r, cy - r, 2 * r, 2 * r); }
    for (let i = 0; i < 6; i++) { const sx = x + rnd() * w, sy = y + rnd() * h, l = 4 + rnd() * 12, a = rnd() * PI; line(sx, sy, sx + Math.cos(a) * l, sy + Math.sin(a) * l, 'rgba(255,255,255,.1)', .5, g); }
    g.restore(); line(x + 4, y + 1, x + w - 4, y + 1, 'rgba(255,255,255,.28)', 1, g); line(x + 4, y + h - 1, x + w - 4, y + h - 1, 'rgba(14,15,18,.6)', 1, g); rr(g, x, y, w, h, 5); g.strokeStyle = '#16171a'; g.lineWidth = 1; g.stroke(); }
  return b;
}
// what is playing, faint behind the curve: a guitar chord, shaped by the EQ as you move it
const sound = f => { if (box.sveAt) { const v = box.sveAt(f); return v === null ? -200 : v; } let d = -60 - 14 * Math.max(0, Math.log2(f / 1100)) - 7 * Math.max(0, Math.log2(90 / f)); for (const [h, a] of [[110, 33], [165, 20], [220, 29], [330, 25], [440, 24], [554, 18], [660, 20], [880, 17], [1100, 13], [1320, 10], [1760, 14], [2200, 12]]) d = Math.max(d, -60 + a - 14 * Math.max(0, Math.log2(f / 1100)) * .6 - (Math.log2(f / h) * 7.5) ** 2 * 2.4); return d; };
const oct = q => 2 * Math.asinh(1 / (2 * Math.max(q, .1))) / Math.LN2;
function stretch(i) { const b = S.b[i], o = oct(b.q), w = L.sw, cx = X(b.f), e0 = X(b.f * 2 ** (-o / 2)), e1 = X(b.f * 2 ** (o / 2)), h = Math.max(16, (e1 - e0) * .8), t = []; t[1] = b.sh && b.low ? 0 : Math.max(e0, cx - h + 1); t[0] = b.sh && b.low ? -1 : Math.min(t[1] - 1, cx - h); t[2] = b.sh && !b.low ? w : Math.min(e1, cx + h - 1); t[3] = b.sh && !b.low ? w + 1 : Math.max(t[2] + 1, cx + h); return { t, cx, e0, e1, h }; }
const near = (t, x) => { const u = clamp(Math.min((x - t[0]) / (t[1] - t[0]), (t[3] - x) / (t[3] - t[2])), 0, 1); return u * u * (3 - 2 * u); };

function screen() {
  const w = L.sw, h = L.sh, bot = h - 12, zero = Y(0 + S.out), P = L.pts; c.save(); c.translate(L.sx, L.sy); rr(c, .5, .5, w - 1, h - 1, 3); c.fillStyle = '#08090b'; c.fill(); c.save(); c.clip();
  for (const f of [20, 30, 40, 50, 60, 70, 80, 90, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 10000, 20000]) { const big = f === 100 || f === 1000 || f === 10000; line(X(f), 3, X(f), bot, `rgba(255,255,255,${big ? .32 : .14})`, big ? .9 : .6); }
  for (const d of [-25, -20, -15, -10, -5, 5, 10, 15, 20, 25]) if (Math.abs(d - S.out) < 14.7) line(8, Y(d), w - 8, Y(d), `rgba(255,255,255,${d % 10 ? .12 : .2})`, .6);
  if (Math.abs(S.out) < 14.7) line(8, Y(0), w - 8, Y(0), 'rgba(255,255,255,.38)', .8);
  const fz = L.small ? 10 : 8;
  for (const f of [20, 50, 100, 500, 1000, 5000, 10000, 20000]) text(f >= 1000 ? f / 1000 + 'k' : f === 20 ? '20 Hz' : '' + f, clamp(X(f), L.small ? 17 : 14, w - 14), bot + (L.small ? -.5 : .5), fz, '#e8eaee', 600);
  for (const d of [-25, -20, -15, -10, -5, 0, 5, 10, 15, 20, 25]) if (Math.abs(d - S.out) < 14.4) text('' + Math.abs(d), 11, Y(d) - 5.5, fz - .5, '#c9ccd2', 600);
  const own = S.b.map(bandFilters), cuts = S.cut.map((q, i) => q.on ? cutFilters(i === 1, q.t, q.f) : []), all = own.concat(cuts).flat(), tot = P.map(p => sum(all, p[2], p[3], p[4], p[5]) + S.out);
  {      // the sound coming out
    c.beginPath(); let open = false; P.forEach((p, i) => { if (p[1] < 25 || p[1] > 18000) return; const k = clamp((box.sveAt ? sound(p[1]) + 84 + 3 * Math.log2(p[1] / 1000) : sound(p[1]) + tot[i] + 78) / 66, 0, 1), y = bot - k * (bot - 6); if (!open) { c.moveTo(p[0], bot); open = true; } c.lineTo(p[0], y); }); c.lineTo(X(18000), bot); c.closePath(); c.fillStyle = box.sveAt ? 'rgba(190,206,228,.34)' : 'rgba(180,184,192,.14)'; c.fill(); }
  const st = S.b.map((b, i) => stretch(i));
  for (let j = 0; j <= 7; j++) {      // each band lights its own stretch of the screen; the picked one a little more, with its own curve
    const picked = j === 7, k = picked ? pick : j; if (k > 6 || !picked && k === pick) continue; const b = S.b[k]; if (!b.on && !picked) continue;
    const dB = b.on ? b.g : 0, col = b.on ? COL[k] : [106, 109, 116], { t, cx, e0, e1, h: hf } = st[k], up = clamp(dB / 15, 0, 1), ht = heat[k];
    const full = dB < 0 ? (picked ? .2 + .0017 * dB : .12 + .0016 * dB) : (picked ? .2 : .12) + (picked ? .24 : .18) * up + (picked ? .3 : .24) * up ** 3, re = Math.min(full, .12 + .07 * up), a = re + (full - re) * ht;
    const c2 = rest(dB < 0 ? mix(col, BLACK, .1 * -dB / 15) : mix(col, WHITE, .14 * up), ht), lit = rgba(c2, a), clear = rgba(c2, 0), x0 = b.sh && b.low ? 0 : cx - hf, x1 = b.sh && !b.low ? w : cx + hf;
    c.fillStyle = grad(x0, 0, x1, 0, b.sh ? b.low ? [[0, lit], [.7, lit], [1, clear]] : [[0, clear], [.3, lit], [1, lit]] : [[0, clear], [.5, lit], [1, clear]]); c.fillRect(x0, 0, x1 - x0, h);
    if (!picked) continue;
    c.setLineDash([2.5, 3.5]); line(e0, 3, e0, bot, rgba(col, .42), .5); line(e1, 3, e1, bot, rgba(col, .42), .5); line(cx, 3, cx, bot, rgba(mix(col, WHITE, .35), .75), .6); c.setLineDash([]);
    if (!own[k].length) continue;
    const ys = P.map(p => clamp(Y(sum(own[k], p[2], p[3], p[4], p[5]) + S.out), 2, bot)), oc = rest(col, ht), fa = (.28 + .22 * up * up) * (.4 + .6 * ht), la = .5 + .35 * ht;
    const fade = al => grad(0, 0, w, 0, Array.from({ length: 65 }, (_, i) => [i / 64, rgba(oc, FAR + (al - FAR) * near(t, w * i / 64))]));
    c.beginPath(); c.moveTo(8, zero); P.forEach((p, i) => c.lineTo(p[0], ys[i])); c.lineTo(w - 8, zero); c.closePath(); c.fillStyle = fade(fa); c.fill();
    c.beginPath(); P.forEach((p, i) => i ? c.lineTo(p[0], ys[i]) : c.moveTo(p[0], ys[i])); c.strokeStyle = fade(la); c.lineWidth = 1; c.stroke(); }
  S.cut.forEach((q, i) => { if (!q.on) return; const x = X(q.f); c.fillStyle = 'rgba(232,236,244,.13)'; i ? c.fillRect(x, 0, w - x, h) : c.fillRect(0, 0, x, h); line(x, 1, x, bot, 'rgba(232,236,244,.6)', 1); });
  for (let i = 0; i < P.length; i += 2) {      // tinted between the curve and the 0 line, in the color of the band that shapes it most there
    const p = P[i]; let top = 0, most = 0, nr = 0, raw1 = 0, who = -1;
    own.forEach((f, k) => { if (!f.length) return; const e = Math.abs(sum(f, p[2], p[3], p[4], p[5])), c1 = near(st[k].t, p[0]), e2 = e * (.001 + c1); raw1 = Math.max(raw1, e); if (e2 > top) { top = e2; most = e; nr = c1; who = k; } });
    cuts.forEach(f => { if (!f.length) return; const e = Math.abs(sum(f, p[2], p[3], p[4], p[5])); if (e > raw1) { raw1 = most = e; who = 9; } });
    if (most < .15) continue; const y1 = clamp(Y(tot[i]), 2, bot); let col = who === 9 ? PLAIN : COL[who], a = .14 + .22 * Math.min(1, most / 9); if (y1 < zero) { const up = clamp((tot[i] - S.out) / 15, 0, 1); a += .1 * up + .3 * up * up; }
    if (who < 9) { a *= .42 + .58 * heat[who]; a = FAR + (a - FAR) * nr; col = rest(col, heat[who]); } if (Math.abs(y1 - zero) < .1) continue;
    c.fillStyle = grad(0, zero, 0, y1, [[0, rgba(col, a * .35)], [1, rgba(col, a)]]); c.fillRect(p[0] - .75, Math.min(zero, y1), 1.55, Math.abs(y1 - zero)); }
  const curve = () => { c.beginPath(); P.forEach((p, i) => { const y = clamp(Y(tot[i]), 2, bot); i ? c.lineTo(p[0], y) : c.moveTo(p[0], y); }); };
  curve(); glow('rgba(246,240,160,.6)', 4); c.strokeStyle = '#f6f0b4'; c.lineWidth = L.small ? 1.7 : 1.3; c.lineJoin = 'round'; c.stroke(); noGlow();
  readout();
  for (let i = 0; i < 2; i++) {      // the low and high cut's handles
    const [x, y] = cutDot(i), on = pick === 7 + i, q = L.small ? 1.25 : 1, hw = (on ? 6.5 : 5.5) * q, hh = (on ? 12.5 : 11) * q, col = S.cut[i].on ? PLAIN : [106, 109, 116]; c.beginPath(); c.moveTo(x, y - hh); c.lineTo(x + hw, y); c.lineTo(x, y + hh); c.lineTo(x - hw, y); c.closePath();
    if (on) glow(rgba(col), 6); c.fillStyle = grad(x - hw, y - hh, x + hw, y + hh, [[0, rgba(mix(col, WHITE, .6))], [.5, rgba(col)], [1, rgba(mix(col, BLACK, .4))]]); c.fill(); noGlow(); c.strokeStyle = 'rgba(0,0,0,.65)'; c.lineWidth = .6; c.stroke(); text(i ? 'H' : 'L', x + .2, y - 5.4 * q, 8 * q, '#15171c', 800); }
  for (let j = 0; j < 7; j++) {      // the dots: see-through, so the curve carries on inside them
    const i = ((pick > 6 ? 0 : pick) + 1 + j) % 7, b = S.b[i], [x, y] = dot(i), on = i === pick, r = on ? L.r1 : L.r, col = b.on ? COL[i] : [106, 109, 116], al = held === i ? .3 : 1;
    if (on) { c.save(); c.beginPath(); c.rect(x - r - 14, y - r - 14, 2 * r + 28, 2 * r + 28); c.arc(x, y, r, 0, 2 * PI, true); c.clip('evenodd'); glow(rgba(col), 7); c.beginPath(); c.arc(x, y, r, 0, 2 * PI); c.fillStyle = rgba(col); c.fill(); noGlow(); c.restore(); }
    const g = c.createRadialGradient(x - r * .4, y - r * .4, 0, x, y, r * 1.15); g.addColorStop(0, rgba(mix(col, WHITE, .6), .72 * al)); g.addColorStop(.5, rgba(col, .6 * al)); g.addColorStop(1, rgba(mix(col, BLACK, .35), .74 * al)); c.beginPath(); c.arc(x, y, r, 0, 2 * PI); c.fillStyle = g; c.fill();
    c.save(); c.clip(); const true_ = Math.abs(Y(dbAt(all, b.f) + S.out) - y) < r - 1, set = true_ ? all : own[i]; c.beginPath(); for (let q = -r - 1; q <= r + 1; q += .5) { const yy = clamp(Y(dbAt(set, F(x + q)) + S.out), 2, bot); q === -r - 1 ? c.moveTo(x + q, yy) : c.lineTo(x + q, yy); }
    c.strokeStyle = `rgba(10,12,16,${held === i ? .45 : .6})`; c.lineWidth = 2.6; c.stroke(); c.strokeStyle = true_ ? '#fbf6c8' : rgba(mix(col, WHITE, .55)); c.lineWidth = 1.3; c.stroke(); c.restore();
    c.beginPath(); c.arc(x, y, r, 0, 2 * PI); c.strokeStyle = rgba(mix(col, BLACK, .45)); c.lineWidth = 1; c.stroke(); }
  for (let i = 0; i < 7; i++) { const [x, y] = dot(i), r = i === pick ? L.r1 : L.r, z = L.small ? 12 : 9, yy = y - r - z - 3 < 2 ? y + r + 1 : y - r - z - 3; glow('rgba(0,0,0,.9)', 2); text('' + (i + 1), x, yy, z, `rgba(242,244,248,${S.b[i].on ? .95 : .6})`, 500); noGlow(); }
  c.restore(); rr(c, .5, .5, w - 1, h - 1, 3); c.strokeStyle = '#3a3c42'; c.lineWidth = 1; c.stroke(); c.restore();
}
const hz = v => v >= 1000 ? [(v / 1000).toFixed(2), 'kHz'] : [v.toFixed(0), 'Hz'], plus = v => (v < -.05 ? '−' : '+') + Math.abs(Math.abs(v) < .05 ? 0 : v).toFixed(1);
function readout() {      // the numbers of what is picked, top left, quiet behind the dots
  const z = L.small ? 1.2 : 1, x = L.small ? 14 : 22, y = 4; c.save(); c.translate(x, y); c.scale(z, z); rr(c, 0, 0, 157, 34, 4); c.fillStyle = 'rgba(8,9,11,.32)'; c.fill(); c.globalAlpha = L.small ? .85 : .7;
  const win = (s, wx, wy, ww) => { rr(c, wx - 1.2, wy - 1.2, ww + 2.4, 14.4, 3.2); c.fillStyle = '#1d2433'; c.fill(); rr(c, wx, wy, ww, 12, 2.5); c.fillStyle = '#080d13'; c.fill(); glow('rgba(60,190,255,.9)', 3); c.font = 'italic 600 9.5px ui-monospace,Menlo,Consolas,monospace'; c.textAlign = 'right'; c.textBaseline = 'alphabetic'; c.fillStyle = '#c2f1ff'; c.fillText(s, wx + ww - 4, wy + 9.4); noGlow(); };
  const k = pick, name = k < 7 ? NAMES[k] : k === 7 ? 'LOW CUT' : k === 8 ? 'HIGH CUT' : 'LEVEL'; text(name, 5, 3, 9.5, rgba(k < 7 ? mix(COL[k], WHITE, .25) : PLAIN), 800, 'left');
  if (k < 7) { const b = S.b[k], [n, u] = hz(b.f); win(n, 31, 3.5, 44); text(u, 78, 4, 8, '#e6e9ef', 600, 'left'); win(plus(b.on ? b.g : 0), 98, 3.5, 41); text('dB', 142, 4, 8, '#e6e9ef', 600, 'left'); text('Q', 19, 18.5, 9.5, '#e6e9ef', 800, 'left'); win(b.q.toFixed(2), 31, 18.5, 44); if (!b.on) text('OFF', 108, 19, 9, '#9a9ea7', 700, 'left'); }
  else if (k < 9) { const q = S.cut[k - 7], [n, u] = hz(q.f); win(n, 31, 18.5, 44); text(u, 78, 19, 8, '#e6e9ef', 600, 'left'); if (!q.on) text('OFF', 108, 19, 9, '#9a9ea7', 700, 'left'); }
  else { win(plus(S.out), 31, 18.5, 44); text('dB', 78, 19, 8, '#e6e9ef', 600, 'left'); }
  c.restore();
}
function button(b, k) {
  const o = k < 7 ? S.b[k] : S.cut[k - 7], { x, y, w, h, t } = b, lit = t === 'in' ? o.on : t === 'a' ? ab === 0 : t === 'b' ? ab === 1 : false, ab_ = t === 'a' || t === 'b';
  const face = t === 'in' ? lit ? ['#9cf08e', '#3fb54d', '#2a8a38'] : ['#3c5a42', '#30493a', '#24382a'] : t === 'cut' ? ['#13241a', '#0e1c14', '#0a140e'] : ab_ && !lit ? ['#6a6d74', '#4e5157', '#3e4046'] : ab_ ? ['#fff', '#e8ecf4', '#c4c9d2'] : ['#dadde3', '#a9aeb8', '#8e949f'];
  rr(c, x + 1, y + 1, w - 2, h - 2.5, 2.5); c.save(); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 1.5 * scale; c.shadowOffsetY = 1.2 * scale; c.fillStyle = grad(0, y, 0, y + h, [[0, face[0]], [.5, face[1]], [1, face[2]]]); c.fill(); c.restore(); line(x + 3, y + 1.6, x + w - 3, y + 1.6, 'rgba(255,255,255,.45)', 1); rr(c, x + 1, y + 1, w - 2, h - 2.5, 2.5); c.strokeStyle = 'rgba(20,26,44,.9)'; c.lineWidth = 1; c.stroke();
  const mx = x + w / 2, my = y + h / 2;
  if (t === 'in') text('IN', mx, my - 6.4, L.small ? 10 : 8.5, lit ? '#0e2a12' : '#8db394', 800); else if (t === 'cut') { glow('rgba(108,255,108,.9)', 4); text(CUTS[o.t], mx, my - 6.8, 9, '#9cff94', 800); noGlow(); }
  else if (t === 'qt') text('ABC'[o.qt], mx, my - 6.8, 9, '#15171c', 800); else if (ab_) text(t.toUpperCase(), mx, my - 6.6, 8.5, lit ? '#15171c' : '#c9ccd2', 800);
  else { const m = my + 3, u = my - 3, a = x + 4, e = x + w - 4; c.beginPath(); if (!o.sh) { c.moveTo(a, m); c.bezierCurveTo(mx - 3, m, mx - 3, u, mx, u); c.bezierCurveTo(mx + 3, u, mx + 3, m, e, m); } else if (o.low) { c.moveTo(a, u); c.bezierCurveTo(mx, u, mx, m, e, m); } else { c.moveTo(a, m); c.bezierCurveTo(mx, m, mx, u, e, u); } c.strokeStyle = '#15171c'; c.lineWidth = 1.4; c.stroke(); }
}
function strip(o) {
  const { k, x, y, w, h, f } = o, on = k === pick, col = k < 7 ? COL[k] : PLAIN, lum = (.3 * col[0] + .59 * col[1] + .11 * col[2]) / 255, ink = on && lum > .6 ? '#101216' : '#f0f3fa', K = [10, 10, 12];
  if (on) { rr(c, x + 1.5, y + 1.5, w - 3, h - 3, 4); c.fillStyle = grad(0, y, 0, y + h, [[0, rgba(mix(col, K, .1), .93)], [.5, rgba(mix(col, K, .3), .93)], [1, rgba(mix(col, K, .48), .93)]]); c.fill(); rr(c, x + 1, y + 1, w - 2, h - 2, 4.5); c.strokeStyle = rgba(mix(col, WHITE, .22)); c.lineWidth = 1.6; c.stroke(); }
  if (L.small) { text(k < 7 ? '' + (k + 1) : k === 7 ? 'L' : k === 8 ? 'H' : 'LVL', x + w / 2, y + 4, k === 9 ? 10 : 12, ink, 700); text(k < 7 ? NAMES[k] : k < 9 ? 'CUT' : '', x + w / 2, y + h - 17, 9, ink, 700); }
  else if (k < 7) { text('Q', x + 22, y + 2.5, 10, ink, 800); text(NAMES[k], x + w - (k === 6 ? 15 : 12), y + 3, 8.5, ink, 800); text('' + (k + 1), x + 7.5, y + 2.5, 9, ink, 500); }
  else text(k === 7 ? 'LOW CUT' : k === 8 ? 'HIGH CUT' : 'LEVEL', x + w / 2, y + 4, 8, ink, 700);
  const cx = f.x + f.w / 2, tr = f.h - 18; for (let i = 0; i <= 10; i++) { const t = f.y + 8 + tr * i / 10, s = `rgba(255,255,255,${i === 5 ? .55 : i % 5 ? .2 : .36})`; line(f.x + 3, t, f.x + 9, t, s, .6); line(f.x + f.w - 9, t, f.x + f.w - 3, t, s, .6); }
  rr(c, cx - 2, f.y + 4, 4, f.h - 8, 2); c.fillStyle = '#060607'; c.fill(); const cw = Math.min(f.w - 2, 36), q = cw / 37, yy = capY(k);
  if (caps.naturalWidth) { const iw = caps.naturalWidth / 8; c.drawImage(caps, iw * Math.min(k, 7), 0, iw, caps.naturalHeight, cx - 24 * q, yy - 14 * q, 48 * q, 28 * q); } else { rr(c, cx - cw / 2, yy - 7, cw, 14, 3); c.fillStyle = rgba(col); c.fill(); line(cx, yy - 6, cx, yy + 6, '#101010', 1.6); }
  o.btn.forEach(b => button(b, k));
}
function link(now) {      // the dotted line from a dot to its fader, while either is held; let go, it runs out toward the fader
  const k = held >= 0 ? held : linkWas; if (k < 0 || k > 8) return; const age = held >= 0 ? 0 : (now - linkT) / 700; if (age >= 1) { linkWas = -1; return; }
  const p = k < 7 ? dot(k) : cutDot(k - 7), ax = p[0] + L.sx, ay = p[1] + L.sy + (k < 7 ? L.r1 + 2 : 14), f = L.p[k].f, bx = f.x + f.w / 2, by = f.y - 17, be = (by - ay) * .62; let px = ax, py = ay, at = 0, next = 0; const pts = []; for (let i = 0; i <= 200; i++) { const t = i / 200, q = 1 - t, b0 = q * q * q, b1 = 3 * q * q * t, b2 = 3 * q * t * t, b3 = t * t * t, x = (b0 + b1) * ax + (b2 + b3) * bx, y = b0 * ay + b1 * (ay + be) + b2 * (by - be) + b3 * by; at += Math.hypot(x - px, y - py); px = x; py = y; if (at >= next) { next += 5; pts.push([x, y, t]); } }
  c.fillStyle = rgba(mix(k < 7 ? COL[k] : PLAIN, WHITE, .3)); glow('rgba(0,0,0,.95)', 2); for (const [x, y, t] of pts) { c.globalAlpha = clamp((t - age * 1.25 + .25) / .25, 0, 1); c.beginPath(); c.arc(x, y, 1.05, 0, 2 * PI); c.fill(); } c.globalAlpha = 1; noGlow();
}
let last = 0;
function draw(now) {
  want = 0; if (!L) return; filters(); let more = false; const dt = last ? Math.min(.1, (now - last) / 1000) : 0; for (let i = 0; i < 7; i++) { if (i === held) heat[i] = 1; else if (heat[i] > 0) { heat[i] = Math.max(0, heat[i] - dt * 2); more = true; } }
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); if (!L.bg) L.bg = panels(); c.drawImage(L.bg, 0, 0); c.setTransform(scale, 0, 0, scale, 0, 0); screen(); L.p.forEach(strip); link(now); last = now; if (more || linkWas >= 0 && held < 0) ask(); else last = 0;
}
const ask = () => { if (!want) want = requestAnimationFrame(draw); };
function size() { const w = box.clientWidth; if (!w) return; const l = layout(w), d = Math.min(devicePixelRatio || 1, 2.5); L = l; cv.style.aspectRatio = l.W + '/' + l.H; cv.width = Math.round(w * d); cv.height = Math.round(w * l.H / l.W * d); scale = cv.width / l.W; place(); ask(); }
function place() {      // the hand-drawn arrow, from the Try it button down to dot 5
  if (!note || note.hidden || !tryB) return; const r = box.getBoundingClientRect(), q = tryB.getBoundingClientRect(), k = r.width / L.W, [x, y] = dot(4), ex = (x + L.sx) * k + 3, ey = (y + L.sy - L.r) * k - (L.small ? 20 : 30), sx = q.left - r.left + q.width * .45, sy = q.bottom - r.top + 6, h = L.small ? 11 : 15;
  note.innerHTML = `<svg width="${r.width}" height="${r.height}" style="overflow:visible"><path d="M${sx} ${sy}C${sx - 4} ${sy + (ey - sy) * .55} ${ex + (sx - ex) * .25} ${sy + (ey - sy) * .35} ${ex} ${ey}M${ex - h * .55} ${ey - h * 1.15}L${ex} ${ey}L${ex + h * 1.1} ${ey - h * .6}"/></svg>`; }

// ---- the sound: off until Try it is pressed, and then only while something is held
let ctx = null, vo = null, live = false, holding = false, sent = '', keyT = 0;
const send = m => { if (vo) vo(m); };
let song = false, inn = true, want2 = '', has = ''; const files = {};      // song: the band plays on by itself. inn: the EQ is in (off only to compare)
function filters() { if (!live) return; const m = []; if (inn || !song) { S.b.forEach((b, i) => bandFilters(b).forEach((f, j) => m[i * 2 + j] = f)); S.cut.forEach((q, i) => { if (q.on) cutFilters(i === 1, q.t, q.f).forEach((f, j) => m[14 + i * 4 + j] = f); }); } const c = Array.from({ length: 22 }, (_, i) => m[i] || null), g = inn || !song ? 10 ** (S.out / 20) : 1, key = JSON.stringify([c, g]); if (key !== sent) { sent = key; send({ c, g }); } }
function hear(on) { on = on && live; if (on && ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); if (on === holding) return; holding = on; if (on) { filters(); window.dispatchEvent(new CustomEvent('sve-sound', { detail: 'eq' })); } if (has === want2) send({ on }); }
function words() { if (!bar) return; const t = live && !song; tryB.textContent = t ? 'Stop' : 'Try it'; tryB.setAttribute('aria-pressed', t); if (songB) { songB.textContent = song ? 'Song: ON' : 'Song: OFF'; songB.setAttribute('aria-pressed', song); } if (eqB) { eqB.hidden = !song; eqB.textContent = inn ? 'EQ: ON' : 'EQ: OFF'; eqB.setAttribute('aria-pressed', inn); }
  hint.textContent = !live ? 'Hear it work' : song ? inn ? 'Move any dot' : 'This is without the EQ' : touched ? 'Hold a dot or a fader to hear it' : 'Now hold a dot'; }
const SOUNDS = { beat: ['live/beat.m4a?1', 460800], song: ['live/song.m4a?1', 921600] };      // cut exactly, so the loops have no gap
const file = k => files[k] || (files[k] = fetch(SOUNDS[k][0]).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(d => new Promise((ok, no) => ctx.decodeAudioData(d, ok, no))).then(b => b.getChannelData(0).slice(0, SOUNDS[k][1])).catch(e => { files[k] = null; throw e; }));
async function startSound() {
  try { ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: SR }); } catch (_) { return false; }
  try { navigator.audioSession.type = 'playback'; } catch (_) {}      // an iPhone with its ring switch on silent plays it too
  ctx.resume().catch(() => {}); file(want2).catch(() => {});
  try { await ctx.audioWorklet.addModule('tt/eqvoice.js?2'); const n = new AudioWorkletNode(ctx, 'sve-eqvoice', { numberOfInputs: 0, outputChannelCount: [1] }); n.connect(ctx.destination); vo = m => n.port.postMessage(m); }
  catch (_) { await new Promise((ok, no) => { const t = document.createElement('script'); t.src = 'tt/eqvoice.js?2'; t.onload = ok; t.onerror = no; document.head.append(t); }); const v = new EQVoice(), n = box._sp = ctx.createScriptProcessor(1024, 0, 1); n.onaudioprocess = e => v.render(e.outputBuffer.getChannelData(0)); n.connect(ctx.destination); vo = m => v.msg(m); }
  return true; }
async function load() { const k = want2, d = await file(k); if (want2 !== k || !live) return; if (has !== k) { send({ on: false }); await new Promise(r => setTimeout(r, has ? 90 : 0)); if (want2 !== k || !live) return; send({ buf: d }); has = k; } sent = ''; filters(); send({ on: holding }); }
let making = null;
function setLive(on, asSong) {
  asSong = !!(on && asSong); if (on === live && asSong === song) return; hear(false); live = on; song = asSong; inn = true;
  if (on) { touched = false; want2 = song ? 'song' : 'beat'; if (note) note.hidden = false; if (!making) making = startSound(); else if (ctx) ctx.resume().catch(() => {}); holding = song; if (song) window.dispatchEvent(new CustomEvent('sve-sound', { detail: 'eq' }));
    making.then(ok => { if (!ok) throw 0; return load(); }).catch(() => { live = song = holding = false; making = null; has = ''; vo = null; for (const k in files) delete files[k]; if (ctx) ctx.close().catch(() => {}); ctx = null; words(); hint.textContent = 'The sound could not load. Press again.'; }); place(); }
  words(); }
if (tryB) { bar.hidden = false; words(); tryB.addEventListener('click', () => setLive(!live || song, false)); }
if (songB) songB.addEventListener('click', () => setLive(!song, true)); if (eqB) eqB.addEventListener('click', () => { inn = !inn; filters(); words(); });
window.addEventListener('sve-sound', e => { if (e.detail !== 'eq') setLive(false); });      // one sound at a time on the page
for (const t of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(t, () => { if (!song) hear(false); }); document.addEventListener('visibilitychange', () => { if (document.hidden) setLive(false); });
if (window.IntersectionObserver) new IntersectionObserver(e => { if (!e[e.length - 1].isIntersecting) setLive(false); }).observe(cv);      // scrolled away: off again

// ---- the mouse, a finger, the keys
const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * L.W, (e.clientY - r.top) / r.height * L.H]; };
const inside = (o, x, y, m = 0) => x >= o.x - m && x <= o.x + o.w + m && y >= o.y - m && y <= o.y + o.h + m;
function find(x, y, finger) {      // what is under the pointer
  const sx = x - L.sx, sy = y - L.sy;
  if (sy < L.sh) { let best = null, d = finger ? 30 : 18; for (let j = 0; j < 7; j++) { const [a, b] = dot(j), q = Math.hypot(a - sx, b - sy) - (j === pick ? .01 : 0); if (q < d) { d = q; best = { a: 'dot', k: j }; } } for (let h = 0; h < 2; h++) { const [a, b] = cutDot(h), q = Math.hypot(a - sx, (b - sy) / 1.6); if (Math.abs(a - sx) < (finger ? 18 : 9) && Math.abs(b - sy) < (finger ? 26 : 14) && q < d) { d = q; best = { a: 'dia', k: 7 + h }; } } return best; }
  for (const o of L.p) if (inside(o, x, y, 1)) { for (const b of o.btn) if (inside(b, x, y, finger ? 4 : 1)) return { a: 'btn', k: o.k, b }; const cx = o.f.x + o.f.w / 2; if (y > o.f.y - 6 && y < o.f.y + o.f.h + 6 && Math.abs(x - cx) < (finger ? 30 : o.f.w / 2 + 1)) return { a: 'fad', k: o.k }; return { a: 'pad', k: o.k }; }
  return null;
}
function room(i) { const me = S.b[i].f, gap = 1000 ** (16 / (L.sw - 16)); let lo = 20, hi = 20000; S.b.forEach((b, k) => { if (k < i) lo = Math.max(lo, Math.min(me, b.f * gap)); if (k > i) hi = Math.min(hi, Math.max(me, b.f / gap)); }); return [lo, hi]; }      // a dot stops at its neighbors
function cutRoom(h) { const o = S.cut[1 - h].f; return h ? [Math.max(1000, o * 1.1), 20000] : [20, Math.min(1000, o / 1.1)]; }
function tell() { if (!say) return; const k = pick; say.textContent = k < 7 ? `Band ${k + 1}, ${NAMES[k]}: ${hz(S.b[k].f).join(' ')}, ${S.b[k].on ? S.b[k].g.toFixed(1) : 'off'} dB, Q ${S.b[k].q.toFixed(2)}` : k < 9 ? `${k === 7 ? 'Low' : 'High'} cut: ${hz(S.cut[k - 7].f).join(' ')}, ${S.cut[k - 7].on ? 'on' : 'off'}` : `Level: ${S.out.toFixed(1)} dB`; }
let D = null, tap = null;
function press(b, k) { const o = k < 7 ? S.b[k] : S.cut[k - 7]; if (b.t === 'in') o.on = !o.on; else if (b.t === 'qt') o.qt = (o.qt + 1) % 3; else if (b.t === 'sh') o.sh = 1 - o.sh; else if (b.t === 'cut') o.t = (o.t + 1) % CUTS.length; else { const n = b.t === 'b' ? 1 : 0; if (n !== ab) { AB[ab] = copy(S); S = AB[n] || copy(S); ab = n; } } }
function down(e) {
  if (e.button || D) return; const [x, y] = at(e), finger = e.pointerType === 'touch', h = find(x, y, finger); if (!h) return; if (!touched) { touched = true; if (note) note.hidden = true; words(); }
  pick = h.k; const twice = tap && performance.now() - tap.t < 350 && tap.k === h.k && tap.a === h.a; tap = { t: performance.now(), k: h.k, a: h.a };
  if (h.a === 'btn') press(h.b, h.k);
  else if (h.a === 'dot' && twice) S.b[h.k].g = 0; else if (h.a === 'dia' && twice) S.cut[h.k - 7].on = !S.cut[h.k - 7].on; else if (h.a === 'fad' && twice) { const f = faders(h.k); f.set(f.def); }
  else if (h.a !== 'pad') { D = { ...h, id: e.pointerId, x, y, x0: x, y0: y }; held = h.k; linkWas = h.k; try { cv.setPointerCapture(e.pointerId); } catch (_) {}
    if (h.a === 'dot') [D.px, D.py] = dot(h.k); if (h.a === 'dia') D.px = cutDot(h.k - 7)[0]; if (h.a === 'fad') { if (Math.abs(y - capY(h.k)) > 9) put(h.k, clamp(1 - (y - L.p[h.k].f.y - 8) / (L.p[h.k].f.h - 18), 0, 1)); D.n = norm(h.k); } cv.style.cursor = 'grabbing'; }
  if (h.a !== 'pad' && !song) hear(true); tell(); ask();
}
function move(e) {
  if (!D || e.pointerId !== D.id) { if (!D && e.pointerType !== 'touch') { const h = find(...at(e), false); cv.style.cursor = !h || h.a === 'pad' ? 'default' : h.a === 'btn' ? 'pointer' : h.a === 'fad' ? 'ns-resize' : h.a === 'dia' ? 'ew-resize' : 'grab'; } return; }
  const [x, y] = at(e), k = e.shiftKey ? .15 : 1, dx = (x - D.x) * k, dy = (y - D.y) * k;
  if (D.a === 'dot') { const b = S.b[D.k]; if (!b.on) { if (Math.hypot(x - D.x0, y - D.y0) < 2) return; b.on = true; b.g = 0; } D.px += dx; D.py += dy; const [lo, hi] = room(D.k); b.f = clamp(F(D.px), lo, hi); const g = clamp(DB(D.py), -15, 15); b.g = Math.abs(g) < .4 && k === 1 ? 0 : g; }
  else if (D.a === 'dia') { D.px += dx; const [lo, hi] = cutRoom(D.k - 7), q = S.cut[D.k - 7]; if (!q.on && Math.abs(x - D.x0) > 2) q.on = true; q.f = clamp(F(D.px), lo, hi); }
  else { D.n = clamp(D.n - dy / (L.p[D.k].f.h - 18), 0, 1); put(D.k, D.n); if (D.k > 6 && D.k < 9) { const q = S.cut[D.k - 7], [lo, hi] = cutRoom(D.k - 7); if (!q.on && Math.abs(y - D.y0) > 2) q.on = true; q.f = clamp(q.f, lo, hi); } }
  D.x = x; D.y = y; tell(); ask();
}
function up(e) { if (!D || e.pointerId !== D.id) return; D = null; held = -1; linkT = performance.now(); cv.style.cursor = ''; ask(); }
cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('lostpointercapture', up);
cv.addEventListener('touchstart', e => { const t = e.changedTouches[0], h = find(...at(t), true); if (h && h.a !== 'pad') e.preventDefault(); }, { passive: false });      // a finger on a dot or a fader moves it; anywhere else the page scrolls as always
cv.tabIndex = 0; cv.setAttribute('role', 'application'); cv.setAttribute('aria-label', 'The Parametric EQ, working. Number keys 1 to 7 pick a band. Left and right arrows change its frequency, up and down change how much, and the plus and minus keys change how narrow it is.');
cv.addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; const n = +e.key, b = S.b[pick > 6 ? 0 : pick]; if (n >= 1 && n <= 7) pick = n - 1; else if (pick > 6) return; else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const [lo, hi] = room(pick); b.f = clamp(b.f * (e.key === 'ArrowLeft' ? 1 / 1.06 : 1.06), lo, hi); } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { b.on = true; b.g = clamp(Math.round((b.g + (e.key === 'ArrowUp' ? .5 : -.5)) * 2) / 2, -15, 15); } else if (e.key === '+' || e.key === '=' || e.key === '-') b.q = clamp(b.q * (e.key === '-' ? 1 / 1.1 : 1.1), .3, 8); else return; e.preventDefault(); touched = true; if (note) note.hidden = true; words(); if (!song) { hear(true); clearTimeout(keyT); keyT = setTimeout(() => { if (!song) hear(false); }, 1200); } tell(); ask(); });
if (reset) { reset.hidden = false; reset.addEventListener('click', () => { S = start(); AB = [null, null]; ab = 0; pick = 1; tell(); ask(); }); }
box.sveEq = { now: () => { const m = []; S.b.forEach((b, i) => bandFilters(b).forEach((f, j) => m[i * 2 + j] = f)); S.cut.forEach((q, i) => { if (q.on) cutFilters(i === 1, q.t, q.f).forEach((f, j) => m[14 + i * 4 + j] = f); }); return { c: Array.from({ length: 22 }, (_, i) => m[i] || null), g: 10 ** (S.out / 20) }; }, draw: () => ask(), get: () => copy(S), set: s => { S = s ? copy(s) : start(); AB = [null, null]; ab = 0; pick = 1; ask(); } };
const still = box.querySelector('img'); if (still) still.closest('picture') ? still.closest('picture').remove() : still.remove(); box.prepend(cv); if (note) note.hidden = !bar; size(); new ResizeObserver(size).observe(box);
})();
