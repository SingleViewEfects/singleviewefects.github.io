// What plays under the units on the home page: our funk band through ONE unit, with the settings the picture shows. An AudioWorklet module; tt/fx-units.js and tt/fx-moddel.js are loaded before it.
// Two outputs: 0 what comes out (stereo), 1 the plain song (for the "before" wave).
(() => {
const F = globalThis.SVEfx, FLAT = [1, 0, 0, 0, 0], N = 22;
class Para {      // the Parametric EQ: the filters tt/eq.js draws its curve from, gliding to new values
  constructor() { this.cur = new Float64Array(N * 5); this.to = new Float64Array(N * 5); this.st = new Float64Array(N * 2); this.g = 1; for (let i = 0; i < N; i++) this.cur[i * 5] = this.to[i * 5] = 1; this.d = new Float64Array(5); this.first = true; }
  process(l, n, on, s) { const { cur, to, st, d } = this, k = this.first ? 1 : 1 - Math.exp(-n / 380), g0 = this.g, gT = on ? s.g : 1; this.first = false; this.g += (gT - g0) * k;
    for (let i = 0; i < N; i++) { const o = i * 5, c = on && s.c[i] || FLAT; let idle = true; for (let j = 0; j < 5; j++) { to[o + j] = c[j]; if (cur[o + j] !== FLAT[j] || c[j] !== FLAT[j]) idle = false; } if (idle) { st[i * 2] = st[i * 2 + 1] = 0; continue; }
      let b0 = cur[o], b1 = cur[o + 1], b2 = cur[o + 2], a1 = cur[o + 3], a2 = cur[o + 4], z1 = st[i * 2], z2 = st[i * 2 + 1]; for (let j = 0; j < 5; j++) { const t = to[o + j], v = cur[o + j]; d[j] = Math.abs(t - v) < 1e-9 ? 0 : (t - v) * k / n; }
      for (let q = 0; q < n; q++) { b0 += d[0]; b1 += d[1]; b2 += d[2]; a1 += d[3]; a2 += d[4]; const x = l[q], y = b0 * x + z1; z1 = b1 * x - a1 * y + z2; z2 = b2 * x - a2 * y; l[q] = y; }
      cur[o] = d[0] ? b0 : to[o]; cur[o + 1] = d[1] ? b1 : to[o + 1]; cur[o + 2] = d[2] ? b2 : to[o + 2]; cur[o + 3] = d[3] ? a1 : to[o + 3]; cur[o + 4] = d[4] ? a2 : to[o + 4]; st[i * 2] = z1; st[i * 2 + 1] = z2; }
    for (let q = 0; q < n; q++) l[q] *= g0 + (this.g - g0) * (q + 1) / n; } }
class Voice {
  constructor(sr) { this.sr = sr; this.warm = 0; this.buf = null; this.pos = 0; this.play = false; this.env = 0; this.sw = 1; this.want = null; this.now = null; this.k = {}; this.vol = 1; this.l = new Float32Array(128); this.r = new Float32Array(128); this.dry = new Float32Array(128); this.gr = 0; this.pk = []; this.a = this.b = 0; this.c = 0; this.wetG = 1; }
  msg(m) { if (m.buf) { this.buf = m.buf; let p = 0; for (const v of m.buf) p = Math.max(p, Math.abs(v)); this.vol = .45 / (p || 1); this.pos = 0; } if (m.set) this.want = m.set; if ('play' in m) { if (m.play && this.env < .01) this.pos = 0; this.play = m.play; } }
  unit(id) { let u = this.k[id]; if (!u) { const [f, t] = id.split(':'); u = f === 'comp' ? t === '5' ? new F.Opp() : new F.Comp() : f === 'mod' ? new F.Mod() : f === 'delay' ? new F.Echo() : t === '1' ? new Para() : t === '0' ? new F.Geq() : new F.EQ(); if (u.prepare) u.prepare(this.sr); if (f === 'eq') { u.lcf = new F.Biquad(); u.lc = 0; } this.k[id] = u; } return u; }
  fresh(id) { const u = this.k[id]; if (!u) return; if (id[0] === 'c' || id[0] === 'm' || id[0] === 'd') u.reset(); else delete this.k[id]; }
  run(n) { const { l, r, now: w } = this; l.set(this.dry); let two = false; if (w) { const u = this.unit(w.id), s = w.s, [f, t] = w.id.split(':');
      if (f === 'comp') { s.on = w.on; const g = u.process(l, null, n, s); this.gr = Math.max(g, this.gr * Math.exp(-n / (.1 * this.sr))); this.wetG += ((w.mix ?? 1) - this.wetG) * .05; if (this.wetG < .999) for (let i = 0; i < n; i++) l[i] = this.dry[i] + this.wetG * (l[i] - this.dry[i]); }
      else if (f === 'eq') { if (t === '1') u.process(l, n, w.on, s); else if (t === '0') { u.process(l, null, n, w.on, s.size, s.gain, s.smooth, s.most, s.picks); const lc = w.on ? s.lowCut : 20, g = w.on ? 10 ** (s.out / 20) : 1; if (lc !== u.lc) { u.lcf.set(3, lc, 0, .707, this.sr); u.lc = lc; } u.og = u.og === undefined ? g : u.og + (g - u.og) * .1; for (let i = 0; i < n; i++) l[i] = u.lcf.run(l[i]) * u.og; } else u.process(l, null, n, w.on, +t, s); }
      else { r.set(l); s.on = w.on; u.process(l, r, n, s); two = true; } } if (!two) r.set(l); }
  render(L, R, D) { const n = L.length, b = this.buf; if (!b || !this.play && this.env < 1e-4) { L.fill(0); R.fill(0); D.fill(0); this.env = 0; return; }
    for (let i = 0; i < n; i++) { this.dry[i] = b[this.pos] * this.vol; if (++this.pos >= b.length) this.pos = 0; }
    const other = this.want && (!this.now || this.now.id !== this.want.id); if (!other && this.want) this.now = this.want; else if (other && this.sw <= 0 || !this.now) { this.now = this.want; if (this.now) this.fresh(this.now.id); } const down = this.want && this.now && this.now.id !== this.want.id;
    this.run(n); const up = 1 / 400, dn = 1 / 2400;
    for (let i = 0; i < n; i++) { this.env = this.play ? Math.min(1, this.env + up) : Math.max(0, this.env - dn); this.sw = down ? Math.max(0, this.sw - 1 / 500) : Math.min(1, this.sw + 1 / 500); const g = this.env * this.sw, soft = v => Math.abs(v) < .6 ? v : Math.sign(v) * (.6 + .38 * Math.tanh((Math.abs(v) - .6) / .38)); L[i] = soft(this.l[i] * g); R[i] = soft(this.r[i] * g); D[i] = this.dry[i] * this.env; this.a = Math.max(this.a, Math.abs(D[i])); this.b = Math.max(this.b, Math.abs(L[i]), Math.abs(R[i])); }
    this.c += n; if (this.c % 512 === 0) { this.pk.push(this.a, this.b); this.a = this.b = 0; } }
  news() { if (this.pk.length < 6) return null; const o = { pk: this.pk, gr: this.gr }, w = this.now; this.pk = []; if (w) { const u = this.k[w.id]; if (w.id === 'eq:0') o.cut = Array.from(u.shown); if (w.id === 'comp:4') { o.cut = Array.from(u.smooth.shown.subarray(0, 40)); } } return o; }
}
F.Voice = Voice;
if (typeof registerProcessor === 'function') registerProcessor('sve-play', class extends AudioWorkletProcessor { constructor() { super(); this.v = new Voice(sampleRate); this.port.onmessage = e => this.v.msg(e.data); } process(_, o) { this.v.render(o[0][0], o[0][1], o[1][0]); const m = this.v.news(); if (m) this.port.postMessage(m); return true; } });
})();
