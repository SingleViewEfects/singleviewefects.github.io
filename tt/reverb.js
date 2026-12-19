// The app's own reverbs, rewritten line by line for the browser: src/reverb.h, src/space.h and src/plate.h (Spring, Room, Chamber, Hall, Plate, Stadium; not Reverse).
// Checked against the app's code sample by sample (tools/webshots/reverb-hear/check.sh). Change the app's reverb, change this too.
const SveReverb = (() => {
const { PI, pow, exp, sqrt, sin, cos, tan, tanh, max, min, round, abs, floor, hypot } = Math, clamp = (v, a, b) => min(b, max(a, v)), R2 = Math.SQRT2, fin = Number.isFinite;
const lround = x => x < 0 ? -floor(-x + .5) : floor(x + .5);
const onePole = (f, sr) => 1 - exp(-2 * PI * min(f, sr * .45) / sr);
class Delay { size(s) { let n = 16; while (n < s + 8) n *= 2; this.b = new Float32Array(n); this.m = n - 1; this.w = 0; }
  push(x) { this.b[this.w & this.m] = x; this.w++; }
  at(d) { const i = d | 0, f = d - i, a = this.b[(this.w - i) & this.m]; return f === 0 ? a : a + f * (this.b[(this.w - i - 1) & this.m] - a); } }
class Biq { constructor() { this.z1 = this.z2 = 0; this.b0 = 1; this.b1 = this.b2 = this.a1 = this.a2 = 0; }
  peak(f, db, q, sr) { const A = pow(10, db / 40), w = 2 * PI * f / sr, al = sin(w) / (2 * q), a0 = 1 + al / A; this.b0 = (1 + al * A) / a0; this.b1 = this.a1 = -2 * cos(w) / a0; this.b2 = (1 - al * A) / a0; this.a2 = (1 - al / A) / a0; return this; }
  low(f, q, sr) { const w = 2 * PI * min(f, sr * .45) / sr, al = sin(w) / (2 * q), c = cos(w), a0 = 1 + al; this.b1 = (1 - c) / a0; this.b0 = this.b2 = this.b1 / 2; this.a1 = -2 * c / a0; this.a2 = (1 - al) / a0; return this; }
  run(x) { const y = this.b0 * x + this.z1; this.z1 = this.b1 * x - this.a1 * y + this.z2; this.z2 = this.b2 * x - this.a2 * y; return y; } }

// ---- the real spaces
const dims = (type, s) => { s = clamp(s, 0, 1);
  if (type === 1) return [20.5 * (.48 + .52 * s), 40 * (.23 + .77 * s), 8 * (.6 + .4 * s)]; if (type === 2) return [10.5 + 5.5 * s, 15 + 8 * s, 6.5 + 3 * s];
  if (type === 3) { const w = sqrt(92.9 * (5 + 20 * s) / 1.9); return [w, 1.9 * w, 10.5 + 8.5 * s]; } return [120 + 90 * s, 150 + 110 * s, 32 + 28 * s]; };
const mfp = ([w, d, h]) => 4 * w * d * h / (2 * (w * d + w * h + d * h)), bandHz = i => 125 * (1 << i), BANDS = 7, TAPS = 28;
const prime = n => { for (n |= 1; ; n += 2) { let ok = true; for (let k = 3; k * k <= n; k += 2) if (n % k === 0) { ok = false; break; } if (ok) return n; } };
class AP1 { constructor(n) { this.b = new Float32Array(n | 0); this.n = 1; this.w = 0; } set(k) { this.n = clamp(k, 1, this.b.length); if (this.w >= this.n) this.w = 0; }
  run(x, q) { const o = this.b[this.w], t = x - q * o; this.b[this.w] = t; if (++this.w >= this.n) this.w = 0; return o + q * t; } }
const SL = [1, 1, -1, 1, -1, -1, 1, -1, 1, -1, 1, 1, -1, 1, -1, -1], SR2 = [1, -1, -1, -1, 1, -1, -1, 1, 1, 1, 1, -1, 1, 1, 1, -1];
class Space {
  constructor(sr) { this.sr = sr; const p2 = n => { let k = 16; while (k < n + 8) k *= 2; return k; }, F = n => new Float64Array(n);
    this.im = p2(2.2 * sr); this.in = new Float32Array(this.im); this.im--; this.iw = 0; this.lm = p2(.36 * sr); this.ln = Array.from({ length: 16 }, () => new Float32Array(this.lm)); this.lm--; this.lw = 0;
    this.ap = [0, 0, 0, 0].map(() => new AP1(.032 * sr)); this.ep = [0, 0].map(() => [0, 0, 0].map(() => new AP1(.05 * sr))); this.ph = F(16).map((_, i) => i * 2.399); this.bA = 1 - exp(-2 * PI * 220 / sr);
    for (const k of ['len', 'g', 'p', 'z', 'bz', 'bg', 'mo', 'mStep', 't']) this[k] = F(16); this.airZ = F(2); this.eLate = F(BANDS); this.airA = this.airAt = 1; this.gE = this.gL = this.gLt = 0; this.q = .6; this.eEarly = 0; this.snap = true; this.l = this.r = 0; }
  walls(s) { const [w, d, hh] = dims(s.type, s.size), st = s.type === 6, back = st ? .16 * d : .12 * d, sy = d - back, sx = .46 * w, sz = st ? 6 : 1.7, near = max(2, .06 * d), far = sy - (st ? .14 * d : max(1.5, .07 * d));
    const dist = near + clamp(s.mic, 0, 1) * (far - near), my = sy - dist, mz = st ? 8 : min(3, .4 * hh), sp = min(.13 * w, st ? 12 : 2.6), flr = (st ? .45 : .6) * (1 - .4 * s.soft), top = s.open ? 0 : st ? .8 : .9, side = st ? .72 : .88, bk = (st ? .75 : .8) * (1 - .2 * s.soft), stage = st ? .5 : .9;
    const o = { at: [], g: [], e: 0 }; let lateAt = 1e9, pw = 0, pe = 0;
    for (let c = 0; c < 2; c++) { const v = [], mx = .5 * w + (c ? sp : -sp), r0 = sqrt((sx - mx) ** 2 + dist * dist + (sz - mz) ** 2);
      for (let a = -2; a <= 2; a++) for (let pa = 0; pa < 2; pa++) for (let b = -2; b <= 2; b++) for (let pb = 0; pb < 2; pb++) for (let h = -1; h <= 1; h++) for (let ph = 0; ph < 2; ph++) {
        const n0 = abs(a - pa), n1 = abs(a), m0 = abs(b - pb), m1 = abs(b), k0 = abs(h - ph), k1 = abs(h), ord = n0 + n1 + m0 + m1 + k0 + k1; if (ord < 1 || ord > 3 || v.length >= 700 || (k0 === 1 && !k1 && ord === 1)) continue;
        const X = (pa ? -sx : sx) + 2 * a * w - mx, Y = (pb ? -sy : sy) + 2 * b * d - my, Z = (ph ? -sz : sz) + 2 * h * hh - mz, r = sqrt(X * X + Y * Y + Z * Z), lag = (r - r0) / 343; if (lag < (st ? .02 : .005) || lag > 1.9) continue;
        let gn = pow(side, n0 + n1) * pow(bk, m0) * pow(stage, m1) * pow(flr, k0) * pow(top, k1) * pow(.86, ord) / r * (1 + (c ? .55 : -.55) * X / r); const sd = Math.imul(a * 73 + pa * 31 + b * 151 + pb * 17 + h * 283 + ph * 7 + 4096, 2654435761 | 0); if (sd >>> 30 & 1) gn = -gn; if (gn !== 0) v.push([lag, gn, r]); }
      v.sort((x, y) => abs(y[1]) - abs(x[1])); const k = min(v.length, TAPS), at = new Int32Array(k), g = new Float32Array(k);
      for (let i = 0; i < k; i++) { at[i] = lround(v[i][0] * this.sr); g[i] = v[i][1]; const e = v[i][1] ** 2; o.e += .5 * e; pw += e * v[i][2]; pe += e; if (i < 8) lateAt = min(lateAt, v[i][0]); } o.at.push(at); o.g.push(g); }
    o.path = pe > 0 ? pw / pe : 30; o.late = lround(min(lateAt, .25) * this.sr); return o; }
  tail(s) { const sr = this.sr, m = mfp(dims(s.type, s.size)) / 343 * sr; [.46, .53, .59, .67, .73, .81, .88, .94, 1.03, 1.10, 1.19, 1.27, 1.36, 1.47, 1.58, 1.71].forEach((q, i) => this.len[i] = prime(clamp(m * q | 0, 16, .33 * sr | 0)));
    const k = clamp(m / sr / .045, .35, 2.2), ke = s.type === 6 ? 5.5 : clamp(1.5 * k, .4, 2); [4.77, 3.59, 12.73, 9.31].forEach((a, i) => this.ap[i].set(prime(a * k * .001 * sr | 0))); [[2.31, 3.97, 6.7], [2.71, 3.49, 7.3]].forEach((e, c) => e.forEach((a, i) => this.ep[c][i].set(prime(a * ke * .001 * sr | 0)))); }
  decay(s) { const sr = this.sr, c4 = cos(2 * PI * min(4000, .4 * sr) / sr), E = this.eLate.fill(0);
    for (let i = 0; i < 16; i++) { const L = this.len[i] / sr; this.g[i] = pow(10, -3 * L / s.T); const h2 = pow(10, -6 * L / s.T * (1 / clamp(s.rt4, .1, .98) - 1)), u = 1 - h2 * c4, v = 1 - h2, p = this.p[i] = v < 1e-9 ? 0 : clamp((u - sqrt(max(0, u * u - v * v))) / v, 0, .97); this.bg[i] = pow(10, -3 * L / s.T * (1 / s.rtLow - 1)) - 1;
      for (let b = 0; b < BANDS; b++) { const f = bandHz(b), w = 2 * PI * min(f, .45 * sr) / sr, lo = 1 / (1 + (f / 220) ** 2), gb = this.g[i] * (1 + this.bg[i] * lo); E[b] += gb * gb * (1 - p) * (1 - p) / (1 - 2 * p * cos(w) + p * p) / 16; } }
    for (let b = 0; b < BANDS; b++) { const e = min(E[b], .9999); E[b] = e / (1 - e); } const [w, d, h] = dims(s.type, s.size); this.gLt = sqrt(312 * s.T / (w * d * h) * (s.open ? .3 : 1) / E[3]); }
  block(s, n, depth, rate) { const sr = this.sr, whole = this.snap, o = this.now; if (whole) { this.tail(s); this.A = this.walls(s); } if (whole || s.T !== o.T || s.rt4 !== o.rt4 || s.rtLow !== o.rtLow) this.decay(s); this.now = s;
    const t = this.A, airAt = 1 - exp(-2 * PI * min(.45 * sr, 15000 / (1 + t.path / 70)) / sr), kb = whole ? 1 : 1 - exp(-n / (.04 * sr)); this.snap = false; this.gE += kb * (s.early - this.gE); this.gL += kb * (this.gLt - this.gL); this.airA += kb * (airAt - this.airA); this.q += kb * (s.diff - this.q); this.eEarly = t.e * s.early * s.early;
    for (let i = 0; i < 16; i++) { this.ph[i] += 2 * PI * rate * (1 + .07 * i) * n / sr; if (this.ph[i] > 2 * PI) this.ph[i] -= 2 * PI; this.mStep[i] = ((i & 1 ? 0 : depth * (1 + sin(this.ph[i]))) - this.mo[i]) / n; } }
  energy(b) { const f = bandHz(b), fa = -Math.log(max(1e-6, 1 - this.airA)) * this.sr / (2 * PI); return this.gLt * this.gLt * this.eLate[b] + this.eEarly / (1 + f * f / (fa * fa)); }
  run(x) { const { in: I, im, A, airZ, ep, t, mo, mStep, ln, lm, len, z, bz, bA, g, p, bg, ap } = this, q = this.q; I[this.iw & im] = x; const w = this.iw++; let e0 = 0, e1 = 0;
    { const a = A.at[0], k = A.g[0]; let s = 0; for (let i = 0; i < a.length; i++) s += k[i] * I[(w - a[i]) & im]; e0 = s; } { const a = A.at[1], k = A.g[1]; let s = 0; for (let i = 0; i < a.length; i++) s += k[i] * I[(w - a[i]) & im]; e1 = s; }
    let v = I[(w - A.late) & im]; e0 = airZ[0] += this.airA * (e0 - airZ[0]); e1 = airZ[1] += this.airA * (e1 - airZ[1]); for (let i = 0; i < 3; i++) { e0 = ep[0][i].run(e0, q * .85); e1 = ep[1][i].run(e1, q * .85); }
    for (let i = 0; i < 4; i++) v = ap[i].run(v, i < 2 ? q : q - .1); v *= this.gL; const lw = this.lw; let tl = 0, tr = 0;
    for (let i = 0; i < 16; i++) { mo[i] += mStep[i]; const b = ln[i]; let o; if (mo[i] > 1e-6) { const d = len[i] + mo[i], k = d | 0, f = d - k; o = b[(lw - k) & lm] * (1 - f) + b[(lw - k - 1) & lm] * f; } else o = b[(lw - len[i]) & lm]; z[i] = o + p[i] * (z[i] - o); bz[i] += bA * (z[i] - bz[i]); const y = t[i] = g[i] * (z[i] + bg[i] * bz[i]); tl += SL[i] * y; tr += SR2[i] * y; }
    for (let h = 1; h < 16; h *= 2) for (let i = 0; i < 16; i += 2 * h) for (let j = i; j < i + h; j++) { const a = t[j], b = t[j + h]; t[j] = a + b; t[j + h] = a - b; }
    for (let i = 0; i < 16; i++) ln[i][lw & lm] = .25 * t[i] + (i & 1 ? -.25 : .25) * v; this.lw++; this.l = this.gE * e0 + tl; this.r = this.gE * e1 + tr; } }

// ---- the homemade plate
const ASPECT = 410 / 194, shape = (m, n, u, v) => sin(m * PI * clamp(u, .01, .99)) * sin(n * PI * clamp(v, .01, .99)), plateSeconds = d => 6 * exp(-3 * clamp(d, 0, 1));
class Plate {
  constructor(sr) { this.sr = sr; const Lx = 2, Ly = Lx / ASPECT, h = .0005, D = 2e11 * h * h * h / (12 * (1 - .29 * .29)), k = sqrt(D / (7850 * h)), fr = [], mm = [], nn = [];
    for (let m = 1; m < 400; m++) for (let n = 1; n < 200; n++) { const f = k / (2 * PI) * ((m * PI / Lx) ** 2 + (n * PI / Ly) ** 2); if (f > 360) { if (n === 1) m = 400; break; } if (f > 28) { fr.push(f); mm.push(m); nn.push(n); } }
    this.fr = Float32Array.from(fr); this.mm = mm; this.nn = nn; const nm = this.nm = fr.length; for (const q of ['c1', 'c2', 's1', 's2', 'inG', 'gA', 'gB']) this[q] = new Float32Array(nm);
    this.lenN = [13.7, 17.3, 19.9, 23.1, 26.3, 29.9, 33.1, 37.3].map(l => lround(l * .001 * sr)); this.apN = [1.13, 1.71, 2.53, 3.67].map(a => lround(a * .001 * sr)); this.line = this.lenN.map(n => new Float32Array(n + 64)); this.ap = this.apN.map(n => new Float32Array(n + 1)); this.lw = new Int32Array(8); this.aw = new Int32Array(4); this.lp = new Float64Array(8); this.gN = new Float64Array(8); this.w = [0, 0].map(() => new Float64Array(8)); this.t = new Float64Array(8);
    this.dly = [0, 0].map(() => new Float32Array(16384)); this.dw = 0; this.dT = [0, 0]; this.chN = [0, 0]; this.chZ = [0, 0].map(() => new Float64Array(48)); this.hpz = [[0, 0], [0, 0]]; this.hpA = exp(-2 * PI * 300 / sr); this.shz = [0, 0]; this.shA = exp(-2 * PI * 2500 / sr); this.shG = [1, 1]; this.lvl = [1, 1]; this.fresh = true; this.l = this.r = 0; }
  block(s) { if (!this.fresh) return; this.fresh = false; const sr = this.sr, { fr, mm, nn, nm } = this;      // one hit: nothing moves while it plays
    const T = this.T = plateSeconds(s.damp), drv = this.drv = pow(10, clamp(s.drive, 0, 10) * 1.8 / 20), P = [[s.ax, s.ay], [s.bx, s.by]], Dx = clamp(s.dx, .03, .97), Dy = clamp(s.dy, .05, .95); this.comp = 1 / (.35 + .65 * drv);
    for (let i = 0; i < nm; i++) { this.inG[i] = shape(mm[i], nn[i], Dx, Dy) * 2 * sin(PI * fr[i] / sr); this.gA[i] = shape(mm[i], nn[i], ...P[0]); this.gB[i] = shape(mm[i], nn[i], ...P[1]); const r = pow(10, -3 / (T * (1.15 - .25 * fr[i] / 360) * sr)), w = 2 * PI * fr[i] / sr; this.c1[i] = 2 * r * cos(w); this.c2[i] = r * r; }
    for (let c = 0; c < 2; c++) { const dx = (P[c][0] - Dx) * ASPECT, dy = P[c][1] - Dy, d = sqrt(dx * dx + dy * dy); this.dT[c] = (.25 + 2.6 * d) * .001 * sr; this.chN[c] = clamp(lround(6 + 16 * d), 0, 48); const e = min(min(P[c][0], 1 - P[c][0]) * ASPECT, min(P[c][1], 1 - P[c][1])); this.shG[c] = pow(10, (2.5 - 9 * min(e, .5)) / 20); const felt = 1 - clamp(s.damp, 0, 1), under = P[c][0] > felt ? clamp((P[c][0] - felt) * 20, 0, 1) : 0; this.lvl[c] = 1 - .6 * under; if (under > 0) this.shG[c] *= 1 - .7 * under;
      const w = this.w[c]; let e2 = 0; for (let j = 0; j < 8; j++) { w[j] = (j & 1 ? -1 : 1) * (.55 + .45 * cos((j + 1) * 2.3 * P[c][0] + (j * 1.7 + .9) * 3.1 * P[c][1] + j)); e2 += w[j] * w[j]; } for (let j = 0; j < 8; j++) w[j] /= sqrt(e2 / 2); }
    for (let j = 0; j < 8; j++) this.gN[j] = pow(10, -3 * this.lenN[j] / (T * sr)); this.dampHi = exp(-2 * PI * clamp(15000 / (1 + 1.6 * clamp(s.damp, 0, 1)), 2500, 15000) / sr); }
  energy(f) { const H = this.dampHi, w = 2 * PI * min(f, .45 * this.sr) / this.sr, lp2 = (1 - H) * (1 - H) / (1 - 2 * H * cos(w) + H * H), hp = f * f / (f * f + 9e4), q = f / 2500, l = 1 / (1 + q * q); let m = 0, e = 0; for (let j = 0; j < 8; j++) m += min(.9999, this.gN[j] ** 2 * lp2) / 8;
    for (let c = 0; c < 2; c++) { const re = l + this.shG[c] * (1 - l), im = (this.shG[c] - 1) * q * l; e += .5 * this.lvl[c] ** 2 * (re * re + im * im); } return (.55 * .55 * .25 * m / (1 - m) * hp * hp * e + .004 * this.T * (1 - hp)) * (this.drv * this.comp) ** 2 / (1 + .02 * this.drv ** 2); }
  run(x) { const { c1, c2, s1, s2, inG, gA, gB, nm, lp, gN, t, dampHi: H } = this; x = tanh(this.drv * x) * this.comp; let lo0 = 0, lo1 = 0; for (let i = 0; i < nm; i++) { const y = c1[i] * s1[i] - c2[i] * s2[i] + inG[i] * x; s2[i] = s1[i]; s1[i] = y; lo0 += gA[i] * y; lo1 += gB[i] * y; }
    let v = x, sum = 0; for (let j = 0; j < 4; j++) { const b = this.ap[j], r = this.aw[j], z = b[r], u = v - .72 * z; b[r] = u; v = .72 * u + z; if (++this.aw[j] > this.apN[j]) this.aw[j] = 0; }
    for (let j = 0; j < 8; j++) { const n = this.lenN[j]; let r = this.lw[j] - n; if (r < 0) r += n + 1; const o = this.line[j][r]; lp[j] = o + H * (lp[j] - o); t[j] = lp[j] * gN[j]; sum += t[j]; } sum *= .25;
    for (let j = 0; j < 8; j++) { this.line[j][this.lw[j]] = (j & 1 ? -.354 : .354) * v + t[j] - sum; if (++this.lw[j] > this.lenN[j]) this.lw[j] = 0; }
    for (let c = 0; c < 2; c++) { const w = this.w[c], d = this.dly[c], M = 16384, Z = this.chZ[c], hz = this.hpz[c]; let hi = 0; for (let j = 0; j < 8; j++) hi += w[j] * t[j]; d[this.dw] = hi; const rp = this.dw - this.dT[c] + M, f0 = floor(rp), i0 = f0 % M, i1 = (i0 + M - 1) % M, f = rp - f0; let h = d[i0] + f * (d[i1] - d[i0]);
      for (let k = 0; k < this.chN[c]; k++) { const y = -.55 * h + Z[k]; Z[k] = h + .55 * y; h = y; } hz[0] = h + this.hpA * (hz[0] - h); h -= hz[0]; hz[1] = h + this.hpA * (hz[1] - h); h -= hz[1]; this.shz[c] = h + this.shA * (this.shz[c] - h); h = this.shz[c] + this.shG[c] * (h - this.shz[c]); const o = this.lvl[c] * (.55 * h + .00012 * (c ? lo1 : lo0)); if (c) this.r = o; else this.l = o; }
    if (++this.dw >= 16384) this.dw = 0; } }

// ---- the springs
const M72 = 72;
class Spring { constructor(sr, ms) { this.K = max(1, lround(sr / 9200)); this.w = new Float32Array(M72 * this.K); this.pos = 0; this.a = .62; this.td = ms * .001 * sr; this.d = new Delay(); this.d.size(this.td + .01 * sr); this.da = onePole(3800, sr); this.dz = 0; this.l1 = new Biq().low(4300, .54, sr); this.l2 = new Biq().low(4300, 1.3, sr); }
  chirp(y) { const { w, K, a, pos } = this; for (let i = 0, k = pos; i < M72; i++, k += K) { const o = w[k], v = y - a * o; w[k] = v; y = a * v + o; } if (++this.pos >= K) this.pos = 0; return y; }      // lows arrive first, highs later: the drip
  damp(x) { return this.dz += this.da * (x - this.dz); }
  run(x, g, wob) { const y = this.chirp(this.d.at(this.td + wob)); this.d.push(x - g * this.damp(y)); return this.l2.run(this.l1.run(y)); } }
const VOICE = [{ n: 1, ms: [[78.3], [85.1]], a: [.74], T: 1.7, damp: 3300, top: 4600, cut: 240, low: 0, join: 0, dif: 0, level: 2 }, { n: 2, ms: [[43.7, 61.9], [46.9, 66.1]], a: [.68, .64], T: 2.3, damp: 3600, top: 4400, cut: 150, low: 0, join: 0, dif: 0, level: 1.35 },
  { n: 6, ms: [[29.3, 36.7, 43.1, 51.7, 60.1, 71.3], [31.1, 38.9, 45.7, 49.3, 63.7, 68.9]], a: [.5, .56, .46, .6, .52, .42], T: 4.4, damp: 2600, top: 3800, cut: 60, low: 5, join: 1, dif: .6, level: .6 }];
class Tank { constructor(sr, kind, c) { const v = this.v = VOICE[kind]; this.s = v.ms[c].map((ms, i) => { const q = new Spring(sr, ms); q.a = v.a[i]; q.da = onePole(v.damp, sr); q.l1.low(v.top, .54, sr); q.l2.low(v.top, 1.3, sr); return q; }); this.g = this.s.map(q => min(.97, pow(10, -3 * (q.td + .007 * sr) / (v.T * sr)))); this.ha = onePole(v.cut, sr); this.hz = 0; this.lo = new Biq().peak(140, v.low, .6, sr);
    this.dl = [[3.1, 7.3, 11.9], [3.7, 6.7, 12.7]][c].map(m => lround(m * .001 * sr)); this.df = this.dl.map(n => { const d = new Delay(); d.size(n); return d; }); this.y = new Float64Array(6); }
  run(x) { const { v, s, y, g } = this, n = v.n; this.hz += this.ha * (x - this.hz); x -= this.hz; let sum = 0, o = 0; if (v.dif > 0) for (let i = 0; i < 3; i++) { const b = this.df[i].at(this.dl[i]), u = x - v.dif * b; this.df[i].push(u); x = b + v.dif * u; }
    for (let i = 0; i < n; i++) { y[i] = s[i].chirp(s[i].d.at(s[i].td)); sum += y[i]; o += (i & 1 ? -1 : 1) * s[i].l2.run(s[i].l1.run(y[i])); } for (let i = 0; i < n; i++) s[i].d.push(x - g[i] * s[i].damp(y[i] - v.join * 2 * sum / n)); return this.lo.run(o) * v.level / sqrt(n); } }

// ---- one loudness
const EAR = [.253, .218, .131, .130, .117, .103, .048], FLOOR = [[5200, 1, 1], [7600, 1.25, 1.25], [9200, 1.2, 1.4], [6800, 1.35, 1.15], [2900, .6, .55]], floorK = (t, f, j) => 1 + (t === 1 ? 1 : t === 2 ? .7 : t === 3 ? .55 : 0) * (FLOOR[f][j] - 1), blend = m => m * (2 - m), share = (d, w) => 1 / sqrt(d * d + w * w + 1e-12);
class Match { constructor(sr) { this.sr = sr; let w = tan(PI * 1681.974 / sr), q = .7071752, a0 = 1 + w / q + w * w; const vh = 1.584893, vb = pow(vh, .4996667); this.b0 = (vh + vb * w / q + w * w) / a0; this.b1 = 2 * (w * w - vh) / a0; this.b2 = (vh - vb * w / q + w * w) / a0; this.a1 = 2 * (w * w - 1) / a0; this.a2 = (1 - w / q + w * w) / a0; w = tan(PI * 38.1355 / sr); q = .5003270; a0 = 1 + w / q + w * w; this.c1 = 2 * (w * w - 1) / a0; this.c2 = (1 - w / q + w * w) / a0;
    for (const k of ['z1', 'z2', 'y1', 'y2']) this[k] = new Float64Array(4); this.lag = this.lag2 = this.sd = this.sw = 0; this.D = this.W = 1e-4; this.trim = 1; }
  k(x, c) { const y = this.b0 * x + this.z1[c]; this.z1[c] = this.b1 * x - this.a1 * y + this.z2[c]; this.z2[c] = this.b2 * x - this.a2 * y; const o = y + this.y1[c]; this.y1[c] = -2 * y - this.c1 * o + this.y2[c]; this.y2[c] = y - this.c2 * o; return o; }
  run(dl, dr, wl, wr) { const a = this.k(dl, 0), b = this.k(dr, 1), c = this.k(wl, 2), d = this.k(wr, 3); this.sd += a * a + b * b; this.sw += c * c + d * d; }
  block(n, T, wait) { const sr = this.sr, h = exp(-n * 13.8 / (clamp(T, .1, 12) * sr)), m = exp(-n / (2.5 * sr)), u = exp(-n / (max(.002, wait) * sr)); this.lag = h * this.lag + (1 - h) * this.sd / n; this.lag2 = u * this.lag2 + (1 - u) * this.lag; this.D = m * this.D + (1 - m) * this.lag2; this.W = m * this.W + (1 - m) * this.sw / n; this.sd = this.sw = 0; const t = clamp(1.07 * sqrt((this.D + 1e-9) / (this.W + 1e-9)), .4, 2.2); this.trim += (1 - exp(-n / ((t > this.trim ? 1.2 : .4) * sr))) * (t - this.trim); } }

// l, r: Float32Arrays, changed in place. s: the settings, by name
const start = () => ({ type: 1, time: 1.2, pre: 10, mod: 20, rate: .8, mix: 25, tone: 5, size: 50, early: 50, diff: 50, lowCut: 130, floor: 0, mic: 50, width: 50, open: false, x: { in: [5, 5], mix: [5, 5], eq: [[0, 0, 0, 0], [0, 0, 0, 0]], cut: [20, 20], link: false, mono: false, springs: 3 }, pl: { ax: .16, ay: .30, bx: .44, by: .72, damp: .25, drive: 3, dx: .60, dy: .50 } });
function* run(l, r, sr, s) {      // a generator, so the page can breathe: it stops for a moment every tenth of a second of sound
  const cur = s.type, n = l.length, rm = cur >= 1 && cur <= 3 || cur === 6, pp = cur === 4, match = new Match(sr), ab = rm ? (clamp(s.diff, 0, 100) - 50) / 50 : 0, wid = clamp(s.width, 0, 100) / 50, sz = clamp(s.size, 0, 100) / 100, fl = clamp(s.floor, 0, 4), low = rm ? clamp(s.lowCut, 20, 500) : cur === 0 ? 120 : 140, md = clamp(s.mic, 0, 100) / 100, mdW = (.4 + 1.2 * md) * (1 - .1 * max(0, ab));
  const sPre = clamp(s.pre, 0, 200) * .001 * sr + 1, mix = clamp(s.mix, 0, 100) / 100, T = cur === 0 ? 2.8 : clamp(s.time, .1, 20) * (rm ? floorK(cur, fl, 1) : 1) * (ab > 0 ? 1 - .15 * ab : 1 - .06 * ab), rate = clamp(s.rate, .05, 8); let depth = (cur === 2 ? max(s.mod, 12) : s.mod) / 100 * (cur === 0 ? .45 : 1.1) * .001 * sr / pow(max(.4, rate), .8); if (depth < 1e-4) depth = 0;
  const tone = clamp(s.tone, 0, 10) / 5 - 1, gLo = pow(10, (tone < 0 ? -2.2 : -6) * tone / 20), gHi = pow(10, (tone < 0 ? 10 : 1.5) * tone / 20) * (rm ? 1.22 - .44 * md : 1) * (ab > 0 ? 1 - .32 * ab : 1 - .08 * ab);
  const ia = onePole(90, sr), la = onePole(low, sr), ta = onePole(1200, sr), dph = 2 * PI * rate / sr; let iz = 0, lz = 0, rz = 0; const tl = [0, 0], tr = [0, 0];
  const pre = new Delay(); pre.size(.36 * sr); const sp = rm ? new Space(sr) : null, pl = pp ? new Plate(sr) : null;
  let q = null; if (rm) { const f = FLOOR[fl][0] / FLOOR[0][0]; q = { type: cur, size: sz, mic: md, T: max(.1, T), rt4: cur === 1 ? .74 * pow(f, .6) : cur === 2 ? (.72 - .04 * sz) * pow(f, .4) : cur === 3 ? (.72 - .10 * sz) * pow(f, .32) : .5 - .08 * sz, rtLow: cur === 1 ? 1.1 : cur === 2 ? 1.15 : cur === 3 ? 1.25 : 1.3, early: clamp(s.early, 0, 100) / 50 * floorK(cur, fl, 2), diff: clamp(.62 + .2 * (clamp(s.diff, 0, 100) - 50) / 50, .42, .82), soft: max(0, ab), open: s.open }; }
  // the springs' own
  let X = null; if (cur === 0) { const x = s.x, L = x.link || x.mono ? 0 : 1, ms = [[37.3, 45.1, 53.7], [39.7, 47.9, 56.3]], N = clamp(x.springs, 1, 6), own = N <= 1 ? 0 : N === 2 ? 1 : N === 3 ? -1 : 2, F = [150, 600, 2000, 6000], Q = [.7, .8, .8, .7];
    X = [0, 1].map(c => { const k = c ? L : 0, hz = clamp(x.cut[k], 20, 600), g = tan(PI * hz / sr), xin = pow(clamp(x.in[k], 0, 10) / 5, 1.5); return { in: xin, mix: clamp(x.mix[k], 0, 10) / 10, send: max(.02, xin / sqrt(1 + .036 * xin * xin)), eq: F.map((f, b) => new Biq().peak(f, clamp(x.eq[k][b], -10, 10), Q[b], sr)), cg: g, cd: 1 / (1 + g * (g + R2)), ci: clamp((hz - 20.5) / 4, 0, 1), ca: 0, cb: 0, hz: 0, ph: [0, 0, 0], tank: own >= 0 ? new Tank(sr, own, c) : null, sp: own < 0 ? ms[c].map(m => new Spring(sr, m)) : null }; });
    X.mono = x.mono ? 1 : 0; X.ha = onePole(110, sr); X.lv = pow(10, (N <= 1 ? -4.1 : N === 2 ? -4 : N === 3 ? -5 : -2.1) / 20); const rt = k => min(.93, pow(10, -3 * k / (T * sr))); X.g = ms.map(a => a.map(m => rt(m * .001 * sr + .007 * sr))); let m = 0; for (let i = 0; i < 3; i++) m += X.g[0][i] / 3; X.scale = pow(1 - m * m, .33); }
  let wetN = 0, first = true; const cr = new Float64Array(2), cw = new Float64Array(2);
  for (let i0 = 0; i0 < n; i0 += 32) { const k = min(32, n - i0); if (pl) pl.block(s.pl);
    match.block(k, pp ? plateSeconds(s.pl.damp) : T, (sPre + (rm && sp.A ? sp.A.late : 0)) / sr + (rm ? .03 : 0)); if (sp) sp.block(q, k, depth, rate);
    if (cur !== 0) { let e = 0; const lo = pp ? 1 : gLo, hi = pp ? 1 : gHi, cut = low; for (let b = 0; b < BANDS; b++) { const f = bandHz(b), u = f / 1200, lp = 1 / (1 + u * u), re = lo * lp + hi * (1 - lp), im = (hi - lo) * u * lp; e += EAR[b] * (rm ? sp.energy(b) : pl.energy(f)) * (re * re + im * im) * f * f / (f * f + cut * cut) * f * f / (f * f + 8100); }
      const t = 1 / sqrt(max(e, 1e-9)) * pow(10, (pp ? 2 : 1.7) / 20); wetN = first ? t : wetN + (t > wetN ? 1 - exp(-k / (.4 * sr)) : 1 - exp(-k / (.04 * sr))) * (t - wetN); first = false; }
    for (let i = i0; i < i0 + k; i++) { const dl = l[i], dr = r[i], mid = .5 * (dl + dr);
      if (X) { const mo = X.mono; for (let c = 0; c < 2; c++) { const x = X[c]; let v = c ? (1 - mo) * dr : mo * mid + (1 - mo) * dl; x.hz += X.ha * (v - x.hz); v = tanh(1.3 * (v - x.hz) * x.in) / 1.3 * X.scale; let w = 0;
          if (x.tank) w = x.tank.run(v); else { for (let j = 0; j < 3; j++) { x.ph[j] += dph * (1 + .13 * j + .05 * c); if (x.ph[j] > 2 * PI) x.ph[j] -= 2 * PI; w += (j & 1 ? -1 : 1) * x.sp[j].run(v, X.g[c][j], depth ? depth * (1 + sin(x.ph[j])) : 0); } w /= sqrt(3); }
          cr[c] = w; for (const p of x.eq) w = p.run(w); const v1 = x.cd * (x.ca + x.cg * (w - x.cb)), v2 = x.cb + x.cg * v1; x.ca = 2 * v1 - x.ca; x.cb = 2 * v2 - x.cb; cw[c] = x.ci > 0 ? w + x.ci * (-R2 * v1 - v2) : w; }
        cw[1] = mo * cw[0] + (1 - mo) * cw[1]; const sw = 1.15 * 1.6; for (let c = 0; c < 2; c++) cr[c] *= sw * X.lv / X[c].send; cr[1] = mo * cr[0] + (1 - mo) * cr[1]; match.run(dl, dr, cr[0], cr[1]);
        for (let c = 0; c < 2; c++) { const b = min(1, blend(X[c].mix) * X[c].send), h = share(1, b), o = h * (c ? dr : dl) + b * h * match.trim * sw * X.lv / X[c].send * cw[c]; if (c) r[i] = o; else l[i] = o; } continue; }
      iz += ia * (mid - iz); const x = mid - iz; pre.push(x); let wl, wr; if (pp) { pl.run(x); wl = pl.l; wr = pl.r; } else { sp.run(pre.at(sPre)); wl = sp.l; wr = sp.r; }
      if (cur !== 1 && !pp) { const m = .5 * (wl + wr), d = .5 * (wl - wr) * wid; wl = m + d; wr = m - d; } lz += la * (wl - lz); wl -= lz; rz += la * (wr - rz); wr -= rz;
      if (!pp) for (let j = 0; j < 2; j++) { const a = tl[j] += ta * (wl - tl[j]), b = tr[j] += ta * (wr - tr[j]); wl = gLo * a + gHi * (wl - a); wr = gLo * b + gHi * (wr - b); }
      const b = min(1, blend(mix) * (rm ? 1 + (mdW - 1) * (1 - mix) : 1)), h = share(1, b); wl *= wetN; wr *= wetN; match.run(dl, dr, wl, wr); const wet = b * h * match.trim; l[i] = h * dl + wet * wl; r[i] = h * dr + wet * wr; }
    if (i0 % 4800 < 32) yield i0 / n; }
}
const seconds = s => s.type === 0 ? 4 : s.type === 4 ? plateSeconds(s.pl.damp) : clamp(s.time, .1, 20) * (s.type === 6 ? 1 : floorK(s.type, clamp(s.floor, 0, 4), 1));      // how long it rings
return { start, run, seconds };
})();
if (typeof module !== 'undefined') module.exports = SveReverb; else window.SveReverb = SveReverb;
