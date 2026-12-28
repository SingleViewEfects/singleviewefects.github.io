// SVE modulation and delay: a straight port of the app's own sound engines (fx.h, with the parts it uses from reverb.h, pingrally.h, pingball.h).
// Plain script for an AudioWorklet, a page or node. Same arithmetic in the same order; Float32Array wherever the app keeps floats. Nothing is allocated inside process().
//   const m = new SVEfx.Mod(); m.prepare(sampleRate); const s = SVEfx.modSet(); s.type = SVEfx.kRotary; m.process(L, R, 128, s);      // in place; R may be null (mono)
(() => {
'use strict';
const { sin, cos, tan, tanh, exp, log, log10, pow, sqrt, floor, abs, trunc, round, fround, imul, PI, SQRT2, SQRT1_2 } = Math, TAU = 2 * PI, fin = Number.isFinite;
const max = (a, b) => a < b ? b : a, min = (a, b) => b < a ? b : a, clamp = (v, lo, hi) => v < lo ? lo : hi < v ? hi : v;      // as std::max, std::min, std::clamp
const wrap = p => p > TAU ? p - TAU : p, two = f => [f(), f()];

const kChorus = 0, kFlanger = 1, kPhaser = 2, kTremolo = 3, kVibrato = 4, kRotary = 5, kGranular = 6, kNumMods = 7;
const kAnalog = 0, kTape = 1, kDigital = 2, kSlap = 3, kPing = 4, kReverse = 5, kNumEchoes = 6;
const modNames = ['Chorus', 'Flanger', 'Phaser', 'Tremolo', 'Vibrato', 'Rotary', 'Granular'], echoNames = ['Analog', 'Tape', 'Digital', 'Slapback', 'Ping-pong', 'Reverse'];

// ---------- tempo sync: a knob picks a note from 1/1 to 1/32; kind 0 off, 1 straight, 2 dotted, 3 triplet ----------
const syncStep = norm => clamp(round(norm * 5), 0, 5);
const syncBeats = (kind, k) => { const b = 4 / (1 << clamp(k, 0, 5)); return kind === 2 ? b * 1.5 : kind === 3 ? b * 2 / 3 : b; };      // in quarter notes
const rateNorm = hz => log(clamp(hz, .05, 10) / .05) / log(200), timeNorm = ms => log(clamp(ms, 40, 2000) / 40) / log(50);      // where the Rate and Time knobs sit, 0-1
const modSyncStep = hz => syncStep(rateNorm(hz)), delSyncStep = ms => 5 - syncStep(timeNorm(ms));
const syncLabel = (kind, k) => ['1/1', '1/2', '1/4', '1/8', '1/16', '1/32'][clamp(k, 0, 5)] + (kind === 2 ? 'D' : kind === 3 ? 'T' : '');
const grPosStep = ms => 5 - syncStep(log(clamp(ms, 10, 2000) / 10) / log(200)), grDensStep = d => syncStep(log(clamp(d, .5, 16) / .5) / log(32));
const grPosMs = (kind, ms, bpm) => { let v = syncBeats(kind, grPosStep(ms)) * 60000 / max(20, bpm); while (v > 3500) v /= 2; return v; };
const phaserHz = (rate, hi) => { const n = clamp(log(clamp(rate, .05, 10) / .05) / log(200), 0, 1); return (hi ? 1 : .01) * pow(250, n); };      // the Rate knob on the phaser's Lo (.01-2.5 Hz) or Hi (1-250 Hz) range
const bounceRatio = v => pow(2, -.5 * clamp(v, -100, 100) / 100);      // BOUNCE: each gap is this much of the last
const slapMs = ms => clamp(ms, 60, 200);
const headMask = m => [1, 2, 4, 3, 6, 5, 7][clamp(m, 0, 6)], tapeModeHeads = m => [0, 1, 2, 4, 0, 1, 2, 3, 4, 5, 6, 6][clamp(m, 0, 11)], tapeModeVerb = m => m >= 4;

// ---------- settings, at the app's starting values ----------
const grainSet = () => ({
    size: 90,           // 5..500 ms (log)
    dens: 4,            // .5..16 grains overlapping (log)
    win: 25,            // 0..100, smooth fades .. a sharp tap
    pos: 250,           // 10..2000 ms back (the engine takes up to 3500)
    spray: 25,          // 0..100 %
    pitch: 0,           // -12..12 semitones
    detune: 12,         // 0..100 cents
    spread: 60,         // 0..100 %
    dir: 0,             // 0 forward, 1 reverse, 2 random
    freeze: false,
    fb: 20,             // 0..90 %
    tone: 5,            // 0..10
    mix: 50,            // 0..100 % (Granular uses this Mix, not the main one)
    step: 0, beat: -1, bps: 0, stepBeats: 0 });      // synced: a grain every step samples; when a song plays: its beat at the block's start, beats a sample, beats a step
const modSet = () => ({
    on: true,
    type: kChorus,      // 0 Chorus, 1 Flanger, 2 Phaser, 3 Tremolo, 4 Vibrato, 5 Rotary, 6 Granular
    rate: .8,           // .05..10 Hz (log; the engine takes up to 20)
    depth: 50,          // 0..100 %
    fb: 25,             // 0..100 % (Flanger Regen, Phaser Resonance)
    tone: 5,            // 0..10, 5 neutral (Chorus, Tremolo)
    mix: 50,            // 0..100 % (Chorus, Flanger)
    tape: 0,            // Chorus: 0 New, 1 Old, 2 Crinkled
    stereo: true,       // Chorus
    manual: 50,         // Flanger: 0..100, left is the longest delay
    doubler: false, invert: false,      // Flanger
    phRate: -1,         // Phaser: .01..250 Hz, usually phaserHz(rate, hi); -1 = use rate
    phDrive: 0,         // Phaser: 0..10
    phLevel: 0,         // Phaser: -24..12 dB
    phSweep: 5,         // Phaser: 0..10
    ph12: true,         // Phaser: 12 stages, or 6
    vWidth: 0, vShape: 0, vChop: 0,     // Vibrato: 0..100 each
    vChopHz: 6,         // Vibrato: .5..30 Hz (log)
    rHorn: 6.8,         // Rotary: the fast speed, 2..10 Hz (log; the engine takes .25..20); slow is an eighth
    rDrum: 5.9,         // Rotary: 2..10 Hz (log)
    rHornTone: 5, rDrumTone: 5,         // Rotary: 0..10
    rBal: 50,           // Rotary: 0 drum only .. 100 horn only
    rFast: false, rBrake: false,        // Rotary: Slow/Fast, Run/Brake
    tShape: 0,          // Tremolo: 0 sine .. 100 square
    rHornPan: 0, rDrumPan: 0,           // Rotary: -100 left .. 100 right
    rGrit: 0,           // Rotary: 0..10
    rMix: 100,          // Rotary: 0..100 %
    syncBeat: -1, syncLen: 0,           // a song is playing: where it is, in beats, and how many beats one LFO cycle takes; -1, 0 = run free
    gr: grainSet(),     // Granular
    touch: 0 });        // -1 less effect when you dig in .. 1 more
const tapeSet = () => ({
    mic: 0,             // 0..10, preamp grit
    pa: 5,              // 0..10, the dry level
    inst: 5,            // 0..10, the record level
    bass: 5, treble: 5, // 0..10, 5 flat, +-12 dB
    verb: 0,            // 0..10, the spring reverb (heard in modes 4..11)
    mode: -1,           // -1 = use heads and no panel; 0..10 the eleven echo modes, 11 Reverb Only
    sel: 2,             // input: 0 Mic, 1 P.A., 2 Inst
    normal: 0,          // 1 = nothing goes to the tape
    level: 0,           // output: 0 H, 1 M, 2 L
    cancel: 0 });       // 1 = the dry sound off
const echoSet = () => ({
    on: true,           // (the app opens with its delay off)
    type: kPing,        // 0 Analog, 1 Tape, 2 Digital, 3 Slapback, 4 Ping-pong, 5 Reverse
    time: 380,          // 40..2000 ms (log; the engine takes 20..2000, to 4000 when synced; Slapback keeps to 60..200)
    rpt: 35,            // 0..100 %
    tone: 5,            // 0..10
    wob: 15,            // 0..100 % (the app sends 0 for Digital; Analog has its own)
    mix: 30,            // 0..100 %, 50 = both full
    synced: false,      // the time came from the tempo
    heads: 0,           // Tape: 0..6 = 1, 2, 3, 1+2, 2+3, 1+3, 1+2+3 (when tp.mode is -1)
    sat: 3,             // Tape: 0..10
    pan: 100,           // Ping-pong Pan Amount: 0..100 %
    rev: false,         // Tape: runs backwards
    tp: tapeSet(),      // Tape: the RE301 panel
    bounce: 0,          // Ping-pong: -100..100, 0 even; up: faster and faster
    floor: 0,           // Ping-pong: 0 Wood, 1 Tile, 2 Carpet
    turn: 0,            // Ping-pong PAN: -100..100
    play: 0,            // Ping-pong: 0 Bounce, 1 2 Players, 2 Doubles, 3 Drop (put away in the app for now)
    game: false, learn: false, roll: false,      // Ping-pong: GAME MODE, LEARN and ROLLING
    rnd: false,         // Ping-pong: Random (put away too)
    drop: 50,           // Ping-pong: Drop Height 0..100
    touch: 0 });        // -1 echoes bloom when you ease off .. 1 louder when you dig in

// ---------- small parts ----------
class Delay {
    constructor() { this.b = new Float32Array(16); this.w = 0; this.m = 15; }
    size(samples) { let n = 16; while (n < samples + 8) n *= 2; this.b = new Float32Array(n); this.m = n - 1; this.w = 0; }
    clear() { this.b.fill(0); }
    push(x) { this.b[this.w] = x; this.w = this.w + 1 & this.m; }
    at(d) { const i = d | 0, f = d - i, b = this.b, a = b[this.w - i & this.m]; return f === 0 ? a : a + f * (b[this.w - i - 1 & this.m] - a); }      // d >= 1: samples ago
}
class OnePole {
    constructor() { this.a = 1; this.z = 0; }
    set(f, sr) { this.a = 1 - exp(-2 * PI * min(f, sr * .45) / sr); }
    lp(x) { return this.z += this.a * (x - this.z); }
    hp(x) { return x - this.lp(x); }
    calm() { if (abs(this.z) < 1e-150) this.z = 0; }      // JS can't flush the tiniest numbers to zero, and they are slow on some computers
}
class Low2 {
    constructor() { this.b0 = 1; this.b1 = this.b2 = this.a1 = this.a2 = this.z1 = this.z2 = 0; }
    set(f, q, sr) { const w = 2 * PI * min(f, sr * .45) / sr, al = sin(w) / (2 * q), c = cos(w), a0 = 1 + al; this.b1 = (1 - c) / a0; this.b0 = this.b2 = this.b1 / 2; this.a1 = -2 * c / a0; this.a2 = (1 - al) / a0; }
    run(x) { const y = this.b0 * x + this.z1; this.z1 = this.b1 * x - this.a1 * y + this.z2; this.z2 = this.b2 * x - this.a2 * y; return y; }
    clear() { this.z1 = this.z2 = 0; }
    from(o) { this.b0 = o.b0; this.b1 = o.b1; this.b2 = o.b2; this.a1 = o.a1; this.a2 = o.a2; this.z1 = this.z2 = 0; }      // the same filter, empty
    calm() { if (abs(this.z1) < 1e-150) this.z1 = 0; if (abs(this.z2) < 1e-150) this.z2 = 0; }
}
class Tilt {      // tone: -1 dark, 0 neutral, +1 bright
    constructor() { this.p0 = new OnePole(); this.p1 = new OnePole(); this.lo = this.hi = 1; }
    prepare(sr, hz = 1200) { this.p0.set(hz, sr); this.p1.set(hz, sr); this.clear(); }
    clear() { this.p0.z = this.p1.z = 0; }
    set(t) { this.lo = pow(10, (t < 0 ? -2.2 : -6) * t / 20); this.hi = pow(10, (t < 0 ? 10 : 1.5) * t / 20); }
    run(x) { let a = this.p0.lp(x); x = this.lo * a + this.hi * (x - a); a = this.p1.lp(x); return this.lo * a + this.hi * (x - a); }
    calm() { this.p0.calm(); this.p1.calm(); }
}
class Spring {      // the tape echo's spring reverb
    constructor() { this.d = new Delay(); this.w = new Float32Array(72); this.K = 5; this.pos = 0; this.a = .62; this.td = 0; this.damp = new OnePole(); this.l1 = new Low2(); this.l2 = new Low2(); }
    prepare(sr, ms) { this.K = max(1, round(sr / 9200)); this.w = new Float32Array(72 * this.K); this.pos = 0; this.td = ms * .001 * sr; this.d.size(this.td + .01 * sr); this.damp.set(3800, sr); this.l1.set(4300, .54, sr); this.l2.set(4300, 1.3, sr); }
    clear() { this.w.fill(0); this.d.clear(); this.damp.z = 0; this.l1.clear(); this.l2.clear(); }
    run(x, g, wob) {
        let y = this.d.at(this.td + wob); const w = this.w, K = this.K, a = this.a;
        for (let j = this.pos, e = 72 * K; j < e; j += K) { const o = w[j], v = y - a * o; w[j] = v; y = a * v + o; }      // lows arrive first, highs later: the drip
        if (++this.pos >= K) this.pos = 0;
        this.d.push(x - g * this.damp.lp(y)); return this.l2.run(this.l1.run(y)); }
    calm() { this.damp.calm(); this.l1.calm(); this.l2.calm(); }
}
class Duck {      // TOUCH: hard and soft playing, measured against your own average level
    constructor() { this.sr = 48000; this.e = 0; this.ref = -24; this.seen = 0; this.amt = 0; this.tu = this.td = this.up = this.dn = 1; this.ka = this.kr = this.ks = 0; }
    prepare(sr) { this.sr = sr; this.ka = 1 - exp(-1 / (.004 * sr)); this.kr = 1 - exp(-1 / (.12 * sr)); this.ks = 1 - exp(-1 / (.004 * sr)); this.clear(); }
    clear() { this.e = 0; this.ref = -24; this.seen = 0; this.tu = this.td = this.up = this.dn = 1; }
    block(n, want, kb) {
        if (!fin(this.e)) this.clear(); this.amt += kb * (want - this.amt); if (abs(want - this.amt) < .002) this.amt = want;
        const v = 10 * log10(this.e + 1e-12); if (v > -65) { this.seen += n / this.sr; this.ref += (1 - exp(-n / (clamp(this.seen, .3, 15) * (v > this.ref - 30 ? 1 : 4) * this.sr))) * (v - this.ref); }
        const d = v - this.ref, amt = this.amt; this.tu = amt > 0 ? pow(10, 1.6 * amt * clamp(d, -15, 4) / 20) : 1; this.td = amt < 0 ? pow(10, 2.1 * amt * clamp(d, -4, 14) / 20) : 1; }
    run(l, r) { const a = .5 * (l * l + r * r); this.e += (a > this.e ? this.ka : this.kr) * (a - this.e); this.up += this.ks * (this.tu - this.up); this.dn += this.ks * (this.td - this.dn);
        if (this.amt === 0) { if (abs(this.up - 1) < 1e-5) this.up = 1; if (abs(this.dn - 1) < 1e-5) this.dn = 1; } }
    calm() { if (this.e < 1e-150) this.e = 0; }
}

// ---------- Granular: slices of the last 4 seconds, each with its own fade, pitch, direction and place ----------
class Gran {
    constructor() { this.buf = new Float32Array(1); this.N = 1; this.cb = -1; this.w = 0; this.sr = 48000; this.wait = 0; this.fbS = 0; this.mixS = .5; this.cloud = 0; this.rng = 777; this.tl = two(() => new Tilt());
        this.g = []; for (let i = 0; i < 64; i++) this.g.push({ p: .5, inc: .5, age: .5, len: .5, gl: .5, gr: .5, on: false }); }      // p: where in the memory it reads (w is now), inc: speed (minus = backwards), age of len samples, gl gr: left and right level
    rnd() { this.rng = imul(this.rng, 1664525) + 1013904223 >>> 0; return (this.rng >>> 8) / 16777216; }
    prepare(sr) { this.sr = sr; this.N = trunc(4.2 * sr); this.buf = new Float32Array(this.N); for (const t of this.tl) t.prepare(sr); this.clear(); }
    clear() { this.buf.fill(0); this.w = 0; this.wait = 0; this.cloud = 0; for (const q of this.g) q.on = false; for (const t of this.tl) t.clear(); }
    at(p) { const f = floor(p), N = this.N, i = f - floor(f / N) * N, j = i + 1 === N ? 0 : i + 1, b = this.buf, a = p - f; return b[i] + a * (b[j] - b[i]); }
    static env(u, win) { let h = sin(PI * u); h *= h; const a = min(1, u / .015), v = max(0, 1 - u), pc = a * pow(v, 3); return (1 - win) * h + win * pc; }      // the grain's fade, u 0..1
    spawn(s) {
        let q = null; for (let i = 0; i < 64; i++) if (!this.g[i].on) { q = this.g[i]; break; } if (!q) return;
        const sr = this.sr, w = this.w, len = clamp(s.size, 5, 500) * .001 * sr, cents = clamp(s.detune, 0, 100) * (this.rnd() + this.rnd() - 1), r = pow(2, (clamp(s.pitch, -12, 12) + cents / 100) / 12);
        const rev = s.dir === 1 || (s.dir === 2 && this.rnd() < .5), back = clamp(s.pos, 10, 3500) * .001 * sr + clamp(s.spray, 0, 100) / 100 * .5 * sr * this.rnd(); let st = w - back;
        const newest = w - 2 - (s.freeze ? r * len : max(0, (r - 1) * len)), oldest = w - this.N + 8 + (rev ? r * len : 0);      // never past now, nor off the far end of the memory
        if (rev) st = max(st, oldest); else st = min(st, newest); st = clamp(st, oldest, max(oldest, newest));
        const pan = clamp(s.spread, 0, 100) / 100 * (2 * this.rnd() - 1), a = (pan + 1) * PI / 4;
        q.p = st; q.inc = rev ? -r : r; q.age = 0; q.len = len; q.gl = cos(a) * SQRT2; q.gr = sin(a) * SQRT2; q.on = true; }
    run(x, s, out) {
        const fbT = clamp(s.fb, 0, 90) / 100; this.fbS += .001 * (fbT - this.fbS);
        if (!s.freeze) { const w = this.w; this.buf[w - floor(w / this.N) * this.N] = x + this.fbS * tanh(this.cloud); this.w = w + 1; }
        const len = clamp(s.size, 5, 500) * .001 * this.sr, d = clamp(s.dens, .5, 16);
        if (s.step > 0 && this.cb >= 0 && s.stepBeats > 0) { const nb = this.cb + s.bps; if (floor(nb / s.stepBeats) !== floor(this.cb / s.stepBeats)) this.spawn(s); this.cb = nb; }      // a grain on every step of the song's grid
        else if (--this.wait <= 0) { this.spawn(s); this.wait = s.step > 0 ? s.step : len / d * (1 + clamp(s.spray, 0, 100) / 100 * .8 * (this.rnd() - .5)); }
        const win = clamp(s.win, 0, 100) / 100, g = this.g; let L = 0, R = 0;
        for (let i = 0; i < 64; i++) { const q = g[i]; if (q.on) { const v = this.at(q.p) * Gran.env(q.age / q.len, win); L += v * q.gl; R += v * q.gr; q.p += q.inc; if (++q.age >= q.len) q.on = false; } }
        const k = 1 / sqrt(max(1, d * (1 - .5 * win))), t0 = this.tl[0], t1 = this.tl[1], t = clamp(s.tone, 0, 10) / 5 - 1; if (t !== this.tSet) { t0.set(t); t1.set(t); this.tSet = t; }
        out[0] = t0.run(L * k); out[1] = t1.run(R * k); this.cloud = .5 * (out[0] + out[1]); }
}
Gran.prototype.tSet = NaN;

// ---------- the modulation ----------
const tapeFc = [8500, 5600, 4200];
class Mod {
    // for a picture: cur (the type sounding), ph (LFO, 0..2 pi; starts a beat at pi/2), rate, depth, hTh dTh (horn and drum angles, 0..2 pi), hW dW (their speeds now, Hz), tG (tremolo's gain now), gSm (vibrato's chop gate now, 0..1), chPh,
    // wow flut (the tape's drift), cOn cT cLen cAmt (a crinkle passing), gran.g / gran.w / gran.N (the grains, now, the memory's length), tcG (TOUCH now, 1 = as set), onMix, fade
    constructor() {
        this.sr = 48000; this.onMix = -1; this.fade = 1; this.ph = 0; this.ph2 = 0; this.rate = 1; this.depth = 0; this.fb = 0; this.tone = 0; this.mix = 0; this.last = new Float64Array(2); this.ap = two(() => new Float64Array(12)); this.cur = -1; this.hold = 0; this.primed = false;
        this.chPh = 0; this.gSm = 1; this.tS = 0; this.tG = 1; this.vW = 0; this.vS = 0; this.vC = 0; this.vCh = 6; this.d = two(() => new Delay()); this.tilt = two(() => new Tilt()); this.split = two(() => new OnePole()); this.gran = new Gran(); this.duck = new Duck(); this.tcG = 1; this.tcS = 1;
        this.tH = two(() => new Tilt()); this.tD = two(() => new Tilt()); this.hLp = two(() => new OnePole()); this.dLp = two(() => new Low2()); this.hTh = 0; this.dTh = 0; this.hW = -1; this.dW = -1; this.rB = .5; this.rM = 1; this.rHP = 0; this.rDP = 0; this.rG = 0;
        this.gSplit = new OnePole(); this.gT1 = new OnePole(); this.gT2 = new OnePole(); this.bIn = two(() => new Low2()); this.bOut = two(() => new Low2()); this.fIn = two(() => new Low2()); this.fOut = two(() => new Low2()); this.flSet = -1; this.man = .5;
        this.tapeSet = -1; this.wow = 0; this.flut = 0; this.cT = 0; this.cLen = 1; this.cAmt = 0; this.cWait = 0; this.cOn = 0; this.wLast = 0; this.rng = 22222;
        this.x = new Float64Array(2); this.y = new Float64Array(2); this.dr = new Float64Array(2); this.gOut = new Float64Array(2); this.hz = new Float64Array(2); this.dz = new Float64Array(2);
        this.all = [this.duck, this.gSplit, this.gT1, this.gT2, ...this.gran.tl]; for (const p of [this.tilt, this.split, this.tH, this.tD, this.hLp, this.dLp, this.bIn, this.bOut, this.fIn, this.fOut]) this.all.push(p[0], p[1]); }
    setFl(m) { this.flSet = m; for (let c = 0; c < 2; c++) { this.fIn[c].set(m ? 7000 : 11000, .6, this.sr); this.fOut[c].set(m ? 6000 : 9500, .7, this.sr); } }
    rnd() { this.rng = imul(this.rng, 1664525) + 1013904223 >>> 0; return (this.rng >>> 8) / 16777216; }
    setTape(t) { this.tapeSet = t; for (let c = 0; c < 2; c++) { this.bIn[c].set(tapeFc[t] * 1.15, .6, this.sr); this.bOut[c].set(tapeFc[t], .7, this.sr); } }
    prepare(sr) { this.sr = sr; this.gran.prepare(sr); this.duck.prepare(sr); for (const x of this.d) x.size(.08 * sr); for (const t of this.tilt) t.prepare(sr); for (const o of this.split) o.set(800, sr);
        for (let c = 0; c < 2; c++) { this.tH[c].prepare(sr, 2500); this.tD[c].prepare(sr, 220); this.hLp[c].set(2200, sr); this.dLp[c].set(1000, .7, sr); } this.tapeSet = -1; this.flSet = -1; this.reset(); }
    reset() { this.clear(); this.duck.clear(); this.tcG = this.tcS = 1; this.cur = -1; this.onMix = -1; this.fade = 0; this.ph = this.ph2 = 0; this.chPh = 0; this.gSm = 1; this.tG = 1; this.hTh = this.dTh = 0; this.hW = this.dW = -1; this.primed = false; }
    clear() { if (this.cur === kGranular || this.gran.w > 0) this.gran.clear(); this.last.fill(0); this.cOn = 0; this.cWait = .5 * this.sr; this.wLast = 0;
        for (let c = 0; c < 2; c++) { this.d[c].clear(); this.tilt[c].clear(); this.split[c].z = 0; this.tH[c].clear(); this.tD[c].clear(); this.hLp[c].z = 0; this.dLp[c].clear(); this.ap[c].fill(0); this.bIn[c].clear(); this.bOut[c].clear(); this.fIn[c].clear(); this.fOut[c].clear(); } }
    process(l, r, n, s) {      // in place; r may be null (mono)
        const on = !!s.on, sr = this.sr, duck = this.duck, gran = this.gran, sg = s.gr, x = this.x, y = this.y, dr = this.dr, hz = this.hz, dz = this.dz, gOut = this.gOut, d = this.d, tilt = this.tilt, nc = r ? 2 : 1;
        if (this.onMix < 0) this.onMix = on ? 1 : 0;
        if (!on && this.onMix <= 0) return;      // off: untouched
        const want = clamp(s.type, 0, kNumMods - 1);
        if (on && this.onMix <= 0) { this.clear(); duck.clear(); this.tcG = this.tcS = 1; this.primed = false; this.cur = -1; }
        if (this.cur < 0) { this.cur = want; this.fade = 0; this.hold = trunc(.03 * sr); }      // let the delay lines fill before the sound fades in
        gran.cb = sg.step > 0 && sg.beat >= 0 ? sg.beat : -1;
        if (s.syncLen > 0 && s.syncBeat >= 0) { const f = s.syncBeat / s.syncLen; this.ph = wrap(TAU * (f - floor(f)) + PI / 2); }      // synced and playing: each cycle starts on the beat, at its top
        const kOn = 1 / (.012 * sr), kf = 1 / (.02 * sr), ms = .001 * sr, tgK = 1 - exp(-1 / (.0015 * sr)), gK = 1 - exp(-1 / (.0025 * sr));
        for (let i0 = 0; i0 < n; i0 += 16) {
            const k = min(16, n - i0), kb = this.primed ? 1 - exp(-k / (.04 * sr)) : 1, cur = this.cur; this.primed = true;
            this.rate += kb * ((cur === kPhaser && s.phRate > 0 ? clamp(s.phRate, .01, 250) : clamp(s.rate, .05, 20)) - this.rate); this.depth += kb * (clamp(s.depth, 0, 100) / 100 - this.depth); this.fb += kb * (clamp(s.fb, 0, 100) / 100 - this.fb);
            this.tone += kb * (clamp(s.tone, 0, 10) / 5 - 1 - this.tone); this.mix += kb * (clamp(s.mix, 0, 100) / 100 - this.mix); this.rM += kb * (clamp(s.rMix, 0, 100) / 100 - this.rM);
            const rate = this.rate, depth = this.depth, fb = this.fb, mix = this.mix, rM = this.rM; tilt[0].set(this.tone); tilt[1].lo = tilt[0].lo; tilt[1].hi = tilt[0].hi;
            // TOUCH: worked out from what is about to play. At 0 every number below is exactly what it was without it
            duck.block(k, s.touch, kb); for (let i = i0; i < i0 + k; i++) duck.run(l[i], r ? r[i] : l[i]);
            const tc0 = this.tcG, tcG = this.tcG = duck.up * duck.dn, tch = tcG !== 1 || tc0 !== 1; this.tcS += (1 - exp(-k / (clamp(.35 / rate, .06, .4) * sr))) * (tcG - this.tcS); if (tcG === 1 && abs(this.tcS - 1) < 1e-5) this.tcS = 1;
            const tcS = this.tcS, dep = min(max(depth, 1), depth * tcS), rTc = clamp(tcS, 0, 1.6);
            const inc = TAU * rate / sr, vA = min(8 * ms, .03 * dep / inc), dry = cos(mix * PI / 2), wet = sin(mix * PI / 2), lin = 1 + .8 * mix * (1 - mix);
            const tp = clamp(s.tape, 0, 2); if (tp !== this.tapeSet) this.setTape(tp);
            const cA2 = min(10 * ms, 2.6 * ms * (depth * tcS) / pow(max(.3, rate), .55)), sat = tp === 0 ? 1.1 : tp === 1 ? 1.6 : 2.1;
            const f0 = 30 * pow(2, .72 * clamp(s.phSweep, 0, 10)), dg = pow(10, clamp(s.phDrive, 0, 10) * 2.2 / 20), dgc = pow(dg, .45), lv = pow(10, clamp(s.phLevel, -24, 12) / 20), nSt = s.ph12 ? 12 : 6;
            this.tS += kb * (clamp(s.tShape, 0, 100) / 100 - this.tS); const tK = 1 + 40 * this.tS * this.tS, tN = 1 / tanh(tK);      // the tremolo's shape: a sine bent toward a square; the gain glides over 1.5 ms so square edges don't click
            this.vW += kb * (clamp(s.vWidth, 0, 100) / 100 - this.vW); this.vS += kb * (clamp(s.vShape, 0, 100) / 100 - this.vS); this.vC += kb * (clamp(s.vChop, 0, 100) / 100 - this.vC); this.vCh += kb * (clamp(s.vChopHz, .5, 30) - this.vCh);
            const vW = this.vW, vC = this.vC, shK = 1 + 40 * this.vS * this.vS, shN = 1 / tanh(shK), chInc = TAU * this.vCh / sr;
            const hT = s.rBrake ? 0 : clamp(s.rHorn, .25, 20) / (s.rFast ? 1 : 8), dT = s.rBrake ? 0 : clamp(s.rDrum, 2, 10) / (s.rFast ? 1 : 8);      // the rotors' target speeds
            if (this.hW < 0) { this.hW = hT; this.dW = dT; }
            const kH = 1 / (.3 * sr);      // both rotors reach a new speed in about a second
            this.rB += kb * (clamp(s.rBal, 0, 100) / 100 - this.rB); const hg = SQRT2 * sin(this.rB * PI / 2), dgn = SQRT2 * cos(this.rB * PI / 2);
            this.rG += kb * (clamp(s.rGrit, 0, 10) / 10 - this.rG); const rG = this.rG; this.gSplit.set(720, sr); this.gT1.set(1100, sr); this.gT2.set(1600, sr); const gDrv = pow(10, (8 + 30 * rG) / 20), gW = min(1, rG * 5), gLv = .55 / pow(gDrv, .82);
            const ext = clamp((rM - .6) / .4, 0, 1), rK = (1 + .3 * ext * ext) * rTc;      // toward the wet end the rotary gets deeper still
            this.rHP += kb * (clamp(s.rHornPan, -100, 100) / 100 - this.rHP); this.rDP += kb * (clamp(s.rDrumPan, -100, 100) / 100 - this.rDP); const rHP = this.rHP, rDP = this.rDP;
            if (cur === kRotary) for (let c = 0; c < 2; c++) { this.tH[c].set(clamp(s.rHornTone, 0, 10) / 5 - 1); this.tD[c].set(clamp(s.rDrumTone, 0, 10) / 5 - 1); }
            const st = !!s.stereo && !!r, fm = s.doubler ? 1 : 0; if (fm !== this.flSet) this.setFl(fm); this.man += kb * (clamp(s.manual, 0, 100) / 100 - this.man);
            const dLo = (fm ? 18.5 : .33) * ms, dHi = (fm ? 66 : 4.9) * ms, base = dLo * pow(dHi / dLo, 1 - this.man), fg = (s.invert ? -1 : 1) * fb * (fm ? .6 : .93);      // Manual counterclockwise: the longest delay
            for (let i = i0; i < i0 + k; i++) {
                const tc = tch ? tc0 + (tcG - tc0) * (i - i0 + 1) / k : 1;      // TOUCH, gliding from sample to sample
                let tape = 0, tg = 1;      // the tape's speed: Old drifts (wow) and trembles (flutter); Crinkled also hits bends that rush it ahead or drag it back for a moment
                if (cur === kChorus && tp !== 0) {
                    const fl = tp === 2 ? 1.8 : 1; this.wow = wrap(this.wow + TAU * .55 / sr); this.flut = wrap(this.flut + TAU * 6.7 / sr);
                    tape = ms * (.22 * sin(this.wow) + .07 * sin(2.3 * this.wow + 1) + .035 * fl * sin(this.flut));
                    if (tp === 2) {
                        if (this.cOn <= 0 && --this.cWait <= 0) { this.cOn = 1; this.cT = 0; this.cLen = (.07 + .2 * this.rnd()) * sr; this.cAmt = (this.rnd() < .5 ? -1 : 1) * (.6 + 1.6 * this.rnd()) * ms; this.cWait = (.35 + 1.7 * this.rnd()) * sr; }
                        if (this.cOn > 0) { const e = sin(PI * this.cT / this.cLen); tape += this.cAmt * e; tg = 1 - .3 * e * (this.cAmt > 0 ? 1 : .6); if (++this.cT >= this.cLen) this.cOn = 0; }
                    }
                }
                if (this.hold > 0) this.hold--; else this.fade = clamp(this.fade + (want === cur ? kf : -kf), 0, 1);
                this.onMix = clamp(this.onMix + (on ? kOn : -kOn), 0, 1);
                const ph = this.ph = wrap(this.ph + inc); this.ph2 = wrap(this.ph2 + inc * .82); this.chPh = wrap(this.chPh + chInc);
                x[0] = l[i]; x[1] = r ? r[i] : l[i];
                switch (cur) {
                case kChorus:      // one bucket-brigade line swept by the LFO; in stereo the right side sweeps the other way, in mono both hear the same
                    for (let c = 0; c < nc; c++) { let w;
                        if (st || c === 0) { const q = st || !r ? x[c] : .5 * (x[0] + x[1]), pp = ph + (st ? c * PI : 0); d[c].push(this.bIn[c].run(q));
                            const a = this.bOut[c].run(d[c].at(max(1, 5 * ms + cA2 * (1 + sin(pp)) + tape))); this.wLast = tilt[c].run(tanh(sat * a) / sat) * tg; }
                        w = this.wLast; if (tch) { const m = clamp(mix * tc, 0, max(mix, .65)) * PI / 2; y[c] = cos(m) * x[c] + sin(m) * w; } else y[c] = dry * x[c] + wet * w; } break;
                case kFlanger:      // flanger: one short line swept down from the Manual setting, Regen feeding it back; doubler: a long line, Width wobbling it for a detuned double
                    for (let c = 0; c < nc; c++) { const p = ph + c * PI / 2, q = .5 - .5 * cos(p), D = fm ? base + depth * 3.5 * ms * sin(p) : max(dLo * .7, base * pow(2, -3.2 * depth * q)), a = this.fOut[c].run(d[c].at(max(1, D)));
                        const fT = tch ? min(1, fb * tc) / max(1e-9, fb) : 1; d[c].push(this.fIn[c].run(x[c] + fg * fT * tanh(a)));
                        const w = (s.invert ? -a : a) * (1 - .3 * fb * fT); if (tch) { const m = clamp(mix * tc, 0, max(mix, .5)); y[c] = (1 + .8 * m * (1 - m)) * ((1 - m) * x[c] + m * w); } else y[c] = lin * ((1 - mix) * x[c] + mix * w); } break;
                case kPhaser:      // 6 or 12 all-pass stages round the Sweep point, the LFO swinging them up to 3.6 octaves each way
                    for (let c = 0; c < nc; c++) { const p = ph + c * PI / 2, f = clamp(f0 * pow(2, 3.6 * dep * sin(p)), 20, .45 * sr), t = tan(PI * f / sr), a = (t - 1) / (t + 1), ap = this.ap[c];
                        const pf = tch ? min(1, fb * tc) : fb, pw = tch ? min(1, tc) : 1, q = tanh(dg * x[c]) / dgc; let v = q + .88 * pf * tanh(this.last[c]);
                        for (let j = 0; j < nSt; j++) { const z = ap[j], o = a * v + z; ap[j] = v - a * o; v = o; }
                        this.last[c] = v; y[c] = lv * .62 * (q + pw * v * (1 - .3 * pf)); if (pw < 1) y[c] *= sqrt(2 / (1 + pw * pw)); } break;
                case kGranular: {      // the cloud: worked out once for both sides, its Mix against the dry guitar
                    gran.run(r ? .5 * (x[0] + x[1]) : x[0], sg, gOut); gran.mixS += .002 * (clamp(sg.mix, 0, 100) / 100 - gran.mixS); const gm = tch ? min(gran.mixS * tc, max(gran.mixS, .8)) : gran.mixS;
                    for (let c = 0; c < nc; c++) y[c] = cos(gm * PI / 2) * x[c] + sin(gm * PI / 2) * (r ? gOut[c] : .5 * (gOut[0] + gOut[1])) * 1.2; break; }
                case kTremolo: { const td = tch ? min(1, depth * tc) : depth; this.tG += tgK * ((1 - td * (.5 - .5 * tanh(tK * sin(ph)) * tN)) - this.tG); for (let c = 0; c < nc; c++) y[c] = tilt[c].run(x[c]) * (1 + .22 * td) * this.tG; break; }
                case kVibrato:      // pitch wobble from a swept delay, Width pulling the sides apart, then the slicer chopping it on and off
                    this.gSm += gK * ((sin(this.chPh) >= 0 ? 1 : 0) - this.gSm);
                    for (let c = 0; c < nc; c++) { const lf = tanh(shK * sin(ph + (c && r ? vW * PI : 0))) * shN; d[c].push(x[c]); y[c] = d[c].at(2 + vA * (1 + lf)) * (1 - (tch ? min(1, vC * tc) : vC) * (1 - this.gSm)); } break;
                default:      // Rotary: the highs go up to the spinning horn, the lows down to the drum; two mics a little round the cabinet from each other
                    this.hW += (hT - this.hW) * kH; this.dW += (dT - this.dW) * kH; this.hTh = wrap(this.hTh + TAU * this.hW / sr); this.dTh = wrap(this.dTh + TAU * this.dW / sr);
                    dr[0] = x[0]; dr[1] = x[1]; x[0] = x[1] = .5 * (x[0] + x[1]);
                    if (rG > 1e-4) { const lo = this.gSplit.lp(x[0]), q = this.gT2.lp(this.gT1.lp(tanh(gDrv * (x[0] - lo + .25 * lo)))) * gLv; x[0] = x[1] = (1 - gW) * x[0] + gW * (.8 * lo + q); }      // GRIT: a clip on the mids, the lows passing round it; only the wet side hears it
                    else { this.gSplit.z = .5 * (x[0] + x[1]); this.gT1.z = this.gT2.z = 0; }
                    hz[1] = dz[1] = 0;
                    for (let c = 0; c < nc; c++) { const low = this.split[c].lp(x[c]), off = c * 1.9, ca = cos(this.hTh + off), cd = cos(this.dTh + off); d[c].push(x[c] - low);
                        let h = d[c].at(2 + .55 * rK * ms * (1 - ca)); const hl = this.hLp[c].lp(h), face = .5 + .5 * ca; h = hl + (h - hl) * (1 - min(.9, .65 * rK) * (1 - face));      // the horn swinging nearer and further: the Doppler wobble; turned away it sounds duller
                        const hA = min(.8, .5 * rK), dA = .32 * rK, horn = this.tH[c].run(h) * (1 - hA + hA * face), drum = this.tD[c].run(this.dLp[c].run(low)) * (1 - dA + dA * (.5 + .5 * cd));
                        hz[c] = horn; dz[c] = drum; y[c] = rM * 1.2 * (hg * horn + dgn * drum) + (1 - rM) * dr[c]; }
                    if (r && (abs(rHP) > 1e-4 || abs(rDP) > 1e-4)) { Mod.pan(hz, rHP); Mod.pan(dz, rDP); for (let c = 0; c < 2; c++) y[c] = rM * 1.2 * (hg * hz[c] + dgn * dz[c]) + (1 - rM) * dr[c]; }      // each rotor's Pan: its sound moves over to one side, the far mic fading out as it goes
                }
                const e = this.fade * this.onMix;
                if (!fin(y[0])) { this.clear(); y[0] = 0; } l[i] = l[i] + e * (y[0] - l[i]);
                if (r) { if (!fin(y[1])) { this.clear(); y[1] = 0; } r[i] = r[i] + e * (y[1] - r[i]); }
            }
            if (want !== cur && this.fade <= 0) { this.cur = want; this.clear(); this.hold = trunc(.03 * sr); }
        }
        for (let i = 0; i < this.all.length; i++) this.all[i].calm(); for (let c = 0; c < 2; c++) { const a = this.ap[c]; for (let j = 0; j < 12; j++) if (abs(a[j]) < 1e-150) a[j] = 0; if (abs(this.last[c]) < 1e-150) this.last[c] = 0; }
    }
    static pan(v, p) { const q = abs(p), s = (v[0] + v[1]) * SQRT1_2; v[0] = v[0] * (1 - q) + (p < 0 ? s * q : 0); v[1] = v[1] * (1 - q) + (p > 0 ? s * q : 0); }
}

// ---------- the ping-pong's 2 PLAYERS, DOUBLES, DROP and RANDOM: each note is given a plan the moment it starts ----------
const kPlayBounce = 0, kPlayTwo = 1, kPlayDoubles = 2, kPlayDrop = 3, kHitPlain = 0, kHitLob = 1, kHitSmash = 2, kHitNet = 3, kMax = 64;
class PingPlan {      // h[0..n-1]: t seconds after the note, gap since the last landing, w loudness, y across the table (-1 near .. 1 far), hard 0..1, spin -1..1, side 0 left 1 right 2 middle, far, kind (0 plain, 1 lob, 2 smash, 3 net)
    constructor() { this.mode = 0; this.rnd = 0; this.n = 0; this.height = 0; this.tail = 0; this.h = []; for (let i = 0; i < kMax; i++) this.h.push({ t: .5, gap: .5, w: .5, y: .5, hard: .5, spin: .5, side: 0, far: 0, kind: 0 }); }
    put(k, t, gap, w, y, hard, spin, side, far, kind) { const h = this.h[k]; h.t = fround(t); h.gap = fround(gap); h.w = fround(w); h.y = fround(y); h.hard = fround(hard); h.spin = fround(spin); h.side = side; h.far = far; h.kind = kind; this.n = k + 1; }
}
class PingDice { constructor() { this.s = 0x51A7B07; this.drift = 0; } u() { this.s = imul(this.s, 1664525) + 1013904223 >>> 0; return (this.s >>> 8) / 16777216; } }
const dropHeight = v => .165 + (1.3 - .165) * clamp(v, 0, 100) / 100;
// T: SPEED, seconds; ratio: BOUNCE's; g: how much of the sound each landing keeps; written into p
function pingPlan(p, mode, rnd, T, ratio, g, drop, d) {
    p.mode = mode; p.rnd = rnd ? 1 : 0; p.n = 0; p.height = 0;
    if (rnd) d.drift = clamp(d.drift * .85 + .22 * (2 * d.u() - 1), -.45, .45);      // the pace wanders from rally to rally, and a little inside each one
    let t = 0;
    if (mode === kPlayDrop) {      // a ball let go over the middle: each bounce is a set part of the last, so they come faster and faster until it lies still
        const H = dropHeight(drop) * (rnd ? .45 + .55 * d.u() : 1), e = clamp(.55 + .39 * g, .5, .94); let gap = T * sqrt(H / 1.3) * (rnd ? pow(2, d.drift * .5) : 1), w = 1; t = gap / (2 * e); p.height = fround(H);
        for (let k = 0; k < kMax && t < 11.4; k++) {
            const ease = k ? clamp((gap - .016) / .03, 0, 1) : 1; if (ease <= 0 || w < .015) break;
            p.put(k, t, k ? gap : t, w * ease * min(1, (kMax - k) / 8), 0, max(.12, pow(e, k)), 0, 2, 0, kHitPlain);
            if (k) gap *= e * (rnd ? 1 + .05 * (2 * d.u() - 1) : 1); w *= sqrt(max(g, .05)); t += gap; }
        p.tail = fround(.12); return p; }
    const duo = mode === kPlayTwo, four = mode === kPlayDoubles, base = four ? T / 2 : T, st = four ? .5 : 1; let w = 1, r = 1, inside = 0, last = kHitPlain;
    for (let k = 0; k < kMax; k++) {
        let gap = base * r, hard = .5, loud = 1, spin = 0, kind = kHitPlain;
        if (rnd) { inside = clamp(inside + .12 * (2 * d.u() - 1), -.3, .3); gap *= pow(2, d.drift + inside); hard = .15 + .8 * d.u(); loud = .62 + .76 * hard;
            if (last !== kHitLob && d.u() < .16) { kind = kHitLob; gap *= 1.55; hard *= .5; loud *= .8; } }      // a lob goes high and comes down late
        if (duo || four) { spin = (2 * d.u() - 1) * .8; const q = d.u();
            if (kind === kHitPlain && last === kHitPlain && k > 1) { if (q < .07) { kind = kHitSmash; hard = 1; loud = max(loud, 1) * 1.3; spin = .6; if (rnd) gap *= .72; } else if (q > .965) { kind = kHitNet; hard = .2; loud *= .5; spin = -1; } } }
        gap = clamp(gap, .016, 6); t += gap; const ease = k ? clamp((gap - .012) / .03, 0, 1) : 1;
        if (t > 11.6 || ease <= 0 || (k && w < .02)) break;
        const far = four && (k % 4 === 1 || k % 4 === 2) ? 1 : 0; if (far) loud *= .74;
        const y = four ? (far ? .5 : -.5) + .16 * (2 * d.u() - 1) : duo || rnd ? .3 * (2 * d.u() - 1) : 0;
        p.put(k, t, gap, w * loud * ease * clamp((11.6 - t) / 1.2, 0, 1) * min(1, (kMax - k) / 8), y, hard, spin, k & 1, far, kind);
        last = kind; w *= pow(max(g, 1e-4), st); r *= pow(ratio, st); }
    p.tail = fround(.45); return p; }

// the echoes themselves. One line holds the last 12 seconds; each note keeps its own stretch of it and its own plan, so a new note never moves the echoes of the ones before
const kVoices = 112;
class PingRally {
    constructor() { this.v = []; this.cur = -1; this.sr = 48000; this.now = 0; this.edge = 200; this.dice = new PingDice(); this.id = 0; this.seen = false; this.spare = new PingPlan(); this.outL = 0; this.outR = 0;
        const N = kVoices * kMax; this.nOn = 0; this.oV = new Int32Array(N); this.oK = new Int32Array(N); this.oD = new Float64Array(N); this.oW = new Float64Array(N); this.oL = new Float64Array(N); this.oR = new Float64Array(N); }
    prepare(sr) { this.sr = sr; this.edge = .004 * sr; this.v = []; for (let i = 0; i < kVoices; i++) { const x = { live: false, from: 0, s0: .5, s1: 1e300, on: .5, peak: .5, p: new PingPlan(), act: new Uint8Array(kMax), lp: [], hp: [] }; for (let k = 0; k < kMax; k++) { x.lp.push(new Low2()); x.hp.push(new OnePole()); } this.v.push(x); } this.clear(); }
    clear() { for (let i = 0; i < this.v.length; i++) this.v[i].live = false; this.nOn = 0; this.cur = -1; this.now = 0; }
    voice() { return this.cur < 0 ? null : this.v[this.cur]; }
    start(note) {      // plays the plan in spare: a note began just now (the cut falls a few ms before it), or a key changed what is played
        const v = this.v, cut = this.now - (note ? .006 * this.sr : 0); if (this.cur >= 0) v[this.cur].s1 = cut; let q = 0; for (let i = 0; i < kVoices; i++) { if (!v[i].live) { q = i; break; } if (v[i].s0 < v[q].s0) q = i; }
        const x = v[q], p = x.p; x.live = true; x.s0 = cut; x.s1 = 1e300; x.on = this.now; x.peak = 0; x.p = this.spare; this.spare = p; x.from = 0; x.act.fill(0); this.cur = q; this.id++; this.seen = note; }
    block(n, top, depth) {      // which landings can be heard in the next n samples
        const sr = this.sr, now = this.now; let o = 0;
        for (let i = 0; i < kVoices; i++) { const x = this.v[i]; if (!x.live) continue; let more = x.s1 > 1e299; const play = clamp(x.peak / .35, 0, 1);
            for (let k = x.from; k < x.p.n; k++) { const h = x.p.h[k], t = floor(h.t * sr + .5), a = x.s0 + t, b = x.s1 + t + this.edge + .025 * sr; if (now < b) more = true;
                if (now >= b) { x.act[k] = 0; if (k === x.from) x.from++; continue; } if (now + n <= a) break;      // they come in order
                if (!x.act[k]) { x.act[k] = 1; const f = top * pow(k + 1, -.35 * depth) * pow(2, .7 * h.spin) * (.72 + .56 * play) * (h.kind === kHitSmash ? 1.4 : h.kind === kHitLob ? .75 : 1) * (h.far ? .55 : 1) * (.7 + .6 * h.hard); x.lp[k].set(clamp(f, 500, 17000), .62, sr); x.lp[k].clear(); x.hp[k].set(60 + 14 * min(k, 12), sr); x.hp[k].z = 0; }
                this.oV[o] = i; this.oK[o] = k; this.oD[o] = t; this.oW[o] = h.w; this.oL[o] = h.side === 0 ? 1 : h.side === 1 ? 0 : SQRT1_2; this.oR[o] = h.side === 1 ? 1 : h.side === 0 ? 0 : SQRT1_2; o++; }
            if (!more) x.live = false; }
        this.nOn = o; }
    run(m, hist, wo) {      // call before m goes into hist; the answer is in outL, outR
        let l = 0, r = 0; const now = this.now, v = this.v, edge = this.edge; if (this.cur >= 0) { const c = v[this.cur]; if (now - c.on < .06 * this.sr) c.peak = max(c.peak, abs(m)); }
        for (let i = 0; i < this.nOn; i++) { const x = v[this.oV[i]], k = this.oK[i], D = this.oD[i], at = now - D, e = clamp((at - x.s0) / edge, 0, 1) - clamp((at - x.s1) / edge, 0, 1), y = this.oW[i] * x.hp[k].hp(x.lp[k].run(e > 0 ? e * hist.at(max(1, D + wo)) : 0)); l += this.oL[i] * y; r += this.oR[i] * y; }
        this.outL = l; this.outR = r; this.now += 1; }
}

// ---------- the delay ----------
const kBounces = 40, eTop = [2400, 5200, 16000, 4600, 9000, 7000], eLow = [110, 70, 20, 90, 60, 70], fTop = [10000, 16000, 5500], fK = [1, 1.05, .82];
const recDB = v => pow(10, clamp(v, 0, 10) * 2.4 / 20 - .6);      // 5 is unity, 0 is -12 dB, 10 is +12 dB
// the ping-pong's floors (Keith, Dec 28; FloorTone in fx.h): WOOD is full, a lot more bottom, the top a little softer. CARPET is the warmest and dullest: up around 175 Hz, soft from 1.3 kHz, and the top gone past about 6.3 kHz. TILE (floor 1) is only in older songs
const kToneHz = [900, 2600, 550], kToneUp = [.85, 1.15, .7], kToneDn = [1, .75, 1.15];      // TONE answers each floor its own way
class FloorTone {
    constructor() { this.to = new Float64Array(20); this.c = new Float64Array(20); this.z = new Float64Array(16); this.at = -1; }
    make(o, kind, f, dB, q) { const sr = this.sr, A = pow(10, dB / 40), w = TAU * min(f, sr * .45) / sr, co = cos(w), al = sin(w) / (2 * q), sq = 2 * sqrt(A) * al; let b0, b1, b2, a0, a1, a2;
        if (kind === 0) { b0 = A * ((A + 1) - (A - 1) * co + sq); b1 = 2 * A * ((A - 1) - (A + 1) * co); b2 = A * ((A + 1) - (A - 1) * co - sq); a0 = (A + 1) + (A - 1) * co + sq; a1 = -2 * ((A - 1) + (A + 1) * co); a2 = (A + 1) + (A - 1) * co - sq; }
        else if (kind === 1) { b0 = A * ((A + 1) + (A - 1) * co + sq); b1 = -2 * A * ((A - 1) + (A + 1) * co); b2 = A * ((A + 1) + (A - 1) * co - sq); a0 = (A + 1) - (A - 1) * co + sq; a1 = 2 * ((A - 1) - (A + 1) * co); a2 = (A + 1) - (A - 1) * co - sq; }
        else if (kind === 2) { b0 = 1 + al * A; b1 = -2 * co; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * co; a2 = 1 - al / A; }
        else if (kind === 3) { b0 = b2 = (1 - co) / 2; b1 = 1 - co; a0 = 1 + al; a1 = -2 * co; a2 = 1 - al; } else { b0 = a0 = 1; b1 = b2 = a1 = a2 = 0; }
        const t = this.to; o *= 5; t[o] = b0 / a0; t[o + 1] = b1 / a0; t[o + 2] = b2 / a0; t[o + 3] = a1 / a0; t[o + 4] = a2 / a0; }
    set(fl, sr, k) { const t = this.to; if (fl !== this.at) { const first = this.at < 0; this.at = fl; this.sr = sr; let g = 1; for (let i = 0; i < 4; i++) this.make(i, 4, 100, 0, 1);
            if (fl === 0) { this.make(0, 0, 220, 7, .7); this.make(1, 1, 5500, -3, .7); g = .9; } else if (fl === 1) { this.make(0, 0, 260, -6, .7); this.make(1, 2, 7500, 5, .8); this.make(2, 1, 3000, 4, .7); g = 1.05; } else { this.make(0, 2, 175, 4, .8); this.make(1, 1, 1300, -9, .7); this.make(2, 3, 6300, 0, .54); this.make(3, 3, 6300, 0, 1.31); g = 1.12; }
            t[0] *= g; t[1] *= g; t[2] *= g; if (first) this.c.set(t); }
        for (let i = 0; i < 20; i++) this.c[i] += k * (t[i] - this.c[i]); }
    run(ch, x) { const { c, z } = this; for (let i = 0; i < 4; i++) { const o = i * 5, q = ch * 8 + i * 2, y = c[o] * x + z[q]; z[q] = c[o + 1] * x - c[o + 3] * y + z[q + 1]; z[q + 1] = c[o + 2] * x - c[o + 4] * y; x = y; } return x; }
    calm() { for (let i = 0; i < 16; i++) if (abs(this.z[i]) < 1e-150) this.z[i] = 0; }
    clear() { this.z.fill(0); this.at = -1; } }
// ANALOG (Keith, Dec 28; TapeTone in fx.h): the echoes as an old tape machine plays them back. Driven into the tape so they thicken and level out, the fat low bump of the playback head, a rounded top, and a slow, slight waver
class TapeTone {
    constructor() { this.d = two(() => new Delay()); this.f = new FloorTone(); this.on = this.a1 = this.a2 = 0; this.hum = new Float64Array(2); this.used = false; }
    prepare(sr) { this.sr = sr; for (const x of this.d) x.size(.02 * sr); const f = this.f; f.sr = sr; f.make(0, 2, 95, 4.5, .8); f.make(1, 2, 320, 2.5, .6); f.make(2, 3, 5200, 0, .62); f.make(3, 4, 100, 0, 1); f.c.set(f.to); }
    clear() { if (this.used) for (const x of this.d) x.clear(); this.used = false; this.f.z.fill(0); this.hum.fill(0); this.on = 0; }
    tick(want, k) { this.on = clamp(this.on + (want ? k : -k), 0, 1); if (this.on <= 0) { if (this.used) this.clear(); return; } this.a1 = wrap(this.a1 + TAU * .7 / this.sr); this.a2 = wrap(this.a2 + TAU * 5.3 / this.sr); }
    run(c, x) { if (this.on <= 0) return x; this.used = true; const { d, sr, hum } = this; d[c].push(x); let y = d[c].at(max(1, (.003 + .0007 * sin(this.a1 + .5 * c) + .00006 * sin(this.a2)) * sr)); y = (tanh(4.2 * y + .12) - .1194273) / 4.2 * 1.3; hum[c] += TAU * 12 / sr * (y - hum[c]); y = this.f.run(c, y - hum[c]); return x + this.on * (y - x); }
    calm() { this.f.calm(); for (let c = 0; c < 2; c++) if (abs(this.hum[c]) < 1e-150) this.hum[c] = 0; } }
const kTap = .25, kSoft = .68, kMute = 420, kThump = 2.2, kThumpHz = 105;      // PADDLES MODE: a quarter of the way to the next landing the ball meets the paddle, and you hear that echo again, softer and muted, on the same side
// GAME MODE (Keith, Dec 28): how the players change speed. Every hit asks for the next gap. Wild: anywhere from about a third of the SPEED fader to twice it, a few quick hits, then a few slow ones. With Sync the gap is a half, a quarter or double the note, so it stays on the beat
class Pace {
    constructor(seed) { this.s = seed >>> 0; this.reset(); } reset() { this.v = 0; this.to = .1; this.left = 0; this.k = .4; }
    u() { this.s = imul(this.s, 1664525) + 1013904223 >>> 0; return (this.s >>> 8) / 16777216; }
    next(T, beat, slow = 1) { if (--this.left <= 0) { const a = this.u(); const up = this.to >= 0; this.to = a < (up ? .74 : .3) ? -(.75 + .95 * this.u()) : a < .9 ? .35 + .6 * this.u() : 0; this.left = (this.to < 0 ? 4 : 2) + floor(4 * this.u()); this.k = .42 + .5 * this.u(); }
        this.v = clamp(this.v + this.k * (this.to - this.v) + .16 * (this.u() - .5), -1.7, 1); return T * pow(2, beat ? clamp(round(1.35 * this.v), -2, slow) : this.v); } }
// ROLLING (Keith, Dec 28): no echoes. The note comes back swelling up from silence, backwards, is held out as a long pad, then dies away, swirling after the two balls that roll around, one on each half of the table
const rollAt = (ph, k) => k ? [.6 * sin(ph + 2.1) + .4 * sin(1.618 * ph + .4), .6 * cos(.83 * ph + 1.3) + .4 * sin(1.37 * ph + 2.6)] : [.6 * sin(1.07 * ph) + .4 * sin(1.71 * ph + 1.9), .6 * cos(.79 * ph + .5) + .4 * sin(1.46 * ph + .2)];      // each from -1 to 1: along its own half, and across
// BOUNCE in GAME MODE (Keith, Dec 28): the ball hops straight up off the table. While it is in the air the game and its echoes wait, and go on from there when it lands. In time with the note when Sync is on. As hopAir in fx.h
const hopAir = (v, T, synced) => { const a = .36 * pow(2, -1.6 * clamp(v, -100, 100) / 100); if (!synced || T <= 0) return a; let q = T * pow(2, floor(Math.log2(a / T) + .5)); while (q > 1.6) q *= .5; while (q < .08) q *= 2; return q; };      // seconds
// GAME MODE's loudness (Keith, Dec 28): MIX all the way up is about as loud as the sound by itself, with less low end. Up to 25% nothing is touched. As Even in fx.h
class Even {
    constructor() { this.hd = new Float64Array(2); this.hw = new Float64Array(2); this.lo = new Float64Array(2); this.h1 = new Float64Array(2); this.h2 = new Float64Array(2); this.sr = 48000; this.clear(); }
    prepare(sr) { this.sr = sr; this.kh = 1 - exp(-2 * PI * 150 / sr); this.kl = 1 - exp(-2 * PI * 260 / sr); this.kt = 1 - exp(-2 * PI * 95 / sr); this.ks = 1 - exp(-1 / (6 * sr)); this.kf = 1 - exp(-1 / (.05 * sr)); this.clear(); }
    clear() { this.d = this.w = this.t = this.f = this.cut = this.near = 0; this.thin = 0; this.g = 1; this.hd.fill(0); this.hw.fill(0); this.lo.fill(0); this.h1.fill(0); this.h2.fill(0); }
    block(n, on, mix, share) { const u = on ? clamp((mix - .25) / .25, 0, 1) : 0, s = u * u * (3 - 2 * u), c = min(this.t / this.sr, 20), r = this.d > 1e-12 && this.w > 1e-12 ? 10 * Math.log10(this.w / this.d) : 3, k = 1 - exp(-n / (.25 * this.sr));
        const to = pow(10, s * clamp((10 * Math.log10(clamp(share, .02, 1)) - (3 * .7 + r * c) / (.7 + c)) / 20, -1.4, .2 * clamp((mix - .84) / .16, 0, 1)) - .05 * s * clamp((mix - .5) / .34, 0, 1)); this.g += k * (to - this.g); const z = on ? clamp((mix - .25) / .4, 0, 1) : 0; this.cut += k * (1 - pow(10, -.3 * z) - this.cut); this.thin += k * (z - this.thin); }      // the echoes roll off from about 100 Hz down as MIX goes up
    dry(l, r) { const h = this.hd; h[0] += this.kh * (l - h[0]); h[1] += this.kh * (r - h[1]); l -= h[0]; r -= h[1]; const p = l * l + r * r; this.f += this.kf * (p - this.f); if (this.f > 1e-8 && this.f > .04 * this.d) this.near = 2.5 * this.sr; else if (this.near > 0) this.near -= 1; if (this.near > 0) { this.d += this.ks * (p - this.d); this.t += 1; } }
    low(c, x) { this.lo[c] += this.kl * (x - this.lo[c]); x -= this.cut * this.lo[c]; this.h1[c] += this.kt * (x - this.h1[c]); x -= this.thin * this.h1[c]; this.h2[c] += this.kt * (x - this.h2[c]); return x - this.thin * this.h2[c]; }
    wet(l, r) { const h = this.hw; h[0] += this.kh * (l - h[0]); h[1] += this.kh * (r - h[1]); l -= h[0]; r -= h[1]; if (this.near > 0) this.w += this.ks * (l * l + r * r - this.w); } }
const kPan = [1, .8, .35, -.1], kLines = [61.3, 73.7, 89.9, 101.1, 113.9, 131.3, 149.7, 167.9], kApL = [[7.1, 13.3, 21.7], [8.3, 14.9, 19.3]];
class Roll {
    constructor() { this.gr = []; for (let i = 0; i < 24; i++) this.gr.push({ on: false, d: 0, inc: 0, age: 0, len: 1, l: 0, r: 0 }); this.ln = kLines.map(() => new Delay()); this.ap = [0, 1].map(() => [0, 1, 2].map(() => new Delay())); this.lp = new Float64Array(8); this.hz = new Float64Array(8); this.o = new Float64Array(8); this.gn = new Float64Array(8); this.t0 = new Float64Array(8); this.t1 = new Float64Array(8); this.a0 = new Float64Array(16); this.a1 = new Float64Array(16); this.out = new Float64Array(2); this.ph = 0; this.lfo = 0; this.s = 91823; this.wait = 0; this.first = true; this.used = false; }
    u() { this.s = imul(this.s, 1664525) + 1013904223 >>> 0; return (this.s >>> 8) / 16777216; }
    prepare(sr) { this.sr = sr; this.ln.forEach((d, i) => d.size((kLines[i] + 8) * .001 * sr)); this.ap.forEach((a, c) => a.forEach((d, i) => d.size(kApL[c][i] * .001 * sr + 4))); this.kd = 1 - exp(-TAU * 5200 / sr); this.ka = 1 - exp(-1 / (.05 * sr)); this.kr = 1 - exp(-1 / (.5 * sr)); this.kh = 1 - exp(-TAU * 70 / sr); this.clear(); }
    clear() { for (const q of this.gr) q.on = false; for (const d of this.ln) d.clear(); for (const a of this.ap) for (const d of a) d.clear(); this.lp.fill(0); this.hz.fill(0); this.ev = 0; this.wait = 0; this.first = true; this.used = false; }
    // fb 0..1 how long it lasts; T the SPEED in samples: one turn takes eight; bounce: up swells in sooner, down later; back: all of it backwards
    block(k, fb, T, bounce, back) { const sr = this.sr, rt = 1.6 * pow(13, fb), ms = .001 * sr; this.used = true; this.back = back; this.sw = .5 * pow(2, -clamp(bounce, -100, 100) / 55) * sr; this.hold = (.7 + 2.2 * fb) * sr; this.lift = 2 * pow(3 / rt, .35);
        this.ph += TAU * k / max(sr, 8 * T); if (this.ph > 1e5) this.ph -= 1e5; this.lfo += k / sr; const A = rollAt(this.ph, 0), B = rollAt(this.ph, 1);
        for (let i = 0; i < 8; i++) { const q = i & 1 ? B : A, side = i & 1 ? 1 : -1; this.t0[i] = this.t1[i]; this.a0[2 * i] = this.a1[2 * i]; this.a0[2 * i + 1] = this.a1[2 * i + 1]; this.gn[i] = pow(10, -3 * kLines[i] * .001 / rt); this.t1[i] = (kLines[i] + 2.4 * (q[0] + 1) * .5 + .7 * sin(TAU * (.23 + .071 * i) * this.lfo + i)) * ms;
            const p = clamp(side * kPan[i >> 1] + .8 * q[0], -1, 1), z = 1 + .4 * q[1]; this.a1[2 * i] = z * sqrt((1 - p) / 2); this.a1[2 * i + 1] = z * sqrt((1 + p) / 2); }
        if (this.first) { this.first = false; this.t0.set(this.t1); this.a0.set(this.a1); } }
    spawn() { let q = null; for (const g of this.gr) if (!g.on) { q = g; break; } if (!q) return; const sr = this.sr, len = (.24 + .2 * this.u()) * sr, R = this.sw + this.hold, at = this.u() * R, rev = this.back || this.u() < .72 || at < this.sw, p = this.u(), g = min(1, .15 + at / this.sw); q.on = true; q.age = 0; q.len = len; q.d = min(11.5 * sr - 2 * len, 2 + at); q.inc = rev ? 2 : 0; q.l = g * cos(p * PI / 2); q.r = g * sin(p * PI / 2); }
    run(h, f) {      // h: what was played; f: 0..1, how far we are through this block
        if (--this.wait <= 0) { this.spawn(); this.wait = .032 * this.sr; } let L = 0, R = 0; const { o, ln, lp, hz, gn, t0, t1, a0, a1, kd, kh } = this;
        for (const q of this.gr) if (q.on) { const w = sin(PI * q.age / q.len), v = w * w * h.at(q.d); L += v * q.l; R += v * q.r; q.d += q.inc; if (++q.age >= q.len) q.on = false; }
        for (let j = 0; j < 3; j++) { const a = this.ap[0][j], b = this.ap[1][j], za = a.at(kApL[0][j] * .001 * this.sr), zb = b.at(kApL[1][j] * .001 * this.sr), va = L - .62 * za, vb = R - .62 * zb; a.push(va); b.push(vb); L = za + .62 * va; R = zb + .62 * vb; }
        let sum = 0, x = 0, y = 0; for (let i = 0; i < 8; i++) { let v = ln[i].at(t0[i] + (t1[i] - t0[i]) * f); lp[i] += kd * (v - lp[i]); hz[i] += kh * (lp[i] - hz[i]); v = lp[i] - hz[i]; o[i] = gn[i] * v; sum += o[i]; x += v * (a0[2 * i] + (a1[2 * i] - a0[2 * i]) * f); y += v * (a0[2 * i + 1] + (a1[2 * i + 1] - a0[2 * i + 1]) * f); } sum *= .25;
        if (!fin(sum)) { this.clear(); this.out[0] = this.out[1] = 0; return; } for (let i = 0; i < 8; i++) ln[i].push((i & 1 ? R : L) * .5 + o[i] - sum); const e = .5 * (x * x + y * y); this.ev += (e > this.ev ? this.ka : this.kr) * (e - this.ev); const G = this.lift * (this.ev > 4e-3 ? pow(this.ev / 4e-3, -.33) : 1); this.out[0] = G * x; this.out[1] = G * y; }      // held at an even level, however much is played into it
    calm() { for (let i = 0; i < 8; i++) { if (abs(this.lp[i]) < 1e-150) this.lp[i] = 0; if (abs(this.hz[i]) < 1e-150) this.hz[i] = 0; } }
}
const kLead = .022;      // GAME and LEARN: the speed changes this long before the ball lands, so that a whole echo goes at one speed
class Echo {
    // for a picture: cur (the type sounding), dNow (the time now, samples), dNext xf (a new time crossfading in), w1 w2 w3 (wow and flutter, 0..2 pi), hm (which tape heads play, bits 1 2 4), rvS (Reverse, 0..1), gr[0..1].age/.len and gAt (reverse playback's two slices, samples),
    // nSince (samples since the last note began, -1 none yet), nCount (notes so far), gNow (what each bounce keeps), tNow (the time asked for, seconds): give these to a PingBall; rally.voice().p (the plan when play or rnd is on), rally.id, bq[0].t/.w/.n (BOUNCE: each landing, samples, loudness), duck.up duck.dn, onMix, fade
    constructor() {
        this.bq = two(() => ({ n: 0, t: new Float64Array(kBounces), w: new Float64Array(kBounces) })); this.hist = new Delay(); this.histR = new Delay(); this.histUsed = false; this.floorT = new FloorTone(); this.tapeT = new TapeTone(); this.flKey = 0; this.tap = two(() => new Delay()); this.tz = two(() => new Float64Array(5)); this.tapUsed = false; this.tapOn = this.tapAt = this.tapTo = this.swp = this.bkS = this.bkAt = this.bki = 0; this.tapX = 1; this.bk = two(() => ({ age: -1, len: 1 })); this.bLp = []; this.bHp = []; for (let k = 0; k < kBounces * 2; k++) { this.bLp.push(new Low2()); this.bHp.push(new OnePole()); } this.bOn = 0; this.bXf = 1; this.bT = -1; this.bR = 1;
        this.bbdFc = 0; this.sr = 48000; this.onMix = -1; this.fade = 1; this.dNow = 0; this.dNext = 0; this.xf = 1; this.fb = 0; this.tone = 0; this.wob = 0; this.mix = 0; this.w1 = 0; this.w2 = 0; this.w3 = 0; this.in = 0; this.satK = 3; this.panA = 1; this.turnA = 0; this.rvS = 0; this.cur = -1; this.flNow = 0; this.primed = false;
        this.nEnvF = 0; this.nEnvS = 0; this.nHold = 0; this.nSince = -1; this.nCount = 0; this.rally = new PingRally(); this.evOn = 0; this.evKey = -1; this.d = two(() => new Delay()); this.tilt = two(() => new Tilt()); this.lp = two(() => new Low2()); this.lp2 = two(() => new Low2()); this.hp = two(() => new OnePole()); this.duck = new Duck();
        this.spr = two(() => new Spring()); this.bLo = two(() => new OnePole()); this.tHi = two(() => new OnePole()); this.tBass = 1; this.tTreb = 1; this.tVerb = 0; this.tDry = 1; this.tIn = 1; this.tMic = 0; this.tOut = 1; this.tEcho = 1;
        this.gr = two(() => ({ age: -1, len: 1 })); this.gAt = 0; this.bOut = new Float64Array(2); this.gi = 0; this.x = new Float64Array(2); this.y = new Float64Array(2); this.xr = new Float64Array(2); this.hm = 1; this.gNow = 0; this.tNow = 0;
        this.even = new Even(); this.hopClear(); this.roll = new Roll(); this.rS = 0; this.pace = new Pace(20261228); this.gl = two(() => new Float32Array(16)); this.gm = 15; this.gp = 0; this.gT = this.gU = 0; this.gx = 1; this.gWait = 0; this.gS = 0; this.gUsed = false; this.tk = 0; this.ch = []; for (let i = 0; i < 8; i++) this.ch.push({ at: 0, k: 0, lev: 0, on: false }); this.hop = { i: 0, a: 0, b: 0, k: 0, on: false }; this.hc = null; this.hEnd = 0; this.lead_ = null;
        this.all = [this.duck]; for (const p of [this.tilt, this.lp, this.lp2, this.hp, this.spr, this.bLo, this.tHi]) this.all.push(p[0], p[1]); this.bAll = [...this.bLp, ...this.bHp]; }
    hopClear() { this.hT = this.hAt = this.hLen = 0; this.hG = 1; this.hS = 0; }      // the hop: hS 0 on the table, 1 the echoes fade (12 ms), 2 in the air
    bounces(q, T, r) { let t = 0, gap = T; q.n = 0;
        for (let k = 0; k < kBounces; k++) { t += gap; let w = k ? clamp((gap / this.sr - .012) / .03, 0, 1) : 1; w *= clamp((11.9 - t / this.sr) / 1.5, 0, 1) * min(1, (kBounces - k) / 8); if (w <= 0) break; q.t[k] = floor(t + .5); q.w[k] = w; q.n = k + 1; gap *= r; } }      // the ball comes to rest when the gaps get tiny; the oldest and the last ones ease out
    bAt(z, q, wo) { if (q >= z.n) return 0; const k = this.bkS; let h = k < 1 ? this.hist.at(max(1, z.t[q] + wo)) : 0; if (k > 0) h += k * (this.histR.at(z.t[q] - z.t[0] + 1) - h); return z.w[q] * h; }
    bounceClear() { for (let k = 0; k < kBounces; k++) for (let c = 0; c < 2; c++) { const j = 2 * k + c; this.bLp[j].from(this.lp[c]); this.bHp[j].a = this.hp[c].a; this.bHp[j].z = 0; } }
    prepare(sr) { this.sr = sr; this.duck.prepare(sr); this.hist.size(12 * sr); this.histR.size(12 * sr); this.roll.prepare(sr); this.even.prepare(sr); { let n = 16; while (n < 4.1 * sr) n *= 2; this.gl = two(() => new Float32Array(n)); this.gm = n - 1; } this.tapeT.prepare(sr); for (const x of this.tap) x.size(1.02 * sr); this.tkl = 1 - exp(-TAU * kMute / sr); this.tkh = 1 - exp(-TAU * 35 / sr); { const w = TAU * kThumpHz / sr, al = Math.sin(w) / (2 * 1.7), a0 = 1 + al; this.tb0 = al / a0; this.tb1 = -2 * Math.cos(w) / a0; this.tb2 = (1 - al) / a0; } this.rally.prepare(sr); for (const x of this.d) x.size(6.2 * sr);      // room for head 3 at three times a 2 s Time
        for (const t of this.tilt) t.prepare(sr); this.spr[0].prepare(sr, 37.3); this.spr[1].prepare(sr, 45.1); for (let c = 0; c < 2; c++) { this.bLo[c].set(140, sr); this.tHi[c].set(2600, sr); } this.reset(); }
    reset() { this.clear(); this.duck.clear(); this.cur = -1; this.onMix = -1; this.fade = 1; this.primed = false; }
    tapClear() { if (this.tapUsed) { this.tap[0].clear(); this.tap[1].clear(); this.tapUsed = false; } this.tz[0].fill(0); this.tz[1].fill(0); this.tapAt = 0; this.tapX = 1; }
    // the ball's next flight in GAME and LEARN: from this landing to the next real echo, of the newest note if it has one coming up on the other side
    follow(now, k0) { let best = null, old = null; const T = this.gx < 1 ? this.gU : this.gT; for (const c of this.ch) if (c.on && c.at > now + .45 * T) { if (!old || c.id > old.id) old = c; if ((c.k & 1) !== (k0 & 1) && (!best || c.id > best.id)) best = c; } const c = best || old, h = this.hop; h.i++; h.a = now; if (c) { h.b = c.at; h.k = c.k; h.on = true; this.hc = c; } else { h.on = false; this.hc = null; this.hEnd = now; } }
    planClear() { if (this.gUsed) { this.gl[0].fill(0); this.gl[1].fill(0); this.gUsed = false; } this.gS = 0; this.gT = 0; this.gx = 1; this.gWait = 0; for (const c of this.ch) c.on = false; if (this.hop.on) { this.hop.on = false; this.hop.i++; this.hop.a = this.tk; } this.hc = null; this.pace.reset(); }
    clear() { this.planClear(); this.hopClear(); this.even.clear(); if (this.roll.used) this.roll.clear(); this.rS = 0; this.tapClear(); this.floorT.clear(); this.tapeT.clear(); this.bkS = this.bkAt = 0; this.bk[0].age = this.bk[1].age = -1; if (this.histUsed) { this.hist.clear(); this.histR.clear(); this.histUsed = false; } this.bOn = 0; this.bXf = 1; this.bT = -1; this.rally.clear(); this.evOn = 0; this.evKey = -1; this.gAt = 0; this.xf = 1; this.in = 0;
        for (let c = 0; c < 2; c++) { this.d[c].clear(); this.tilt[c].clear(); this.lp[c].clear(); this.lp2[c].clear(); this.hp[c].z = 0; this.gr[c].age = -1; this.spr[c].clear(); this.bLo[c].z = this.tHi[c].z = 0; } }
    setType(t) { this.cur = t; this.clear(); this.bbdFc = 0; this.flNow = this.flKey = 0; for (let c = 0; c < 2; c++) { const hz = t === kPing ? kToneHz[0] : 1200; this.tilt[c].p0.set(hz, this.sr); this.tilt[c].p1.set(hz, this.sr); this.lp[c].set(t === kPing ? fTop[0] : eTop[t], .62, this.sr); this.lp2[c].set(t === kAnalog ? 3200 : 18000, .6, this.sr); this.hp[c].set(eLow[t], this.sr); } }
    color(c, x) {      // what one trip through this kind of delay does to the sound
        const cur = this.cur; if (cur !== kDigital) x = this.lp[c].run(x); if (cur === kAnalog) x = this.lp2[c].run(x);
        x = this.hp[c].hp(x);
        if (cur === kAnalog || cur === kTape || cur === kSlap) { const g = cur === kAnalog ? 1.3 : cur === kTape ? 1.1 + .08 * this.satK : 1.1; x = tanh(g * x) / g; }      // the tape squashes harder the more it is driven
        return x; }
    plan(s, target, g) { pingPlan(this.rally.spare, clamp(s.play, 0, 3), !!s.rnd, target / this.sr, s.play === kPlayDrop ? 1 : bounceRatio(s.bounce), g, s.drop, this.rally.dice); }
    process(l, r, n, s) {
        const on = !!s.on, sr = this.sr, duck = this.duck, d = this.d, tp = s.tp, x = this.x, y = this.y, xr = this.xr, gr = this.gr, bq = this.bq, hist = this.hist, rally = this.rally, nc = r ? 2 : 1;
        if (this.onMix < 0) this.onMix = on ? 1 : 0;
        if (!on && this.onMix <= 0) return;      // off: untouched
        const want = clamp(s.type, 0, kNumEchoes - 1);
        if (on && this.onMix <= 0) { this.primed = false; this.cur = -1; this.fade = 1; duck.clear(); }
        if (this.cur < 0) this.setType(want);
        const kOn = 1 / (.012 * sr), kf = 1 / (.02 * sr), kx = 1 / (.04 * sr), kg = 1 - exp(-1 / (.12 * sr)), nFu = 1 - exp(-1 / (.001 * sr)), nFd = 1 - exp(-1 / (.01 * sr)), nSu = 1 - exp(-1 / (.025 * sr)), nSd = 1 - exp(-1 / (.06 * sr)), r2 = sqrt(2), r3 = sqrt(3);
        for (let i0 = 0; i0 < n; i0 += 16) {
            const k = min(16, n - i0), kb = this.primed ? 1 - exp(-k / (.04 * sr)) : 1, cur = this.cur, end = i0 + k;
            const target = (s.synced ? clamp(s.time, 20, 4000) : cur === kSlap ? slapMs(s.time) : clamp(s.time, 20, 2000)) * .001 * sr; this.tNow = target / sr;
            duck.block(k, s.touch, kb); this.fb += kb * (clamp(s.rpt, 0, 100) / 100 * .95 - this.fb); this.tone += kb * (clamp(s.tone, 0, 10) / 5 - 1 - this.tone); this.wob += kb * ((cur === kAnalog ? .16 : clamp(s.wob, 0, 100) / 100) - this.wob); this.mix += kb * (clamp(s.mix, 0, 100) / 100 - this.mix);      // the analog's chips: a little built-in wander
            if (!this.primed) { this.dNow = this.dNext = target; this.primed = true; }
            if (cur === kAnalog) {      // bucket-brigade chips: a longer delay means a slower clock, so fewer highs get through (5.2 kHz at 120 ms down to about 1.6 kHz near a second)
                const fc = clamp(5200 * pow(120 / max(20, this.dNow * 1000 / sr), .5), 1600, 5200);
                if (abs(fc / max(1, this.bbdFc) - 1) > .02) { this.bbdFc = fc; for (let c = 0; c < 2; c++) { this.lp[c].set(fc, .62, sr); this.lp2[c].set(fc * 1.35, .6, sr); } } }
            const fl = clamp(s.floor, 0, 2), fkey = fl + (s.tape ? 4 : 0); if (cur === kPing && fkey !== this.flKey) { this.flKey = fkey; this.flNow = fl; const top = min(fTop[fl], s.tape ? 5500 : 1e5); for (let c = 0; c < 2; c++) { this.lp[c].set(top, .62, sr); this.tilt[c].p0.set(kToneHz[fl], sr); this.tilt[c].p1.set(kToneHz[fl], sr); } for (const q of this.bLp) q.set(top, .62, sr); }      // the floor: tile keeps more of its highs and rings a little longer, carpet fewer and dies sooner
            const glide = cur === kAnalog || cur === kTape || cur === kSlap, g = this.gNow = cur === kSlap ? .3 * this.fb : cur === kPing ? min(.985, sqrt(this.fb) * fK[this.flNow]) : this.fb;
            this.tilt[0].set(cur === kPing ? this.tone * (this.tone > 0 ? kToneUp : kToneDn)[this.flNow] : this.tone); this.tilt[1].lo = this.tilt[0].lo; this.tilt[1].hi = this.tilt[0].hi;
            this.panA += kb * (clamp(s.pan, 0, 100) / 100 - this.panA); const pc = cos((1 - this.panA) * PI / 4), ps = sin((1 - this.panA) * PI / 4);      // equal-power blend of each side into the other
            this.turnA += kb * (clamp(s.turn, -100, 100) / 100 - this.turnA); const tnL = 1 - .85 * max(0, this.turnA), tnR = 1 - .85 * max(0, -this.turnA);      // PAN: the far side fades, never quite away
            const wet = min(1, 2 * this.mix), dry = s.only ? 0 : min(1, 2 - 2 * this.mix);      // up to half way, the guitar stays at full level
            if (this.wob < 1e-4) this.wob = 0; const wob = this.wob;
            const tr = cur === kTape, re = tr && tp.mode >= 0, md = clamp(tp.mode, 0, 11);      // the tape runs its reversed playback so the Reverse key can fade across to it; the RE301 panel is in charge of the tape
            if (re) { const sens = tp.sel === 0 ? 3.16 : tp.sel === 1 ? .316 : 1;      // the Mic input is the hottest, P.A. the quietest
                this.tIn += kb * ((tp.normal ? 0 : pow(clamp(tp.inst, 0, 10) / 5, 1.5) * sens) - this.tIn); this.tMic += kb * (clamp(tp.mic, 0, 10) / 10 - this.tMic);
                this.tDry += kb * ((tp.cancel ? 0 : pow(clamp(tp.pa, 0, 10) / 5, 1.5)) - this.tDry); this.tBass += kb * (recDB(tp.bass) - this.tBass); this.tTreb += kb * (recDB(tp.treble) - this.tTreb);
                this.tVerb += kb * ((tapeModeVerb(md) ? clamp(tp.verb, 0, 10) / 10 : 0) - this.tVerb); this.tOut += kb * ((tp.level === 0 ? 1 : tp.level === 1 ? .5 : .25) - this.tOut); this.tEcho += kb * ((md === 11 ? 0 : 1) - this.tEcho); }
            const hm = this.hm = tr ? headMask(re ? tapeModeHeads(md) : s.heads) : 1, nh = (hm & 1) + (hm >> 1 & 1) + (hm >> 2 & 1), outK = sqrt(nh); this.satK += kb * (clamp(s.sat, 0, 10) - this.satK); const gd = pow(6, this.satK / 10), gdn = pow(gd, .75);
            const ev = cur === kPing && (s.play > 0 || !!s.rnd);
            if (ev) { const key = s.play * 2 + (s.rnd ? 1 : 0); if (key !== this.evKey) { this.evKey = key; this.plan(s, target, g); rally.start(false); } } else if (this.evOn <= 0 && this.evKey >= 0) { this.evKey = -1; rally.clear(); }      // a key pressed: what is still sounding finishes as it was
            if (ev || this.evOn > 0) rally.block(k, fTop[this.flNow], 1);
            const roll = cur === kPing && !!s.roll && !ev, bn = cur === kPing && !ev && !roll && !s.hop && abs(s.bounce) >= .5, pl = cur === kPing && !ev && !roll && !bn && !!(s.game || s.learn);
            if (roll || this.rS > 0) this.roll.block(k, clamp(s.rpt, 0, 100) / 100, target, s.hop ? 0 : s.bounce, !!s.back);
            if (pl && this.gT <= 0) { this.gT = this.gU = target; this.gx = 1; this.gWait = target; } else if (!pl && this.gS <= 0 && this.gT > 0) this.planClear(); const nT = pl ? this.gx < 1 ? this.gU : this.gT : target; if (pl) this.tNow = nT / sr;
            const pads = cur === kPing && !!s.pads && !ev && !bn && !roll;      // BOUNCE away from the middle: the ball goes straight up and down, and no paddle meets it
            if (cur === kPing) { this.floorT.set(this.flNow, sr, kb); const w = clamp(kTap * nT, 1, 1.01 * sr); if (this.tapAt <= 0) { this.tapAt = this.tapTo = w; this.tapX = 1; } else if (this.tapX >= 1 && abs(w - this.tapAt) > .5) { this.tapTo = w; this.tapX = 0; } }
            const even = this.even, hopping = !!s.hop && (roll || pl), hopA = hopping ? hopAir(s.hop, target / sr, !!(s.snap == null ? s.synced : s.snap)) * sr : 0; if (cur === kPing) even.block(k, !!s.even, this.mix, s.share == null ? 1 : s.share); if (!hopping && this.hS) { this.hS = 0; this.hT = 0; }
            if (bn || this.bOn > 0) { if (this.bOn <= 0) { this.bounceClear(); this.bT = -1; this.bXf = 1; }
                const br = bn ? bounceRatio(s.bounce) : this.bR;
                if (this.bT < 0) { this.bounces(bq[0], target, br); this.bT = target; this.bR = br; }
                else if (this.bXf >= 1 && (abs(target - this.bT) > .5 || br !== this.bR)) { this.bounces(bq[1], target, br); this.bT = target; this.bR = br; this.bXf = 0; } }      // a new Speed or Bounce: crossfade to the new places
            for (let i = i0; i < end; i++) {
                this.fade = clamp(this.fade + (want === cur ? kf : -kf), 0, 1); this.onMix = clamp(this.onMix + (on ? kOn : -kOn), 0, 1);
                if (this.hS === 2) {      // in the air: the playing goes on, everything else waits
                    if (++this.hAt >= this.hLen) { this.hS = 0; this.hT = 0; this.hAt = 0; } const v = abs(.5 * (l[i] + (r ? r[i] : l[i]))); this.nEnvF += (v - this.nEnvF) * (v > this.nEnvF ? nFu : nFd); this.nEnvS += (v - this.nEnvS) * (v > this.nEnvS ? nSu : nSd); if (this.nSince >= 0) this.nSince += 1; if (this.nHold > 0) this.nHold -= 1; else if (this.nEnvF > .008 && this.nEnvF > 1.8 * this.nEnvS + .004) { this.nSince = 0; this.nCount += 1; this.nHold = .09 * sr; }
                    for (let c = 0; c < nc; c++) { const io = c ? r : l; io[i] = s.only ? 0 : io[i] * (1 + this.onMix * (dry - 1)); } continue; }
                this.hT += 1; if (hopping && this.hS === 0) { const h = this.hop; if (this.hT >= max(hopA, .3 * sr) && (roll || h.on && this.tk - h.a >= min(.12 * sr, .35 * (h.b - h.a)) && this.tk - h.a < .5 * (h.b - h.a))) this.hS = 1; }      // from the table: just after a landing
                this.hG = clamp(this.hG + (this.hS === 1 ? -1 : 1) / (.012 * sr), 0, 1); if (this.hS === 1 && this.hG <= 0) { this.hS = 2; this.hAt = 0; this.hLen = hopA; }
                this.w1 = wrap(this.w1 + TAU * .7 / sr); this.w2 = wrap(this.w2 + TAU * 1.13 / sr); this.w3 = wrap(this.w3 + TAU * 6.3 / sr);
                const wo = wob ? wob * sr * (.0016 * (1 + .6 * sin(this.w1) + .4 * sin(this.w2)) + .00006 * sin(this.w3)) : 0;
                if (glide) { this.dNow += kg * (target - this.dNow); this.dNext = this.dNow; this.xf = 1; }      // tape-style: the pitch bends as the time moves
                else if (this.xf >= 1) { if (this.dNext !== this.dNow) this.dNow = this.dNext; if (abs(target - this.dNow) > .5) { this.dNext = target; this.xf = 0; } }      // clean: crossfade to the new time
                else this.xf = min(1, this.xf + kx);
                x[0] = l[i]; x[1] = r ? r[i] : l[i];
                this.rvS += (s.rev ? 1 : 0) - this.rvS > 0 ? min(kx, 1 - this.rvS) : -min(kx, this.rvS); const rvS = this.rvS, dNow = this.dNow;      // the Reverse key fades over 40 ms
                if (cur === kReverse || tr) {
                    if (this.gAt <= 0) { const q = gr[this.gi ^= 1]; q.len = tr ? dNow : this.dNext; q.age = 0; this.gAt = q.len; } this.gAt -= 1; y[0] = y[1] = 0;
                    for (let j = 0; j < 2; j++) { const q = gr[j]; if (q.age < 0) continue; const e = min(.03 * sr, q.len * .5);
                        if (!tr || rvS > 0) { const wa = sin(min(min(1, q.age / e), (q.len + e - q.age) / e) * PI / 2);
                            for (let c = 0; c < 2; c++) if (!tr) y[c] += wa * d[c].at(2 * q.age + 1 + wo);
                                else for (let h = 0; h < 3; h++) if (hm >> h & 1) y[c] += wa * d[c].at(clamp(h * dNow + 2 * q.age + 1 + wo * (h === 0 ? 1 : h === 1 ? r2 : r3), 1, 6.15 * sr)) / nh; }      // reversed, each head one more Time down the tape
                        if (++q.age > q.len + e) q.age = -1; }
                }
                if (tr) for (let c = 0; c < 2; c++) { let a = 0; if (rvS < 1) for (let h = 0; h < 3; h++) if (hm >> h & 1) a += d[c].at(clamp((h + 1) * dNow + wo * (h === 0 ? 1 : h === 1 ? r2 : r3), 1, 6.15 * sr)); y[c] = rvS * y[c] + (1 - rvS) * a / nh; }      // each playback head further down the loop
                else if (cur !== kReverse) for (let c = 0; c < 2; c++) { let a = d[c].at(max(1, dNow + wo)); if (this.xf < 1) a += this.xf * (d[c].at(max(1, this.dNext + wo)) - a); y[c] = a; }
                if (pl || this.gS > 0) { this.gS = clamp(this.gS + (pl ? kx : -kx), 0, 1); const p = this.gp; for (let c = 0; c < 2; c++) { const b = this.gl[c], v = b[p]; b[p] = 0; y[c] += this.gS * (v - y[c]); } this.gUsed = true; }
                if (cur === kPing) {      // REVERSE (Keith, Dec 28): every echo is played backwards. Half a bounce of sound is turned around, starting afresh with each note, so it swells up and its attack comes just as the ball lands
                    this.bkS = clamp(this.bkS + (s.back ? kx : -kx), 0, 1); let v = 0; const bk = this.bk;
                    if (this.bkS > 0) { if (this.bkAt <= 0) { for (let j = 0; j < 2; j++) if (bk[j].age >= 0) bk[j].len = min(bk[j].len, bk[j].age); const q = bk[this.bki ^= 1]; q.len = max(.02 * sr, .5 * (pl ? this.gx < 1 ? this.gU : this.gT : target)); q.age = 0; this.bkAt = q.len; } this.bkAt -= 1;
                        for (let j = 0; j < 2; j++) { const q = bk[j]; if (q.age < 0) continue; const ed = min(.012 * sr, q.len * .5); if (q.age >= q.len + ed) { q.age = -1; continue; } v += sin(min(min(1, q.age / ed), (q.len + ed - q.age) / ed) * PI / 2) * hist.at(min(11.9 * sr, 2 * q.age + 1)); ++q.age; } }
                    else { bk[0].age = bk[1].age = -1; this.bkAt = 0; }
                    this.histR.push(v); y[0] += this.bkS * v; }
                y[0] = this.color(0, y[0]); y[1] = this.color(1, y[1]);
                if (!fin(y[0] + y[1])) { this.clear(); y[0] = y[1] = 0; }
                this.in = min(1, this.in + 2 * kf); x[0] *= this.in; x[1] *= this.in;      // starts smoothly
                duck.run(x[0], x[1]); const mIn = .5 * (x[0] + x[1]); x[0] *= duck.up * this.hG; x[1] *= duck.up * this.hG; xr[0] = x[0]; xr[1] = x[1];
                if (tr) for (let c = 0; c < 2; c++) { let v = xr[c];
                    if (re) { v *= this.tIn; const m = this.tMic; if (m > 0) { const q = 1 + 7 * m; v = (1 - m) * v + m * tanh(q * v) / pow(q, .55); } }      // Instrument Volume and the input switch set the record level; Mic Volume adds the preamp's grit
                    xr[c] = tanh(gd * v) / gdn; }      // the record head: driven harder, the tape saturates
                if (cur === kPing) { const m = .5 * (x[0] + x[1]), v = abs(mIn); this.nEnvF += (v - this.nEnvF) * (v > this.nEnvF ? nFu : nFd); this.nEnvS += (v - this.nEnvS) * (v > this.nEnvS ? nSu : nSd);      // a note starts: the quick follower jumps well above the slow one
                    if (this.nSince >= 0) this.nSince += 1; if (this.nHold > 0) this.nHold -= 1; else if (this.nEnvF > .008 && this.nEnvF > 1.8 * this.nEnvS + .004) { const gap = this.tk - (this.nAt || -1e9); this.nAt = this.tk; this.nSince = 0; this.nCount += 1; this.nHold = .09 * sr; this.bkAt = 0;
                        if (pl) { if (this.gx < 1) { this.gx = 1; this.gT = this.gU; } const T = this.gT; if (gap > 1.5 * T) this.gWait = T - kLead * sr; else if (this.gWait < .05 * sr) this.gWait = .06 * sr; let c = this.ch[0]; for (const q of this.ch) { if (!q.on) { c = q; break; } if (q.id < c.id) c = q; } c.on = true; c.id = this.nCount; c.at = this.tk + T; c.k = 1; c.lev = 1; if (!this.hop.on) { this.hc = c; const h = this.hop; h.i++; h.a = this.tk; h.b = c.at; h.k = 1; h.on = true; } } if (ev) { this.plan(s, target, g); rally.start(true); rally.block(end - i, fTop[this.flNow], 1); } }
                    if (ev || this.evOn > 0) { this.evOn = clamp(this.evOn + (ev ? kx : -kx), 0, 1); rally.run(m, hist, wo); }
                    if (bn || this.bOn > 0) {      // from the last bounce back to the first: each trip dulls it a little more and swaps sides, as the loop does
                        this.bOn = clamp(this.bOn + (bn ? kx : -kx), 0, 1); let a = 0, b = 0; const b0 = bq[0], b1 = bq[1], bXf = this.bXf;
                        for (let q = max(b0.n, bXf < 1 ? b1.n : 0) - 1; q >= 0; q--) { let u = this.bAt(b0, q, wo); if (bXf < 1) u += bXf * (this.bAt(b1, q, wo) - u);
                            const j = 2 * q, na = this.bHp[j].hp(this.bLp[j].run(u + g * b)); b = this.bHp[j + 1].hp(this.bLp[j + 1].run(g * a)); a = na; }
                        if (bXf < 1) { this.bXf = min(1, bXf + kx); if (this.bXf >= 1) { bq[0] = b1; bq[1] = b0; } }
                        if (!fin(a + b)) { this.bounceClear(); a = b = 0; }
                        this.bOut[0] = a; this.bOut[1] = b; }
                    hist.push(m); this.histUsed = true; d[0].push((1 - this.bkS) * m + g * y[1]); d[1].push(g * y[0]);      // left, right, left...
                    if (pl || this.gS > 0) {      // GAME and LEARN write each echo ahead, to the moment it will be heard, so a change of speed never cuts or doubles one
                        if (pl) { if (--this.gWait <= 0) { const T = clamp(s.lead ? s.lead.gx < 1 ? s.lead.gU : s.lead.gT || target : s.game ? this.pace.next(target, !!s.synced, target > .45 * sr ? 0 : 1) : target, .045 * sr, 4 * sr); if (abs(T - (this.gx < 1 ? this.gU : this.gT)) > 1) { if (this.gx < 1) this.gT = this.gU; this.gU = T; this.gx = 0; } this.gWait = T; }
                            for (const c of this.ch) if (c.on && this.tk >= c.at) { const k0 = c.k, was = this.hc === c; c.lev *= g; if (c.lev < kFade * 1.0001) c.on = false; else { c.at += this.gx < 1 ? this.gU : this.gT; c.k++; } if (was) this.follow(this.tk, k0); } }
                        const M = this.gm, p = this.gp, a = (1 - this.bkS) * m + g * y[1], b = g * y[0], t0 = p + round(this.gT) & M, A = this.gl[0], B = this.gl[1];
                        if (this.gx < 1) { const t1 = p + round(this.gU) & M, z = this.gx; A[t0] += (1 - z) * a; B[t0] += (1 - z) * b; A[t1] += z * a; B[t1] += z * b; this.gx += 1 / (.008 * sr); if (this.gx >= 1) { this.gx = 1; this.gT = this.gU; } } else { A[t0] += a; B[t0] += b; }
                        this.gp = p + 1 & M; }
                    this.tk++;
                    if (roll || this.rS > 0) { this.rS = clamp(this.rS + (roll ? kx : -1 / (.4 * sr)), 0, 1); this.roll.run(hist, (i - i0 + 1) / k); if (this.rS <= 0) this.roll.clear(); }
                    if (this.bOn > 0) for (let c = 0; c < 2; c++) y[c] += this.bOn * (this.bOut[c] - y[c]);
                    if (this.evOn > 0) { y[0] += this.evOn * (rally.outL - y[0]); y[1] += this.evOn * (rally.outR - y[1]); }
                    if (this.rS > 0) { y[0] += this.rS * (this.roll.out[0] - y[0]); y[1] += this.rS * (this.roll.out[1] - y[1]); }
                    this.swp = clamp(this.swp + (s.serve ? kOn : -kOn), 0, 1);
                    if (!r) y[0] += y[1]; else { const w = this.swp; if (w > 0) { const q = y[1] - y[0]; y[0] += w * q; y[1] -= w * q; } const a = y[0], b = y[1]; y[0] = tnL * (pc * a + ps * b); y[1] = tnR * (pc * b + ps * a); } }      // Pan Amount: less than 100% lets each bounce be heard on the other side too
                else { d[0].push(xr[0] + g * y[0]); d[1].push(xr[1] + g * y[1]); }
                const e = this.fade * this.onMix, om = this.onMix;
                if (cur === kPing) { this.tapeT.tick(!!s.tape, kf); if (pads || this.tapOn > 0) { this.tapOn = clamp(this.tapOn + (pads ? kf : -kf), 0, 1); if (this.tapX < 1) { this.tapX = min(1, this.tapX + kf); if (this.tapX >= 1) this.tapAt = this.tapTo; } } else if (this.tapUsed) this.tapClear(); }
                let e0 = 0, e1 = 0; if (cur === kPing) even.dry(l[i], r ? r[i] : l[i]);
                for (let c = 0; c < nc; c++) { const io = c ? r : l;
                    if (cur === kPing) { let w = this.tapeT.run(c, this.tilt[c].run(this.floorT.run(c, y[c]))) * duck.dn;
                        if (this.tapOn > 0) { const tp1 = this.tap[c], z = this.tz[c]; let u = tp1.at(max(1, this.tapAt || 1)); if (this.tapX < 1) u += this.tapX * (tp1.at(max(1, this.tapTo)) - u); tp1.push(w); this.tapUsed = true; z[0] += this.tkl * (u - z[0]); z[1] += this.tkl * (z[0] - z[1]); z[2] += this.tkh * (z[1] - z[2]); const q = abs(u), th = this.tb0 * q + z[3]; z[3] = z[4] - this.tb1 * th; z[4] = -this.tb0 * q - this.tb2 * th; if (!fin(z[0] + z[1] + z[2] + z[3] + z[4])) z.fill(0); w += this.tapOn * (kSoft * (z[1] - z[2]) + kThump * th); }
                        w = even.low(c, w); if (c) e1 = w; else { e0 = w; if (!r) e1 = w; } io[i] = (s.only ? 0 : io[i] * (1 + om * (dry - 1))) + e * wet * even.g * this.hG * w; continue; }
                    if (re) {      // echoes and spring reverb together, through Bass and Treble; From P.A. Volume is the dry guitar; H/M/L the level out
                        const w = y[c] * this.tEcho, v = this.tVerb > 0 ? this.spr[c].run(.5 * (xr[c] + w), .72, 0) : 0; let m = wet * outK * w + 1.6 * this.tVerb * v;
                        m += (this.tBass - 1) * this.bLo[c].lp(m); m += (this.tTreb - 1) * this.tHi[c].hp(m); m *= duck.dn; io[i] = (1 + om * (this.tOut - 1)) * (io[i] * (1 + om * (this.tDry - 1)) + e * m); }
                    else io[i] = io[i] * (1 + om * (dry - 1)) + e * wet * outK * this.tilt[c].run(y[c]) * duck.dn; }
                if (cur === kPing) even.wet(e0, e1);
            }
            if (want !== cur && this.fade <= 0) { this.setType(want); this.primed = false; }
        }
        this.floorT.calm(); this.tapeT.calm(); this.roll.calm(); for (const z of this.tz) for (let i = 0; i < 5; i++) if (abs(z[i]) < 1e-150) z[i] = 0; for (let i = 0; i < this.all.length; i++) this.all[i].calm(); if (this.bOn > 0) for (let i = 0; i < this.bAll.length; i++) this.bAll[i].calm();
        if (this.nEnvF < 1e-150) this.nEnvF = 0; if (this.nEnvS < 1e-150) this.nEnvS = 0;
    }
}

// the ping-pong's whole table (Keith, Dec 28): two whole delays, Red and Blue, each with its own settings; Blue is served from the other end. It is the Moonplatter page's ping-voice.js. s: { on, red, blue, serve, pads, dbl, game, learn, roll, lock } (red and blue: echoSet), or a plain echoSet
class Pong {
    constructor() { this.a = new Echo(); this.b = new Echo(); this.ln = new Learn(); this.dg = 0; this.dry = 1; this.wet = 1; this.heard = 0; this.was = false; this.size(128); }
    size(n) { this.x = new Float32Array(n); this.al = new Float32Array(n); this.ar = new Float32Array(n); this.bl = new Float32Array(n); this.br = new Float32Array(n); }
    prepare(sr) { this.sr = sr; this.a.prepare(sr); this.b.prepare(sr); this.ln.prepare(sr); } reset() { for (const e of [this.a, this.b]) { e.reset(); e.nSince = -1; } this.was = false; }
    side(e, l, r, n, s, flip, m, lead) { l.set(this.x.subarray(0, n)); r.set(this.x.subarray(0, n)); e.process(l, r, n, Object.assign({}, s, { only: true, serve: m.serve !== flip, pads: m.pads, game: m.game, learn: m.learn, roll: m.roll, lead })); }
    process(l, r, n, s) { if (!s.red) return this.a.process(l, r, n, s); if (this.x.length < n) this.size(n); const { a, b, x, ln, sr } = this, kf = 1 / (.012 * sr), kw = 1 / (.02 * sr); for (let i = 0; i < n; i++) x[i] = r ? (l[i] + r[i]) / 2 : l[i];
        if (s.dbl && this.dg <= 0) { b.reset(); b.nSince = -1; } const two = s.dbl || this.dg > 0; this.side(a, this.al, this.ar, n, s.red, false, s); if (two) this.side(b, this.bl, this.br, n, s.blue, true, s, s.lock ? a : null);
        if (s.learn) { if (!this.was) ln.reset(); ln.run(x, n); if (a.nCount !== this.heard) { this.heard = a.nCount; if (a.nSince >= 0) ln.hit(ln.t - a.nSince); } } this.was = !!s.learn;
        const dry = min(1, 2 - s.red.mix / 50), on = s.on === false || s.on === 0 ? 0 : 1; for (let i = 0; i < n; i++) { this.dg = s.dbl ? min(1, this.dg + kf) : max(0, this.dg - kf); this.dry += kw * (dry - this.dry); this.wet += kw * (on - this.wet); const w = this.wet, d = 1 + w * (this.dry - 1); l[i] = d * x[i] + w * (this.al[i] + (two ? this.dg * this.bl[i] : 0)); if (r) r[i] = d * x[i] + w * (this.ar[i] + (two ? this.dg * this.br[i] : 0)); } }
    // for the picture: when each note began, the players' own clocks, the hops and the roll, so the balls land exactly with the echoes
    news(dbl) { const { a, b, sr } = this, hop = e => ({ i: e.hop.i, a: e.hop.a / sr, b: e.hop.b / sr, k: e.hop.k, on: e.hop.on }), up = e => e.hS === 2 && e.hLen > 0 ? Math.max(1e-4, e.hAt / e.hLen) : 0; return { since: a.nSince < 0 ? -1 : a.nSince / sr, count: a.nCount, T: a.tNow, g: a.gNow, since2: dbl && b.nSince >= 0 ? b.nSince / sr : -1, count2: b.nCount, g2: b.gNow, clk: a.tk / sr, clk2: b.tk / sr, hop: hop(a), hop2: hop(b), ph: a.roll.ph, ph2: b.roll.ph, up: [up(a), up(b)], air: [a.hLen / sr, b.hLen / sr], bpm: this.was ? this.ln.bpm : 0 }; } }

// ---------- LEARN (Keith, Dec 28): the tempo of what is being played. Four even hits are enough; for a whole band, the app's own beat finder (src/beat.h) listens a few seconds ----------
class Onset {
    prepare(fs) { const N = 512; this.D = max(1, round(fs / 11025)); const sr = fs / this.D; this.hop = round(sr / 100); this.rate = sr / this.hop; this.dn = this.at = this.fill = 0; this.sum = 0; this.warm = false; this.ring = new Float32Array(N); this.win = new Float32Array(N); this.rev = new Int32Array(N); this.tr = new Float32Array(N / 2); this.ti = new Float32Array(N / 2); this.zr = new Float32Array(N); this.zi = new Float32Array(N); this.prev = new Float64Array(24); this.val = 0;
        for (let i = 0; i < N; i++) { this.win[i] = .5 - .5 * cos(TAU * i / N); let r = 0; for (let b = 0; b < 9; b++) r |= (i >> b & 1) << 8 - b; this.rev[i] = r; } for (let i = 0; i < N / 2; i++) { this.tr[i] = cos(TAU * i / N); this.ti[i] = -sin(TAU * i / N); }
        const e = this.edge = new Int32Array(25); for (let b = 0; b <= 24; b++) e[b] = max(b + 1, round(40 * pow(120, b / 24) / (sr / N))); for (let b = 1; b <= 24; b++) e[b] = min(N / 2, max(e[b], e[b - 1] + 1)); }
    push(x) { this.sum += x; if (++this.dn < this.D) return false; const N = 512, { ring, win, rev, tr, ti, zr, zi } = this; this.dn = 0; ring[this.at] = this.sum / this.D; this.sum = 0; this.at = this.at + 1 & N - 1; if (++this.fill < this.hop) return false; this.fill = 0;
        for (let i = 0; i < N; i++) { zr[rev[i]] = ring[this.at + i & N - 1] * win[i]; zi[rev[i]] = 0; }
        for (let len = 2; len <= N; len *= 2) { const h = len / 2, st = N / len; for (let i = 0; i < N; i += len) for (let j = 0; j < h; j++) { const a = i + j, b = a + h, c = tr[j * st], s = ti[j * st], vr = zr[b] * c - zi[b] * s, vi = zr[b] * s + zi[b] * c; zr[b] = zr[a] - vr; zi[b] = zi[a] - vi; zr[a] += vr; zi[a] += vi; } }
        let v = 0; const e = this.edge; for (let b = 0; b < 24; b++) { let q = 0; for (let i = e[b]; i < e[b + 1]; i++) q += zr[i] * zr[i] + zi[i] * zi[i]; const l = Math.log1p(30 * sqrt(q / (e[b + 1] - e[b]))); v += this.warm ? max(0, l - this.prev[b]) : 0; this.prev[b] = l; } this.warm = true; this.val = v; return true; } }
class Learn {
    prepare(fs) { this.fs = fs; this.o = new Onset(); this.o.prepare(fs); this.ring = new Float32Array(900); this.e = new Float32Array(900); this.d = new Float32Array(900); this.a = new Float64Array(901); this.b = new Float64Array(901); this.r = new Float64Array(620); this.reset(); }
    reset() { this.w = this.have = this.since = this.odd = 0; this.bpm = 0; this.hits = []; this.t = 0; this.even = -1e9; }
    near(b) { const c = this.bpm; if (c > 0) { while (b > 1.42 * c) b /= 2; while (b < c / 1.42) b *= 2; } while (b < 62) b *= 2; while (b > 176) b /= 2; return b; }
    // a note began
    hit(t) { const h = this.hits; if (h.length && t - h[h.length - 1] > 2.2 * this.fs) h.length = 0; h.push(t); if (h.length > 5) h.shift(); if (h.length < 4) return; const n = h.length, a = [h[n - 1] - h[n - 2], h[n - 2] - h[n - 3], h[n - 3] - h[n - 4]], m = (a[0] + a[1] + a[2]) / 3; if (a.some(v => abs(v / m - 1) > .09)) return; this.even = t; const b = 60 * this.fs / m; this.set(m > 1.0 * this.fs ? b * 2 : this.near(b), 1); }
    set(b, now) { const c = this.bpm; if (c > 0 && abs(b / c - 1) < .008) return; if (c > 0 && !now && abs(log(b / c)) > .05) { if (++this.odd < 3) return; } this.odd = 0; this.bpm = c > 0 && abs(log(b / c)) < .05 ? c + (b - c) * .5 : b; }
    run(x, n) { for (let i = 0; i < n; i++) if (this.o.push(x[i])) { this.ring[this.w] = this.o.val; this.w = (this.w + 1) % 900; this.have = min(this.have + 1, 900); if (++this.since >= 50) { this.since = 0; this.look(); } } this.t += n; }
    look() { const n = this.have, rate = this.o.rate; if (n < 400 || this.t - this.even < 3 * this.fs) return; const { e, a, b, d, r } = this; let av = 0; for (let i = 0; i < n; i++) av += e[i] = this.ring[(this.w - n + i + 900) % 900]; if (av / n < .02) return;
        const w = trunc(.5 * rate), W = trunc(4 * rate); a[0] = b[0] = 0; for (let i = 0; i < n; i++) a[i + 1] = a[i] + e[i]; for (let i = 0; i < n; i++) { const p = max(0, i - w), q = min(n, i + w + 1); d[i] = max(0, e[i] - (a[q] - a[p]) / (q - p)); } for (let i = 0; i < n; i++) b[i + 1] = b[i] + d[i] * d[i]; for (let i = 0; i < n; i++) { const p = max(0, i - W), q = min(n, i + W + 1); e[i] = d[i] / max(.25, sqrt((b[q] - b[p]) / (q - p))); }
        const lo = trunc(rate * 60 / 210), hi = trunc(rate * 60 / 48), top = min(n >> 1, hi * 4 + 4, 616); if (n < hi * 3) return; r.fill(0); let r0 = 1e-12; for (let i = 0; i < n; i++) r0 += e[i] * e[i]; r0 /= n; for (let l = lo >> 1; l <= top; l++) { let s = 0; for (let i = l; i < n; i++) s += e[i] * e[i - l]; r[l] = s / (n - l) / r0; }
        const at = x => { const i = trunc(x); return i < 1 || i + 1 > top ? 0 : max(max(r[i], r[i + 1]), i > 1 ? r[i - 1] : 0); }; let best = -1, T = 0; for (let l = lo; l <= hi; l++) { const o = Math.log2(60 * rate / l / 115), s = exp(-.5 * o * o / .5625) * (r[l] + .55 * at(2 * l) + .3 * at(3 * l) + .45 * at(4 * l) + .25 * at(l * .5)); if (s > best) { best = s; T = l; } } if (T <= 0 || r[T] < .12) return;
        let P = T; for (let m = 1; m <= 4; m++) { const c = round(P * m), z = m === 1 ? 2 : 3; if (c + z + 1 > top) break; let k = c; for (let q = c - z; q <= c + z; q++) if (q > 0 && r[q] > r[k]) k = q; if (r[k] < .4 * r[T]) continue; const x = r[k - 1], y = r[k], q = r[k + 1], v = x - 2 * y + q; P = (k + (v < 0 ? clamp(.5 * (x - q) / v, -.5, .5) : 0)) / m; } this.set(this.near(60 * rate / P), 0); } }

// ---------- the ping-pong's ball for the picture: every landing is a real echo (pingball.h) ----------
// each frame: ball.step(dt, on, e.nSince < 0 ? -1 : e.nSince / e.sr, e.nCount, e.tNow, ratio, e.gNow), ratio 1 or bounceRatio(bounce) when |bounce| >= .5; then pos(now) -1 left .. 1 right, up(now) height, state 0 rest 1 fly 2 settle, landings, hit hitX (when and where it last landed)
const remainder = (a, b) => { const q = a / b, f = floor(q), t = q - f, k = t < .5 ? f : t > .5 ? f + 1 : f % 2 ? f + 1 : f; return a - k * b; };
const kRest = 0, kFly = 1, kSettle = 2, kFade = .03, kG = 22;
class PingBall {
    constructor() { this.state = kRest; this.side = 1; this.to = 0; this.n = 0; this.nn = 0; this.landings = 0; this.t0 = 0; this.t1 = 0; this.xa = 1; this.xb = -1; this.gap = .4; this.level = 1; this.now = 0; this.count = -1; this.hop = 0; this.restAt = -9; this.hit = -9; this.hitX = 0; this.note = new Float64Array(8); this.p0 = 0; this.p1 = 0; this.pa = 0; this.pb = 0; this.pl = 1; this.lastT = 0; this.lastR = 1; this.clk = 0; this.at = 0; }
    static gapOf(T, ratio, k) { return clamp(T * pow(ratio, k), .02, 6); }
    echo(n0, from, T, ratio, g) {      // the first echo of the note at n0 that comes at `from` or later: which (1 = the first; when is in this.at), or 0 if the run is over by then
        const loose = ratio !== 1; this.at = n0; let lev = 1;
        for (let k = 0; k < 4000; k++) { const q = PingBall.gapOf(T, ratio, k); if (lev < kFade || (loose && (q < .045 || k > 38 || q > 3.5))) return 0; this.at += q; if (this.at >= from) return k + 1; lev *= g; }
        return 0; }
    arc(q, lev) { return .36 + .45 * clamp(log(q / .04) / log(50), 0, 1) * (.45 + .55 * sqrt(clamp(lev, 0, 1))); }
    aim(from, at, k, g) { this.p0 = this.t0; this.p1 = this.t1; this.pa = this.xa; this.pb = this.xb; this.pl = this.level; this.t0 = from; this.t1 = at; this.xa = this.xb; this.to = k & 1 ? 0 : 1; this.xb = this.to ? 1 : -1; this.side = this.xa > 0 ? 1 : 0; this.gap = this.t1 - this.t0; this.level = pow(g, k - 1); this.n = k - 1; this.state = kFly; }
    shift() { for (let i = 7; i > 0; i--) this.note[i] = this.note[i - 1]; }
    step(dt, on, since, cnt, T, ratio, g) {      // dt: seconds since the last call; since: seconds since the last note (-1: none yet), cnt: how many notes so far
        const any = cnt > 0 && since >= 0, note = this.note; g = min(g, .9999); let fresh = false;
        if (any && cnt === this.count) this.now = max(this.now, this.clk + since); else this.now += dt;      // the sound's own clock, once there is a note
        if (any && cnt !== this.count) { fresh = true; if (this.count <= 0) { this.nn = 0; this.now += since; if (this.state !== kRest) { this.xb = this.pos(this.now); this.state = kRest; } } this.count = cnt; this.shift(); note[0] = this.clk = this.now - since; this.nn = min(this.nn + 1, 8); }
        else if (!any && on && this.state === kRest && this.now - this.restAt > .6) { fresh = true; this.shift(); note[0] = this.now; this.nn = 1; }      // nobody has played yet: it plays by itself
        if (!any) g = ratio === 1 ? 1 : max(g, .6);
        const now = this.now;
        if (this.state === kFly && !fresh && (abs(T - this.lastT) > 1e-6 || ratio !== this.lastR)) {      // SPEED or BOUNCE moved: the flight stretches from where the ball is
            const u = clamp((now - this.t0) / max(1e-6, this.t1 - this.t0), 0, 1), q = PingBall.gapOf(T, ratio, this.n); this.t0 = now - u * q; this.t1 = this.t0 + q; this.gap = q; let b = 0; for (let k = 0; k <= this.n; k++) b += PingBall.gapOf(T, ratio, k); note[0] = this.t1 - b; this.nn = 1; }
        this.lastT = T; this.lastR = ratio;
        if (fresh && on && this.state !== kFly) { const x = this.pos(now), k = this.echo(note[0], now, T, ratio, g), at = this.at; if (k) { let b = note[0]; for (let i = 0; i < k - 1; i++) b += PingBall.gapOf(T, ratio, i); if (k > 1) this.xb = k & 1 ? 1 : -1; else this.xb = x; this.aim(b, at, k, g); if (!this.landings && k === 1) { this.xa = 1; this.side = 1; } } }
        else if (fresh && this.state === kFly && ratio === 1 && this.nn > 1) { const e = remainder(this.t1 - note[0], T); if (abs(e) < .12 * T && this.t1 - e > now) this.t1 -= e; }      // played in time: nudged onto the newest echo
        for (let guard = 0; guard < 400 && this.state === kFly && now >= this.t1; guard++) { this.hit = this.t1; this.hitX = this.xb; this.landings++; const from = this.t1; let k = 0;
            if (on && ratio === 1) { const want = from + T; let held = false; for (let i = 0; i < this.nn && !held; i++) held = want - note[i] < 6.5 * T + 1e-6 && abs(remainder(want - note[i], T)) < .12 * T && !!this.echo(note[i], want - .13 * T, T, 1, g);      // somebody's echo comes a whole beat from now: carry on
                if (held && this.nn > 1 && note[0] - note[1] < 1.9 * T) { const kk = this.echo(note[0], from + .3 * T, T, 1, g); if (kk || this.echo(note[1], want - .13 * T, T, 1, g)) { const e = remainder(want - note[0], T); this.aim(from, want - (abs(e) < .12 * T ? e : 0), kk ? kk : 2, g); this.to = this.xa > 0 ? 0 : 1; this.xb = this.to ? 1 : -1; continue; } } }
            k = on ? this.echo(note[0], from + .45 * PingBall.gapOf(T, ratio, max(0, this.n)) * min(1, ratio), T, ratio, g) : 0;
            if (k) this.aim(from, this.at, k, g); else { this.state = kSettle; this.t0 = from; this.hop = clamp(.55 * this.gap, .07, .24); this.xa = this.xb; this.side = this.xa > 0 ? 1 : 0; } }
        while (this.state === kSettle && now >= this.t0 + this.hop) { this.t0 += this.hop; this.hop *= .62; if (this.hop < .03) { this.state = kRest; this.restAt = now; } } }
    pos(t) { return this.state !== kFly ? this.xb : t < this.t0 && this.p1 > this.p0 ? this.pa + (this.pb - this.pa) * clamp((t - this.p0) / (this.p1 - this.p0), 0, 1) : this.xa + (this.xb - this.xa) * clamp((t - this.t0) / max(1e-6, this.t1 - this.t0), 0, 1); }
    up(t) { if (this.state === kRest) return 0; if (this.state === kSettle) { const q = t - this.t0; return q > 0 && q < this.hop ? .5 * kG * q * (this.hop - q) : 0; }
        const old = t < this.t0 && this.p1 > this.p0, a = old ? this.p0 : this.t0, b = old ? this.p1 : this.t1, s = clamp((t - a) / max(1e-6, b - a), 0, 1), cross = old ? this.pa * this.pb < 0 : this.xa * this.xb < 0, q = b - a; return (cross ? this.arc(q, old ? this.pl : this.level) : min(.5, .08 + .6 * q)) * 4 * s * (1 - s); }
    phase() { return this.state === kFly ? clamp((this.now - this.t0) / max(1e-6, this.t1 - this.t0), 0, 1) : 0; }
}

Object.assign(globalThis.SVEfx = globalThis.SVEfx || {}, { Mod, Echo, Pong, PingBall, Pace, Learn, Roll, rollAt, hopAir, kFade, modSet, echoSet, grainSet, tapeSet, modNames, echoNames,
    kChorus, kFlanger, kPhaser, kTremolo, kVibrato, kRotary, kGranular, kAnalog, kTape, kDigital, kSlap, kPing, kReverse,
    syncStep, syncBeats, syncLabel, modSyncStep, delSyncStep, grPosStep, grDensStep, grPosMs, phaserHz, bounceRatio, headMask, tapeModeHeads });
})();
