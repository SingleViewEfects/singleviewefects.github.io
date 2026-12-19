// The big Turntable at the top of the page: the app's deck, drawn live from the same measurements (src/turntable_ui.mm), to play with. Drag the record
// to scratch it, press REV or play/stop, switch belt or direct drive, lift the needle. The box across the top holds the name; point at anything and it says what that does.
{
  const root = document.querySelector('.ttlive'); if (root && window.TT_KNOBS && window.ttMotor) {
  const INK = '30,47,107', PAPER = '#fcfcf8', TINT = '#dde2f1', TAU = 2 * Math.PI, RED = '#d3322a', touch = matchMedia('(hover: none)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const PARTS = {
    rev: ['REV: Reverse', 'Slows the record to a stop, turns it round and plays it backwards. Press it again and it turns round and plays forwards.'],
    play: ['Play / Stop', 'One key. Press it and the record winds up to speed and plays. Press it again and the motor lets go: the record runs down and the pitch falls away to nothing. Stopped, you can still turn the record by hand, or give it a push and it spins on by itself.'],
    sd: ['Speed down', 'The next speed down: 78, 45, 33.'], su: ['Speed up', 'The next speed up: 33, 45, 78.'],
    drv: ['Belt drive or direct drive', 'Click the key for the other. Belt drive: a belt from the motor turns the platter, so it starts and stops slowly and sways a little. Direct drive: the motor is the platter, steady and quick. Its edge is dark with rows of white dots; under the strobe lamp the row for the speed you are on stands still when the record turns at exactly that speed.'],
    s0: ['Speed: 33', 'A 12-inch LP, 1.8 seconds a turn. How often the record comes round is how often each warp, scratch and pop comes back.'],
    s1: ['Speed: 45', 'A 7-inch single with the big hole, 1.33 seconds a turn.'],
    s2: ['Speed: 78', 'A 10-inch shellac, 0.77 seconds a turn.'],
    cue: ['Cue Lever', 'Lifts the tone arm off the record: a short pause, a small pop as the needle leaves, then no sound at all. Press it again and it sinks back and touches down with another.'],
    reset: ['Reset Knobs', 'In the app it puts every turntable control back where it starts and leaves the record running. Here it switches every section on, sets the speed to 33 and lowers the needle.'],
    mod: ['Speed and Cartridge', 'How the record is turning: its speed, how long one turn takes, and and whether the deck is on speed. Below, the cartridge on the arm, drawn large.'],
    rec: ['The Record: scratch it', 'Take hold of the record and drag it back and forth: the sound goes with your hand, backwards and forwards. Hold it still and it goes quiet. Let go and the motor takes it up again.'] };

  // ---------- the page part: the box, the deck with its buttons, the knobs ----------
  const knob = k => {
    if (k.b) return `<svg viewBox="0 0 100 62" aria-hidden="true"><rect class="lit" x="14" y="5" width="72" height="52" rx="5" fill="none" stroke="rgb(${INK})" stroke-width="1.5"/>${[0, 1].map(i => `<rect x="${20 + i * 32}" y="18" width="28" height="35" fill="#b9c3e4" stroke="rgba(${INK},.8)"/>`).join('')}</svg>`;
    if (k.w) return `<svg viewBox="0 0 100 62" aria-hidden="true">${k.w.map((w, i) => { const n = k.w.length, y = n === 2 ? 18 + i * 28 : 12 + i * 19, h = n === 2 ? 23 : 18, on = i === 0;
      return (k.red ? `<rect x="18" y="${y - h / 2}" width="64" height="${h}" rx="6" fill="${on ? '#8e3a34' : 'none'}" stroke="${on ? '#6e1612' : `rgba(${INK},.4)`}"/>` : on ? `<rect class="lit" x="18" y="${y - h / 2}" width="64" height="${h}" rx="4" fill="none" stroke="rgb(${INK})" stroke-width="1.5"/>` : `<rect x="18" y="${y - h / 2}" width="64" height="${h}" rx="4" fill="none" stroke="rgba(${INK},.4)"/>`) + `<text x="50" y="${y + 5}" font-size="15" fill="${k.red && on ? '#fff' : `rgba(${INK},${on ? 1 : .6})`}">${w}</text>`; }).join('')}</svg>`;
    const p = (r, d) => { const a = d * Math.PI / 180; return [50 + r * Math.cos(a), 31 + r * Math.sin(a)]; }, ln = (a, b, w, o) => `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="rgba(${INK},${o})" stroke-width="${w}"/>`;
    let g = ''; if (k.r) k.r.forEach((n, i) => { const q = p(26, 135 + 270 * i / (k.r.length - 1)); g += `<text x="${q[0]}" y="${q[1] + 4}" font-size="11" fill="rgba(${INK},${Math.abs(i / (k.r.length - 1) - k.v) < .05 ? 1 : .6})">${n}</text>`; }); else for (let i = 0; i < 11; i++) g += ln(p(22, 135 + 27 * i), p(i % 5 ? 25.5 : 28, 135 + 27 * i), 1, .7);
    for (let i = 0; i < 18; i++) g += ln(p(17, i * 20), p(14, i * 20), .8, .45);
    return `<svg viewBox="0 0 100 62" aria-hidden="true">${g}<circle class="lit" cx="50" cy="31" r="18.5" fill="none" stroke="rgb(${INK})" stroke-width="1.6"/><circle cx="50" cy="31" r="13" fill="none" stroke="rgba(${INK},.5)"/>${ln(p(4, 135 + 270 * k.v), p(17, 135 + 270 * k.v), 2.4, 1)}</svg>`; };
  // the cartridge in the box beside the deck: the app's own side view (KBAmp3_TtDeck cart:needle:), the one-piece pencil
  const N0 = [20, 82], C0 = [104, 50], at = (b, u, n) => [b[0] + .933 * u + .36 * n, b[1] - .36 * u + .933 * n], pp = a => 'M' + a.map(q => q.map(v => v.toFixed(1)).join(' ')).join('L') + 'z';
  const CP = { lift: [at(C0, 2, -13), at(C0, 8, -13), [126, 24], [144, 17], [145, 23], [130, 29]], plug: [at(C0, 10, -6), at(C0, 30, -6), at(C0, 30, 6), at(C0, 10, 6)], body: [at(N0, 0, -4), at(C0, 0, -9), at(C0, 0, 9), at(N0, 0, 4)], band: [at(N0, 26, -5.2), at(N0, 34, -5.6), at(N0, 34, 5.6), at(N0, 26, 5.2)], col: [at(C0, 0, -15), at(C0, 10, -15), at(C0, 10, 15), at(C0, 0, 15)], dot: at(N0, 14, -1), s0: at(N0, 2, 3) };
  const CART = `<svg viewBox="8 8 148 92" aria-hidden="true"><g fill="${PAPER}" stroke="rgb(${INK})" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round"><path d="${pp(CP.lift)}"/><path d="${pp(CP.plug)}"/><path d="${pp(CP.body)}"/><path d="${pp(CP.band)}" fill="#b9c3e4" stroke-width=".8"/><circle cx="${CP.dot[0]}" cy="${CP.dot[1]}" r="2.4" fill="rgb(${INK})" stroke="none"/><path d="${pp(CP.col)}"/><path d="M${at(C0, 5, -15)}L${at(C0, 5, 15)}" stroke-width=".6" opacity=".6"/><path d="M${CP.s0}l-7 6v3"/></g></svg>`;
  const GUITAR = `<svg viewBox="0 0 60 60" aria-hidden="true"><g fill="none" stroke="rgb(${INK})" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M42 6l8 8-3 2-2-1-15 15" /><path d="M30 30c-3-4-9-5-12-2-2 2-1 5-4 6-5 1-9 4-8 10 1 7 8 11 14 9 5-2 5-6 7-9 2-2 5-1 7-3 3-3 2-8-4-11z" fill="#dde2f1"/><circle cx="21" cy="40" r="3.4"/><path d="M15 46l8-8M12 41l5 5"/></g></svg>`;
  const DISC = `<svg viewBox="0 0 60 60" aria-hidden="true"><g fill="none" stroke="rgb(${INK})"><circle cx="30" cy="30" r="25" fill="#1e2f6b" stroke-width="1.6"/><circle cx="30" cy="30" r="20" stroke="#fff" stroke-opacity=".3"/><circle cx="30" cy="30" r="15" stroke="#fff" stroke-opacity=".3"/><circle cx="30" cy="30" r="9" fill="#dde2f1" stroke="none"/><circle cx="30" cy="30" r="1.6" fill="rgb(${INK})" stroke="none"/></g></svg>`;
  let inst = 1;      // the page opens in Instrument Mode: 8 warps in C
  const bt = (id, n, st) => `<button type="button" data-p="${id}" aria-label="${n}" style="${st}"></button>`;
  root.innerHTML = `<div class="ttbox" role="status"><div class="nm">TURNTABLE<small>${touch ? 'Drag the record to scratch it. Tap any knob to see what it does.' : 'Drag the record to scratch it. Point at any knob to see what it does.'}</small></div><div class="tx" hidden></div></div>
    <div class="ttmode" role="group" aria-label="Instrument Mode or Music Mode">${[1, 0].map(m => `<button type="button" data-m="${m}" aria-pressed="${m === inst}"${m === inst ? ' class="on"' : ''}><span class="pc">${m ? GUITAR : DISC}</span><span class="w">${m ? 'INSTRUMENT' : 'MUSIC'} MODE</span></button>`).join('')}</div>
    <div class="ttrow"><div class="ttdeck"><canvas role="img" aria-label="A record player drawn in blue ink. Drag the record round to scratch it."></canvas><div class="ttb2"></div></div>
    <div class="ttside" data-mod><b class="tab">SPEED AND CARTRIDGE</b><div class="say"></div><div class="crt"><span>MM · moving magnet</span>${CART}</div></div></div>
    <div class="ttknobs">${window.TT_KNOBS.map((s, si) => `<fieldset style="--n:${s.k.length};--s:${s.span}"><legend><button type="button" class="sw" data-o="${si}" role="switch" aria-checked="true" aria-label="${s.s.toLowerCase()} section"><i>ON</i><i>OFF</i></button>${s.s}</legend>${s.k.map((k, i) => `<button type="button" class="k${k.g ? ' gray' : ''}" data-k="${si}.${i}" aria-label="${esc(k.t)}">${knob(k)}<b>${k.n}</b></button>`).join('')}</fieldset>`).join('')}</div><div class="ttinst"></div>`;
  const box = root.querySelector('.ttbox'), nm = box.querySelector('.nm'), tx = box.querySelector('.tx'), cv = root.querySelector('canvas'), bts = root.querySelector('.ttb2');

  // The round picture beside a knob's text: what that knob really does, over and over. Needle Dust is the page's own close-up of the needle; Stylus Age a sharp tip wearing round.
  const pen = (d, f, w, o) => `<path d="${d}" fill="${f || 'none'}" stroke-width="${w}"${o ? ` opacity="${o}"` : ''}/>`, TM = 'values="A;A;B;B;A" keyTimes="0;.22;.5;.72;1" dur="3.6s" repeatCount="indefinite"', anim = (n, a, b) => `<animate attributeName="${n}" ${TM.replace(/A/g, a).replace(/B/g, b)}/>`;
  const tipNew = 'M170 146L230 146L230 196L215 292C210 305 201.5 326 200 330L200 330C198.5 326 190 305 185 292L170 196z', tipOld = 'M170 146L230 146L230 196L223 284C221 302 215 313 202 313L202 313C187 311 179 298 177 280L170 196z';
  const scuffs = 'M190 291L196 297M204 286L211 292M197 303L204 305M208 300L212 296';
  const LENS = {
    'Needle Dust': () => { const b = document.querySelector('.bub'); return b ? b.innerHTML : ''; },
    'Stylus Age': () => `<svg viewBox="0 0 400 400" role="img" aria-label="A close-up of the needle in the groove, going from a sharp new point to a round, uneven worn one and back"><clipPath id="sl"><circle cx="200" cy="200" r="192"/></clipPath><circle cx="200" cy="200" r="194" fill="#fbfaf7"/><g clip-path="url(#sl)"><path d="M0 250H116L200 338 284 250H400V400H0z" fill="#c6c9da"/><g stroke="#36437a" stroke-linejoin="round" stroke-linecap="round">${pen('M24 284H128M272 284H380M44 318H160M240 318H358M74 354H330', '', 2.5, .35)}${pen('M84 26H316V50H84z', '#fbfaf7', 6)}${pen('M118 50H282V118H118z', '#e4e6ee', 6)}${pen('M118 74H282', '', 3, .5)}${pen('M150 118H250L238 146H162z', '#fbfaf7', 6)}<path d="${tipNew}" fill="#fff" stroke-width="6">${anim('d', tipNew, tipOld)}</path>${pen('M170 196H230M200 196V298', '', 2.5, .35)}${pen('M0 250H116L200 338 284 250H400', '', 6)}<path d="${scuffs}" stroke-width="2.4" opacity="0">${anim('opacity', 0, .5)}</path></g></g><circle cx="200" cy="200" r="193" fill="none" stroke="#36437a" stroke-width="11"/></svg>` };

  let shown = null;
  function say(key, t) {      // the name makes way for the text; nothing pointed at: the name again
    if (shown === key) return; shown = key; nm.hidden = !!t; tx.hidden = !t; root.querySelectorAll('.k.at').forEach(e => e.classList.remove('at'));
    const ln = t && LENS[t[0]] ? LENS[t[0]]() : ''; tx.classList.toggle('ln', !!ln); if (!t) return; tx.innerHTML = `${ln ? `<span class="lens">${ln}</span>` : ''}<b>${esc(t[0])}</b> ${esc(t[1])}`; tx.querySelectorAll('.lens svg').forEach(v => { if (v.setCurrentTime) v.setCurrentTime(0); }); tx.scrollTop = 0;
    let z = innerWidth < 760 ? 18 : 25; tx.style.fontSize = z + 'px'; while (z > 12 && tx.scrollHeight > tx.clientHeight + 1) tx.style.fontSize = (z -= .5) + 'px'; }
  const textOf = el => { if (el.dataset.p) return PARTS[el.dataset.p]; if (el.dataset.o) { const s = window.TT_KNOBS[el.dataset.o]; return [s.s[0] + s.s.slice(1).toLowerCase() + ': on or off', s.o]; } const [a, b] = el.dataset.k.split('.'), k = window.TT_KNOBS[a].k[b]; return [k.t, k.d]; };
  const keyOf = el => el.dataset.p || (el.dataset.o ? 'o' + el.dataset.o : el.dataset.k), tell = el => { say(keyOf(el), textOf(el)); if (el.dataset.k) el.classList.add('at'); };

  // ---------- the state, and the sound ----------
  let on = !calm, dir = 1, cue = false, sel = 0, drive = 0, lampT = 0, cur = on ? 1 : 0, rot = .06, held = false, lift = 0, liftW = 0, heard = false, ctx = null, node = null, snd = null, pos = 0, grabA = 0, hv = 0, ht = 0, fast = false;
  const RPM = [100 / 3, 45, 78], off = Array(12).fill(false);      // off: the sections switched off
  const send = m => { if (node) node.port.postMessage(m); else if (snd) snd.msg(m); };
  const state = () => send({ on, dir, cue, speed: sel, sec: off, dd: !!drive });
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
  // the song is made beside the page, not on it, so the record never hitches when the sound is first turned on; where that is not allowed, the page makes it itself
  const song = sr => new Promise(ok => { const here = () => ok(groove(sr)); try { const u = URL.createObjectURL(new Blob([`const TAU=${TAU};${groove};const m=groove(${sr});postMessage(m,[m[0].buffer,m[1].buffer])`], { type: 'text/javascript' })), w = new Worker(u); let done = false; const end = f => { if (done) return; done = true; w.terminate(); URL.revokeObjectURL(u); f(); };
    w.onmessage = e => end(() => ok(e.data)); w.onerror = e => { e.preventDefault(); end(here); }; setTimeout(() => end(here), 4000); } catch (_) { here(); } });
  let ready = null, asleep = 0;
  // An iPhone lets a page make sound only once it has seen a quick tap; a drag never counts. So any first tap on the page gets the sound ready (quietly),
  // and until then the record says so.
  let out = null; const hint = document.createElement('div'); hint.className = 'tthint'; hint.textContent = touch ? 'Tap for sound' : 'Click for sound'; root.querySelector('.ttdeck').append(hint);
  // it is a button of its own: it starts the sound and leaves the record turning, and never takes hold of the record under it (Keith, Dec 18)
  hint.tabIndex = 0; hint.setAttribute('role', 'button'); { const go = e => { e.preventDefault(); e.stopPropagation(); if (!on) { on = true; dir = 1; } audio(); state(); last = ''; place(); }; hint.addEventListener('click', go); hint.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') go(e); }); }
  // a hand-drawn note that points at play/stop, like the one by the cab's zoom (Keith, Dec 18). It goes away with the first sound
  const note = document.createElement('div'); note.className = 'ttnote'; note.setAttribute('aria-hidden', 'true');
  note.innerHTML = `<svg viewBox="0 0 170 96"><g transform="rotate(-5 50 50)"><text x="4" y="40">Press</text><text x="14" y="72">here</text></g><g fill="none" stroke-linecap="round" stroke-linejoin="round">${['h', 'l'].map(w => `<path class="${w}" d="M88 58C114 52 134 62 133 88M120 77L133 92L146 78"/>`).join('')}</g></svg>`;
  root.querySelector('.ttdeck').append(note);
  const lively = () => { const ok = ctx && ctx.state === 'running' && heard; hint.hidden = note.hidden = !!ok; if (out && heard) out.gain.setTargetAtTime(1, ctx.currentTime, .015); };
  // ONE RECORD FOR THE EYE AND THE EAR (Keith, Dec 18: the needle and the sound were not in the same place). The sound says where its needle is, many times a second;
  // the drawn record follows what is coming out of the speakers right now, which is a little behind what is being made
  const heads = [], lag = () => ctx ? Math.min(.5, ctx.outputLatency || ctx.baseLatency || 0) : 0; let fixT = 0;
  const heardAt = () => { if (!ctx || ctx.state !== 'running' || !heads.length) return null; const T = ctx.currentTime - lag(), h = heads[heads.length - 1]; if (T - h[0] > .25) return null; let q = heads[0]; for (const e of heads) { if (e[0] > T) break; q = e; } return [q[0] - T > .3 ? h[1] : q[1] + (T - q[0]) * q[2], q[2]]; };
  function follow(dt) {      // true: the record was turned by the sound
    const h = heardAt(); if (!h) return false; const go = h[1] * dt; let d = h[0] - needleAt() - go; d -= Math.round(d); fixT -= dt;      // d: how far apart they are, once this picture's own turn is taken off
    if (Math.abs(d) > .06) { if (fixT <= 0) { send({ ph: needleAt() + go + lag() * h[1] }); fixT = .6; } return false; }      // far apart (the sound had been asleep): move the sound, never the record
    rot = (rot + go + d * (1 - Math.exp(-dt / .06)) + 10) % 1; return true; }
  function audio(quiet) {
    if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) { return; }
      try { navigator.audioSession.type = 'playback'; } catch (_) {}      // an iPhone with its ring switch on silent plays it too, as it does music
      out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination); ctx.onstatechange = () => { if (ctx.state === 'running' && !heard) asleep = 0; lively(); };
      ready = (async () => { const mus = await song(ctx.sampleRate);
        try { await ctx.audioWorklet.addModule('vn/core.js'); await ctx.audioWorklet.addModule('tt/engine.js?8'); node = new AudioWorkletNode(ctx, 'sve-turntable', { numberOfInputs: 0, outputChannelCount: [2] }); node.connect(out); node.port.onmessage = e => { heads.push(e.data); if (heads.length > 90) heads.shift(); }; }
        catch (_) { node = null; snd = new TTDeckSound(ctx.sampleRate); const sp = ctx.createScriptProcessor(1024, 0, 2); sp.onaudioprocess = e => { snd.render(e.outputBuffer.getChannelData(0), e.outputBuffer.getChannelData(1), e.outputBuffer.length); heads.push([(e.playbackTime || ctx.currentTime) + e.outputBuffer.duration, snd.ph, snd.vel * snd.turn()]); if (heads.length > 90) heads.shift(); }; sp.connect(out); root._sp = sp; }
        send({ mus, ph: needleAt() + lag() * RPM[sel] / 60 * cur, cur }); state(); if (inst && window.ttInstr && ttInstr.bend) send({ bend: off[7] ? null : ttInstr.bend(), loud: off[7] ? null : ttInstr.loud() }); if (held) send({ scr: true, pos: pos * ctx.sampleRate }); })(); }
    if (ctx.state !== 'running') ctx.resume().catch(() => {}); if (!quiet) heard = true; asleep = 0; lively(); }
  function press(id) {
    if (id === 'reset') { off.fill(false); flat = 1; sel = 0; if (cue) { cue = false; liftW = .25; } root.querySelectorAll('fieldset.off').forEach(f => { f.classList.remove('off'); f.querySelector('.sw').setAttribute('aria-checked', true); }); audio(); state(); last = ''; place(); return; }
    if (id === 'rev') { if (on && dir < 0) dir = 1; else { on = true; dir = -1; } } else if (id === 'play') { if (on && dir > 0) on = !heard; else { on = true; dir = 1; } }      // REV turns it round and back; one key plays and stops. The page opens with the record turning in silence, so the first press starts the sound
    else if (id === 'cue') { cue = !cue; liftW = .25; } else if (id === 'drv') drive = 1 - drive; else if (id === 'sd' || id === 'su') sel = Math.max(0, Math.min(2, sel + (id === 'su' ? 1 : -1))); else sel = +id[1];
    audio(); state(); place(); }

  // ---------- the drawing: the app's measurements, seen from 18 degrees above ----------
  const E = 18 * Math.PI / 180, ce = Math.cos(E), se = Math.sin(E), PW = 272, PD = 350, PH = 50, cxP = -45, czP = 178, Rp = 150, yP = PH + 26, yR = yP + 1.6, in1 = 140 / 6, XL = 278, VW = XL + 282, VT = 226, VB = 22;      // XL: from the deck's middle to the picture's left edge; the counterweight needs the room on the right
  const c = cv.getContext('2d'); let k = 1, OX = 0, OY = 0, dpr = 1, w1 = 1;
  const P = (x, y, z) => [OX + x * k, OY - (y * ce + z * se) * k];
  const path = pts => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); };
  const pl = pts => path(pts.map(p => P(...p))), fill = f => { c.fillStyle = f; c.fill(); }, ink = (w = 1, a = .92) => { c.strokeStyle = `rgba(${INK},${a})`; c.lineWidth = w * w1; c.stroke(); };
  const ell = (x, y, z, r) => { const q = P(x, y, z); c.beginPath(); c.ellipse(q[0], q[1], r * k, r * se * k, 0, 0, TAU); }, seg = (a, b, w, o) => { c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); ink(w, o); };
  const txt = (s, q, size, al = 'center', a = 1, col) => { c.font = `${size * k}px "Patrick Hand",Noteworthy,cursive`; c.textAlign = al; c.textBaseline = 'middle'; if (col === 'halo') { c.strokeStyle = PAPER; c.lineWidth = 4 * w1; c.strokeText(s, q[0], q[1]); col = null; } c.fillStyle = col || `rgba(${INK},${a})`; c.fillText(s, q[0], q[1]); };
  let flat = 1;      // 1 warped as drawn, 0 flat: the WARPS section switched off
  const WARP = [[.13, 1, .085], [.62, .55, .06]], warpAt = th => (inst && window.ttInstr && ttInstr.height ? Math.min(((radius() - (sel === 0 ? 2 : 1.75) * in1) * se - 6) / ce, (h => 8 * h + 4 * h * h)(ttInstr.height(((th % 1) + 1) % 1))) : WARP.reduce((h, [p, g, s]) => { let d = th - p; d -= Math.round(d); return h + g * Math.exp(-.5 * d * d / (s * s)); }, 0) * 9) * flat;
  const lp = (r, Rr) => (r / Rr) * (r / Rr);      // how much of the warp reaches radius r: none at the label, all of it at the rim
  const radius = () => [6, 3.5, 5][sel] * in1;
  // the front, as the app has it (Dec 18): a small REV at the left, the speed in the middle with more room, PLAY / STOP at the right
  const fX0 = -PW + 9, fG = 10, fT = 2 * PW - 18 - 2 * fG, fR = .12 * fT, fS = .58 * fT, fW = fT - fR - fS, xa = fX0 + fR + fG, xb = xa + fS;
  const spot = { rev: [fX0 + fR / 2, fR / 2 - 3, 0], play: [fX0 + fR + fS + 2 * fG + fW / 2, fW / 2 - 3, 2] }, lit = () => !on ? -1 : dir < 0 ? 0 : 2;
  const SPD = { win: [xa + 3, xa + 74], sl: [xa + 86, xb - 116], key: s => [xb - 106 + s * 34, xb - 106 + s * 34 + 31] };
  const pillAt = () => { const px = -PW + 35, pz = PD - 30, a = P(px, PH + 13 + 3.6 + 8, pz), w = (drive ? 66 : 54) * k; return [a[0] + 18 * k, a[1] - 4 * k, w, 14 * k]; };
  const marks = window.TT_MARKS || [.08, .23, .41, .57, .77, .9];
  function place() {      // the real buttons, laid over the drawn ones, so fingers, keys and screen readers all find them
    const b = cv.getBoundingClientRect(), W = b.width, H = b.height; if (!W) return; const pc = (x0, y0, x1, y1) => `left:${x0 / W * 100}%;top:${y0 / H * 100}%;width:${(x1 - x0) / W * 100}%;height:${(y1 - y0) / H * 100}%`;
    const q = (id, n, a, z, g = 0, more = 0, less = 0) => bt(id, n, pc(Math.min(a[0], z[0]) - g, Math.min(a[1], z[1]) - g - more, Math.max(a[0], z[0]) + g, Math.max(a[1], z[1]) + g + less)); const h = [];
    for (const [id, [x, hw]] of Object.entries(spot)) h.push(q(id, { rev: 'Reverse', play: on && dir > 0 && heard ? 'Stop' : 'Play' }[id], P(x - hw - 3, 44, 0), P(x + hw + 3, 4, 0), 2));
    for (let s = 0; s < 3; s++) { const [x0, x1] = SPD.key(s); h.push(q('s' + s, ['33', '45', '78'][s] + ' rpm', P(x0, 42, 0), P(x1, 8, 0), 1)); }
    h.push(q('sd', 'Speed down', P(SPD.win[0], 42, 0), P(SPD.win[0] + 14, 8, 0), 1)); h.push(q('su', 'Speed up', P(SPD.win[1] - 14, 42, 0), P(SPD.win[1], 8, 0), 1));
    { const [x, y, w, hh] = pillAt(); h.push(q('drv', drive ? 'Direct drive: switch to belt drive' : 'Belt drive: switch to direct drive', [x, y], [x + w, y + hh], 2)); }
    h.push(q('reset', 'Reset knobs', P(138, PH, 172), P(222, PH, 140), 1, touch ? 10 : 0, touch ? 6 : 0));
    h.push(q('cue', cue ? 'Cue lever: up' : 'Cue lever: down', P(PW - 52, PH + 16, 62), P(PW - 2, PH, 6), 1));
    { const a = P(spot.play[0] - spot.play[1] * .2, 46, 0); note.style.left = a[0] / W * 100 + '%'; note.style.top = a[1] / H * 100 + '%'; }
    const f = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.p : null; bts.innerHTML = h.join(''); if (f) { const e = bts.querySelector(`[data-p="${f}"]`); if (e) e.focus({ preventScroll: true }); } }
  function size() { const W = cv.clientWidth; if (!W) return; dpr = Math.min(2.5, devicePixelRatio || 1); k = W / VW; const H = (VT + VB) * k; cv.style.height = H + 'px'; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); OX = XL * k; OY = VT * k; w1 = Math.max(.8, Math.min(1.7, k * .62)); place(); last = ''; }
  let last = '';
  function draw() {
    const strobe = drive && (held || cur !== 0), key = [rot.toFixed(5), lift.toFixed(3), on, dir, sel, cue, cv.width, cur === 0, held, Math.abs(cur) < .98, drive, strobe ? lampT.toFixed(3) : ''].join(); if (key === last) return; last = key;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, cv.width, cv.height); c.lineCap = c.lineJoin = 'round';
    for (const fx of [-PW + 34, PW - 34]) { const r = 26, z = 34; ell(fx, -18, z, r * .88); fill(PAPER); ink(1); pl([[fx - r, 0, z], [fx + r, 0, z], [fx + r * .88, -18, z], [fx - r * .88, -18, z]]); fill(PAPER); seg(P(fx - r, 0, z), P(fx - r * .88, -18, z), 1); seg(P(fx + r, 0, z), P(fx + r * .88, -18, z), 1);
      for (let q = 1; q < 4; q++) { const e = P(fx, -18 * q / 4, z), rr = r * (1 - .03 * q); c.beginPath(); c.ellipse(e[0], e[1], rr * k, rr * se * k, 0, 0, Math.PI); ink(.6, .45); } }
    pl([[-PW, PH, 0], [PW, PH, 0], [PW, PH, PD], [-PW, PH, PD]]); fill(PAPER); ink(1.3); pl([[-PW, 0, 0], [PW, 0, 0], [PW, PH, 0], [-PW, PH, 0]]); fill(PAPER); ink(1.3);
    for (let q = 0; q < 9; q++) { c.beginPath(); for (let x = -PW + 2; x <= PW - 2; x += 9) { const e = P(x, 5 + q * 4.6 + 1.4 * Math.sin(x * .02 + q * 1.7) + .7 * Math.sin(x * .051 + q), 0); x < -PW + 3 ? c.moveTo(...e) : c.lineTo(...e); } ink(.5, .22); }
    seg(P(-PW + 4, PH - 3, 0), P(PW - 4, PH - 3, 0), .6, .4);
    // belt drive: a belt goes round behind the capstan and round the platter, ribs and marks turning with the record
    const runR = belted(); if (!drive) runR.back();
    { const t = P(cxP, yP, czP); c.beginPath(); for (let q = 0; q <= 72; q++) c.lineTo(...P(cxP - Rp * Math.cos(Math.PI * q / 72), PH + 2, czP - Rp * Math.sin(Math.PI * q / 72))); c.lineTo(t[0] + Rp * k, t[1]); c.lineTo(t[0] - Rp * k, t[1]); c.closePath(); fill(drive ? '#26305a' : PAPER); ink(1.1); }
    if (!drive) runR.edge(); else dots(strobe);
    ell(cxP, yP, czP, Rp); fill(PAPER); ink(1.1);
    // the record: warped, its grooves, its label turning
    const Rr = radius(), Lr = (sel === 0 ? 2 : 1.75) * in1, o = P(cxP, yR, czP);
    // the rubber mat under the record: countersunk rings, a dark cut with a lit lip below it
    { const Rm = Rp - 3; ell(cxP, yP + .2, czP, Rm); fill('#dde1eb'); ink(.8, .55); for (const f of [.93, .71, .47, .26]) { const r = Rm * f, q = P(cxP, yP + .2, czP); c.beginPath(); c.ellipse(q[0], q[1], r * k, r * se * k, 0, 0, TAU); ink(.9, .3); c.beginPath(); c.ellipse(q[0], q[1], (r + .8) * k, (r + .8) * se * k, 0, 0, TAU); c.strokeStyle = 'rgba(255,255,250,.85)'; c.lineWidth = .8 * w1; c.stroke(); } }
    // the record as a sheet of little pieces, drawn back to front: where a warp lifts the near edge past the eye's angle you see its dark underside,
    // and under it the mat in shadow, darkest where the record comes down to touch it, lighter where the gap is wide and the light gets in
    const NA = 120, rr = [Lr, Lr + 7]; for (let r = Lr + 12.6; r < Rr - 6; r += 5.6) rr.push(r); rr.push(Rr - 4, Rr); const NR = rr.length - 1;      // the run-out by the label and the lead-in at the edge are bands of their own
    const hw = []; for (let q = 0; q <= NA; q++) hw.push(warpAt(q / NA + rot)); const lift3 = (r, q) => lp(r, Rr) * hw[q % NA];
    const at3 = (r, q, h) => { const a = TAU * q / NA; return [cxP + r * Math.cos(a), yR + h, czP + r * Math.sin(a)]; };
    // (app, Dec 18) under the album the mat is darker, and darker still toward the middle: solid colours, so the pieces show no seams
    { const mat = t => `rgb(${[221, 225, 235].map((p, i) => Math.round(p + ([30, 47, 107][i] - p) * t)).join()})`, sh = (r, q) => { const g = lift3(Math.min(r, Rr), q) + 1.6; return Math.min(.85, .22 + .3 * (1 - (r - Lr) / (Rr - Lr)) + .3 * Math.exp(-g / 7)); }; let any = false;
      for (let q = 0; q < NA; q++) { if (Math.max(hw[q], hw[q + 1]) < .4) { pl([at3(Rr - 1, q, -1.6), at3(Rr + 3.5, q, -1.6), at3(Rr + 3.5, q + 1, -1.6), at3(Rr - 1, q + 1, -1.6)]); fill(`rgba(${INK},.12)`); continue; } any = true;
        for (let j = 0; j <= NR; j++) { const r0 = j < NR ? rr[j] : Rr, r1 = j < NR ? rr[j + 1] : Rr + 3.5, t = (sh(r0, q) + sh(Math.min(r1, Rr), q + 1)) / 2; pl([at3(r0, q, -1.6), at3(r1, q, -1.6), at3(r1, q + 1, -1.6), at3(r0, q + 1, -1.6)]); if (j < NR) { c.fillStyle = c.strokeStyle = mat(t); c.lineWidth = .7; c.fill(); c.stroke(); } else fill(`rgba(${INK},${t * .4})`); } }
      if (any) { const q = P(cxP, yP + .2, czP), Rm = Rp - 3; for (const f of [.93, .71, .47, .26]) { const r = Rm * f; c.beginPath(); c.ellipse(q[0], q[1], r * k, r * se * k, 0, 0, TAU); ink(.7, .3); c.beginPath(); c.ellipse(q[0], q[1], (r + .8) * k, (r + .8) * se * k, 0, 0, TAU); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = .6 * w1; c.stroke(); } } }
    // (app, Dec 19) THE RECORD, darker, with the Warp Mixer on it: loud warps darker with bolder grooves, silent ones fading to bare. The warps' tops catch the light, a warp bent down is in shade
    const onMix = inst && !off[7] && window.ttInstr && ttInstr.dark, top = Math.max(1e-6, ...hw.map(Math.abs)), ld = hw.map((_, q) => onMix ? ttInstr.dark((((q / NA + rot) % 1) + 1) % 1) : 1);
    const skin = hw.map((_, q) => { const n = Math.min(NA, q + 1), v = (ld[q] + ld[n]) / 2, l = top > .6 ? Math.max(-1, Math.min(1, (hw[q] + hw[n]) / (2 * top) * 1.25)) : 0, col = [203, 209, 224], to = (t, a) => t.forEach((x, i) => { col[i] += (x - col[i]) * a; }); if (v < 1) to([252, 252, 248], .88 * (1 - v)); else to([30, 47, 107], .42 * (v - 1)); if (l > 0) to([255, 255, 255], .6 * l); else to([30, 47, 107], Math.min(.3, -.3 * l)); return { c: `rgb(${col.map(Math.round).join()})`, g: v }; });
    const bits = [], dep = p => p[2] * ce - p[1] * se, area = t => (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1]);
    for (let q = 0; q < NA; q++) for (let j = 0; j < NR; j++) { const w = [at3(rr[j], q, lift3(rr[j], q)), at3(rr[j + 1], q, lift3(rr[j + 1], q)), at3(rr[j + 1], q + 1, lift3(rr[j + 1], q + 1)), at3(rr[j], q + 1, lift3(rr[j], q + 1))];
      const fl = [at3(rr[j], q, 0), at3(rr[j + 1], q, 0), at3(rr[j + 1], q + 1, 0)].map(p => P(...p)), s = w.map(p => P(...p)), under = area(s.slice(0, 3)) * area(fl) < 0;
      bits.push({ d: (dep(w[0]) + dep(w[2])) / 2, s, under, edge: j === NR - 1, band: j === 0 || j === NR - 1, groove: j > 0, h: (w[1][1] - yR), q, j });
      // (app, Dec 18) the album's own edge where a warp lifts it at the front: thin and solid, about 1.4 mm
      if (j === NR - 1 && hw[q] > .6 && hw[(q + 1) % NA] > .6 && Math.sin(TAU * (q + .5) / NA) < 0) { const lo = [w[2], w[1]].map(p => [p[0], p[1] - 1.4, p[2]]); bits.push({ d: (dep(w[0]) + dep(w[2])) / 2 - .0005, rim: [w[1], w[2], ...lo].map(p => P(...p)) }); } }
    // the scratch marks ride on the record, up and over the warps, hidden when that bit of it faces away
    { const grid = new Map(bits.map(b => [b.q * 99 + b.j, b])); marks.forEach((m, i) => { const a = TAU * m, r = Lr + 14 + (Rr - Lr - 30) * ((i * .37 + .2) % 1), e = [[r, a], [r + 11, a + .05]].map(([r, a]) => { const A = -(a + TAU * rot), t = ((A / TAU + rot) % 1 + 1) % 1; return [cxP + r * Math.cos(A), yR + .3 + lp(r, Rr) * warpAt(A / TAU + rot), czP + r * Math.sin(A)]; });
      const A = -(a + TAU * rot), q = Math.floor((((A / TAU) % 1) + 1) % 1 * NA) % NA; let j = 0; while (j < NR - 1 && rr[j + 1] < r + 5) j++; const b = grid.get(q * 99 + j); if (b && !b.under) bits.push({ d: b.d - .001, mark: e.map(p => P(...p)) }); }); }
    bits.sort((a, b) => b.d - a.d); const mid = czP * ce - yR * se;
    const mix = t => `rgb(${[252, 252, 248].map((p, i) => Math.round(p + ([30, 47, 107][i] - p) * t)).join()})`;
    const piece = b => { if (b.mark) { seg(b.mark[0], b.mark[1], 1.1, .6); return; } if (b.rim) { path(b.rim); c.fillStyle = c.strokeStyle = '#4a5378'; c.lineWidth = .6; c.fill(); c.stroke(); seg(b.rim[2], b.rim[3], .7, .6); return; }
      path(b.s); c.fillStyle = b.under ? mix(.5 + .18 * Math.max(0, 1 - b.h / 22)) : skin[b.q].c; c.fill(); c.strokeStyle = c.fillStyle; c.lineWidth = .7; c.stroke();
      if (b.under) { c.beginPath(); c.moveTo(...b.s[1]); c.lineTo(...b.s[2]); ink(b.edge ? 1.3 : .4, b.edge ? .95 : .25); return; }
      if (b.groove || b.edge) { c.beginPath(); c.moveTo(...b.s[1]); c.lineTo(...b.s[2]); { const g = skin[b.q].g; ink(b.edge ? 1.3 : .35 + .35 * g, b.edge ? .92 : Math.min(.85, .08 + .34 * g)); } } };
    const back = bits.filter(b => b.d >= mid), front = bits.filter(b => b.d < mid); back.forEach(piece);
    c.beginPath(); for (let a = 2.05; a < 2.62; a += .05) { const r = Rr * .86; c.lineTo(...P(cxP + r * Math.cos(a), yR + .7 * warpAt(a / TAU + rot), czP + r * Math.sin(a))); } c.strokeStyle = `rgba(${INK},.13)`; c.lineWidth = 4 * k; c.stroke();
    c.save(); c.translate(o[0], o[1]); c.scale(k, se * k); c.rotate(TAU * rot);      // on the record itself
    c.beginPath(); c.arc(0, 0, Lr, 0, TAU); c.fillStyle = PAPER; c.fill(); c.strokeStyle = `rgba(${INK},.92)`; c.lineWidth = 1.3; c.stroke(); c.beginPath(); c.arc(0, 0, Lr - 3.5, 0, TAU); c.strokeStyle = `rgba(${INK},.4)`; c.lineWidth = .6; c.stroke();
    c.fillStyle = `rgb(${INK})`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '13.5px "Patrick Hand",Noteworthy,cursive'; c.fillText('SVE RECORDS', 0, -Lr * .52); c.font = '10px "Patrick Hand",Noteworthy,cursive'; c.globalAlpha = .7; c.fillText('side A · ' + ['33', '45', '78'][sel], 0, Lr * .56); c.globalAlpha = 1;
    c.beginPath(); c.moveTo(-Lr * .72, 0); c.lineTo(-9, 0); c.moveTo(9, 0); c.lineTo(Lr * .72, 0); c.strokeStyle = `rgba(${INK},.4)`; c.lineWidth = .7; c.stroke(); if (sel === 1) { c.beginPath(); c.arc(0, 0, .75 * in1, 0, TAU); c.fillStyle = '#e3e6f0'; c.fill(); c.strokeStyle = `rgba(${INK},.8)`; c.stroke(); }
    c.restore(); { const a = P(cxP, yR, czP), b = P(cxP, yR + 6, czP), r = 2.6 * k; c.beginPath(); c.rect(a[0] - r, b[1], 2 * r, a[1] - b[1]); fill(PAPER); seg([a[0] - r, a[1]], [a[0] - r, b[1]], .9); seg([a[0] + r, a[1]], [a[0] + r, b[1]], .9); ell(cxP, yR + 6, czP, 2.6); fill(PAPER); ink(.9); }
    front.forEach(piece);
    if (drive) {      // the strobe lamp at the platter's front left, its light falling on the dots
      const lA = 228 * Math.PI / 180, lx = cxP + (Rp + 26) * Math.cos(lA), lz = czP + (Rp + 26) * Math.sin(lA), b = P(lx, PH, lz), tp = P(lx, PH + 28, lz);
      if (strobe) for (let q = -2; q <= 2; q++) { const a = lA + Math.PI + q * .12; seg([tp[0], tp[1] + 3], P(lx + 30 * Math.cos(a), PH + 16, lz + 30 * Math.sin(a)), .6, .35); }
      c.beginPath(); c.rect(b[0] - 7 * k, tp[1], 14 * k, b[1] - tp[1]); fill(PAPER); ink(1); ell(lx, PH + 28, lz, 7); fill(strobe ? '#fff7d6' : PAPER); ink(1); txt('strobe lamp', [b[0] - 10 * k, b[1] - 5 * k], 8.5, 'right', .7, 'halo'); }
    { const [x, y, w, hh] = pillAt(); c.beginPath(); c.roundRect(x, y, w, hh, 4 * k); fill('#fff'); ink(1.1); txt(drive ? 'direct drive' : 'belt drive', [x + w / 2, y + hh / 2], 9.5, 'center', 1); }
    // the red button in front of the arm rest
    pl([[138, PH, 140], [222, PH, 140], [222, PH, 172], [138, PH, 172]]); fill(RED); c.strokeStyle = '#6e1612'; c.lineWidth = 1.3 * w1; c.stroke(); txt('reset knobs', P(180, PH, 156), 9, 'center', 1, '#fff');
    // the cue lever
    { const px = PW - 28, a = cue ? 54 : 24, b = P(px, PH, a), t = P(px, PH + 13, a); pl([[px - 3, PH, 12], [px + 3, PH, 12], [px + 3, PH, 66], [px - 3, PH, 66]]); fill('#e9ecf6'); ink(.8); seg(b, t, 2.6); c.beginPath(); c.roundRect(t[0] - 12 * k, t[1] - 2.6 * k, 24 * k, 5.2 * k, 2); fill(PAPER); ink(1.2); txt(cue ? 'up' : 'cue', P(px - 22, PH, 14), 9, 'center', .75); }
    { // THE SPEED, in the middle: the number with arrows either side, a slider with the three speeds marked, and the three keys
      const y0 = 4, y1 = 46, ym = (y0 + y1) / 2; pl([[xa, y0, 0], [xb, y0, 0], [xb, y1, 0], [xa, y1, 0]]); fill('#d3d8e8'); ink(1.1);
      const [w0, w1x] = SPD.win; pl([[w0, y0 + 4, 0], [w1x, y0 + 4, 0], [w1x, y1 - 4, 0], [w0, y1 - 4, 0]]); fill('#fff'); ink(1);
      for (const sg of [-1, 1]) { const g = P(sg < 0 ? w0 + 7 : w1x - 7, ym, 0), m = 3.4 * k; c.beginPath(); c.moveTo(g[0] + sg * m, g[1]); c.lineTo(g[0] - sg * m * .8, g[1] - m * 1.3); c.lineTo(g[0] - sg * m * .8, g[1] + m * 1.3); c.closePath(); fill(`rgba(${INK},.85)`); }
      txt(['33.3', '45', '78'][sel], P((w0 + w1x) / 2, ym + 4, 0), 17, 'center', 1); txt('RPM', P((w0 + w1x) / 2, ym - 10, 0), 8, 'center', .6);
      const [s0, s1] = SPD.sl, xAt = v => s0 + (s1 - s0) * (v - 5) / 145; pl([[s0, ym - .9, 0], [s1, ym - .9, 0], [s1, ym + .9, 0], [s0, ym + .9, 0]]); fill('#fff'); ink(.9);
      for (const m of [7.8, 100 / 3, 45, 78]) seg(P(xAt(m), y0 + 5, 0), P(xAt(m), ym - 4, 0), .8, .5);
      { const hx = xAt(RPM[sel]); pl([[hx - 3.2, ym - 8, 0], [hx + 3.2, ym - 8, 0], [hx + 3.2, ym + 8, 0], [hx - 3.2, ym + 8, 0]]); fill(PAPER); ink(1.3); seg(P(hx, ym - 4.5, 0), P(hx, ym + 4.5, 0), 1, .8); }
      for (let i = 0; i < 3; i++) { const [x0, x1] = SPD.key(i), L = i === sel; pl([[x0, 8, 0], [x1, 8, 0], [x1, 42, 0], [x0, 42, 0]]); fill(L ? TINT : PAPER); ink(L ? 1.3 : .9, L ? 1 : .7); txt(['33', '45', '78'][i], P((x0 + x1) / 2, 25, 0), 13, 'center', L ? 1 : .7); } }
    // REV and PLAY / STOP: set into the front, on its plane. A key standing out shows its top, the one pressed in shows the sill of its opening
    Object.entries(spot).forEach(([id, [x, hw, i]]) => { const L = i === lit(), y0 = 7, y1 = 41, zf = L ? 12 : -5, fy = L ? y0 - 3 : y0, hole = [[x - hw - 3, y0 - 3, 0], [x + hw + 3, y0 - 3, 0], [x + hw + 3, y1 + 3, 0], [x - hw - 3, y1 + 3, 0]];
      pl(hole); fill(L ? '#aeb6d2' : '#d3d8e8'); ink(1.1); c.save(); if (L) { pl(hole); c.clip(); pl([[x - hw - 3, y0 - 3, 0], [x + hw + 3, y0 - 3, 0], [x + hw + 3, y0 - 3, zf], [x - hw - 3, y0 - 3, zf]]); fill(PAPER); ink(.7, .7); } else { pl([[x - hw, y1, 0], [x + hw, y1, 0], [x + hw, y1, zf], [x - hw, y1, zf]]); fill(PAPER); ink(.9); }
      const blue = i === 2 && L; pl([[x - hw, fy, zf], [x + hw, fy, zf], [x + hw, y1, zf], [x - hw, y1, zf]]); fill(blue ? '#7186bf' : L ? TINT : PAPER); ink(1.3);      // play/stop turns blue while it plays
      const g = P(x - hw * .56, (y0 + y1) / 2, zf), m = 6 * k; c.beginPath(); { const d = i ? 1 : -1; c.moveTo(g[0] + d * m * 1.1, g[1]); c.lineTo(g[0] - d * m * .8, g[1] - m * ce); c.lineTo(g[0] - d * m * .8, g[1] + m * ce); c.closePath(); }
      if (blue) fill('#fff'); else if (i === 2 && !on) fill(RED); else if (L) fill(`rgb(${INK})`); ink(1.3); txt(i ? 'play/stop' : 'REV', P(x + hw * (i ? .26 : .3), (y0 + y1) / 2, zf), i ? 14 : 12, 'center', L ? 1 : .85, blue ? '#fff' : null); c.restore(); });
    arm();
    side();
  }

  function dots(lamp) {      // DIRECT DRIVE: three rows of white dots on the dark edge, 33, 45 and 78 from the top. Under the lamp's flashes (100 a second) the row for the speed it is on stands still
    const N = [180, 133, 77], lA = 228 * Math.PI / 180;
    for (let row = 0; row < 3; row++) { const yy = yP - 5 - row * 6.5, ph = lamp ? (((rot * N[row] - 100 * lampT) % 1) + 1) % 1 : rot * N[row];
      for (let j = 0; j < N[row]; j++) { const a = TAU * (j - ph) / N[row], sz = -Math.sin(a); if (sz < .12) continue; const q = P(cxP + Rp * Math.cos(a), yy, czP + Rp * Math.sin(a)); let d = a - lA; d -= TAU * Math.round(d / TAU); const lt = lamp ? Math.exp(-d * d / .35) : 0;
        c.beginPath(); if (row === sel && lt > .15) { c.ellipse(q[0], q[1], 1.1 * sz * k, .85 * k, 0, 0, TAU); c.fillStyle = `rgba(255,255,255,${.35 + .65 * lt})`; } else { c.ellipse(q[0], q[1], .9 * sz * k, .5 * k, 0, 0, TAU); c.fillStyle = `rgba(255,255,255,${(row === sel ? .45 : .3) * sz + (lamp ? 0 : .15)})`; } c.fill(); } } }
  function belted() {      // the capstan and the belt, after the app's
    const px = -PW + 35, pz = PD - 30, pr = 14, yb = PH + 13, bh = 3.6, hb = bh * ce * k, dx = px - cxP, dz = pz - czP, L = Math.hypot(dx, dz), th = Math.atan2(dz, dx), al = Math.acos((Rp - pr) / L), tA = [th + al, th - al], near = Math.sin(tA[0]) < Math.sin(tA[1]) ? 0 : 1, turn = rot * TAU;
    const run = e => { const a = P(px + (pr + 1.2) * Math.cos(tA[e]), yb, pz + (pr + 1.2) * Math.sin(tA[e])), b = P(cxP + (Rp + .8) * Math.cos(tA[e]), yb, czP + (Rp + .8) * Math.sin(tA[e])), tx = e === near ? 1.1 * k : 0;
      path([[a[0] + tx, a[1] - hb], [b[0] + tx, b[1] - hb], [b[0] - tx, b[1] + hb], [a[0] - tx, a[1] + hb]]); fill(TINT); seg([a[0] + tx, a[1] - hb], [b[0] + tx, b[1] - hb], 1); seg([a[0] - tx, a[1] + hb], [b[0] - tx, b[1] + hb], 1);
      const [s, t] = e ? [a, b] : [b, a], len = Math.hypot(b[0] - a[0], b[1] - a[1]), st = 7 * k; for (let u = ((-turn * Rp * k) % st + st) % st; u < len; u += st) { if (u < 1 || u > len - 1.5) continue; const f = u / len, x = s[0] + (t[0] - s[0]) * f, y = s[1] + (t[1] - s[1]) * f; seg([x - .9, y - hb * .72], [x + .9, y + hb * .72], .55, .4); } };
    const wrap = (a0, a1) => { const u = [], d = []; for (let i = 0; i <= 24; i++) { const a = a0 + (a1 - a0) * i / 24, q = P(px + (pr + 1.2) * Math.cos(a), yb, pz + (pr + 1.2) * Math.sin(a)); u.push([q[0], q[1] - hb]); d.push([q[0], q[1] + hb]); } path([...u, ...d.slice().reverse()]); fill(TINT); for (const l of [u, d]) { c.beginPath(); l.forEach(q => c.lineTo(q[0], q[1])); ink(1); } };
    return {
      back() { ell(px, PH, pz, pr + 8); fill(PAPER); ink(.9, .7); wrap(tA[1], Math.min(Math.PI, tA[0])); run(1 - near);
        const t = P(px, yb + bh + 6, pz), pts = [[t[0] - pr * k, t[1]]]; for (let i = 0; i <= 16; i++) pts.push(P(px - pr * Math.cos(Math.PI * i / 16), PH, pz - pr * Math.sin(Math.PI * i / 16))); pts.push([t[0] + pr * k, t[1]]); path(pts); fill(PAPER); ink(1);
        if (tA[0] > Math.PI) wrap(Math.PI, tA[0]); ell(px, yb + bh + 6, pz, pr + 2.5); fill(PAPER); ink(.9); ell(px, yb + bh + 8, pz, pr + 2.5); fill(PAPER); ink(1);
        const q = P(px, yb + bh + 8, pz), sa = -turn * (Rp / pr); seg(q, [q[0] + pr * k * .9 * Math.cos(sa), q[1] + pr * se * k * .9 * Math.sin(sa)], .9, .7); ell(px, yb + bh + 8, pz, 2.2); fill(`rgba(${INK},.8)`); },
      edge() { const b0 = Math.max(Math.PI, tA[near]), u = [], d = []; for (let q = 0; q <= 72; q++) { const a = b0 + (TAU - b0) * q / 72; u.push(P(cxP + (Rp + .8) * Math.cos(a), yb + bh, czP + (Rp + .8) * Math.sin(a))); d.push(P(cxP + (Rp + .8) * Math.cos(a), yb - bh, czP + (Rp + .8) * Math.sin(a))); }
        path([...u, ...d.slice().reverse()]); fill(TINT); for (const l of [u, d]) { c.beginPath(); l.forEach(q => c.lineTo(q[0], q[1])); ink(1); }
        for (let j = 0; j < 120; j++) { const a = TAU * (j / 120 - rot), z = -Math.sin(a); if (z < .1 || (Math.cos(a) < 0 && z < -Math.sin(b0) + .03)) continue; const m = P(cxP + (Rp + .8) * Math.cos(a), yb - bh + 1, czP + (Rp + .8) * Math.sin(a)), n = P(cxP + (Rp + .8) * Math.cos(a), yb + bh - 1, czP + (Rp + .8) * Math.sin(a)); seg([m[0] - .9 * z, m[1]], [n[0] + .9 * z, n[1]], .55, .45 * z); }
        for (let j = 0; j < 16; j++) { const a = TAU * (j / 16 - rot), z = -Math.sin(a); if (z < .1) continue; seg(P(cxP + Rp * Math.cos(a), yb + bh + 2, czP + Rp * Math.sin(a)), P(cxP + Rp * Math.cos(a), yP - 2, czP + Rp * Math.sin(a)), 1.1, .55 * z); }
        run(near); } }; }

  const needleA = () => { const Rr = radius(), Lr = (sel === 0 ? 2 : 1.75) * in1, dx = 190 - cxP, dz = 284 - czP, D = Math.hypot(dx, dz), rs = (Rr - 8) - .07 * (Rr - Lr - 16), aa = (D * D + rs * rs - 271 * 271) / (2 * D), hh = Math.sqrt(Math.max(0, rs * rs - aa * aa)); return Math.atan2(aa * dz / D - hh * dx / D, aa * dx / D + hh * dz / D) / TAU; };      // the needle's angle round the record, in turns; arm() below draws it there
  const needleAt = () => { const t = needleA() + rot; return t - Math.floor(t); };      // which part of the record is under the needle
  function arm() {      // the stepped foot, the post and fork, the round weight with its ring, the tube, the cartridge; the needle rides the warps
    const Rr = radius(), Lr = (sel === 0 ? 2 : 1.75) * in1, bx = 190, bz = 284, aY = yR + 18, L = 271, dx = bx - cxP, dz = bz - czP, D = Math.hypot(dx, dz), rs = (Rr - 8) - .07 * (Rr - Lr - 16), aa = (D * D + rs * rs - L * L) / (2 * D), hh = Math.sqrt(Math.max(0, rs * rs - aa * aa)), nx = cxP + aa * dx / D + hh * dz / D, nz = czP + aa * dz / D - hh * dx / D;
    const up = warpAt(Math.atan2(nz - czP, nx - cxP) / TAU + rot) * lp(rs, Rr) * (1 - Math.min(1, lift * 3)) + lift * 42, ux = (nx - bx) / L, uz = (nz - bz) / L, vx = -uz, vz = ux, dip = -up * .34, A = (l, u, w) => P(bx + ux * l + vx * w, aY + u + (l < 0 ? -l / 50 * dip : 0), bz + uz * l + vz * w);
    for (const [r, y0] of [[27, PH], [18, PH + 5]]) { const pts = [P(bx - r, y0 + 5, bz)]; for (let i = 0; i <= 20; i++) pts.push(P(bx - r * Math.cos(Math.PI * i / 20), y0, bz - r * Math.sin(Math.PI * i / 20))); pts.push(P(bx + r, y0 + 5, bz)); path(pts); fill(PAPER); ink(1); ell(bx, y0 + 5, bz, r); fill(PAPER); ink(1); }
    pl([[bx - 10, PH + 10, bz], [bx + 10, PH + 10, bz], [bx + 7, aY - 13, bz], [bx - 7, aY - 13, bz]]); fill(PAPER); ink(1); for (const f of [.3, .6]) seg(P(bx + 10 * f, PH + 10, bz), P(bx + 7 * f, aY - 13, bz), .5, .35);
    const cheek = s => { pl([[-9, -14], [9, -14], [8, 4], [4, 9], [-4, 9], [-8, 4]].map(([l, u]) => [bx + ux * l + vx * s * 10, aY + u, bz + uz * l + vz * s * 10])); fill('#f3f4f8'); ink(1.1); }, ns = vz < 0 ? 1 : -1;
    ell(bx, aY - 14, bz, 12); fill(PAPER); ink(1); cheek(-ns);
    const line2 = (f, w, i) => { for (const [q, s] of [[w, `rgba(${INK},.92)`], [i, PAPER]]) { c.beginPath(); f(); c.lineWidth = q; c.strokeStyle = s; c.stroke(); } }, W = -50, Rg = 20.5, wc = A(W, 0, 0);
    line2(() => { c.moveTo(...A(0, 0, 0)); c.lineTo(...A(W - 18, 0, 0)); }, 4.4 * k, 4.4 * k - 2 * w1);
    const ring2 = far => { for (let i = 0; i < 72; i++) { const a = TAU * i / 72, b = TAU * (i + 1) / 72, m = (a + b) / 2; if ((Math.sin(m) * vz * ce - Math.cos(m) * se > 0) !== far) continue; const R = (r, t, l = W) => A(l, r * Math.cos(t), r * Math.sin(t)), o0 = R(Rg, a), o1 = R(Rg, b), i0 = R(Rg - 4.5, a), i1 = R(Rg - 4.5, b), b0 = R(Rg, a, W - 5), b1 = R(Rg, b, W - 5);
      for (const [q, f] of [[[o0, o1, b1, b0], TINT], [[o0, o1, i1, i0], '#f3f4f8']]) { path(q); c.fillStyle = c.strokeStyle = f; c.lineWidth = .6; c.fill(); c.stroke(); if (f === TINT) seg(b0, b1, .8, .7); } seg(o0, o1, 1.1); seg(i0, i1, .8, .8); } };
    ring2(true); { const r = 12.5 * k; c.beginPath(); c.arc(wc[0], wc[1], r, 0, TAU); fill(PAPER); c.save(); c.clip(); for (let q = 0; q < 5; q++) { c.beginPath(); c.arc(wc[0] - r * .35, wc[1] - r * .4, r * (.86 + q * .13), -.21, 1.75); ink(.6, .18 + .07 * q); } c.restore(); c.beginPath(); c.arc(wc[0], wc[1], r, 0, TAU); ink(1.2); } ring2(false);
    // the cartridge stands on the record at the arm's own angle: its length runs back along the arm, its top and its nose show
    const tip = P(nx, yR + up, nz), sc = .34 * k, wide = 20 * sc; let bxd = -ux, bzd = -uz * se; const bl = Math.hypot(bxd, bzd), ln = Math.max(bl, .82) / bl; bxd *= ln; bzd *= ln; const W2 = [uz * wide * .9, ux * se * wide * .9], m = [bxd * sc, -bzd * sc, 0, ce * sc];
    const plc = b => [...m, tip[0] - 16 * m[0] + W2[0] * (b - .5), tip[1] - (16 * m[1] + 93 * m[3]) + W2[1] * (b - .5)], tp = (t, q) => [t[0] * q[0] + t[2] * q[1] + t[4], t[1] * q[0] + t[3] * q[1] + t[5]], mid = plc(.5), J = tp(mid, [132, 39]), root = tp(mid, [23, 84]), a0 = P(bx, aY, bz);
    line2(() => { c.moveTo(...a0); c.bezierCurveTo(...P(bx + (nx - bx) * .4 + 16, aY - 2 + up * .4, bz + (nz - bz) * .4), J[0] + bxd * 34 * k, J[1] - bzd * 34 * k, ...J); }, Math.max(3, 3.4 * k), Math.max(3, 3.4 * k) - 2 * w1);
    cheek(ns); { const q = A(0, 0, ns * 10.5); c.beginPath(); c.arc(q[0], q[1], 3.6 * k, 0, TAU); fill(PAPER); ink(1); c.beginPath(); c.arc(q[0], q[1], 1.2 * k, 0, TAU); ink(.9); }
    seg(root, [tip[0], tip[1] - 2], 1.3); seg([tip[0], tip[1] - 2.5], [tip[0], tip[1] + 1.5], 1.7);
    const solid = [[[18.6, 78], [100.8, 41.6], [107.2, 58.4], [21.4, 86]], [[98.6, 36], [108, 32.4], [118.8, 60.4], [109.4, 64]]];
    for (let ps = 0; ps < 2; ps++) for (let i = 10; i >= 1; i--) for (const s of solid) { path(s.map(q => tp(plc(i / 10), q))); if (ps) fill(i === 10 ? '#f3f4f8' : '#e9ecf4'); else ink(2, .95); }
    const p0 = plc(0), dr = (pts, f, w, a) => { path(pts.map(q => tp(p0, q))); if (f) fill(f); if (w) ink(w, a); }; for (const q of [[18.6, 78], [98.6, 36], [108, 32.4]]) seg(tp(p0, q), tp(plc(1), q), .8, .75);
    dr(CP.lift, PAPER, .9); dr(CP.plug, PAPER, .9); dr(CP.body, PAPER, 1.1); dr(CP.band, '#b9c3e4', .6, .6); { const q = tp(p0, CP.dot); c.beginPath(); c.arc(q[0], q[1], 2.4 * sc, 0, TAU); fill(`rgb(${INK})`); } dr(CP.col, PAPER, 1.1);
    if (lift > .01) { const g = P(nx, yR, nz); c.beginPath(); c.ellipse(g[0], g[1], 9 * k, 2.2 * k, 0, 0, TAU); fill(`rgba(${INK},${.22 * lift})`); c.setLineDash([2, 3]); seg([tip[0], tip[1] + 3], g, .7, .45 * lift); c.setLineDash([]); }
    seg(P(bx + 22, PH, bz - 78), P(bx + 22, aY - 8, bz - 78), 1); { const q = P(bx + 22, aY - 8, bz - 78); seg([q[0] - 4 * k, q[1]], [q[0] + 4 * k, q[1]], 1); } }

  const sayEl = root.querySelector('.ttside .say'); let saying = '';
  function side() { const t = held ? 'by hand' : on ? (cur * dir < 0 ? 'turning round' : Math.abs(cur) < .98 ? 'starting' : dir < 0 ? 'in reverse' : 'playing') : cur ? 'stopping' : 'stopped', h = `<b>${['33 1/3', '45', '78'][sel]} rpm · ${t}</b>one turn = ${(60 / RPM[sel]).toFixed(2)} s<br>${drive ? (on && !held && Math.abs(cur - dir) < .02 ? 'strobe: standing still' : 'strobe: drifting') : 'belt drive: on speed'}`; if (h !== saying) sayEl.innerHTML = saying = h;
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
  { const m = root.querySelector('.ttside'); m.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') say('mod', PARTS.mod); }); m.addEventListener('pointerleave', () => { if (shown === 'mod') say(null); }); m.addEventListener('click', e => { e.stopPropagation(); say('mod', PARTS.mod); }); }
  const btn = e => { const b = e.target.closest && e.target.closest('button'); return b && !b.closest('.ttinst') && !b.dataset.m ? b : null; };
  root.addEventListener('pointerover', e => { const b = btn(e); if (b && e.pointerType === 'mouse') tell(b); });
  root.addEventListener('pointerout', e => { const b = btn(e); if (b && e.pointerType === 'mouse' && !b.contains(e.relatedTarget) && shown === keyOf(b)) say(null); });
  root.addEventListener('focusin', e => { const b = btn(e); if (b && b.matches(':focus-visible')) tell(b); });
  root.addEventListener('focusout', e => { const b = btn(e); if (b && shown === keyOf(b) && !b.matches(':hover')) setTimeout(() => { if (shown === keyOf(b) && !root.contains(document.activeElement)) say(null); }, 0); });
  root.addEventListener('click', e => { const b = btn(e); if (!b) { if (!cv.contains(e.target)) say(null); return; } const p = b.dataset.p; if (p) press(p); if (b.dataset.o) { const n = window.TT_KNOBS[b.dataset.o].i; off[n] = !off[n]; b.closest('fieldset').classList.toggle('off', off[n]); b.setAttribute('aria-checked', !off[n]); flat = off[7] ? 0 : 1; last = ''; state(); } tell(p ? { dataset: { p } } : b); });
  document.addEventListener('pointerdown', e => { if (!root.contains(e.target)) say(null); });
  // ---------- Instrument Mode and Music Mode, as the app's switch ----------
  const ib = root.querySelector('.ttinst'), mo = root.querySelector('.ttmode'), MODE = ['Instrument Mode or Music Mode', 'Music Mode is for playing songs on the record. Instrument Mode is for playing through it: a guitar, keys or a voice, and each warp becomes a note.'];
  const bendOut = () => send(inst && !off[7] ? { bend: ttInstr.bend(), loud: ttInstr.loud() } : { bend: null, loud: null });
  const mode = m => { inst = m; root.classList.toggle('inst', !!m); mo.querySelectorAll('button').forEach(b => { const o = +b.dataset.m === m; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o); }); bendOut(); last = ''; };
  mo.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b) return; mode(+b.dataset.m); say('mode', MODE); });
  mo.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') say('mode', MODE); });
  mo.addEventListener('pointerleave', () => { if (shown === 'mode') say(null); });
  ib.addEventListener('pointerleave', () => { if (shown && ib.contains(document.activeElement) === false) say(null); });
  if (window.ttInstr) { ttInstr(ib, { say: (k, t) => say('i' + k, t), wake: () => audio(), changed: () => { bendOut(); last = ''; } }); mode(inst); } else mo.hidden = true;

  // ---------- turning ----------
  let t0 = 0, seen = false;
  function tick(t) {
    const real = Math.min(2, (t - t0) / 1000 || 0), dt = Math.min(.1, real); t0 = t; requestAnimationFrame(tick); if (!seen) return;
    if (!held) { cur = window.ttMotor(cur, on, dir, dt, fast, drive); if (fast && (!on || Math.abs(cur - dir) < .02)) fast = false; const s = Math.abs(cur) < 1 ? Math.sign(cur) * Math.abs(cur) ** 1.35 : cur, rev = RPM[sel] / 60 * s; if (!follow(real)) rot = (rot + rev * dt + 10) % 1; }
    lampT = (lampT + dt) % 1000; if (liftW > 0) liftW -= dt; else if (cue) lift = Math.min(1, lift + dt / .9); else lift = Math.max(0, lift - dt * (.25 + .75 * lift) / .8);
    if (ctx && ctx.state === 'running' && !held && cur === 0 && !on) { asleep += dt; if (asleep > 2) ctx.suspend(); } else if (ctx && (on || held)) asleep = 0;
    draw(); }
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { seen = es[es.length - 1].isIntersecting; if (!seen && heard && on) { on = false; state(); last = ''; } }).observe(root); else seen = true;      // scrolled away: the record runs down
  document.addEventListener('visibilitychange', () => { if (document.hidden && ctx) ctx.suspend(); else if (ctx && heard && on) ctx.resume(); });
  if ('ResizeObserver' in window) new ResizeObserver(size).observe(root.querySelector('.ttdeck')); else addEventListener('resize', size); size(); side(); requestAnimationFrame(tick);
  window.ttDeck = () => ({ heard: heardAt(), needle: needleAt(), lag: lag(), on, dir, cue, sel, cur, rot, held, lift, audio: ctx && ctx.state, worklet: !!node });      // for checking
  if (document.fonts) document.fonts.addEventListener('loadingdone', () => { last = ''; });
  }
}
