// The Turntable on the website: the record's sound. A short groove written for this page (tt/deck.js makes it) is pressed on the record, with the
// record's own crackle and hiss from vn/core.js, which is loaded first. The hand, the motor, reverse and the run-down move one needle over it.
// Loaded both as a page script and as an AudioWorklet module.
(function (G) {
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  // the platter's speed (1: as it plays, below 0: backwards) a moment later: winding up, slowing, turning round, or flung and running down
  G.ttMotor = (c, on, dir, dt, fast, dd) => {      // dd: direct drive, which starts, stops and turns round about three times as fast as a belt
    if (dd) dt *= 2.8;
    if (fast && on) return c + (dir - c) * Math.min(1, dt / .11);      // just let go by a hand: the motor takes it up again at once
    const a = Math.abs(c), s = Math.sign(c); if (a > 1.001) return c - s * dt * (on ? 4 * (a - 1) + .05 : a);
    const to = on ? dir : 0, d = to - c, rate = dt / (on && (c === 0 || c * to > 0) ? .9 : on ? .6 : 1.3); return Math.abs(d) <= rate ? to : c + Math.sign(d) * rate; };
  const MARKS = G.TT_MARKS = [.08, .23, .41, .57, .77, .9];      // where the scratches are on the record, in turns: the drawing uses the same list
  class Deck {
    constructor(sr) {
      this.sr = sr; this.mus = null; this.on = false; this.dir = 1; this.cue = false; this.speed = 0; this.sec = [];
      this.cur = 0; this.vel = 0; this.fast = false; this.mp = 0; this.scr = false; this.pos = 0; this.was = false; this.anchor = 0; this.ts = 0; this.hr = 0;
      this.cg = 1; this.g = 0; this.bend = null; this.loud = null; this.lv = 1; this.ph = 0; this.st = 0; this.tick = 0; this.wasCue = false; this.hx = [0, 0]; this.hy = [0, 0]; this.peak = 0;
      this.deck = new (new G.VNPlayer().deck.constructor)(); this.deck.prepare(sr); this.deck.spin = 1; this.deck.fade = 1;
      this.N = 1 << 12; this.ring = [new Float32Array(this.N), new Float32Array(this.N)]; this.head = 0; this.nr = 0; this.a = new Float32Array(64); this.b = new Float32Array(64);
      for (let i = 0; i < 4; i++) this.more(); this.nr = 4;
    }
    // sec: the sections switched off on the page (true = off), in the panel's order
    set() { const s = this.sec; return { speed: this.speed, sn: s[5] ? 0 : 2.6, scratch: s[9] ? 0 : 2.2, random: 4, scrAmt: s[9] ? 0 : 2.2, scrTone: 5.5, clickSoft: 4, mr: s[6] || this.cue ? 0 : .6, subsonic: 20, popAmt: s[2] ? 0 : 2.6, popTone: 6, popMix: 45, popRnd: 6, stopTime: 5, dust: 0, warm: 0, drift: 0, ckHP: 0, swapMin: 0, ckOff: false, humK: 1 };      /* the last seven are Vinyl Night's own, all off here: without them vn/core.js makes no sound at all */ }
    // the record's scratches sound where they are drawn: the crackle's own turn is kept on the needle's, and its first scratches sit on the drawn ones
    more() { const M = this.N - 1; { const t = this.ph + (this.head - this.nr) / this.sr * this.turn(), th = t - Math.floor(t); let d = this.deck.th - th; d -= Math.round(d); if (Math.abs(d) > .003) this.deck.th = th; MARKS.forEach((m, j) => { this.deck.markPos[j] = 1 - m; }); } this.deck.process(this.a, this.b, 64, this.set()); for (let j = 0; j < 64; j++) { this.ring[0][(this.head + j) & M] = this.a[j]; this.ring[1][(this.head + j) & M] = this.b[j]; } this.head += 64; }
    turn() { return [100 / 3, 45, 78][this.speed | 0] / 60; }      // turns a second
    msg(m) { if ('ph' in m) { this.ph = m.ph - Math.floor(m.ph); if ('cur' in m) this.cur = this.vel = m.cur; } if (m.mus) this.mus = m.mus; for (const k of ['on', 'dir', 'cue', 'speed', 'sec', 'bend', 'loud', 'dd']) if (k in m) this[k] = m[k]; if ('scr' in m) { this.scr = m.scr; this.pos = m.pos; } }
    render(l, r, n) {
      const sr = this.sr, kT = 1 - Math.exp(-1 / (.012 * sr)), kH = 1 - Math.exp(-1 / (.004 * sr)), M = this.N - 1, mus = this.mus, L = mus ? mus[0].length : 0;
      if (this.scr && !this.was) { this.anchor = this.pos; this.ts = this.hr = 0; }
      if (!this.scr && this.was) { this.cur = clamp(this.vel, -4, 4); this.fast = this.on; }
      this.was = this.scr;
      for (let i = 0; i < n; i++) {
        if (this.scr) {      // the hand: the record follows it, as the app's does
          this.ts += (this.pos - this.anchor - this.ts) * kT; this.vel += (clamp((this.ts - this.hr) / (.010 * sr), -12, 12) - this.vel) * kH; this.hr += this.vel;
        } else {
          this.cur = G.ttMotor(this.cur, this.on, this.dir, 1 / sr, this.fast, this.dd); if (this.fast && (!this.on || Math.abs(this.cur - this.dir) < .02)) this.fast = false;
          const p = Math.abs(this.cur) < 1 ? Math.sign(this.cur) * Math.pow(Math.abs(this.cur), 1.35) : this.cur; this.vel += (p - this.vel) * kH;
        }
        const av = Math.min(6, Math.abs(this.vel)); let rate = 1;
        this.ph += this.vel * this.turn() / sr; this.ph -= Math.floor(this.ph);      // where the needle is on the record, in turns
        if (this.bend) {      // Instrument Mode: each warp bends the song to its note as the needle rides over it (one turn of the record = the table)
          const T = this.bend, q = this.ph * T.length, j = Math.floor(q), f = q - j;
          this.st += (T[j % T.length] * (1 - f) + T[(j + 1) % T.length] * f - this.st) * kH; rate = Math.pow(2, this.st / 12); } else this.st = 0;
        { let to = 1; const T = this.loud; if (T) { const q = this.ph * T.length, j = Math.floor(q), f = q - j; to = T[j % T.length] * (1 - f) + T[(j + 1) % T.length] * f; } this.lv += (to - this.lv) * kH; }      // Warp Mixer: each warp as loud as its fader
        this.mp += this.vel * rate; this.nr += Math.min(3, av);
        while (Math.floor(this.nr) + 3 >= this.head) this.more();
        if (this.cue !== this.wasCue) { this.tick = this.wasCue ? 1 : .65; this.wasCue = this.cue; }
        this.cg += ((this.cue ? 0 : 1) - this.cg) * (1 / ((this.cue ? .004 : .02) * sr)); this.tick *= 1 - 1 / (.004 * sr);
        const e = Math.min(1, av * 1.5), ni = Math.floor(this.nr), nt = this.nr - ni;
        let ip = 0, t = 0; if (L) { if (this.mp >= L || this.mp < 0) this.mp -= L * Math.floor(this.mp / L); ip = Math.floor(this.mp); t = this.mp - ip; }
        for (let c = 0; c < 2; c++) {
          let x = 0; if (L) { const R = mus[c], h0 = R[(ip - 1 + L) % L], h1 = R[ip % L], h2 = R[(ip + 1) % L], h3 = R[(ip + 2) % L]; x = h1 + .5 * t * (h2 - h0 + t * (2 * h0 - 5 * h1 + 4 * h2 - h3 + t * (3 * (h1 - h2) + h3 - h0))); }
          const Q = this.ring[c], nz = Q[(ni - 1) & M] * (1 - nt) + Q[ni & M] * nt;
          x = (x * this.lv + nz * 1.5) * e * this.cg + (this.tick > .001 ? (Math.random() * 2 - 1) * .3 * this.tick : 0);
          const y = x - this.hx[c] + (1 - 2 * Math.PI * 22 / sr) * this.hy[c]; this.hx[c] = x; this.hy[c] = y;      // no slow push on the speaker when the record is held still
          const o = Math.tanh(y * 1.1); (c ? r : l)[i] = o; if (o > this.peak) this.peak = o;
        }
      }
    }
  }
  G.TTDeckSound = Deck;
  if (typeof registerProcessor === 'function') registerProcessor('sve-turntable', class extends AudioWorkletProcessor {
    constructor() { super(); this.d = new Deck(sampleRate); this.port.onmessage = e => this.d.msg(e.data); this.n = 0; }
    process(_, outs) { const o = outs[0], l = o[0], r = o[1] || new Float32Array(l.length); this.d.render(l, r, l.length); if (++this.n % 4 === 0) this.port.postMessage([currentTime + l.length / sampleRate, this.d.ph, this.d.vel * this.d.turn()]); return true; }
  });
})(globalThis);
