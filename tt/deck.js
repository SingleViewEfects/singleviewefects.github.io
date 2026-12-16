// The big Turntable at the top of the page: the app's deck, drawn live from the same measurements (src/turntable_ui.mm), to play with. Drag the record
// to scratch it, press reverse, stop or play, lift the needle. The box across the top holds the name; point at anything and it says what that does.
{
  const root = document.querySelector('.ttlive'); if (root && window.TT_KNOBS && window.ttMotor) {
  const INK = '30,47,107', PAPER = '#fcfcf8', TINT = '#dde2f1', TAU = 2 * Math.PI, touch = matchMedia('(hover: none)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const PARTS = {
    rev: ['Reverse', 'Slows the record to a stop, turns it round and plays it backwards.'],
    stop: ['Stop', 'The motor lets go and the record runs down: the pitch falls away to nothing. With it stopped you can still turn the record by hand, or give it a push and it spins on by itself.'],
    play: ['Play', 'Starts the record, forwards. It winds up to speed and plays. After a reverse it slows, turns round and plays forwards again.'],
    s0: ['Speed: 33', 'A 12-inch LP, 1.8 seconds a turn. How often the record comes round is how often each warp, scratch and pop comes back.'],
    s1: ['Speed: 45', 'A 7-inch single with the big hole, 1.33 seconds a turn.'],
    s2: ['Speed: 78', 'A 10-inch shellac, 0.77 seconds a turn.'],
    cue: ['Cue Lever', 'Lifts the tone arm off the record: a short pause, then it rises slowly and the record goes silent. Press it again and it sinks back and sets down with a soft tick.'],
    rec: ['The Record: scratch it', 'Take hold of the record and drag it back and forth: the sound goes with your hand, backwards and forwards. Hold it still and it goes quiet. Let go and the motor takes it up again.'] };

  // ---------- the page part: the box, the deck with its buttons, the knobs ----------
  const knob = k => {
    if (k.w) return `<svg viewBox="0 0 100 62" aria-hidden="true">${k.w.map((w, i) => { const n = k.w.length, y = n === 2 ? 18 + i * 28 : 12 + i * 19, h = n === 2 ? 23 : 18, on = i === 0;
      return (k.red ? `<rect x="18" y="${y - h / 2}" width="64" height="${h}" rx="6" fill="${on ? '#8e3a34' : 'none'}" stroke="${on ? '#6e1612' : `rgba(${INK},.4)`}"/>` : on ? `<ellipse class="lit" cx="50" cy="${y}" rx="33" ry="${h / 2}" fill="none" stroke="rgb(${INK})" stroke-width="1.4"/>` : '') + `<text x="50" y="${y + 5}" font-size="15" fill="${k.red && on ? '#fff' : `rgba(${INK},${on ? 1 : .6})`}">${w}</text>`; }).join('')}</svg>`;
    const p = (r, d) => { const a = d * Math.PI / 180; return [50 + r * Math.cos(a), 31 + r * Math.sin(a)]; }, ln = (a, b, w, o) => `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="rgba(${INK},${o})" stroke-width="${w}"/>`;
    let g = ''; if (k.r) k.r.forEach((n, i) => { const q = p(26, 135 + 270 * i / (k.r.length - 1)); g += `<text x="${q[0]}" y="${q[1] + 4}" font-size="11" fill="rgba(${INK},${i ? .6 : 1})">${n}</text>`; }); else for (let i = 0; i < 11; i++) g += ln(p(22, 135 + 27 * i), p(i % 5 ? 25.5 : 28, 135 + 27 * i), 1, .7);
    for (let i = 0; i < 18; i++) g += ln(p(17, i * 20), p(14, i * 20), .8, .45);
    return `<svg viewBox="0 0 100 62" aria-hidden="true">${g}<circle class="lit" cx="50" cy="31" r="18.5" fill="none" stroke="rgb(${INK})" stroke-width="1.6"/><circle cx="50" cy="31" r="13" fill="none" stroke="rgba(${INK},.5)"/>${ln(p(4, 135 + 270 * k.v), p(17, 135 + 270 * k.v), 2.4, 1)}</svg>`; };
  const bt = (id, n, st) => `<button type="button" data-p="${id}" aria-label="${n}" style="${st}"></button>`;
  root.innerHTML = `<div class="ttbox" role="status"><div class="nm">TURNTABLE<small>${touch ? 'Drag the record to scratch it. Tap any knob to see what it does.' : 'Drag the record to scratch it. Point at any knob to see what it does.'}</small></div><div class="tx" hidden></div></div>
    <div class="ttdeck"><canvas role="img" aria-label="A record player drawn in blue ink. Drag the record round to scratch it."></canvas><div class="ttb2"></div></div>
    <div class="ttknobs">${window.TT_KNOBS.map((s, si) => `<fieldset style="--n:${s.k.length};--s:${s.span}"><legend><button type="button" class="sw" data-o="${si}" role="switch" aria-checked="true" aria-label="${s.s.toLowerCase()} section"><i>off</i><i>on</i></button>${s.s}</legend>${s.k.map((k, i) => `<button type="button" class="k" data-k="${si}.${i}" aria-label="${esc(k.t)}">${knob(k)}<b>${k.n}</b></button>`).join('')}</fieldset>`).join('')}</div>`;
  const box = root.querySelector('.ttbox'), nm = box.querySelector('.nm'), tx = box.querySelector('.tx'), cv = root.querySelector('canvas'), bts = root.querySelector('.ttb2');

  // The round picture beside a knob's text: what that knob really does, over and over. Needle Dust is the page's own close-up of the needle; Stylus Age a new tip wearing flat.
  const pen = (d, f, w, o) => `<path d="${d}" fill="${f || 'none'}" stroke-width="${w}"${o ? ` opacity="${o}"` : ''}/>`, TM = 'values="A;A;B;B;A" keyTimes="0;.22;.5;.72;1" dur="3.6s" repeatCount="indefinite"', anim = (n, a, b) => `<animate attributeName="${n}" ${TM.replace(/A/g, a).replace(/B/g, b)}/>`;
  const tipNew = 'M170 146L230 146L230 196L218 306C218 316 210 324 200.5 324L199.5 324C190 324 182 316 182 306L170 196z', tipOld = 'M170 146L230 146L230 196L230 305C224.3 311 218.7 317.5 213 324L187 319C181.3 312.5 175.7 306 170 300L170 196z';
  const bits = () => { let sd = 9, g = ''; const rn = () => (sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296; for (let i = 0; i < 26; i++) { const x = 200 + (i % 2 ? 1 : -1) * (40 + 62 * rn()), y = 244 - 34 * rn() * rn(), a = rn() * 6.28, l = 4 + 7 * rn(), c = Math.cos(a) * l, q = Math.sin(a) * l; g += `M${(x - c).toFixed(1)} ${(y - q).toFixed(1)}L${(x + c).toFixed(1)} ${(y + q).toFixed(1)}`; } return g; };
  const LENS = {
    'Needle Dust': () => { const b = document.querySelector('.bub'); return b ? b.innerHTML : ''; },
    'Stylus Age': () => `<svg viewBox="0 0 400 400" role="img" aria-label="A close-up of the needle in the groove, going from a new round tip to one worn flat and back"><clipPath id="sl"><circle cx="200" cy="200" r="192"/></clipPath><circle cx="200" cy="200" r="194" fill="#fbfaf7"/><g clip-path="url(#sl)"><path d="M0 250H116L200 338 284 250H400V400H0z" fill="#c6c9da"/><g stroke="#36437a" stroke-linejoin="round" stroke-linecap="round">${pen('M24 284H128M272 284H380M44 318H160M240 318H358M74 354H330', '', 2.5, .35)}${pen('M84 26H316V50H84z', '#fbfaf7', 6)}${pen('M118 50H282V118H118z', '#e4e6ee', 6)}${pen('M118 74H282', '', 3, .5)}${pen('M150 118H250L238 146H162z', '#fbfaf7', 6)}<path d="${tipNew}" fill="#fff" stroke-width="6">${anim('d', tipNew, tipOld)}</path>${pen('M170 196H230M200 196V312', '', 2.5, .35)}${pen('M0 250H116L200 338 284 250H400', '', 6)}<path d="${bits()}" stroke-width="3.4" opacity="0">${anim('opacity', 0, .85)}</path><path d="M256 186L278 172M260 212H287M144 186L122 172M140 212H113" stroke-width="5">${anim('opacity', 1, 0)}</path></g></g><circle cx="200" cy="200" r="193" fill="none" stroke="#36437a" stroke-width="11"/></svg>` };

  let shown = null;
  function say(key, t) {      // the name makes way for the text; nothing pointed at: the name again
    if (shown === key) return; shown = key; nm.hidden = !!t; tx.hidden = !t; root.querySelectorAll('.k.at').forEach(e => e.classList.remove('at'));
    const ln = t && LENS[t[0]] ? LENS[t[0]]() : ''; tx.classList.toggle('ln', !!ln); if (!t) return; tx.innerHTML = `${ln ? `<span class="lens">${ln}</span>` : ''}<b>${esc(t[0])}</b> ${esc(t[1])}`; tx.querySelectorAll('.lens svg').forEach(v => { if (v.setCurrentTime) v.setCurrentTime(0); }); tx.scrollTop = 0;
    let z = innerWidth < 760 ? 16 : 19; tx.style.fontSize = z + 'px'; while (z > 12 && tx.scrollHeight > tx.clientHeight + 1) tx.style.fontSize = (z -= .5) + 'px'; }
  const textOf = el => { if (el.dataset.p) return PARTS[el.dataset.p]; if (el.dataset.o) { const s = window.TT_KNOBS[el.dataset.o]; return [s.s[0] + s.s.slice(1).toLowerCase() + ': on or off', s.o]; } const [a, b] = el.dataset.k.split('.'), k = window.TT_KNOBS[a].k[b]; return [k.t, k.d]; };
  const keyOf = el => el.dataset.p || (el.dataset.o ? 'o' + el.dataset.o : el.dataset.k), tell = el => { say(keyOf(el), textOf(el)); if (el.dataset.k) el.classList.add('at'); };

  // ---------- the state, and the sound ----------
  let on = !calm, dir = 1, cue = false, sel = 0, cur = on ? 1 : 0, rot = .06, held = false, lift = 0, liftW = 0, heard = false, ctx = null, node = null, snd = null, pos = 0, grabA = 0, hv = 0, ht = 0, fast = false, dots = [0, 0, 0];
  const RPM = [100 / 3, 45, 78], off = window.TT_KNOBS.map(() => false);      // off: the sections switched off
  const send = m => { if (node) node.port.postMessage(m); else if (snd) snd.msg(m); };
  const state = () => send({ on, dir, cue, speed: sel, sec: off });
  function groove(sr) {      // four bars at 88: drums, an electric piano, a bass and a brass stab, all made here from sines and noise
    const beat = 60 / 88, N = Math.round(16 * beat * sr), L = new Float32Array(N), R = new Float32Array(N); let sd = 7; const rn = () => (sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 2147483648 - 1;
    const put = (t, len, pan, f) => { const s = Math.round(t * beat * sr), n = Math.round(len * sr), gl = Math.cos((pan + 1) * Math.PI / 4) * 1.2, gr = Math.sin((pan + 1) * Math.PI / 4) * 1.2; for (let i = 0; i < n; i++) { const v = f(i / sr) * Math.min(1, (n - i) / (.01 * sr)), q = (s + i) % N; L[q] += v * gl; R[q] += v * gr; } };
    const hz = m => 440 * Math.pow(2, (m - 69) / 12), sw = .12;
    const kick = t => put(t, .34, 0, x => .62 * Math.sin(TAU * (46 * x + 4.2 * (1 - Math.exp(-x * 34)))) * Math.exp(-x * 9));
    const snare = t => { let a = 0; put(t, .24, .05, x => { const n = rn(); a += (n - a) * .55; return (.3 * (n - a) * 1.6 + .16 * a) * Math.exp(-x * 17) + .24 * Math.sin(TAU * 190 * x) * Math.exp(-x * 26); }); };
    const hat = (t, g, d) => { let a = 0; put(t, d * 4, .3, x => { const n = rn(), y = n - a; a = n; return g * y * .5 * Math.exp(-x / d); }); };
    const ep = (t, len, m, g, pan) => { const f = hz(m); put(t, len * beat + .25, pan, x => { const e = Math.exp(-x * 1.5) * Math.min(1, x * 300) * (x > len * beat ? Math.exp(-(x - len * beat) * 22) : 1); return g * e * Math.sin(TAU * f * x + 1.1 * Math.exp(-x * 3.2) * Math.sin(TAU * f * x) + .22 * Math.exp(-x * 24) * Math.sin(TAU * f * 14 * x)) * (1 + .16 * Math.sin(TAU * 4.6 * x + pan * 3)); }); };
    const bass = (t, len, m) => { const f = hz(m); put(t, len * beat, 0, x => .3 * Math.min(1, x * 160) * Math.exp(-x * 1.9) * (Math.sin(TAU * f * x) + .42 * Math.sin(2 * TAU * f * x) + .14 * Math.sin(3 * TAU * f * x))); };
    const stab = (t, ms) => ms.forEach((m, j) => { const f = hz(m); for (const dt of [-.004, .004]) put(t, .42, dt * 120, x => { let y = 0; const br = 2 + 9 * Math.exp(-x * 7); for (let h = 1; h < 12 && f * h < 9000; h++) y += Math.sin(TAU * f * (1 + dt) * h * x + j) / h * Math.exp(-h / br); return .052 * y * Math.min(1, x * 90) * Math.exp(-x * 5.2); }); });
    for (let b = 0; b < 4; b++) { const o = b * 4; [0, 2.5 + sw / 2, ...(b % 2 ? [1.75, 3.5 + sw] : [])].forEach(t => kick(o + t)); [1, 3].forEach(t => snare(o + t)); for (let i = 0; i < 8; i++) hat(o + i / 2 + (i % 2 ? sw : 0), i % 2 ? .12 : .18, i === 7 ? .05 : .014);
      const C = [[53, 57, 60, 64], [53, 57, 59, 64], [52, 55, 59, 62], [49, 55, 58, 65]][b], B = [38, 43, 36, 33][b]; C.forEach((m, j) => { ep(o + j * .012, 1.6, m, .13, -.4 + j * .27); ep(o + 2.5 + sw / 2, 1.1, m, .085, .4 - j * .27); });
      bass(o, 1.2, B); bass(o + 1.5 + sw, .45, B + 12); bass(o + 2.5 + sw / 2, .9, B); bass(o + 3.5 + sw, .4, B + 7); if (b % 2) stab(o + 1.75, [69, 72, 76]); }
    return [L, R]; }
  let ready = null, asleep = 0;
  // An iPhone lets a page make sound only once it has seen a quick tap; a drag never counts. So any first tap on the page gets the sound ready (quietly),
  // and until then the record says so.
  let out = null; const hint = document.createElement('div'); hint.className = 'tthint'; hint.textContent = touch ? 'Tap for sound' : 'Click for sound'; root.querySelector('.ttdeck').append(hint);
  const lively = () => { const ok = ctx && ctx.state === 'running' && heard; hint.hidden = !!ok; if (out && heard) out.gain.setTargetAtTime(1, ctx.currentTime, .015); };
  function audio(quiet) {
    if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) { return; }
      try { navigator.audioSession.type = 'playback'; } catch (_) {}      // an iPhone with its ring switch on silent plays it too, as it does music
      out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination); ctx.onstatechange = () => { if (ctx.state === 'running' && !heard) asleep = 0; lively(); };
      ready = (async () => { const mus = groove(ctx.sampleRate);
        try { await ctx.audioWorklet.addModule('vn/core.js'); await ctx.audioWorklet.addModule('tt/engine.js?2'); node = new AudioWorkletNode(ctx, 'sve-turntable', { numberOfInputs: 0, outputChannelCount: [2] }); node.connect(out); }
        catch (_) { node = null; snd = new TTDeckSound(ctx.sampleRate); const sp = ctx.createScriptProcessor(1024, 0, 2); sp.onaudioprocess = e => snd.render(e.outputBuffer.getChannelData(0), e.outputBuffer.getChannelData(1), e.outputBuffer.length); sp.connect(out); root._sp = sp; }
        send({ mus }); state(); if (held) send({ scr: true, pos: pos * ctx.sampleRate }); })(); }
    if (ctx.state !== 'running') ctx.resume().catch(() => {}); if (!quiet) heard = true; asleep = 0; lively(); }
  function press(id) {
    if (id === 'rev' || id === 'play') { on = true; dir = id === 'rev' ? -1 : 1; } else if (id === 'stop') on = false; else if (id === 'cue') { cue = !cue; liftW = .25; } else sel = +id[1];
    audio(); state(); place(); }

  // ---------- the drawing: the app's measurements, seen from 18 degrees above ----------
  const E = 18 * Math.PI / 180, ce = Math.cos(E), se = Math.sin(E), PW = 235, PD = 350, PH = 50, cxP = -45, czP = 178, Rp = 150, yP = PH + 26, yR = yP + 1.6, in1 = 140 / 6, VW = 2 * PW + 8, VT = 214, VB = 22;
  const c = cv.getContext('2d'); let k = 1, OX = 0, OY = 0, dpr = 1, w1 = 1;
  const P = (x, y, z) => [OX + x * k, OY - (y * ce + z * se) * k];
  const path = pts => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); };
  const pl = pts => path(pts.map(p => P(...p))), fill = f => { c.fillStyle = f; c.fill(); }, ink = (w = 1, a = .92) => { c.strokeStyle = `rgba(${INK},${a})`; c.lineWidth = w * w1; c.stroke(); };
  const ell = (x, y, z, r) => { const q = P(x, y, z); c.beginPath(); c.ellipse(q[0], q[1], r * k, r * se * k, 0, 0, TAU); }, seg = (a, b, w, o) => { c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); ink(w, o); };
  const txt = (s, q, size, al = 'center', a = 1, col) => { c.font = `${size * k}px "Patrick Hand",Noteworthy,cursive`; c.textAlign = al; c.textBaseline = 'middle'; if (col === 'halo') { c.strokeStyle = PAPER; c.lineWidth = 4 * w1; c.strokeText(s, q[0], q[1]); col = null; } c.fillStyle = col || `rgba(${INK},${a})`; c.fillText(s, q[0], q[1]); };
  let flat = 1;      // 1 warped as drawn, 0 flat: the WARPS section switched off
  const WARP = [[.13, 1, .085], [.62, .55, .06]], warpAt = th => WARP.reduce((h, [p, g, s]) => { let d = th - p; d -= Math.round(d); return h + g * Math.exp(-.5 * d * d / (s * s)); }, 0) * 3.4 * flat;
  const radius = () => [6, 3.5, 5][sel] * in1;
  const spot = { rev: [-115, 0], stop: [0, 1], play: [115, 2] }, lit = () => !on ? 1 : dir < 0 ? 0 : 2;
  const marks = [.08, .23, .41, .57, .77, .9];
  function place() {      // the real buttons, laid over the drawn ones, so fingers, keys and screen readers all find them
    const b = cv.getBoundingClientRect(), W = b.width, H = b.height; if (!W) return; const pc = (x0, y0, x1, y1) => `left:${x0 / W * 100}%;top:${y0 / H * 100}%;width:${(x1 - x0) / W * 100}%;height:${(y1 - y0) / H * 100}%`;
    const q = (id, n, a, z, g = 0, more = 0, less = 0) => bt(id, n, pc(Math.min(a[0], z[0]) - g, Math.min(a[1], z[1]) - g - more, Math.max(a[0], z[0]) + g, Math.max(a[1], z[1]) + g + less)); const h = [];
    for (const [id, [x]] of Object.entries(spot)) h.push(q(id, { rev: 'Reverse', stop: 'Stop', play: 'Play' }[id], P(x - 34, 41, -3), P(x + 34, -8, -20), 2));
    for (let s = 0; s < 3; s++) { const x0 = -PW + 10 + s * 36; h.push(q('s' + s, ['33', '45', '78'][s] + ' rpm', P(x0 - 2, PH, 46), P(x0 + 34, PH, 2), 0, touch ? 18 : 0, touch ? 7 : 0)); }
    h.push(q('cue', cue ? 'Cue lever: up' : 'Cue lever: down', P(PW - 52, PH + 22, 62), P(PW - 4, PH, 6), 2));
    const f = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.p : null; bts.innerHTML = h.join(''); if (f) { const e = bts.querySelector(`[data-p="${f}"]`); if (e) e.focus({ preventScroll: true }); } }
  function size() { const W = cv.clientWidth; if (!W) return; dpr = Math.min(2.5, devicePixelRatio || 1); k = W / VW; const H = (VT + VB) * k; cv.style.height = H + 'px'; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); OX = W / 2; OY = VT * k; w1 = Math.max(.8, Math.min(1.7, k * .62)); place(); last = ''; }
  let last = '';
  function draw() {
    const key = [rot.toFixed(5), lift.toFixed(3), on, dir, sel, cue, cv.width, cur === 0].join(); if (key === last) return; last = key;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, cv.width, cv.height); c.lineCap = c.lineJoin = 'round';
    for (const fx of [-PW + 34, PW - 34]) { const r = 26, z = 34; ell(fx, -18, z, r * .88); fill(PAPER); ink(1); pl([[fx - r, 0, z], [fx + r, 0, z], [fx + r * .88, -18, z], [fx - r * .88, -18, z]]); fill(PAPER); seg(P(fx - r, 0, z), P(fx - r * .88, -18, z), 1); seg(P(fx + r, 0, z), P(fx + r * .88, -18, z), 1);
      for (let q = 1; q < 4; q++) { const e = P(fx, -18 * q / 4, z), rr = r * (1 - .03 * q); c.beginPath(); c.ellipse(e[0], e[1], rr * k, rr * se * k, 0, 0, Math.PI); ink(.6, .45); } }
    pl([[-PW, PH, 0], [PW, PH, 0], [PW, PH, PD], [-PW, PH, PD]]); fill(PAPER); ink(1.3); pl([[-PW, 0, 0], [PW, 0, 0], [PW, PH, 0], [-PW, PH, 0]]); fill(PAPER); ink(1.3);
    for (let q = 0; q < 9; q++) { c.beginPath(); for (let x = -PW + 2; x <= PW - 2; x += 9) { const e = P(x, 5 + q * 4.6 + 1.4 * Math.sin(x * .02 + q * 1.7) + .7 * Math.sin(x * .051 + q), 0); x < -PW + 3 ? c.moveTo(...e) : c.lineTo(...e); } ink(.5, .22); }
    seg(P(-PW + 4, PH - 3, 0), P(PW - 4, PH - 3, 0), .6, .4);
    // the platter and its strobe dots
    const p0 = P(cxP, PH + 2, czP), p1 = P(cxP, yP, czP); c.beginPath(); c.ellipse(p0[0], p0[1], Rp * k, Rp * se * k, 0, Math.PI, 0, true); c.lineTo(p1[0] + Rp * k, p1[1]); c.ellipse(p1[0], p1[1], Rp * k, Rp * se * k, 0, 0, Math.PI); c.closePath(); fill(PAPER); ink(1.1);
    const lampA = 228 * Math.PI / 180, rows = [180, 133, 77];
    rows.forEach((n, row) => { const y = yP - 5 - row * 6.5; for (let j = 0; j < n; j++) { const a = TAU * (j - dots[row]) / n, z = -Math.sin(a); if (z < .12) continue; const q = P(cxP + Rp * Math.cos(a), y, czP + Rp * Math.sin(a)); let d = a - lampA; d -= TAU * Math.round(d / TAU); const l = row === sel ? Math.exp(-d * d / .35) : 0; c.beginPath(); c.ellipse(q[0], q[1], Math.max(.4, 1.25 * z * k * .62), .62 * k, 0, 0, TAU); c.fillStyle = `rgba(${INK},${l > .15 ? .25 + .75 * l : (row === sel ? .28 : .13) * z})`; c.fill(); } });
    ell(cxP, yP, czP, Rp); fill(PAPER); ink(1.1);
    // the record: warped, its grooves, its label turning
    const Rr = radius(), Lr = (sel === 0 ? 2 : 1.75) * in1, o = P(cxP, yR, czP);
    const shade = []; for (let q = 0; q < 120; q++) { const a = TAU * q / 120, l = warpAt(a / TAU + rot); if (l > .3 && Math.sin(a) < .1) { const a1 = a + TAU / 120; pl([[cxP + Rr * Math.cos(a), yR + l, czP + Rr * Math.sin(a)], [cxP + Rr * Math.cos(a1), yR + warpAt(a1 / TAU + rot), czP + Rr * Math.sin(a1)], [cxP + (Rr - 2) * Math.cos(a1), yP, czP + (Rr - 2) * Math.sin(a1)], [cxP + (Rr - 2) * Math.cos(a), yP, czP + (Rr - 2) * Math.sin(a)]]); shade.push(1); fill(`rgba(${INK},${Math.min(.4, .06 + .09 * l)})`); } }
    const ring = r => { const f = (r / Rr) * (r / Rr), pts = []; for (let q = 0; q < 120; q++) { const a = TAU * q / 120; pts.push(P(cxP + r * Math.cos(a), yR + f * warpAt(a / TAU + rot), czP + r * Math.sin(a))); } path(pts); };
    ring(Rr); fill('#eceef5'); ink(1.3); for (let r = Lr + 9; r < Rr - 4; r += 5.6) { ring(r); ink(.5, .3); }
    c.beginPath(); for (let a = 2.05; a < 2.62; a += .05) { const r = Rr * .86; c.lineTo(...P(cxP + r * Math.cos(a), yR + .7 * warpAt(a / TAU + rot), czP + r * Math.sin(a))); } c.strokeStyle = `rgba(${INK},.13)`; c.lineWidth = 4 * k; c.stroke();
    c.save(); c.translate(o[0], o[1]); c.scale(k, se * k); c.rotate(TAU * rot);      // on the record itself
    marks.forEach((m, i) => { const a = TAU * m, r = Lr + 14 + (Rr - Lr - 30) * ((i * .37 + .2) % 1); c.beginPath(); c.moveTo(r * Math.cos(a), r * Math.sin(a)); c.lineTo((r + 11) * Math.cos(a + .05), (r + 11) * Math.sin(a + .05)); c.strokeStyle = `rgba(${INK},.6)`; c.lineWidth = 1.1; c.stroke(); });
    c.beginPath(); c.arc(0, 0, Lr, 0, TAU); c.fillStyle = PAPER; c.fill(); c.strokeStyle = `rgba(${INK},.92)`; c.lineWidth = 1.3; c.stroke(); c.beginPath(); c.arc(0, 0, Lr - 3.5, 0, TAU); c.strokeStyle = `rgba(${INK},.4)`; c.lineWidth = .6; c.stroke();
    c.fillStyle = `rgb(${INK})`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '13.5px "Patrick Hand",Noteworthy,cursive'; c.fillText('SVE RECORDS', 0, -Lr * .52); c.font = '10px "Patrick Hand",Noteworthy,cursive'; c.globalAlpha = .7; c.fillText('side A · ' + ['33', '45', '78'][sel], 0, Lr * .56); c.globalAlpha = 1;
    c.beginPath(); c.moveTo(-Lr * .72, 0); c.lineTo(-9, 0); c.moveTo(9, 0); c.lineTo(Lr * .72, 0); c.strokeStyle = `rgba(${INK},.4)`; c.lineWidth = .7; c.stroke(); if (sel === 1) { c.beginPath(); c.arc(0, 0, .75 * in1, 0, TAU); c.fillStyle = '#e3e6f0'; c.fill(); c.strokeStyle = `rgba(${INK},.8)`; c.stroke(); }
    c.restore(); { const a = P(cxP, yR, czP), b = P(cxP, yR + 6, czP), r = 2.6 * k; c.beginPath(); c.rect(a[0] - r, b[1], 2 * r, a[1] - b[1]); fill(PAPER); seg([a[0] - r, a[1]], [a[0] - r, b[1]], .9); seg([a[0] + r, a[1]], [a[0] + r, b[1]], .9); ell(cxP, yR + 6, czP, 2.6); fill(PAPER); ink(.9); }
    // the strobe lamp
    { const lx = cxP + (Rp + 26) * Math.cos(lampA), lz = czP + (Rp + 26) * Math.sin(lampA), b = P(lx, PH, lz), t = P(lx, PH + 28, lz); c.beginPath(); c.rect(b[0] - 7 * k, t[1], 14 * k, b[1] - t[1]); fill(PAPER); ink(1); ell(lx, PH + 28, lz, 7); fill(PAPER); ink(1); txt('strobe lamp', [t[0] - 10 * k, t[1] - 4 * k], 8.5, 'right', .75, 'halo'); }
    // the speed buttons and the cue lever
    ['33', '45', '78'].forEach((s, i) => { const x0 = -PW + 12 + i * 36, w = 28, z = 12, d = 28; pl([[x0, PH, z], [x0 + w, PH, z + .6], [x0 + w, PH, z + d], [x0, PH, z + d - .5]]); fill(i === sel ? TINT : PAPER); ink(i === sel ? 1.4 : .9, i === sel ? 1 : .6); txt(s, P(x0 + w / 2, PH, z + d / 2), 11, 'center', i === sel ? 1 : .75); });
    { const px = PW - 28, a = cue ? 54 : 24, b = P(px, PH, a), t = P(px, PH + 13, a); pl([[px - 3, PH, 12], [px + 3, PH, 12], [px + 3, PH, 66], [px - 3, PH, 66]]); fill('#e9ecf6'); ink(.8); seg(b, t, 2.6); c.beginPath(); c.roundRect(t[0] - 12 * k, t[1] - 2.6 * k, 24 * k, 5.2 * k, 2); fill(PAPER); ink(1.2); txt(cue ? 'up' : 'cue', P(px - 22, PH, 14), 9, 'center', .75); }
    // reverse, stop, play
    Object.entries(spot).forEach(([id, [x, i]]) => { const L = i === lit(), hw = 31, y0 = -7, y1 = 37, zf = L ? -9 : -20; pl([[x - hw - 3, y0 - 1, -3], [x + hw + 3, y0 - 1, -3], [x + hw + 3, y1 + 4, -3], [x - hw - 3, y1 + 4, -3]]); fill('#e9ecf6'); ink(.8, .7);
      pl([[x - hw, y1, -3], [x + hw, y1, -3], [x + hw, y1, zf], [x - hw, y1, zf]]); fill(PAPER); ink(1); pl([[x - hw, y0, zf], [x + hw, y0, zf], [x + hw, y1, zf], [x - hw, y1, zf]]); fill(L ? TINT : PAPER); ink(1.5); pl([[x - hw + 3, y0 + 3, zf], [x + hw - 3, y0 + 3, zf], [x + hw - 3, y1 - 3, zf], [x - hw + 3, y1 - 3, zf]]); ink(.5, .35);
      const g = P(x, y0 + (y1 - y0) * .67, zf), m = 8.5 * k; c.beginPath(); if (i === 1) c.rect(g[0] - m * .85, g[1] - m * .85, m * 1.7, m * 1.7); else { const d = i ? 1 : -1; c.moveTo(g[0] + d * m * 1.1, g[1]); c.lineTo(g[0] - d * m * .8, g[1] - m); c.lineTo(g[0] - d * m * .8, g[1] + m); c.closePath(); } if (L) fill(`rgb(${INK})`); ink(1.5); txt(['reverse', 'stop', 'play'][i], P(x, y0 + 11.5, zf), 12.5); });
    // the tone arm, riding the warp
    { const bx = 168, bz = 262, aY = yR + 26, rs = Rr - 12, L = 232, dx = bx - cxP, dz = bz - czP, D = Math.hypot(dx, dz), aa = (D * D + rs * rs - L * L) / (2 * D), hh = Math.sqrt(Math.max(0, rs * rs - aa * aa)), nx = cxP + aa * dx / D + hh * dz / D, nz = czP + aa * dz / D - hh * dx / D;
      const up = warpAt(Math.atan2(nz - czP, nx - cxP) / TAU + rot) * (rs / Rr) ** 2 * (1 - Math.min(1, lift * 3)) + lift * 42, ux = (nx - bx) / L, uz = (nz - bz) / L;
      { const a = P(bx + 30, PH, bz - 70), b = P(bx + 30, aY - 4, bz - 70); seg(a, b, 1); seg([b[0] - 3.4 * k, b[1]], [b[0] + 3.4 * k, b[1]], 1); }
      ell(bx, PH, bz, 26); fill(PAPER); ink(1.1); ell(bx, PH + 3, bz, 20); ink(.7, .5); { const a = P(bx - 7, PH + 3, bz), b = P(bx - 7, aY, bz); c.beginPath(); c.rect(b[0], b[1], 14 * k, a[1] - b[1]); fill(PAPER); ink(1.1); }
      { const a = P(bx - ux * 18, aY, bz - uz * 18), b = P(bx - ux * 52, aY, bz - uz * 52); for (const [w, s] of [[13, `rgba(${INK},.92)`], [13 - 2.2 * w1 / k, PAPER]]) { c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.lineWidth = w * k; c.strokeStyle = s; c.stroke(); } for (let q = 1; q < 4; q++) { const m = P(bx - ux * (18 + q * 8.5), aY, bz - uz * (18 + q * 8.5)); seg([m[0], m[1] - 5 * k], [m[0], m[1] + 5 * k], .6, .5); } }
      if (lift > .01) { const g = P(nx, yR, nz); c.beginPath(); c.ellipse(g[0], g[1], 9 * k, 2.2 * k, 0, 0, TAU); fill(`rgba(${INK},${.22 * lift})`); }
      const hs = P(nx, yR + 8 + up, nz), tip = P(nx, yR + up, nz), q0 = P(bx, aY, bz), q1 = P(bx + (nx - bx) * .45 + 18, aY - 4, bz + (nz - bz) * .45), q2 = P(nx + 14, yR + 12 + up, nz + 30); for (const [w, s] of [[3.4, `rgba(${INK},.92)`], [1.5, PAPER]]) { c.beginPath(); c.moveTo(...q0); c.bezierCurveTo(...q1, ...q2, ...hs); c.lineWidth = w * Math.max(1, k * .75); c.strokeStyle = s; c.stroke(); }
      c.beginPath(); c.rect(hs[0] - 11 * k, hs[1] - 2.4 * k, 22 * k, 2.6 * k); fill(PAPER); ink(1.1); c.beginPath(); c.rect(hs[0] - 8 * k, hs[1], 16 * k, tip[1] - hs[1]); fill('#e4e6ee'); ink(1.1); seg([hs[0] - 11 * k, hs[1] - 2.4 * k], [hs[0] - 17 * k, hs[1] - 5 * k], 1.1); seg(tip, [tip[0], tip[1] + 1.8 * k], 1.4); }
  }

  // ---------- the hand ----------
  const onRec = (x, y) => { const b = cv.getBoundingClientRect(), o = P(cxP, yR, czP), X = (x - b.left - o[0]) / k, Z = -(y - b.top - o[1]) / (se * k); return [Math.hypot(X, Z) < radius() + 5, Math.atan2(Z, X)]; };
  cv.addEventListener('touchstart', e => { const t = e.touches[0]; if (t && onRec(t.clientX, t.clientY)[0]) e.preventDefault(); }, { passive: false });      // beside the record the page still scrolls
  cv.addEventListener('pointerdown', e => { const [hit, a] = onRec(e.clientX, e.clientY); if (!hit || e.button) return; e.preventDefault(); cv.setPointerCapture(e.pointerId); held = true; grabA = a; hv = 0; ht = performance.now(); cv.style.cursor = 'grabbing'; say('rec', PARTS.rec); audio(); send({ scr: true, pos: pos * ctx.sampleRate }); });
  cv.addEventListener('pointermove', e => { const [hit, a] = onRec(e.clientX, e.clientY);
    if (!held) { if (e.pointerType === 'mouse') { cv.style.cursor = hit ? 'grab' : ''; hit ? say('rec', PARTS.rec) : shown === 'rec' && say(null); } return; }
    let d = a - grabA; d -= TAU * Math.round(d / TAU); grabA = a; const t = performance.now(), dt = Math.max(2, t - ht) / 1000, turn = -d / TAU; ht = t; rot = (rot + turn + 10) % 1; pos += turn * 60 / RPM[sel]; hv += (turn * 60 / RPM[sel] / dt - hv) * (1 - Math.exp(-dt / .03)); send({ scr: true, pos: pos * ctx.sampleRate }); });
  const up = e => { if (!held) return; held = false; cv.style.cursor = ''; if (performance.now() - ht > 80) hv = 0; cur = Math.max(-4, Math.min(4, hv)); fast = on; send({ scr: false, pos: pos * ctx.sampleRate }); if (e.pointerType !== 'mouse') say(null); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', () => { if (!held && shown === 'rec') say(null); });
  for (const ev of ['touchend', 'click']) addEventListener(ev, e => { if (!ctx || (ctx.state !== 'running' && (!asleep || root.contains(e.target)))) audio(!heard && !root.contains(e.target)); }, { passive: true, capture: true });

  // ---------- the buttons and the knobs: point, tap or tab to one ----------
  const btn = e => e.target.closest && e.target.closest('button');
  root.addEventListener('pointerover', e => { const b = btn(e); if (b && e.pointerType === 'mouse') tell(b); });
  root.addEventListener('pointerout', e => { const b = btn(e); if (b && e.pointerType === 'mouse' && !b.contains(e.relatedTarget) && shown === keyOf(b)) say(null); });
  root.addEventListener('focusin', e => { const b = btn(e); if (b && b.matches(':focus-visible')) tell(b); });
  root.addEventListener('focusout', e => { const b = btn(e); if (b && shown === keyOf(b) && !b.matches(':hover')) setTimeout(() => { if (shown === keyOf(b) && !root.contains(document.activeElement)) say(null); }, 0); });
  root.addEventListener('click', e => { const b = btn(e); if (!b) { if (!cv.contains(e.target)) say(null); return; } const p = b.dataset.p; if (p) press(p); if (b.dataset.o) { const n = +b.dataset.o; off[n] = !off[n]; b.closest('fieldset').classList.toggle('off', off[n]); b.setAttribute('aria-checked', !off[n]); flat = off[7] ? 0 : 1; last = ''; state(); } tell(p ? { dataset: { p } } : b); });
  document.addEventListener('pointerdown', e => { if (!root.contains(e.target)) say(null); });

  // ---------- turning ----------
  let t0 = 0, seen = false;
  function tick(t) {
    const dt = Math.min(.1, (t - t0) / 1000 || 0); t0 = t; requestAnimationFrame(tick); if (!seen) return;
    if (!held) { cur = window.ttMotor(cur, on, dir, dt, fast); if (fast && (!on || Math.abs(cur - dir) < .02)) fast = false; const s = Math.abs(cur) < 1 ? Math.sign(cur) * Math.abs(cur) ** 1.35 : cur, rev = RPM[sel] / 60 * s; rot = (rot + rev * dt + 10) % 1;
      [180, 133, 77].forEach((n, i) => { dots[i] = (dots[i] + (rev - (cur ? Math.sign(cur) * RPM[i] / 60 : 0)) * n * dt + 1000) % 1; }); }
    if (liftW > 0) liftW -= dt; else if (cue) lift = Math.min(1, lift + dt / .9); else lift = Math.max(0, lift - dt * (.25 + .75 * lift) / .8);
    if (ctx && ctx.state === 'running' && !held && cur === 0 && !on) { asleep += dt; if (asleep > 2) ctx.suspend(); } else if (ctx && (on || held)) asleep = 0;
    draw(); }
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { seen = es[es.length - 1].isIntersecting; if (!seen && heard && on) { on = false; state(); last = ''; } }).observe(root); else seen = true;      // scrolled away: the record runs down
  document.addEventListener('visibilitychange', () => { if (document.hidden && ctx) ctx.suspend(); else if (ctx && heard && on) ctx.resume(); });
  if ('ResizeObserver' in window) new ResizeObserver(size).observe(root.querySelector('.ttdeck')); else addEventListener('resize', size); size(); requestAnimationFrame(tick);
  window.ttDeck = () => ({ on, dir, cue, sel, cur, rot, held, lift, audio: ctx && ctx.state, worklet: !!node });      // for checking
  if (document.fonts) document.fonts.addEventListener('loadingdone', () => { last = ''; });
  }
}
