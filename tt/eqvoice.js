// The sound of the Parametric EQ on the home page: a drum beat (ours, made by render/hear_dead.cpp) that loops while a dot or a fader is held, through the same filters the curve is drawn from (tt/eq.js sends them).
// Loaded as an AudioWorklet module, or as a page script in browsers without one.
(() => {
const N = 22, FLAT = [1, 0, 0, 0, 0];
class EQVoice {
  constructor() { this.cur = new Float64Array(N * 5); this.to = new Float64Array(N * 5); this.st = new Float64Array(N * 2); for (let i = 0; i < N; i++) { this.cur[i * 5] = 1; this.to[i * 5] = 1; } this.buf = null; this.pos = 0; this.on = false; this.env = 0; this.g = this.gTo = 1; this.vol = 1; }
  msg(m) {
    if (m.buf) { this.buf = m.buf; let p = 0; for (const v of m.buf) p = Math.max(p, Math.abs(v)); this.vol = .45 / (p || 1); this.pos = 0; }
    if (m.c) { for (let i = 0; i < N; i++) for (let j = 0; j < 5; j++) this.to[i * 5 + j] = (m.c[i] || FLAT)[j]; this.gTo = m.g; }
    if ('on' in m) { if (m.on && !this.on && this.env < .01) { this.pos = 0; this.cur.set(this.to); this.g = this.gTo; this.st.fill(0); } this.on = m.on; }
  }
  render(out) {
    const n = out.length, b = this.buf; if (!b || !this.on && this.env < 1e-4) { out.fill(0); this.env = 0; return; }
    const up = 1 / 400, dn = 1 / 2400, { cur, to, st } = this, k = 1 - Math.exp(-n / 380), g0 = this.g; this.g += (this.gTo - this.g) * k;
    for (let i = 0; i < n; i++) { this.env = this.on ? Math.min(1, this.env + up) : Math.max(0, this.env - dn); out[i] = b[this.pos] * this.vol; if (++this.pos >= b.length) this.pos = 0; }
    const e1 = this.env, e0 = this.e0 === undefined ? 0 : this.e0;
    for (let s = 0; s < N; s++) { const o = s * 5; let idle = true; for (let j = 0; j < 5; j++) if (cur[o + j] !== FLAT[j] || to[o + j] !== FLAT[j]) idle = false; if (idle) { st[s * 2] = st[s * 2 + 1] = 0; continue; }
      let [b0, b1, b2, a1, a2] = [cur[o], cur[o + 1], cur[o + 2], cur[o + 3], cur[o + 4]], z1 = st[s * 2], z2 = st[s * 2 + 1]; const d = []; for (let j = 0; j < 5; j++) { const t = to[o + j], v = cur[o + j]; d[j] = Math.abs(t - v) < 1e-9 ? 0 : (t - v) * k / n; }
      for (let i = 0; i < n; i++) { b0 += d[0]; b1 += d[1]; b2 += d[2]; a1 += d[3]; a2 += d[4]; const x = out[i], y = b0 * x + z1; z1 = b1 * x - a1 * y + z2; z2 = b2 * x - a2 * y; out[i] = y; }
      for (let j = 0; j < 5; j++) cur[o + j] = d[j] ? [b0, b1, b2, a1, a2][j] : to[o + j]; st[s * 2] = z1; st[s * 2 + 1] = z2; }
    for (let i = 0; i < n; i++) { const t = (i + 1) / n, v = out[i] * (g0 + (this.g - g0) * t) * (e0 + (e1 - e0) * t); out[i] = Math.abs(v) < .6 ? v : Math.sign(v) * (.6 + .38 * Math.tanh((Math.abs(v) - .6) / .38)); }      // big boosts round off instead of cracking
    this.e0 = e1;
  }
}
globalThis.EQVoice = EQVoice;
if (typeof registerProcessor === 'function') registerProcessor('sve-eqvoice', class extends AudioWorkletProcessor {
  constructor() { super(); this.v = new EQVoice(); this.port.onmessage = e => this.v.msg(e.data); }
  process(_, o) { this.v.render(o[0][0]); return true; }
});
})();
