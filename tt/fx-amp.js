// The guitar amp head, as in the app: src/amp.h (Engine, mono), number for number: gate > tube preamp > tone stack > power amp, 4x oversampled at 44.1/48 kHz (2x at 88/96, 1x above).
// Runs inside the sound worklet and in node for the checks. Not here: the cab, and the NAM captures (voice 4 passes the sound through unchanged).
//
//   const a = new SVEfx.Amp(); a.prepare(sampleRate); const s = SVEfx.ampSet(voice); a.process(l, n, s);      // mono Float32Array, in place, any n; nothing is allocated in process
//   s may be changed (or swapped for another) at any time: knobs glide over about 20 ms, a new voice dips out and in over 8 ms each way, on/off fades over 12 ms.
//   a.reset() starts fresh. For a picture: a.meter (how hard the power tubes work, about 0..1+), a.gateG (the gate, 0 shut .. 1 open).
//
// Field (C++ parameter, its number): range. SVEfx.ampIds has the same list as { field: number }.
//   voice    (pVoice 0)      0 Clean, 1 AC, 2 Brown, 3 Marsh, 4 NAM, 5 Special, 6 Silver
//   bright   (pBright 1)     0 off, 1 on
//   gate     (pGate 2)       -90..-30 dB, -90 is off; heard on Clean, AC and Marsh only
//   gain     (pGain 3)       0..10
//   bass     (pBass 4)       0..10
//   treble   (pTreble 6)     0..10
//   presence (pPresence 7)   0..10
//   master   (pMaster 8)     0..10
//   output   (pOutput 9)     -24..24 dB
//   tubes    (pTubes 10)     0 EL84, 1 6V6, 2 5881, 3 6L6, 4 KT88, 5 EL34, 6 solid state, 7 6550
//   power    (pPower 11)     0 half, 1 full
//   on       (pAmpOn 21)     0 bypassed, 1 on
//   mid      (pMidGain 22)   -15..15 dB
//   midFreq  (pMidFreq 23)   200..5000 Hz; Brown and Silver ignore it (650 Hz); Marsh has three points: under 1500 is 1k, under 2500 is 2k, the rest 3k
//   od       (pDumbOD 294)   0 off, 1 on: the Special's OD switch, no other voice hears it
//   preTube  (pPreTube 466)  0 AX7, 1 EF86; nothing on solid state
// (pMid 5 is retired: the head does not read it.)
(() => {
const X = globalThis.SVEfx = globalThis.SVEfx || {}, { exp, pow, abs, sin, cos, tan, tanh, sqrt, min, max, round, SQRT2, PI } = Math, fr = Math.fround, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const CH = 32, BIG = CH * 4, tiny = v => v < 1e-30 && v > -1e-30 ? 0 : v;      // tiny: a dying tail is dropped before it gets too small for the processor to handle quickly
// Everything below works on a short run of samples in place, b[0..n): same arithmetic per sample as the app, one part after the other.

class Halfband {
  constructor(n, tr) { this.n = n; this.a = new Float64Array(n); this.x1 = new Float64Array(n); this.y1 = new Float64Array(n);
    let k = tan((1 - tr * 2) * PI / 4); k *= k; const s = pow(1 - k * k, .25), e = .5 * (1 - s) / (1 + s), e4 = e * e * e * e, q = e * (1 + e4 * (2 + e4 * (15 + 150 * e4))), order = 2 * n + 1;
    for (let c = 1; c <= n; c++) { let num = 0, den = 0, j = 1; for (let i = 0; i < 12; i++) { num += pow(q, i * (i + 1)) * sin((2 * i + 1) * c * PI / order) * j; j = -j; } j = -1; for (let i = 1; i < 12; i++) { den += pow(q, i * i) * cos(i * 2 * c * PI / order) * j; j = -j; }
      const w = num * pow(q, .25) / (den + .5), w2 = w * w, x = sqrt((1 - w2 * k) * (1 - w2 / k)) / (1 + w2); this.a[c - 1] = (1 - x) / (1 + x); } }
  clear() { this.x1.fill(0); this.y1.fill(0); }
  path(p, b, n) { for (let i = p; i < this.n; i += 2) { const a = this.a[i]; let x1 = this.x1[i], y1 = this.y1[i]; for (let j = 0; j < n; j++) { const x = b[j]; y1 = a * (x - y1) + x1; x1 = x; b[j] = y1; } this.x1[i] = tiny(x1); this.y1[i] = tiny(y1); } }
  up(b, n) { for (let i = 0; i < n; i++) HA[i] = HB[i] = b[i]; this.path(0, HA, n); this.path(1, HB, n); for (let i = 0; i < n; i++) { b[2 * i] = HA[i]; b[2 * i + 1] = HB[i]; } }      // n in, 2n out
  down(b, n) { for (let i = 0; i < n; i++) { HB[i] = b[2 * i]; HA[i] = b[2 * i + 1]; } this.path(0, HA, n); this.path(1, HB, n); for (let i = 0; i < n; i++) b[i] = .5 * (HA[i] + HB[i]); } }      // 2n in, n out
const HA = new Float64Array(BIG), HB = new Float64Array(BIG), T1 = new Float64Array(BIG), T2 = new Float64Array(BIG);

class OnePole { constructor() { this.a = 1; this.z = 0.5; this.z = 0; } set(f, sr) { this.a = 1 - exp(-2 * PI * min(f, sr * .45) / sr); }
  lp(b, n) { const a = this.a; let z = this.z; for (let i = 0; i < n; i++) { z += a * (b[i] - z); b[i] = z; } this.z = tiny(z); }
  hp(b, n) { const a = this.a; let z = this.z; for (let i = 0; i < n; i++) { const x = b[i]; z += a * (x - z); b[i] = x - z; } this.z = tiny(z); } }
class Shelf { constructor() { this.b0 = 1; this.b1 = this.b2 = this.a1 = this.a2 = this.z1 = this.z2 = 0; } clear() { this.z1 = this.z2 = 0; }
  high(f, db, sr) { const A = pow(10, db / 40), w = 2 * PI * min(f, sr * .45) / sr, c = cos(w), al = sin(w) / 2 * SQRT2, t = 2 * sqrt(A) * al, a0 = (A + 1) - (A - 1) * c + t;
    this.b0 = A * ((A + 1) + (A - 1) * c + t) / a0; this.b1 = -2 * A * ((A - 1) + (A + 1) * c) / a0; this.b2 = A * ((A + 1) + (A - 1) * c - t) / a0; this.a1 = 2 * ((A - 1) - (A + 1) * c) / a0; this.a2 = ((A + 1) - (A - 1) * c - t) / a0; }
  low(f, db, sr) { const A = pow(10, db / 40), w = 2 * PI * f / sr, c = cos(w), al = sin(w) / 2 * SQRT2, t = 2 * sqrt(A) * al, a0 = (A + 1) + (A - 1) * c + t;
    this.b0 = A * ((A + 1) - (A - 1) * c + t) / a0; this.b1 = 2 * A * ((A - 1) - (A + 1) * c) / a0; this.b2 = A * ((A + 1) - (A - 1) * c - t) / a0; this.a1 = -2 * ((A - 1) + (A + 1) * c) / a0; this.a2 = ((A + 1) + (A - 1) * c - t) / a0; }
  peak(f, db, sr, q) { const A = pow(10, db / 40), w = 2 * PI * min(f, sr * .45) / sr, al = sin(w) / (2 * q), a0 = 1 + al / A; this.b0 = (1 + al * A) / a0; this.b1 = this.a1 = -2 * cos(w) / a0; this.b2 = (1 - al * A) / a0; this.a2 = (1 - al / A) / a0; }
  lowpass(f, q, sr) { const w = 2 * PI * min(f, sr * .45) / sr, al = sin(w) / (2 * q), c = cos(w), a0 = 1 + al, b = (1 - c) / 2 / a0; this.b0 = this.b2 = b; this.b1 = 2 * b; this.a1 = -2 * c / a0; this.a2 = (1 - al) / a0; }      // amp.h's Low2
  run(b, n) { const { b0, b1, b2, a1, a2 } = this; let z1 = this.z1, z2 = this.z2; for (let i = 0; i < n; i++) { const x = b[i], y = b0 * x + z1; z1 = b1 * x - a1 * y + z2; z2 = b2 * x - a2 * y; b[i] = y; } this.z1 = tiny(z1); this.z2 = tiny(z2); } }

// Passive bass/mid/treble network, solved from its actual parts values
class ToneStack { constructor() { this.B0 = 1; this.B1 = this.B2 = this.B3 = this.A1 = this.A2 = this.A3 = this.z0 = this.z1 = this.z2 = 0; } clear() { this.z0 = this.z1 = this.z2 = 0; }
  set(p, bass, m, t, sr) { const l = exp((bass - 1) * 3.4), { R1, R2, R3, R4, C1, C2, C3 } = p, CCC = C1 * C2 * C3;
    const b1 = t*C1*R1 + m*C3*R3 + l*(C1*R2 + C2*R2) + (C1*R3 + C2*R3);
    const b2 = t*(C1*C2*R1*R4 + C1*C3*R1*R4) - m*m*(C1*C3*R3*R3 + C2*C3*R3*R3) + m*(C1*C3*R1*R3 + C1*C3*R3*R3 + C2*C3*R3*R3)
      + l*(C1*C2*R1*R2 + C1*C2*R2*R4 + C1*C3*R2*R4) + l*m*(C1*C3*R2*R3 + C2*C3*R2*R3) + (C1*C2*R1*R3 + C1*C2*R3*R4 + C1*C3*R3*R4);
    const b3 = l*m*CCC*(R1*R2*R3 + R2*R3*R4) - m*m*CCC*(R1*R3*R3 + R3*R3*R4) + m*CCC*(R1*R3*R3 + R3*R3*R4) + t*CCC*R1*R3*R4 - t*m*CCC*R1*R3*R4 + t*l*CCC*R1*R2*R4;
    const a1 = (C1*R1 + C1*R3 + C2*R3 + C2*R4 + C3*R4) + m*C3*R3 + l*(C1*R2 + C2*R2);
    const a2 = m*(C1*C3*R1*R3 - C2*C3*R3*R4 + C1*C3*R3*R3 + C2*C3*R3*R3) + l*m*(C1*C3*R2*R3 + C2*C3*R2*R3) - m*m*(C1*C3*R3*R3 + C2*C3*R3*R3)
      + l*(C1*C2*R2*R4 + C1*C2*R1*R2 + C1*C3*R2*R4 + C2*C3*R2*R4) + (C1*C2*R1*R4 + C1*C3*R1*R4 + C1*C2*R3*R4 + C1*C2*R1*R3 + C1*C3*R3*R4 + C2*C3*R3*R4);
    const a3 = l*m*CCC*(R1*R2*R3 + R2*R3*R4) - m*m*CCC*(R1*R3*R3 + R3*R3*R4) + m*CCC*(R3*R3*R4 + R1*R3*R3 - R1*R3*R4) + l*CCC*R1*R2*R4 + CCC*R1*R3*R4;
    const c = 2 * sr, c2 = c * c, c3 = c2 * c, D0 = 1 + a1*c + a2*c2 + a3*c3;
    this.B0 = (b1*c + b2*c2 + b3*c3) / D0; this.B1 = (b1*c - b2*c2 - 3*b3*c3) / D0; this.B2 = (-b1*c - b2*c2 + 3*b3*c3) / D0; this.B3 = (-b1*c + b2*c2 - b3*c3) / D0;
    this.A1 = (3 + a1*c - a2*c2 - 3*a3*c3) / D0; this.A2 = (3 - a1*c - a2*c2 + 3*a3*c3) / D0; this.A3 = (1 - a1*c + a2*c2 - a3*c3) / D0; }
  run(b, n) { const { B0, B1, B2, B3, A1, A2, A3 } = this; let z0 = this.z0, z1 = this.z1, z2 = this.z2; for (let i = 0; i < n; i++) { const x = b[i], y = B0 * x + z0; z0 = B1 * x - A1 * y + z1; z1 = B2 * x - A2 * y + z2; z2 = B3 * x - A3 * y; b[i] = y; } this.z0 = tiny(z0); this.z1 = tiny(z1); this.z2 = tiny(z2); } }

// the power tubes: watts half and full, sag, clip hardness, lows dB, mid Hz dB Q, highs dB, own bell Hz dB Q, out dB
const tb = (name, w0, w1, sag, hard, low, midF, mid, midQ, high, pkF, pk, pkQ, out) => ({ name, w0, w1, sag, hard, low, midF, mid, midQ, high, pkF, pk, pkQ, out });
const TUBES = [tb('EL84', 15, 30, .5, 0, -4, 2400, 1, .7, 2, 10000, 9, .7, -1.4), tb('6V6', 20, 40, .3, .1, -4, 750, 6, .55, -4.5, 3500, 2, .7, -3.6), tb('5881', 45, 90, .19, .28, 2.5, 260, 3, .7, -4, 1200, -1, .7, .95), tb('6L6', 50, 100, .15, .4, 3, 650, -7, .5, 2, 4900, 1.5, .7, .8),
  tb('KT88', 100, 200, .06, .75, 4, 450, -1.5, .7, 1.5, 2500, 0, .7, -.1), tb('EL34', 45, 90, .24, .26, -2.5, 1700, 6, .7, 0, 350, -2, .7, -2.65), tb('SS', 150, 300, 0, 1, 0, 800, 0, .7, 0, 3500, 0, .7, 0), tb('6550', 75, 150, .12, .55, 1, 420, 4, .7, -1.5, 2500, 1, .7, 1.3)], SOLID = 6, NAM = 4;
const st = (R1, R2, R3, R4, C1, C2, C3) => ({ R1, R2, R3, R4, C1, C2, C3 });
const american = st(250e3, 250e3, 10e3, 100e3, 250e-12, 100e-9, 47e-9), british = st(220e3, 1e6, 22e3, 33e3, 470e-12, 22e-9, 22e-9), chime = st(250e3, 1e6, 25e3, 56e3, 250e-12, 20e-9, 20e-9), boutique = st(250e3, 250e3, 25e3, 150e3, 330e-12, 100e-9, 47e-9), brown = st(250e3, 250e3, 25e3, 56e3, 250e-12, 47e-9, 47e-9);
const vc = (name, g, bias, hp, lp, stack, makeup, power, sag, inHp, presBase) => ({ name, stages: g.length, g, bias, hp, lp, stack, makeup, power, sag, inHp, presBase });
const VOICES = [vc('Clean', [1.6, 4], [.15, .22], [25, 30], [16000, 12000], american, 7, 1.6, .15, 25, 0), vc('AC', [2.4, 6.5], [.04, .1], [80, 110], [17000, 14000], chime, 5.2, 2.5, .42, 40, 1), vc('Brown', [2.4, 95], [.05, .16], [40, 45], [13000, 8500], brown, 1.15, 2, .28, 50, -.5),
  vc('Marsh', [2.2, 6.6, 3.9, 2.6], [.05, .12, .06, .03], [45, 75, 30, 15], [14000, 9000, 7200, 9500], british, 5, 1.5, .24, 50, 0), vc('NAM', [1.6, 4], [.15, .22], [25, 30], [16000, 12000], american, 7, 1.6, .15, 25, 0),
  vc('Special', [1.8, 8.5, 5.5, 2.8], [.03, .05, .1, .08], [22, 35, 90, 45], [17000, 12000, 5500, 5500], boutique, 1.15, 1.7, .08, 28, .5), vc('Silver', [2, 45], [.05, .12], [45, 55], [17000, 13000], american, 1.15, 2.2, .18, 45, 1)];
const TRIM = [.5, .394, .281, .209, 1, .4, .42], EF_OUT = [.23, .36, .42, .4, 1, .33, .3], EF_GAIN = 4.5, DIR = [4.7, 3.8, 3.8, 3.2, 1, 4, 4.7], GRIP = [.3, .5, .35, .4, 0, .22, .3], LOOSE = [1.2, 1.1, 1, .9, .7, 1, .06, .78];
const EFG = [[.6, .6, .7, .6, .4, .1], [4.2, 3.7, 2.8, 2.1, 1.5, 1.1], [7, 5.2, 3.2, 1.8, .9, .3], [6.5, 3.7, 1.9, .9, .3, 0], [0, 0, 0, 0, 0, 0], [5.4, 3.8, 2, .7, -.1, -.7], [1.8, 1.6, 1.2, .9, .5, .2]], EFT = [-1.5, 1.2, .5, -1.4, -.1, .6, 0, .6];
const efOver = (v, tube, gain) => { const x = clamp(gain / 2, 0, 5), i = min(Math.floor(x), 4), a = EFG[v]; return a[i] + (x - i) * (a[i + 1] - a[i]) + EFT[tube]; };      // the EF86's extra loudness, taken off again at the output
const marshHz = f => f < 1500 ? 1000 : f < 2500 ? 2000 : 3000;

// the smoothed knobs
const SM = ['bright', 'gain', 'bass', 'treble', 'presence', 'master', 'output', 'mid', 'midFreq', 'od'], NS = SM.length, sBright = 0, sGain = 1, sBass = 2, sTreble = 3, sPres = 4, sMast = 5, sOutp = 6, sMid = 7, sMidF = 8, sOd = 9;

class Amp {
  constructor() {
    this.u1 = new Halfband(10, .03); this.d1 = new Halfband(10, .03); this.u2 = new Halfband(5, .14); this.d2 = new Halfband(5, .14); this.hb = [this.u1, this.d1, this.u2, this.d2];
    this.poles = []; this.shelves = []; const P = () => { const o = new OnePole(); this.poles.push(o); return o; }, S = () => { const o = new Shelf(); this.shelves.push(o); return o; };
    this.inHp = P(); this.hp = [P(), P(), P(), P()]; this.lp = [P(), P(), P(), P()]; this.pHp = P(); this.pLp = P(); this.odLo = P(); this.odLo2 = P(); this.dHp = P(); this.efHp = P();
    for (const k of ['tight', 'leak', 'thump', 'vocal', 'silk', 'bright', 'pres', 'mid', 'tLow', 'tMid', 'tHigh', 'tPk', 'spkLo', 'spkHi', 'odMid', 'dBright', 'dFill', 'dMid', 'dOd', 'dPres', 'efLow', 'efMid', 'efTop', 'efAir']) this[k] = S();
    this.tone = new ToneStack(); this.dTone = new ToneStack(); this.env = new Float64Array(4); this.st = new Float64Array(2);      // st: the power supply's sag, the EF86's screen
    this.P = new Float64Array(NS); this.sm = new Float64Array(NS); this.tv = new Float64Array(14); this.w7 = new Float64Array(14);
    this.b = new Float64Array(BIG); this.dir = new Float64Array(BIG); this.pot = new Float64Array(BIG); this.drv = new Float64Array(BIG); this.dl = new Float64Array(BIG); this.og = new Float64Array(CH); this.amt = new Float64Array(CH); this.dry = new Float64Array(CH);
    this.prepare(48000); }
  prepare(rate) { const sr = this.sr = rate; this.os = sr < 60000 ? 4 : sr < 110000 ? 2 : 1; const o = this.osr = sr * this.os, k = t => 1 - exp(-1 / (t * o)); this.aEnv = k(.002); this.rEnv = k(.06); this.aSag = k(.008); this.rSag = k(.12); this.aScr = k(.018); this.rScr = k(.14); this.reset(); }
  reset() { this.clear(true); this.primed = false; this.cur = -1; this.fade = 1; this.ampMix = -1; this.gateEnv = 0; this.gateG = 1; this.gateOpen = true; this.ef = this.spk = this.odNow = this.sPot = this.sMaster = this.sDir = this.meter = this.powPk = 0; this.sOut = 1; }
  // the app leaves the OD's own three filters alone when it clears an amp; so does this, except on a full reset
  clear(all) { for (const h of this.hb) h.clear(); for (const p of this.poles) if (all || p !== this.odLo && p !== this.odLo2) p.z = 0; for (const s of this.shelves) if (all || s !== this.odMid) s.clear(); this.tone.clear(); this.dTone.clear(); this.env.fill(0); this.st.fill(0); }
  setVoice(v) { this.cur = v; const V = VOICES[v], o = this.osr; this.clear(false);
    this.inHp.set(V.inHp, o); this.efHp.set(22, o); this.efLow.low(150, 3, o); this.efMid.peak(800, 5, o, .65); this.efTop.peak(2300, 4, o, .9); this.efAir.high(4800, -9, o); this.pHp.set(45, o); this.pLp.set(11000, o); this.spkLo.peak(100, 7, o, 1.5); this.spkHi.high(3000, 3.5, o);
    if (v === 1) { this.tight.high(1500, 3, o); this.vocal.peak(2400, 2, o, .8); this.silk.lowpass(8000, .62, o); }
    else if (v === 2) { this.thump.low(110, 1, o); this.vocal.peak(650, 2.5, o, .7); this.tight.peak(1300, 1.5, o, .9); this.silk.lowpass(6500, .65, o); }
    else if (v === 6) { this.thump.low(100, 1, o); this.vocal.peak(500, -3, o, .6); this.tight.high(3000, 2.5, o); this.silk.lowpass(11000, .65, o); }
    else if (v === 5) { this.odMid.peak(720, 8, o, .7); this.odLo.set(220, o); this.odLo2.set(140, o); this.tight.peak(620, 4, o, .55); this.leak.low(180, -4, o); this.thump.low(130, 3, o); this.vocal.peak(480, 1.5, o, .6); this.silk.lowpass(7000, .6, o); }
    else { this.tight.low(300, -4.5, o); this.leak.low(550, -2, o); this.thump.low(170, 4, o); this.vocal.peak(780, 2, o, .65); this.silk.lowpass(6200, .62, o); }
    for (let i = 0; i < V.stages; i++) { this.hp[i].set(V.hp[i], o); this.lp[i].set(V.lp[i], o); } }
  tube(V, i, b, n) { const g = V.g[i], bias = V.bias[i], { aEnv, rEnv } = this; let e = this.env[i];      // grid conduction shifts the bias when pushed
    for (let j = 0; j < n; j++) { const x = b[j] * g, over = x > 1 ? x - 1 : 0; e += (over > e ? aEnv : rEnv) * (over - e); const q = bias - .22 * min(e, 2), t = tanh(q); b[j] = (tanh(x + q) - t) / (1 - t * t); }
    this.env[i] = tiny(e); this.hp[i].hp(b, n); this.lp[i].lp(b, n); }
  triode(V, i, b, n, up, dn) { const g = V.g[i], bias = V.bias[i], { aEnv, rEnv } = this; let e = this.env[i];      // `up` is where the top folds over softly, `dn` where the bottom runs out
    for (let j = 0; j < n; j++) { let x = b[j] * g; const over = x > up ? x - up : 0; e += (over > e ? aEnv : rEnv) * (over - e); x -= bias * min(e, 3); b[j] = x > 0 ? up * (1 - exp(-x / up)) : -dn * (1 - exp(x / dn)); }
    this.env[i] = tiny(e); this.hp[i].hp(b, n); this.lp[i].lp(b, n); }
  pentode(V, b, n) { const g = V.g[0] * EF_GAIN, { aScr, rScr } = this; let s = this.st[1];      // an EF86: more gain, a sharp knee on one side, and a screen supply that droops as you dig in
    for (let j = 0; j < n; j++) { let x = b[j] * g; const a = abs(x); s += (a > s ? aScr : rScr) * (a - s); x /= 1 + .4 * min(s, 4); if (x > 0) { const u = x / .6, q = u * u; b[j] = .6 * (u / sqrt(sqrt(1 + q * q))); } else b[j] = 1.7 * tanh(x / 1.7); }
    this.st[1] = tiny(s); this.efHp.hp(b, n); for (let j = 0; j < n; j++) b[j] *= .7; }
  first(V, b, n, up, dn) { this.inHp.hp(b, n); const ef = this.ef, two = ef > 1e-4; if (two) for (let j = 0; j < n; j++) T1[j] = b[j]; if (up > 0) this.triode(V, 0, b, n, up, dn); else this.tube(V, 0, b, n);
    if (two) { this.pentode(V, T1, n); for (let j = 0; j < n; j++) { const y = b[j]; b[j] = y + ef * (T1[j] - y); } } }
  preamp(V, b, n) { const v = this.cur, pot = this.pot;
    const mk = V.makeup; let od = 0;
    if (v === 3) { this.first(V, b, n, 1.6, 1.3); this.bright.run(b, n); this.tight.run(b, n); mulBy(b, pot, n); this.triode(V, 1, b, n, 1.5, .42); this.leak.run(b, n); this.triode(V, 2, b, n, .75, 1.05); this.triode(V, 3, b, n, .36, 1.8); this.tone.run(b, n); this.mid.run(b, n); this.vocal.run(b, n); this.thump.run(b, n); this.silk.run(b, n); }
    else if (v === 1) { this.first(V, b, n, 1.5, 1.2); this.bright.run(b, n); this.tight.run(b, n); mulBy(b, pot, n); this.triode(V, 1, b, n, .55, 1.35); this.tone.run(b, n); this.mid.run(b, n); this.vocal.run(b, n); this.silk.run(b, n); }
    else if (v === 2 || v === 6) { const f = v === 2; this.first(V, b, n, f ? 1.8 : 2.2, f ? 1.4 : 1.8); this.bright.run(b, n); this.tone.run(b, n); mulBy(b, pot, n); this.triode(V, 1, b, n, f ? .7 : 1.1, f ? 1.4 : 1.9); this.mid.run(b, n); this.vocal.run(b, n); this.tight.run(b, n); this.thump.run(b, n); this.silk.run(b, n); }
    else if (v === 5) { od = this.odNow; this.first(V, b, n, 2.2, 1.8); this.bright.run(b, n); this.tone.run(b, n); this.triode(V, 1, b, n, 2.4, 1.7);
      for (let j = 0; j < n; j++) T1[j] = b[j]; this.odLo.hp(T1, n); this.odMid.run(T1, n); const g = 1 + 2.2 * od; for (let j = 0; j < n; j++) { let x = b[j]; x += od * (T1[j] - x); b[j] = x * g; }      // OD: lows trimmed before the drive, a hump at 720 Hz, about 10 dB more into the last two stages
      this.tight.run(b, n); this.leak.run(b, n); mulBy(b, pot, n); this.triode(V, 2, b, n, 1.1, .62); this.triode(V, 3, b, n, .62, 1);
      for (let j = 0; j < n; j++) T1[j] = b[j]; this.odLo2.lp(T1, n); const c = od * .6; for (let j = 0; j < n; j++) b[j] -= c * T1[j]; this.mid.run(b, n); this.vocal.run(b, n); this.thump.run(b, n); this.silk.run(b, n); }
    else { this.first(V, b, n, 0, 0); this.bright.run(b, n); mulBy(b, pot, n); this.tube(V, 1, b, n); this.tone.run(b, n); this.mid.run(b, n); }
    const o2 = 1 - .28 * od; for (let j = 0; j < n; j++) b[j] = b[j] * mk * o2; }
  tubes(V, b, n) { this.preamp(V, b, n); const ef = this.ef, { tv, drv, aSag, rSag, spk } = this;
    if (ef > 1e-4) { for (let j = 0; j < n; j++) T1[j] = b[j]; this.efLow.run(T1, n); this.efMid.run(T1, n); this.efTop.run(T1, n); this.efAir.run(T1, n); const e = EF_OUT[this.cur]; for (let j = 0; j < n; j++) { const x = b[j]; b[j] = x + ef * (T1[j] * e - x); } }
    this.pres.run(b, n); const t0 = tv[0], hard = tv[2], sg = .4 * V.sag + tv[1], up = tv[8], t9 = tv[9], talk = spk > 1e-4; let s = this.st[0], pk = this.powPk;
    for (let j = 0; j < n; j++) { let x = b[j] * drv[j]; x /= t0; const a = abs(x); s += (a > s ? aSag : rSag) * (a - s); if (a > pk) pk = a; T2[j] = s; b[j] = x * (1 / (1 + sg * min(s, 4))); }
    this.st[0] = tiny(s); this.powPk = pk;
    if (talk) { for (let j = 0; j < n; j++) T1[j] = b[j]; this.spkLo.run(T1, n); this.spkHi.run(T1, n); for (let j = 0; j < n; j++) { const a = spk * (1 + .7 * clamp(T2[j] - .6, 0, 1)), x = b[j]; b[j] = x + a * (T1[j] - x); } }      // the speaker talking back to the tubes
    for (let j = 0; j < n; j++) { const x = b[j], h = abs(x) < 1.5 ? x - x * x * x * (4 / 27) : x > 0 ? 1 : -1, t = tanh(x), p = t + hard * (h - t); b[j] = t0 * p * up * (1 + t9 * min(T2[j], 4)); }
    this.tPk.run(b, n); this.tHigh.run(b, n); this.tMid.run(b, n); this.tLow.run(b, n); this.pHp.hp(b, n); this.pLp.lp(b, n); }
  direct(b, n) { this.dHp.hp(b, n); this.dBright.run(b, n); this.dTone.run(b, n); this.dFill.run(b, n); this.dMid.run(b, n); this.dOd.run(b, n); this.dPres.run(b, n);      // solid state: only the knobs and level, no curve that bends below its ceiling
    const dl = this.dl, k = 2 / TRIM[this.cur]; let pk = this.powPk; for (let j = 0; j < n; j++) { let y = b[j] * dl[j]; const a = abs(y); if (a > k) { const q = k * (1 + tanh(a / k - 1)); y = y < 0 ? -q : q; } b[j] = y; const h = .5 * abs(y); if (h > pk) pk = h; } this.powPk = pk; }
  core(V, b, n) { const ss = this.tv[7]; if (ss < 1e-4) return this.tubes(V, b, n); if (ss > .9999) return this.direct(b, n);
    const d = this.dir, m = 1 - ss; for (let j = 0; j < n; j++) d[j] = b[j]; this.direct(d, n); this.tubes(V, b, n); for (let j = 0; j < n; j++) { const y = d[j]; b[j] = y + m * (b[j] - y); } }
  design(V) { const { sm, tv, osr: o, cur: v } = this, gn = sm[sGain] / 10, f = v === 2 || v === 6 ? 650 : v === 3 ? marshHz(sm[sMidF]) : sm[sMidF], B = sm[sBass] / 10, T = sm[sTreble] / 10;
    if (tv[7] <= .9999) { this.tLow.low(140, tv[3], o); this.tMid.peak(tv[6], tv[4], o, tv[13]); this.tHigh.high(3500, tv[5], o); this.tPk.peak(tv[11], tv[10], o, tv[12]);
      this.tone.set(V.stack, B, .5, T, o); this.mid.peak(f, sm[sMid], o, .9); this.bright.high(1600, sm[sBright] * (3 + 8 * (1 - gn)), o); this.pres.high(3200, V.presBase + sm[sPres] * .9 - 2, o); }
    if (tv[7] > 1e-4) { this.dHp.set(20, o); this.dBright.high(1600, sm[sBright] * 5, o); this.dTone.set(V.stack, B, .5, T, o); this.dFill.peak(480, 8, o, .4); this.dMid.peak(f, sm[sMid], o, .9); this.dOd.peak(720, v === 5 ? 4 * sm[sOd] : 0, o, .7); this.dPres.high(3200, (sm[sPres] - 5) * .9, o); }
    this.odNow = v === 5 ? sm[sOd] : 0; }
  read(s) { const P = this.P; P[0] = fr(s.bright); P[1] = fr(s.gain); P[2] = fr(s.bass); P[3] = fr(s.treble); P[4] = fr(s.presence); P[5] = fr(s.master); P[6] = fr(s.output); P[7] = fr(s.mid); P[8] = fr(s.midFreq); P[9] = fr(s.od); }
  process(l, n, s) {
    const { sr, os, P, sm, tv, w7, b, pot, drv, dl, og, amt, dry } = this; this.read(s); if (!this.primed) sm.set(P);
    const want = clamp(round(s.voice), 0, 6), ti = clamp(round(s.tubes), 0, 7), T = TUBES[ti], full = s.power > .5, ss = ti === SOLID, on = s.on > .5; if (this.cur < 0) this.setVoice(want);
    if (this.ampMix < 0) this.ampMix = on ? 1 : 0; if (on && this.ampMix <= 0) this.clear(false); const run = on || this.ampMix > 0;
    const kOn = 1 / (.012 * sr), ksm = 1 - exp(-1 / (.015 * sr)), kfade = 1 / (.008 * sr), gAtk = 1 - exp(-1 / (.0015 * sr)), gRel = 1 - exp(-1 / (.08 * sr)), eRel = exp(-1 / (.025 * sr)), hd = full ? 1 : .75, soft = full || ss ? 0 : 1, th = pow(10, fr(fr(s.gate) / 20)), wEf = s.preTube > .5 && !ss ? 1 : 0;
    w7[0] = pow((full ? T.w1 : T.w0) / 50, .35) * hd; w7[1] = T.sag * (full ? .55 : 1); w7[2] = T.hard * (full ? 1 : .55); w7[3] = T.low + soft * 3.2; w7[4] = T.mid + soft; w7[5] = T.high + soft * 2.2; w7[6] = T.midF; w7[7] = ss ? 1 : 0; w7[8] = full || ss ? 1 : .91; w7[9] = full ? 0 : .9 * T.sag * (1 - .55); w7[10] = T.pk; w7[11] = T.pkF; w7[12] = T.pkQ; w7[13] = T.midQ;
    for (let i0 = 0; i0 < n; i0 += CH) {
      const k = min(CH, n - i0), kb = 1 - exp(-k / (.02 * sr)), cur = this.cur, V = VOICES[cur], nam = cur === NAM; for (let i = 0; i < NS; i++) sm[i] += kb * (P[i] - sm[i]);
      const gn = sm[sGain] / 10, ms = sm[sMast] / 10, tPot = .01 + .99 * pow(gn, 1.8), tMas = nam ? pow(ms * 2, 1.6) : V.power * 2.2 * pow(ms, 1.6); let tOut = pow(10, sm[sOutp] / 20) * TRIM[cur]; tOut *= pow(10, (T.out + (full ? 2 : 0)) / 20);
      const pr = this.primed; for (let i = 0; i < 14; i++) tv[i] = pr ? tv[i] + kb * (w7[i] - tv[i]) : w7[i];
      const wS = GRIP[cur] * LOOSE[ti]; this.spk = pr ? this.spk + kb * (wS - this.spk) : wS; let ef = pr ? this.ef + kb * (wEf - this.ef) : wEf; if (wEf < .5 && ef < 1e-3) ef = 0; this.ef = ef; if (ef > 0 && !nam) tOut *= pow(10, -ef * efOver(cur, ti, sm[sGain]) / 20);
      if (run && !nam) this.design(V); const tDir = DIR[cur] / TRIM[cur] * pow(max(gn, 0) * 2, .35) * pow(max(ms, 0) * 2, .7) * (full ? 1 : .9);
      if (!pr) { this.sPot = tPot; this.sMaster = tMas; this.sOut = tOut; this.sDir = tDir; this.primed = true; }
      const gateOn = s.gate > -89.5 && cur !== 2 && cur !== 6 && cur !== 5, kf = want === cur ? kfade : -kfade, km = on ? kOn : -kOn; let { sPot, sMaster, sOut, sDir, gateEnv, gateOpen, gateG, fade, ampMix } = this;
      for (let i = 0; i < k; i++) { let x = fr(l[i0 + i]); x = x - x === 0 ? clamp(x, -8, 8) : 0; dry[i] = b[i] = x;
        sPot += ksm * (tPot - sPot); sMaster += ksm * (tMas - sMaster); sOut += ksm * (tOut - sOut); sDir += ksm * (tDir - sDir); gateEnv = max(abs(x), gateEnv * eRel); if (!gateOn || gateEnv > th) gateOpen = true; else if (gateEnv < th * .6) gateOpen = false;
        gateG += (gateOpen ? gAtk : gRel) * ((gateOpen ? 1 : 0) - gateG); fade = clamp(fade + kf, 0, 1); ampMix = clamp(ampMix + km, 0, 1); og[i] = nam ? fade : sOut * gateG * fade; amt[i] = ampMix; for (let j = i * os, e = j + os; j < e; j++) { pot[j] = sPot; drv[j] = sMaster; dl[j] = sDir; } }
      this.sPot = sPot; this.sMaster = sMaster; this.sOut = sOut; this.sDir = sDir; this.gateEnv = tiny(gateEnv); this.gateOpen = gateOpen; this.gateG = tiny(gateG); this.fade = fade; this.ampMix = ampMix;
      if (run) { if (!nam) { if (os > 1) this.u1.up(b, k); if (os > 2) this.u2.up(b, k * 2); this.core(V, b, k * os); if (os > 2) this.d2.down(b, k * 2); if (os > 1) this.d1.down(b, k); }
        let bad = false; for (let i = 0; i < k; i++) { let y = b[i] * og[i]; if (y - y !== 0) { bad = true; y = 0; } const d = dry[i]; l[i0 + i] = d + amt[i] * (y - d); } if (bad) this.clear(true); }
      else for (let i = 0; i < k; i++) l[i0 + i] = dry[i];
      if (want !== cur && fade <= 0) { this.setVoice(want); this.primed = false; sm.set(P); } }
    this.meter = max(this.powPk, this.meter * exp(-n / (.12 * sr))); this.powPk = 0; } }
const mulBy = (b, p, n) => { for (let j = 0; j < n; j++) b[j] *= p[j]; };

// Each voice as the app opens it the first time (ampStart in au.mm): its tubes and power, and Keith's starting knobs on the first four. Special and Silver have none of their own there, so they get the app's plain defaults (what RESET gives).
const TUBE = [4, 0, 3, 5, 3, 3, 1], FULL = [1, 1, 0, 0, 0, 1, 0], KNOB = [[2, 1.4, 4.8, 1100, 1.2, 1.7, 8.1, -2.1], [2, 2.2, 9, 1100, 1.4, 1.1, 7.2, -14], [1.7, 3.5, 7.3, 650, .6, .6, 7.2, -14.2], [3.9, 2.3, -8.1, 1000, 2.1, 1.7, 7.7, -16.3]];
const ampSet = voice => { const v = clamp(round(voice) || 0, 0, 6), [gain, bass, mid, midFreq, treble, presence, master, output] = KNOB[v] || [5, 5, 0, 650, 5, 5, 5, 0]; return { voice: v, bright: 0, gate: -90, gain, bass, treble, presence, master, output, tubes: TUBE[v], power: FULL[v], on: 1, mid, midFreq, od: 0, preTube: 0 }; };
const ampIds = { voice: 0, bright: 1, gate: 2, gain: 3, bass: 4, treble: 6, presence: 7, master: 8, output: 9, tubes: 10, power: 11, on: 21, mid: 22, midFreq: 23, od: 294, preTube: 466 };
Object.assign(X, { Amp, ampSet, ampIds, ampVoices: VOICES.map(v => v.name), ampTubes: TUBES.map(t => t.name) });
})();
