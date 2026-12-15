// Vinyl Night for the web: the iPhone app's sound engine (ios/ttcore.h + src/turntable.h), translated line for line.
// With nothing coming in, only the record's own sounds are made: motor, ticks, crackle, pops, hiss, rumble, the purr,
// the tone, the start and the run-down, scratching by hand, coasting, and the 7.8 slow read. Loaded both as a page
// script and as an AudioWorklet module, so it defines its classes on globalThis.
(function (G) {
  const PI = Math.PI, clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

  class BQ {
    constructor() { this.b0 = 1; this.b1 = 0; this.b2 = 0; this.a1 = 0; this.a2 = 0; this.z1 = 0; this.z2 = 0; }
    run(x) { const y = this.b0 * x + this.z1; this.z1 = this.b1 * x - this.a1 * y + this.z2; this.z2 = this.b2 * x - this.a2 * y; return y; }
    clear() { this.z1 = this.z2 = 0; }
    set(kind, f, q, fs) {
      const w = 2 * PI * clamp(f, 5, .45 * fs) / fs, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), a0 = 1 + al;
      let b0, b1, b2;
      if (kind === 0) { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; } else if (kind === 1) { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; } else { b0 = al; b1 = 0; b2 = -al; }
      this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = -2 * c / a0; this.a2 = (1 - al) / a0;
    }
  }
  const bqs = n => Array.from({ length: n }, () => new BQ());
  const rpmOf = s => (s === 1 ? 45 : s === 2 ? 78 : 100 / 3);

  // the deck: the record's own noises (src/turntable.h with no input, belt drive, MM cartridge, no warps heard)
  class Deck {
    constructor() {
      this.rng = 0x2468ACE;
      this.kMarks = 14; this.kCrackle = 160; this.kPops = 24;
      this.markPos = []; this.markAmp = []; this.markPan = []; this.crPos = []; this.crAmp = [];
      this.popPos = []; this.popAmp = []; this.popTn = []; this.popPan = [];
      const keep = this.rng; this.rng = 0x51ED27;      // the record itself: the same record every time
      for (let j = 0; j < this.kMarks; j++) { this.markPos[j] = this.rnd(); this.markAmp[j] = .35 + .65 * this.rnd(); this.markPan[j] = this.nz() * .6; }
      for (let j = 0; j < this.kCrackle; j++) { this.crPos[j] = this.rnd(); this.crAmp[j] = Math.pow(this.rnd(), 3); }
      for (let j = 0; j < this.kPops; j++) { this.popPos[j] = this.rnd(); this.popAmp[j] = .3 + .7 * this.rnd(); this.popTn[j] = this.rnd() * 2 - 1; this.popPan[j] = this.rnd() * 2 - 1; }
      this.rng = keep;
      this.fs = 48000; this.fade = 0; this.spin = 0; this.th = 0; this.hum = 0;
      this.clickE = [0, 0]; this.clickS = [1, 1]; this.clickK = [.94, .94]; this.thumpE = [0, 0]; this.pendT = [0, 0]; this.pendA = [0, 0];
      this.clickW = [[0, 1, 0], [0, 1, 0]]; this.clickSm = [0, 0]; this.softN = 0;
      this.popE = [0, 0]; this.popK = [0, 0]; this.popS = [1, 1]; this.popAge = [0, 0];
      this.hissBP = bqs(2); this.hissLP = bqs(2); this.rumLP = bqs(3); this.clickBP = bqs(2); this.clickLo = bqs(2); this.clickHi = bqs(2); this.thumpLP = bqs(2);
      this.popHP = [bqs(2), bqs(2)]; this.popLP = bqs(2); this.mrLP = new BQ(); this.subHP = [bqs(2), bqs(2)];
      this.lastTone = -1; this.lastSub = -1;
    }
    rnd() { this.rng = (Math.imul(this.rng, 1664525) + 1013904223) >>> 0; return (this.rng >>> 8) / 16777216; }
    nz() { return this.rnd() * 2 - 1; }
    prepare(sr) {
      const fs = this.fs = sr; this.lastSub = -1; this.lastTone = -1; this.fade = 0; this.spin = 0;
      this.mrLP.clear(); this.mrLP.set(0, 40, .8, fs);
      for (let c = 0; c < 2; c++) { this.hissBP[c].set(2, 3200, .5, fs); this.hissLP[c].set(0, 9000, .7, fs); this.thumpLP[c].set(0, 900, .7, fs); }
      this.rumLP.forEach(b => b.clear()); this.rumLP[0].set(0, 45, .7, fs); this.rumLP[1].set(0, 52, .7, fs); this.rumLP[2].set(0, 60, .6, fs);
      this.kThump = Math.exp(-1 / (.002 * fs));
    }
    static crossed(a, b, p) { return a <= b ? (p > a && p <= b) : (p > a || p <= b); }
    click(c, a, len = .00035) {
      if (a >= this.clickE[c]) {
        this.clickE[c] = a; this.clickS[c] = this.nz() < 0 ? -1 : 1; this.clickK[c] = Math.exp(-1 / (len * (1 + 2.5 * this.softN) * this.fs)); const u = this.rnd() * 2 - 1;
        const w = this.clickW[c]; w[0] = Math.max(0, -u); w[1] = 1 - Math.abs(u); w[2] = Math.max(0, u);
      }
    }
    pop(c, a, tone) {
      if (a < this.popE[c] * .7) return; const fs = this.fs;
      this.popE[c] = a; this.popS[c] = this.rnd() < .5 ? -1 : 1; this.popAge[c] = 0; this.popK[c] = Math.exp(-1 / (.0015 * Math.pow(.04, tone) * fs));
      const f = 700 * Math.pow(20, tone); this.popHP[c][0].set(1, f, .6, fs); this.popHP[c][1].set(1, f, .9, fs); this.popLP[c].set(0, Math.min(3500 * Math.pow(20, tone), .45 * fs), .7, fs);
    }
    // l, r: n samples out (nothing comes in); s: the settings
    process(l, r, n, s) {
      const fs = this.fs, rpm = rpmOf(s.speed), R = clamp(s.random / 10, 0, 1), S = clamp(s.scratch / 10, 0, 1), SN = clamp(s.sn / 10, 0, 1);
      const SA = clamp(s.scrAmt / 10, 0, 1), ST = clamp(s.scrTone / 10, 0, 1);
      const rampK = Math.pow(4, (clamp(s.stopTime, 0, 10) - 5) / 5), upT = 2.4 * rampK;
      this.softN = clamp(s.clickSoft / 10, 0, 1); const softN = this.softN, kSm = 1 - Math.exp(-1 / ((.00004 + .0009 * softN) * fs));
      const scrG = Math.pow(SA, 1.3) * 1.35;
      const PA = clamp(s.popAmt / 10, 0, 1), PT = clamp(s.popTone / 10, 0, 1), PM = clamp(s.popMix / 100, 0, 1), PR = clamp(s.popRnd / 10, 0, 1);
      const MR = clamp(s.mr / 10, 0, 1), mrG = .03 * Math.pow(MR, 1.6);
      if (Math.abs(s.subsonic - this.lastSub) > .05) { const f = clamp(s.subsonic, 5, 120); for (let c = 0; c < 2; c++) { this.subHP[c][0].set(1, f, .54, fs); this.subHP[c][1].set(1, f, 1.31, fs); } this.lastSub = s.subsonic; }
      if (Math.abs(ST - this.lastTone) > .005) {
        const fc = 500 * Math.pow(18, ST);
        for (let c = 0; c < 2; c++) { const f = fc * (c ? 1.15 : 1); this.clickBP[c].set(2, f, .9, fs); this.clickLo[c].set(2, f * .5, .9, fs); this.clickHi[c].set(2, Math.min(f * 2, .42 * fs), .9, fs); this.thumpLP[c].set(0, 260 * Math.pow(10, ST), .7, fs); }
        this.lastTone = ST;
      }
      const marks = S > 0 ? Math.round(1 + S * (this.kMarks - 1)) : 0, crk = Math.floor(this.kCrackle * S * S * (1 - R)), np = PA > 0 ? Math.round(1 + 23 * Math.pow(PA, 1.6)) : 0;
      for (let i = 0; i < n; i++) {
        this.spin = Math.min(1, this.spin + 1 / (upT * fs)); this.fade = Math.min(1, this.fade + 1 / (.02 * fs));
        const speed = this.spin, thPrev = this.th; this.th += rpm / 60 * speed / fs; this.th -= Math.floor(this.th); const th = this.th;
        const run = Math.min(1, this.spin * 1.2), cr = Deck.crossed;
        if (speed > .02) {
          if (this.rnd() < .35 / fs * speed) { const a = .25 + .5 * this.rnd(), c = this.rnd() < .5 ? 0 : 1; this.click(c, a, .0006); this.thumpE[c] = Math.max(this.thumpE[c], a * .7); }      // even a clean record: a pop now and then
          for (let j = 0; j < marks; j++) if (cr(thPrev, th, this.markPos[j])) {
            const deep = this.markAmp[j] * (.3 + .7 * S), a = .15 + .75 * Math.pow(deep, .8), side = this.markPan[j] < 0 ? 0 : 1;
            const len = .0003 + .003 * deep * deep; this.click(side, a, len); this.click(1 - side, a * (1 - Math.abs(this.markPan[j])), len); this.thumpE[side] = Math.max(this.thumpE[side], a * .8);
            if (deep > .6) { this.pendT[side] = (.0015 + .003 * this.rnd()) * fs; this.pendA[side] = a * .7; }
            if (this.rnd() < R * .5) this.markPos[j] = this.rnd();
          }
          for (let j = 0; j < crk; j++) if (cr(thPrev, th, this.crPos[j])) this.click(this.rnd() < .5 ? 0 : 1, this.crAmp[j] * .2 * S);
          if (this.rnd() < (R * S * S * 80 + S * S * S * 120) / fs * speed) this.click(this.rnd() < .5 ? 0 : 1, Math.pow(this.rnd(), 3) * .2 * S);
          for (let c = 0; c < 2; c++) if (this.pendT[c] > 0 && --this.pendT[c] <= 0) this.click(c, this.pendA[c], .0008);
          if (PA > 0) {
            for (let j = 0; j < np; j++) if (cr(thPrev, th, this.popPos[j])) {
              if (this.rnd() < PR * .7) { this.popPos[j] = this.rnd(); this.popTn[j] = this.rnd() * 2 - 1; this.popAmp[j] = .3 + .7 * this.rnd(); }
              if (this.rnd() < PR * .5) continue;
              const a = this.popAmp[j] * (1 - .6 * PR * this.rnd()), tn = clamp(PT + this.popTn[j] * (.06 + .3 * PR), 0, 1), c = this.popPan[j] < 0 ? 0 : 1;
              this.pop(c, a, tn); this.pop(1 - c, a * (1 - .7 * Math.abs(this.popPan[j])), tn);
            }
            if (this.rnd() < PR * PA * 6 / fs * speed) { const a = .2 + .8 * Math.pow(this.rnd(), 2), tn = clamp(PT + (this.rnd() * 2 - 1) * .35 * PR, 0, 1), c = this.rnd() < .5 ? 0 : 1; this.pop(c, a, tn); if (this.rnd() < .5) this.pop(1 - c, a * .5, tn); }
          }
        }
        this.hum += 33 / fs; if (this.hum >= 1) this.hum -= 1;
        const rum = this.rumLP[2].run(this.rumLP[1].run(this.rumLP[0].run(this.nz()))) * 2.2;
        const motor = MR > 0 ? (Math.sin(2 * PI * this.hum) + .45 * Math.sin(4 * PI * this.hum + .7) + 2.5 * this.mrLP.run(this.nz())) * mrG : 0;
        for (let c = 0; c < 2; c++) {
          let e = this.clickE[c] * this.clickS[c] * (.6 + .4 * this.nz());
          if (softN > 0) { this.clickSm[c] += (e - this.clickSm[c]) * kSm; e = this.clickSm[c] * (1 + 1.6 * softN); }
          const w = this.clickW[c];
          let ck = ((this.clickBP[c].run(e * w[1]) + this.clickLo[c].run(e * w[0]) * 1.1 + this.clickHi[c].run(e * w[2]) * .9) * 1.6 + this.thumpLP[c].run(this.thumpE[c] * this.clickS[c]) * .5) * scrG;
          this.clickE[c] *= this.clickK[c]; this.thumpE[c] *= this.kThump;
          let pp = 0;
          if (this.popE[c] > 1e-4) {
            const v = this.popAge[c] === 0 ? this.popS[c] : this.popAge[c] === 1 ? -.6 * this.popS[c] : this.nz() * .35; this.popAge[c]++;
            pp = this.popLP[c].run(this.popHP[c][1].run(this.popHP[c][0].run(v * this.popE[c]))) * .6 * PM; this.popE[c] *= this.popK[c];
          } else if (this.popE[c] !== 0) { this.popE[c] = 0; this.popHP[c][0].clear(); this.popHP[c][1].clear(); this.popLP[c].clear(); }
          ck += pp;
          const hiss = this.hissLP[c].run(this.hissBP[c].run(this.nz())) * .02 * SN;
          let wet = (ck + hiss + rum * .018 * SN + motor) * run;
          wet = this.subHP[c][1].run(this.subHP[c][0].run(wet)) * this.fade;
          if (c === 0) l[i] = wet; else r[i] = wet;
        }
      }
    }
  }

  // the player (ios/ttcore.h): start/stop as a tape-like run-down, the speed's glide and drift, scratching, coasting, purr, tone, volume
  const kOn = 0, kSpeed = 1, kSN = 2, kCrackle = 3, kPops = 4, kPopTone = 5, kTone = 6, kRumble = 7, kVolume = 8;
  class Player {
    constructor() {
      this.v = [0, 0, 5, 3, 3, 4, 4, 1, 7]; this.fadeTo = 1; this.spinOut = 0; this.coastOut = false;
      this.deck = new Deck(); this.lp = [bqs(2), bqs(2)]; this.lastTone = -1; this.g = 0; this.f = 1; this.sr = 48000;
      this.rate = 1; this.vs = 0; this.kUp = 1.6; this.kDown = 1.3; this.kSlow = .1;
      this.kRing = 1 << 19; this.ring = [new Float32Array(this.kRing), new Float32Array(this.kRing)]; this.head = 0;
      this.rd = 0; this.vel = 0; this.tsm = 0; this.sgate = 0; this.anchorRd = 0; this.anchorPos = 0; this.wasScratch = false;
      this.coast = false; this.kFricC = .1; this.coastU0 = 1; this.kFricK = .15; this.coastT = 0; this.lastCoast = -1;
      this.drift = 1; this.driftT = 1; this.driftNext = 0; this.driftRnd = 0x9E3779B9;
      this.scratching = false; this.scratchPos = 0;
      this.purLP = [bqs(2), bqs(2)]; this.purHP = bqs(2); this.purTop = bqs(2); this.lowCut = [bqs(2), bqs(2)]; this.lastRum = -1; this.hp = bqs(2);
      this.armRate = 0; this.armLabel = 0; this.armLab = 0; this.armPh = 0; this.armAmp = 0; this.armRateS = 0; this.armBP = bqs(2); this.armHP = bqs(2); this.armRnd = 12345;      // the tone arm dragged across the grooves: its scrape
      this.ba = new Float32Array(64); this.bb = new Float32Array(64);
    }
    set() {
      const v = this.v;
      return { speed: Math.round(v[kSpeed]), sn: 10 * Math.pow(clamp(v[kSN] / 10, 0, 1), 2.5), scratch: v[kCrackle], random: 8.2, scrAmt: 1.5 + .35 * v[kCrackle], scrTone: 4.2, clickSoft: 7,
        mr: v[kRumble], subsonic: 16, popAmt: v[kPops], popTone: v[kPopTone], popMix: 60, popRnd: 7, stopTime: 3.5 };
    }
    more() {
      const a = this.ba, b = this.bb, M = this.kRing - 1; this.deck.process(a, b, 64, this.set());
      for (let j = 0; j < 64; j++) { this.ring[0][(this.head + j) & M] = a[j]; this.ring[1][(this.head + j) & M] = b[j]; } this.head += 64;
    }
    prepare(rate) {
      const sr = this.sr = rate; this.deck.prepare(rate); this.lastTone = -1;
      this.lp.forEach(c => c.forEach(b => b.clear())); this.hp.forEach(h => { h.clear(); h.set(1, 22, .707, sr); });
      for (let k = 0; k < Math.floor(rate * 1.5 / 64); k++) this.deck.process(this.ba, this.bb, 64, this.set());      // the motor up to speed before the first sound
      this.rate = Math.round(this.v[kSpeed]) === 2 ? this.kSlow : 1;
      this.ring.forEach(r => r.fill(0)); this.head = 0; for (let k = 0; k < 4; k++) this.more(); this.rd = 4; this.vel = 0; this.sgate = 0; this.wasScratch = false;
      for (let c = 0; c < 2; c++) { this.purLP[c][0].set(0, 150, .54, sr); this.purLP[c][1].set(0, 150, 1.31, sr); this.purHP[c].set(1, 90, .7, sr); this.purTop[c].set(0, 600, .7, sr); }
      for (let c = 0; c < 2; c++) { this.armBP[c].set(2, 1700 + 300 * c, .8, sr); this.armHP[c].set(1, 400, .7, sr); }
      this.lastRum = -1;
    }
    render(l, r, n) {
      const v = this.v, sr = this.sr, target = Math.round(v[kSpeed]) === 2 ? this.kSlow : 1, kr = 1 - Math.exp(-1 / (.8 * sr));
      const scr = this.scratching, sp = this.scratchPos;
      if (scr && !this.wasScratch) { this.anchorRd = this.rd; this.anchorPos = sp; this.tsm = this.rd; this.coast = false; }
      if (!scr && this.wasScratch && v[kOn] < .5) {      // let go of a flung record with the motor off: it spins on by itself
        this.coast = true; this.coastT = 0; this.vel = clamp(this.vel, -4 * this.rate, 4 * this.rate); const u0 = Math.max(Math.abs(this.vel) / this.rate, .01); this.coastU0 = u0;
        const x = clamp(Math.log(u0 / .5) / Math.log(8), 0, 1), T = .5 * Math.pow(30, x); this.kFricC = this.kFricK * u0 / (Math.exp(this.kFricK * T) - 1);
      }
      this.wasScratch = scr;
      const kT = 1 - Math.exp(-1 / (.012 * sr)), kFol = 1 / (.010 * sr), kHand = 1 - Math.exp(-1 / (.004 * sr)), kMotor = 1 - Math.exp(-1 / (.12 * sr)), kGa = 1 - Math.exp(-1 / (.005 * sr)), kGr = 1 - Math.exp(-1 / (.15 * sr));
      const R0 = this.ring[0], R1 = this.ring[1], M = this.kRing - 1, on = v[kOn] > .5, sp33 = Math.round(v[kSpeed]) === 0;
      for (let i = 0; i < n; i++) {
        if (--this.driftNext <= 0) { const u = () => { this.driftRnd = (Math.imul(this.driftRnd, 1664525) + 1013904223) >>> 0; return (this.driftRnd >>> 8) / 16777216; }; this.driftT = sp33 ? .99 + u() * .01 : 1; this.driftNext = sr * (45 + 30 * u()); }      // 33: a new speed between 33 and 33 1/3 every 45..75 s
        this.drift += (this.driftT - this.drift) / (6 * sr);
        this.rate += (target - this.rate) * kr; this.vs = on ? Math.min(1, this.vs + 1 / (this.kUp * sr)) : Math.max(0, this.vs - 1 / (this.kDown * sr));
        const pv = Math.pow(this.vs, 1.6);
        if (scr) { this.tsm += (this.anchorRd + (sp - this.anchorPos) - this.tsm) * kT; this.vel += (clamp((this.tsm - this.rd) * kFol, -12, 12) - this.vel) * kHand; }
        else if (this.coast) {
          if (on) { this.coast = false; this.vs = clamp(this.vel / this.rate, 0, 1); }
          else { this.coastT += 1 / sr; const u = Math.abs(this.vel) / this.rate, du = (this.kFricC + this.kFricK * u) / sr; this.vel = u > du ? this.vel - Math.sign(this.vel) * du * this.rate : 0; if (this.vel === 0) { this.coast = false; this.lastCoast = this.coastT; } }
        } else this.vel += (this.rate * this.drift * Math.max(pv, .01) - this.vel) * kMotor;
        { const gt = scr ? 1 : this.coast ? Math.pow(Math.min(1, Math.abs(this.vel) / this.rate / this.coastU0), 1.3) : 0; this.sgate += (gt - this.sgate) * (gt > this.sgate ? kGa : kGr); }
        this.rd += this.vel; { const lo = this.head - this.kRing + 8; if (this.rd < lo) { this.rd = lo; this.vel = 0; this.coast = false; } }
        while (Math.floor(this.rd) + 3 >= this.head) this.more();
        const ip = Math.floor(this.rd), t = this.rd - ip;
        for (let c = 0; c < 2; c++) {
          const R = c ? R1 : R0, h0 = R[(ip - 1) & M], h1 = R[ip & M], h2 = R[(ip + 1) & M], h3 = R[(ip + 2) & M];
          const a = -.5 * h0 + 1.5 * h1 - 1.5 * h2 + .5 * h3, b = h0 - 2.5 * h1 + 2 * h2 - .5 * h3, cc = -.5 * h0 + .5 * h2;
          (c ? r : l)[i] = ((a * t + b) * t + cc) * t + h1;
        }
      }
      const mk = 1 + .8 * (1 - this.rate) / (1 - this.kSlow); for (let i = 0; i < n; i++) { l[i] = this.hp[0].run(l[i]) * mk; r[i] = this.hp[1].run(r[i]) * mk; }
      const ru = v[kRumble] / 10;
      if (ru > 0) {      // RUMBLE: the motor's purr, with overtones a small speaker can play, and the deep end it can't cut away
        if (ru !== this.lastRum) { this.lastRum = ru; const fc = 25 + 55 * ru; for (let c = 0; c < 2; c++) { this.lowCut[c][0].set(1, fc, .54, sr); this.lowCut[c][1].set(1, fc, 1.31, sr); } }
        const amt = ru * ru, mkp = 1 + 3.2 * amt;
        for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) {
          const o = c ? r : l, x = o[i], lb = this.purLP[c][1].run(this.purLP[c][0].run(x)), d = lb * 30, h = this.purTop[c].run(this.purHP[c].run(Math.tanh(d + .4 * d * d) / 30));
          o[i] = this.lowCut[c][1].run(this.lowCut[c][0].run(x + h * 3 * amt)) * mkp;
        }
      }
      { const e = Math.min(1, Math.max(this.vs * 16, this.sgate)) * (1 + .15 * (1 - Math.pow(this.vs, 1.6))); for (let i = 0; i < n; i++) { l[i] *= e; r[i] *= e; } }
      const tn = v[kTone]; if (tn !== this.lastTone) { this.lastTone = tn; const fc = 700 * Math.pow(8000 / 700, tn / 10); this.lp.forEach(c => { c[0].set(0, fc, .54, sr); c[1].set(0, fc, 1.31, sr); }); }
      for (let i = 0; i < n; i++) { l[i] = this.lp[0][1].run(this.lp[0][0].run(l[i])); r[i] = this.lp[1][1].run(this.lp[1][0].run(r[i])); }
      { const ar = this.armRate, al = this.armLabel, ka = 1 - Math.exp(-1 / (.012 * sr));      // THE NEEDLE SCRAPE: a buzz as fast as it crosses the grooves, with grit; on the paper label only a soft scuff
        for (let i = 0; i < n; i++) {
          this.armRateS += (ar - this.armRateS) * ka; this.armLab += (al - this.armLab) * ka; this.armAmp += (Math.min(1, this.armRateS / 1.2) - this.armAmp) * ka; if (this.armAmp < 1e-4) continue;
          this.armPh += Math.min(2600, 120 + 520 * this.armRateS) / sr; let imp = 0;
          if (this.armPh >= 1) { this.armPh -= 1; this.armRnd = (Math.imul(this.armRnd, 1664525) + 1013904223) >>> 0; imp = .5 + (this.armRnd >>> 8) / 16777216; }
          for (let c = 0; c < 2; c++) { this.armRnd = (Math.imul(this.armRnd, 1664525) + 1013904223) >>> 0; const nzv = (this.armRnd >>> 8) / 8388608 - 1;
            (c ? r : l)[i] += this.armHP[c].run(this.armBP[c].run(imp * 2.2 * (1 - this.armLab) + nzv * .5)) * .03 * this.armAmp * (1 - .85 * this.armLab); }
        } }
      let gt = Math.pow(10, (v[kVolume] - 7) * 3 / 20) * 4; if (v[kVolume] <= 0) gt = 0;
      const ft = this.fadeTo, kg = 1 - Math.exp(-1 / (.05 * sr)), kf = 1 - Math.exp(-1 / (2 * sr));
      for (let i = 0; i < n; i++) { this.g += (gt - this.g) * kg; this.f += (ft - this.f) * kf; const k = this.g * this.f; l[i] = Math.tanh(l[i] * k); r[i] = Math.tanh(r[i] * k); }
      this.spinOut = (this.vs <= 0 && !this.coast && !scr) ? 0 : this.vel / this.rate; this.coastOut = this.coast;
    }
  }
  G.VNPlayer = Player;

  if (typeof registerProcessor === 'function') {      // as an AudioWorklet: the page sends the knobs and the hand, and hears back how fast the record turns
    registerProcessor('vinyl-night', class extends AudioWorkletProcessor {
      constructor() {
        super(); this.p = new Player(); this.p.prepare(sampleRate); this.n = 0;
        this.port.onmessage = e => { const m = e.data; if (m.v) this.p.v = m.v; if ('fadeTo' in m) this.p.fadeTo = m.fadeTo; if ('scr' in m) { this.p.scratching = m.scr; this.p.scratchPos = m.pos; } if ('arm' in m) { this.p.armRate = m.arm; this.p.armLabel = m.lab; } };
      }
      process(_, outs) {
        const o = outs[0], l = o[0], r = o[1] || new Float32Array(l.length); this.p.render(l, r, l.length);
        if ((this.n += l.length) >= 1024) { this.n = 0; this.port.postMessage({ spin: this.p.spinOut, coast: this.p.coastOut, last: this.p.lastCoast }); }
        return true;
      }
    });
  }
})(globalThis);
