// Instrument Mode on the website's Turntable: the app's WARP row (Master Height, Shape, Width, Random pictures, Beat Detect), the WARPS button and its list,
// WARP MIXER (each warp's volume), WARP HEIGHT, WARP SHAPE, WARP WIDTH and the NOTES with KEY, after src/turntable_ui.mm (Dec 19). Everything here can be played with:
// the record in the drawing takes the warps, and the song on the record bends to each warp's note, as loud as its fader. tt/deck.js builds the switch and calls ttInstr(el, hook).
(function () {
  const INK = '30,47,107', TAU = 2 * Math.PI, NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const S = { size: 5, shape: 2, width: 5, random: 0, beat: false, n: 8, key: 0, glide: false,
    vol: Array(32).fill(64), hgt: Array(32).fill(64), shp: Array(32).fill(50), wid: Array(32).fill(64),      // each warp's own: volume, height, shape (-100..100, shown -64..+64) and width
    note: [0, 4, 7, 12, 9, 7, 4, 2].concat(Array(24).fill(0)) };      // 8 warps in C: C E G C A G E D, a little tune that goes round with the record
  const TELL = {
    size: ['Master Height', 'How high every warp rises, from a flat record to a needle that nearly loses the groove. It is the master: Warp Height sets each one against the others.'],
    shape: ['Shape', 'The shape of each warp: flat, a gentle bump, a round hill in the middle, or square, where the needle jumps up and drops straight down. In Instrument Mode it is how the pitch climbs to the note and back. This slider sets every warp at once; Warp Shape, below, gives each one its own. The red vib marks at 1 and 8 are the best places for a vibrato.'],
    width: ['Width', 'How long the needle stays on top of each warp: a point, or a long flat top where the note holds. It is the master for Warp Width, below.'],
    random: ['Random', 'Off: the warps sit evenly round the record. Turn it up and they move about and change size, like a real warped record.'],
    beat: ['Beat Detect', 'The turntable listens to your music and puts the warps, pops and scratches on the beat. It follows your DAW, a band in the room or any song you play through it, with no metronome and no tempo to type in.'],
    keys: ['No. of WARPS', 'How many warps go round the record, 1 to 32. Press the button and pick from the list. 1, 4, 8, 16 and 32 are big and dark: those fit the bar.'],
    vol: ['Warp Mixer', 'How loud each warp plays: a fader for every warp. Under the faders is the sound, one turn of the record: each warp\'s wave grows and shrinks with its fader. On the record, loud warps are dark with bold grooves and silent ones fade. 64, the line across the middle, is the normal level; 0 is silent. Drag a fader, or draw across them all.'],
    hgt: ['Warp Height', 'How high each warp is: a fader for every warp. Master Height turns them all up or down together. 64 is the height Master Height has, 0 is flat.'],
    shp: ['Warp Shape', 'Which way each warp bends, and its shape. 0, the line across the middle, is flat: no warp. Push a fader up and the record warps up there: first a gentle bump, then round, then square at the top. Pull it down and the record bends down, with the same shapes, and the warp\'s note turns round: 5 up becomes 5 down.'],
    wid: ['Warp Width', 'How long the needle stays on top of each warp, and so how long its note holds. Width is the master: 64 is the width Width has, 0 the narrowest and 128 the longest.'],
    notes: ['Notes and Key', 'Each warp gets its own note, an octave down to an octave up here, three each way in the app. As the needle rides up a warp, the pitch climbs to that note, holds it across the top and comes back down. Click a key on the keyboard: the picked warp takes that note, and the next warp is picked. A dot on the keyboard shows the picked warp\'s note. Or drag a warp\'s fader, or draw across them all. KEY sets which note is 0. GLIDE: the notes no longer snap to the semitones, and the pitch moves smoothly from warp to warp.'],
    mode: ['Instrument Mode or Music Mode', 'Music Mode is for playing songs on the record. Instrument Mode is for playing through it: a guitar, keys, a voice, and each warp becomes a note.'] };
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const posOf = v => v < 2 ? v / 2 * .5 : .5 + (v - 2) / 8 * .5, valAt = t => t < .5 ? t / .5 * 2 : 2 + (t - .5) / .5 * 8;      // SHAPE: 0 to 2 (flat to round) takes the first half, as in the app
  const pos = k => k === 'shape' ? posOf(S.shape) * 10 : S[k], tall = H => H * (8 + 14 * H);
  const rnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };      // the same "random" every time
  // THE WARP'S SHAPE, the app's own rule (warpForm and warpRise in src/turntable.h). f: SHAPE, w: WIDTH, both 0 to 1; n warps; full: with notes, the widest runs into the next.
  // Flat at 0, a round hill with no flat top at .2, square at 1. At round, WIDTH makes the hill wider; towards square, more of it is a flat top
  function form(f, w, n, full) { const sg = Math.min(.0329, .14 / n), a = clamp(f / .2, 0, 1), q = clamp((f - .2) / .8, 0, 1), nar = clamp(w / .3, 0, 1), z = { half: 1.17741 * sg * (1 + 1.3 * (1 - a)) * (.1 + .9 * nar * nar), p: 2.6 * Math.pow(23, q), amp: a * a * (3 - 2 * a) };
    z.on = clamp((w - .3) / .7, 0, 1) * Math.max(0, .5 / n - (full ? 1 : 2.4) * z.half); z.hold = q * z.on; z.half += (1 - q) * z.on / 2.4; return z; }
  function rise(d, z, wide = 1) { const x = Math.abs(d) - z.hold; if (x <= 0) return z.amp; const u = x / (z.half * wide); return u >= 6 ? 0 : z.amp * Math.exp(-.693147 * Math.pow(u, z.p)) * Math.min(1, (6 - u) * .5); }
  // each warp's own shape and width (warpOwnShape and warpOwn in src/turntable.h)
  const ownShape = v => { const t = clamp(Math.abs(v) / 100, 0, 1); return t < .5 ? t / .5 * .2 : .2 + (t - .5) / .5 * .8; }, own = (m, v) => v < 100 ? m * v / 100 : m + (1 - m) * (v - 100) / 100;
  const full = () => S.note.slice(0, S.n).some(v => v), now = () => form(S.shape / 10, S.width / 10, S.n, full()), formOf = i => form(ownShape(S.shp[i]), own(S.width / 10, S.wid[i] / .64), S.n, full());
  // where each warp sits and how big it is (Random moves them about)
  const lay = () => { const n = S.n, r = S.random / 10; return Array.from({ length: n }, (_, i) => ({ c: (i + .5 + (rnd(i + 1) - .5) * .7 * r) / n, w: 1 + (rnd(i + 9) - .5) * .9 * r, g: S.hgt[i] / 64 * (1 + (rnd(i + 17) - .5) * r), z: formOf(i), sg: S.shp[i] < 0 ? -1 : 1, v: S.vol[i] / 64 })); };
  // the record at turn th (0..1): its height (below 0: bent down) and the pitch in semitones. least: the narrowest a warp is drawn
  function at(th, L, least) { let h = 0, p = 0, sum = 0; for (let i = 0; i < L.length; i++) { let d = th - L[i].c; d -= Math.round(d); const z = least && L[i].z.half < least ? { ...L[i].z, half: least } : L[i].z, f = rise(d, z, L[i].w); if (f > 0) { sum += f; h += f * L[i].g * (L[i].sg < 0 ? -.6 : 1); p += f * Math.min(1, L[i].g) * S.note[i] * L[i].sg; } } if (sum > 1) { h /= sum; p /= sum; } return [h * S.size / 5, p]; }
  // how loud the sound is there: on each warp its fader's level, between two warps the normal level
  function level(th, L) { let g = 0, sum = 0; for (const q of L) { let d = th - q.c; d -= Math.round(d); const f = rise(d, { ...q.z, amp: 1 }, q.w); sum += f; g += f * q.v; } return sum > 1 ? g / sum : g + 1 - sum; }
  // how dark the record is there (loudAt in src/turntable_ui.mm)
  function dark(th, L) { let v = 1; for (const q of L) { let d = th - q.c; d -= Math.round(d); let w = 1 - Math.abs(d) * L.length; if (w <= 0) continue; w = Math.min(1, w * 1.5); w = w * w * (3 - 2 * w); v += w * (q.v - 1); } return clamp(v, 0, 2); }

  window.ttInstr = function (el, hook) {
    // ---------- the pictures over the sliders ----------
    const W = 168, H = 62, base = 52;
    const curve = (f, x0 = 6, x1 = W - 6, top = 14) => { let d = ''; for (let i = 0; i <= 240; i++) { const x = x0 + (x1 - x0) * i / 240, y = base - (base - top) * f(i / 240 * 2 - 1); d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1); } return d; };
    const fillOf = d => `${d}L${W - 6} ${base}L6 ${base}z`;
    const SZ = form(.2, .5, 2);      // each picture shows only its own slider, as in the app: SHAPE at one width, WIDTH at one shape, MASTER HEIGHT and RANDOM as a round hill
    const PIC = {
      size: () => { const t = 14 + (base - 14) * (1 - S.size / 10), d = curve(u => rise(u * .25, SZ) * S.size / 10, 6, W - 6, 10); return `<line x1="6" x2="${W - 6}" y1="${base}" y2="${base}" stroke="rgba(${INK},.5)"/><line x1="6" x2="${W - 6}" y1="10" y2="10" stroke="rgba(${INK},.25)" stroke-dasharray="3 3"/><path d="${fillOf(d)}" fill="rgba(${INK},.2)"/><path d="${d}" fill="none" stroke="rgb(${INK})" stroke-width="1.6"/><path d="M22 ${base}V${Math.min(base - 4, t + 4)}" stroke="rgb(${INK})" stroke-width="1.3"/><path d="M18 ${t + 9}L22 ${t + 2}L26 ${t + 9}" fill="none" stroke="rgb(${INK})" stroke-width="1.3"/>`; },
      shape: () => { const z = form(S.shape / 10, .7, 2), d = curve(u => rise(u * .25, z)); return `<line x1="6" x2="${W - 6}" y1="${base}" y2="${base}" stroke="rgba(${INK},.5)"/><path d="${fillOf(d)}" fill="rgba(${INK},.2)"/><path d="${d}" fill="none" stroke="rgb(${INK})" stroke-width="1.6"/>`; },
      width: () => { const z = form(.35, S.width / 10, 2), d = curve(u => rise(u * .25, z)), pl = z.on / .25 * (W - 12) / 2; return `<line x1="6" x2="${W - 6}" y1="${base}" y2="${base}" stroke="rgba(${INK},.5)"/><path d="${fillOf(d)}" fill="rgba(${INK},.2)"/><path d="${d}" fill="none" stroke="rgb(${INK})" stroke-width="1.6"/><path d="M${W / 2 - pl - 6} 7H${W / 2 + pl + 6}M${W / 2 - pl} 3L${W / 2 - pl - 6} 7L${W / 2 - pl} 11M${W / 2 + pl} 3L${W / 2 + pl + 6} 7L${W / 2 + pl} 11" fill="none" stroke="rgb(${INK})" stroke-width="1.2"/>`; },
      random: () => { const n = 2, r = S.random / 10; let d = ''; for (let i = 0; i <= 120; i++) { const t = i / 120; let h = 0; for (let j = 0; j < n; j++) { const c = (j + .5 + (rnd(j + 1) - .5) * .7 * r) / n, w = 1 + (rnd(j + 9) - .5) * .9 * r, g = 1 + (rnd(j + 17) - .5) * r; let q = t - c; q -= Math.round(q); h = Math.max(h, rise(q, SZ, w) * g); } d += (i ? 'L' : 'M') + (6 + (W - 12) * t).toFixed(1) + ' ' + (base - 42 * Math.min(1.5, h) / 1.5).toFixed(1); }
        return `<line x1="6" x2="${W - 6}" y1="${base}" y2="${base}" stroke="rgba(${INK},.5)"/>${[.25, .75].map(x => `<line x1="${6 + (W - 12) * x}" x2="${6 + (W - 12) * x}" y1="${base}" y2="${base + 6}" stroke="rgba(${INK},.5)"/>`).join('')}<path d="${fillOf(d)}" fill="rgba(${INK},.2)"/><path d="${d}" fill="none" stroke="rgb(${INK})" stroke-width="1.6"/>`; } };
    const WORDS = { size: ['flat', 'medium', 'high'], shape: ['flat', 'round', 'square'], width: ['point', 'medium', 'flat'], random: ['off', 'some', 'anywhere'] };
    const NAMEOF = { size: 'MASTER HEIGHT', shape: 'SHAPE', width: 'WIDTH', random: 'RANDOM' };
    // (app, Dec 18) a number first, then what it means
    const rpm = () => window.ttDeck ? [100 / 3, 45, 78][ttDeck().sel] : 100 / 3, sec = () => { const z = now(); return (2 * z.hold + 2.4 * z.half) * 60 / rpm(); };
    const valOf = { size: () => S.size < .05 ? '0.0 · flat' : `${S.size.toFixed(1)} · ${(tall(S.size / 10) / (140 / 6) * 25.4 * .25).toFixed(1)} mm up`,
      shape: () => S.shp.slice(0, S.n).some(v => Math.abs(v - posOf(S.shape) * 100) > .6) ? 'set by the bars below' : `${S.shape.toFixed(1)} · ${S.shape < .05 ? 'flat' : S.shape < 1.5 ? 'gentle bump' : S.shape < 3.5 ? 'round hill' : S.shape < 6 ? 'rounded' : S.shape < 8.5 ? 'flat-topped' : 'square'}`,
      width: () => { const t = sec(); return `${S.width.toFixed(1)} · ${t < .995 ? Math.round(t * 1000) + ' ms' : t.toFixed(2) + ' s'} long`; },
      random: () => `${S.random.toFixed(1)} · ${S.random < .05 ? 'off: even' : Math.round(S.random * 10) + ' %'}` };
    const vib = k => k === 'shape' ? [1, 8].map(v => `<i class="vb" style="left:calc(8px + (100% - 16px) * ${posOf(v)})">vib</i>`).join('') : '';
    const cell = k => `<div class="ip" data-t="${k}"><svg viewBox="0 0 ${W} ${H}" aria-hidden="true"></svg><div class="iw">${WORDS[k].map((w, i) => `<span${i === 1 ? ' class="m"' : ''}>${w}</span>`).join('')}</div><div class="itr">${vib(k)}<input type="range" min="0" max="10" step="0.1" value="${pos(k)}" aria-label="${NAMEOF[k]}"></div><b>${NAMEOF[k]}</b><small></small></div>`;
    el.innerHTML = `<div class="im imw"><div class="inm" data-t="size"><b>WARP</b><small>how the record bends</small></div>${['size', 'shape', 'width', 'random'].map(cell).join('')}<button type="button" class="ibd" data-t="beat" aria-pressed="false"><span class="bt">BEAT</span><span class="dt">DETECT</span><span class="ol"><i></i>OFF</span></button></div>
      <div class="im imk"><div class="irow"><div class="inm" data-t="keys"><small>No. of</small><b>WARPS</b></div><div class="iwp"><button type="button" class="iwb" data-t="keys" aria-haspopup="listbox" aria-expanded="false"><b></b> <span></span><svg viewBox="0 0 20 12" aria-hidden="true"><path d="M2 2l8 8 8-8" fill="none" stroke="rgb(${INK})" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button><div class="iwl" role="listbox" tabindex="-1" aria-label="Number of warps" hidden>${Array.from({ length: 32 }, (_, i) => `<div role="option" id="iw${i + 1}" data-n="${i + 1}"${[1, 4, 8, 16, 32].includes(i + 1) ? ' class="pw"' : ''}><svg viewBox="0 0 20 16" aria-hidden="true"><path d="M2 8l6 6L18 2" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg><b>${i + 1}</b> <span>${i ? 'warps' : 'warp'}</span></div>`).join('')}</div></div></div>
      ${[['vol', 'MIXER', 'volume'], ['hgt', 'HEIGHT', 'how high'], ['shp', 'SHAPE', 'up or down'], ['wid', 'WIDTH', 'how long']].map(([k, w, sm]) => `<div class="irow ifd" data-l="${k}"><div class="inm" data-t="${k}"><b>WARP <span class="br"></span>${w}</b><small>${sm}</small><small class="st">drag in the box</small>${k === 'shp' || k === 'wid' ? '<svg class="wp" viewBox="0 0 84 50" aria-hidden="true"></svg>' : ''}<button type="button" class="irs" data-r="${k}">reset</button></div><div class="ilane imix" data-t="${k}"><div class="scl">${k === 'shp' ? '<i>+64</i><i>0</i><i>-64</i>' : '<i>128</i><i>64</i><i>0</i>'}</div><div class="bars"></div>${k === 'vol' ? '<div class="wav"><span>sound</span><svg viewBox="0 0 1000 50" preserveAspectRatio="none" aria-hidden="true"></svg></div>' : ''}</div></div>`).join('')}
      <div class="irow ifd" data-l="notes"><div class="inm ikey" data-t="notes"><b class="nt">NOTES</b><small class="kk">KEY</small><span class="kk"><button type="button" data-kk="-1" aria-label="Key down">&#9664;</button><b class="kn"></b><button type="button" data-kk="1" aria-label="Key up">&#9654;</button></span><span class="two"><button type="button" class="irs ifr" aria-pressed="false">glide</button><button type="button" class="irs" data-r="notes">reset</button></span></div><div class="ilane inote" data-t="notes"></div></div></div>`;
    const $ = s => el.querySelector(s), $$ = s => [...el.querySelectorAll(s)];

    // ---------- drawing it all again ----------
    let L = lay();
    const nn = s => { const v = s + S.key, o = Math.round(v), n = NAMES[((o % 12) + 12) % 12]; return n; };
    // THE KEYBOARD: two octaves standing on their side, an octave down to an octave up from KEY, the black keys on the left; a row for each note in every warp's slot
    const BLK = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0], ROWS = 25, isBlk = r => BLK[(((r - 12 + S.key) % 12) + 12) % 12];      // row 12 is note 0
    const rowOf = v => clamp(v + 12, 0, ROWS - 1), rowTop = v => (ROWS - .5 - rowOf(v)) / ROWS * 100, ALL = Array.from({ length: ROWS }, (_, r) => r);
    const stripes = () => `linear-gradient(to top,${ALL.map(r => `${isBlk(r) ? 'rgba(30,47,107,.075)' : 'rgba(30,47,107,0)'} ${r / ROWS * 100}% ${(r + 1) / ROWS * 100}%`).join(',')})`;
    const sgn = v => v > 0 ? '+' : v < 0 ? '−' : '', tag = v => S.glide ? Math.abs(v) < .05 ? '0' : sgn(v) + Math.abs(v).toFixed(1) : `${nn(v)} ${sgn(v)}${Math.abs(v)}`;      // GLIDE: how far, to a tenth of a semitone
    let pick = 0;
    const piano = () => `<div class="pkb">${ALL.map(r => isBlk(r) ? `<b style="bottom:${(r + .5) / ROWS * 100}%"></b><i style="bottom:${r / ROWS * 100}%;height:${100 / ROWS}%"></i>` : r && !isBlk(r - 1) ? `<b style="bottom:${r / ROWS * 100}%"></b>` : '').join('')}<small style="bottom:${12.5 / ROWS * 100}%">${NAMES[S.key]}</small><u></u></div>`;
    const BARS = { vol: 'volume', hgt: 'height', shp: 'shape', wid: 'width' }, numOf = (k, v) => k === 'shp' ? (n => n ? sgn(n) + Math.abs(n) : '0')(Math.round(v * .64)) : Math.round(v) + '';
    const barCss = (k, v) => k === 'shp' ? (v < 0 ? `top:50%;bottom:${50 - Math.min(50, -v / 2)}%` : `bottom:50%;top:${50 - Math.min(50, v / 2)}%`) : `bottom:0;top:${100 - v / 128 * 100}%`, capAt = (k, v) => k === 'shp' ? 50 + v / 2 : v / 128 * 100;
    function lanes() {
      const n = S.n, nt = $('.inote'); pick = Math.min(pick, n - 1);
      for (const k in BARS) $(`.imix[data-t="${k}"] .bars`).innerHTML = Array.from({ length: n }, (_, i) => `<div class="sl" role="slider" tabindex="0" aria-label="Warp ${i + 1} ${BARS[k]}" aria-valuemin="${k === 'shp' ? -64 : 0}" aria-valuemax="${k === 'shp' ? 64 : 128}"><span class="nb"></span><div class="run"><i></i><em></em></div></div>`).join('') + '<p class="pill" hidden></p>';
      nt.innerHTML = `<div class="pno">${piano()}</div>` + Array.from({ length: n }, (_, i) => `<div class="sl" role="slider" tabindex="0" aria-label="Warp ${i + 1} note" aria-valuemin="-12" aria-valuemax="12"><span class="nb"></span><div class="rw" style="background:${stripes()}"><i></i><em></em></div></div>`).join('');
      el.style.setProperty('--n', n); }
    const word = f => f < .05 ? 'flat' : f < 1.5 ? 'gentle bump' : f < 3.5 ? 'round hill' : f < 6 ? 'rounded' : f < 8.5 ? 'flat-topped' : 'square', dip = f => f < 1.5 ? 'gentle dip' : f < 3.5 ? 'round dip' : f < 6 ? 'rounded dip' : f < 8.5 ? 'flat dip' : 'square dip';
    let hand = null;      // the fader in hand: [which graph, which warp]
    function faders() {
      for (const k in BARS) { const ln = $(`.imix[data-t="${k}"]`), A = S[k], at0 = hand && hand[0] === k ? hand[1] : -1;
        ln.querySelectorAll('.sl').forEach((s, i) => { const v = A[i]; s.querySelector('i').style.cssText = barCss(k, v); s.querySelector('em').style.bottom = `clamp(5px,${capAt(k, v)}%,calc(100% - 5px))`; s.querySelector('.nb').textContent = numOf(k, v); s.classList.toggle('at', i === at0); s.setAttribute('aria-valuenow', k === 'shp' ? Math.round(v * .64) : Math.round(v)); });
        const none = k !== 'vol' && k !== 'wid' && A.slice(0, S.n).every(v => Math.abs(v) < .5), pl = ln.querySelector('.pill'); pl.hidden = !none; pl.textContent = k === 'shp' ? 'Push up or pull down' : 'Drag here';
        const q = Math.max(0, at0), st = el.querySelector(`.ifd[data-l="${k}"] .st`), wp = el.querySelector(`.ifd[data-l="${k}"] .wp`), no = `no. ${q + 1}: `; let t = at0 >= 0 ? no + numOf(k, A[q]) : 'drag in the box';
        if (wp) { const f = k === 'shp' ? ownShape(A[q]) : .35, w = k === 'shp' ? .7 : own(S.width / 10, S.wid[q] / .64), z = form(f, w, 2), sg = k === 'shp' && A[q] < 0 ? -1 : 1, y0 = k === 'shp' ? 25 : 42, hh = k === 'shp' ? 18 : 30; let d = ''; for (let i = 0; i <= 80; i++) d += (i ? 'L' : 'M') + (3 + 78 * i / 80).toFixed(1) + ' ' + (y0 - sg * hh * rise((i / 80 - .5) * .5, z)).toFixed(1);
          wp.innerHTML = `<line x1="4" x2="80" y1="${y0}" y2="${y0}" stroke="rgba(${INK},.45)" stroke-dasharray="3 3"/><path d="${d}" fill="none" stroke="rgb(${INK})" stroke-width="2.6" stroke-linejoin="round"/>`;
          if (k === 'shp') t = no + (A[q] < -.5 ? dip : word)(ownShape(A[q]) * 10); else { const z1 = L[q].z, sec1 = (2 * z1.hold + 2.4 * z1.half) * 60 / rpm(); t = no + (sec1 < .995 ? Math.round(sec1 * 1000) + ' ms' : sec1.toFixed(2) + ' s'); } }
        st.textContent = t; }
      // the sound under the mixer: one turn of the record, each warp's wave as loud as its fader (the app's own picture of it before anything has played)
      const c = S.n, K = 24, up = [], dn = []; for (let q = 0; q < c; q++) for (let j = 0; j < K; j++) { const u = (j + .5) / K, g = 1 + rise((u - .5) / c, { ...L[q].z, amp: 1 }) * (S.vol[q] / 64 - 1), raw = (u < .12 ? u / .12 : Math.exp(-2.2 * (u - .12))) * (.8 + .2 * Math.sin(j * 2.4 + q)), e = Math.min(1, .5 * raw * g), x = (1000 * (q * K + j + .5) / (c * K)).toFixed(1); up.push(`${x} ${(25 - 23 * e).toFixed(1)}`); dn.unshift(`${x} ${(25 + 23 * e).toFixed(1)}`); }
      $('.wav svg').innerHTML = `<line x1="0" x2="1000" y1="25" y2="25" stroke="rgba(${INK},.4)"/><path d="M${up.join('L')}L${dn.join('L')}z" fill="rgba(${INK},.62)"/>`;
      $$('.inote .sl').forEach((s, i) => { const v = S.note[i], y = rowTop(v); s.querySelector('i').style.top = y + '%'; s.querySelector('em').style.top = `clamp(5px,${y}%,calc(100% - 5px))`; s.querySelector('.nb').innerHTML = S.glide ? tag(v) : tag(v).replace(/ (.*)/, '<span class="up"> $1</span>'); s.classList.toggle('pk', i === pick); s.setAttribute('aria-valuenow', Math.round(v)); s.setAttribute('aria-valuetext', tag(v)); }); dot(); }
    function dot() { const u = el.querySelector('.pno u'); if (!u) return; const r = Math.round(rowOf(S.note[pick] || 0)); u.style.bottom = (r + .5) / ROWS * 100 + '%'; u.style.left = isBlk(r) ? '29%' : '70%'; u.classList.toggle('w', !!isBlk(r)); }
    function paint(full) {
      L = lay(); for (const k of ['size', 'shape', 'width', 'random']) { const c = el.querySelector(`.ip[data-t="${k}"]`); c.querySelector('svg').innerHTML = PIC[k](); c.querySelector('small').textContent = valOf[k](); c.querySelector('input').value = pos(k); const v = S[k], home = k === 'shape' ? [0, 2, 10] : [0, 5, 10]; c.querySelectorAll('.iw span').forEach((w, i) => w.classList.toggle('m', Math.abs(v - home[i]) < (k === 'shape' && i < 2 ? .6 : 1.3))); }
      $('.iwb b').textContent = S.n; $('.iwb span').textContent = S.n > 1 ? 'warps' : 'warp'; $$('.iwl [data-n]').forEach(b => { const on = +b.dataset.n === S.n; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
      $('.kn').textContent = NAMES[S.key]; const fr = $('.ifr'); fr.classList.toggle('on', S.glide); fr.setAttribute('aria-pressed', S.glide); $('.ikey').classList.toggle('gl', S.glide); $$('[data-kk]').forEach(b => { b.disabled = S.glide; });
      const bd = $('.ibd'); bd.classList.toggle('on', S.beat); bd.setAttribute('aria-pressed', S.beat); bd.querySelector('.ol').lastChild.textContent = S.beat ? 'ON' : 'OFF';
      if (full) lanes(); faders();
      hook.changed(); }
    // the record, for the drawing (height) and the sound (a table of semitones round one turn)
    ttInstr.height = th => at(th, L, .011)[0];      // the drawn record bends in short steps, so a warp thinner than a step is drawn one step wide; the sound has its true width
    ttInstr.dark = th => dark(th, L);
    const turn1 = f => { const T = new Float32Array(1024); for (let i = 0; i < 1024; i++) T[i] = f(i / 1024); return T; };
    ttInstr.bend = () => turn1(t => at(t, L)[1]);
    ttInstr.loud = () => S.vol.slice(0, S.n).some(v => v !== 64) ? turn1(t => level(t, L)) : null;
    ttInstr.state = S;

    // ---------- playing with it ----------
    const setAll = k => { if (k === 'shape') S.shp.fill(Math.round(posOf(S.shape) * 1000) / 10); };      // the SHAPE slider sets every warp's shape at once, as in the app
    $$('.ip input').forEach(r => r.addEventListener('input', () => { const k = r.closest('.ip').dataset.t; S[k] = k === 'shape' ? Math.round(valAt(r.value / 10) * 10) / 10 : +r.value; setAll(k); hook.wake(); paint(); }));
    $$('.ip svg').forEach(v => {      // drag sideways on a picture: the same as its slider
      v.addEventListener('pointerdown', e => { const k = v.closest('.ip').dataset.t, b = v.getBoundingClientRect(); v.setPointerCapture(e.pointerId); const go = ev => { const t = clamp((ev.clientX - b.left) / b.width, 0, 1); S[k] = Math.round((k === 'shape' ? valAt(t) : t * 10) * 10) / 10; setAll(k); paint(); }; go(e); hook.wake(); v.onpointermove = go; v.onpointerup = v.onpointercancel = () => { v.onpointermove = null; }; }); });
    $('.ibd').addEventListener('click', () => { S.beat = !S.beat; hook.wake(); paint(); hook.say('beat', TELL.beat); });
    // WARPS: one button, and a list of 1 to 32
    { const b = $('.iwb'), l = $('.iwl'); let over = 0; const mark = n => { over = clamp(n, 1, 32); l.querySelectorAll('[data-n]').forEach(q => q.classList.toggle('ov', +q.dataset.n === over)); const q = l.children[over - 1]; l.setAttribute('aria-activedescendant', q.id); if (q.offsetTop < l.scrollTop) l.scrollTop = q.offsetTop; else if (q.offsetTop + q.offsetHeight > l.scrollTop + l.clientHeight) l.scrollTop = q.offsetTop + q.offsetHeight - l.clientHeight; };
      const show = o => { l.hidden = !o; b.setAttribute('aria-expanded', o); if (o) { mark(S.n); l.scrollTop = l.children[S.n - 1].offsetTop - l.clientHeight / 2 + 20; l.focus({ preventScroll: true }); } }, take = n => { S.n = n; show(false); b.focus({ preventScroll: true }); hook.wake(); paint(true); };
      b.addEventListener('click', () => show(l.hidden)); l.addEventListener('click', e => { const q = e.target.closest('[data-n]'); if (q) take(+q.dataset.n); }); l.addEventListener('pointermove', e => { const q = e.target.closest('[data-n]'); if (q && e.pointerType === 'mouse' && +q.dataset.n !== over) { over = +q.dataset.n; l.querySelectorAll('[data-n]').forEach(z => z.classList.toggle('ov', z === q)); } });
      l.addEventListener('keydown', e => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) mark(over + d); else if (e.key === 'Home') mark(1); else if (e.key === 'End') mark(32); else if (e.key === 'Enter' || e.key === ' ') take(over); else if (e.key === 'Escape') { show(false); b.focus({ preventScroll: true }); } else return; e.preventDefault(); });
      document.addEventListener('pointerdown', e => { if (!l.hidden && !e.target.closest('.iwp')) show(false); }); }
    $$('[data-kk]').forEach(b => b.addEventListener('click', () => { S.key = (S.key + +b.dataset.kk + 12) % 12; paint(true); }));
    $('.ifr').addEventListener('click', () => { S.glide = !S.glide; if (!S.glide) for (let i = 0; i < 32; i++) S.note[i] = Math.round(S.note[i]); paint(true); });
    $$('[data-r]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.r; if (k !== 'notes') S[k].fill(k === 'vol' || k === 'wid' ? 64 : 0); else { S.note = [0, 4, 7, 12, 9, 7, 4, 2].concat(Array(24).fill(0)); S.key = 0; S.glide = false; } hook.wake(); paint(true); }));
    // a fader for each warp, in all four graphs: drag one, or draw across them. It catches on the middle
    $$('.imix').forEach(ln => { const k = ln.dataset.t, bars = ln.querySelector('.bars'), lo = k === 'shp' ? -100 : 0, hi = k === 'shp' ? 100 : 128, mid = (lo + hi) / 2, put = (i, v) => { S[k][i] = clamp(v, lo, hi); };
      bars.addEventListener('pointerdown', e => { e.preventDefault(); bars.setPointerCapture(e.pointerId); hook.wake(); let was = -1, wv = 0;
        const go = ev => { const b = bars.getBoundingClientRect(), r = bars.querySelector('.run').getBoundingClientRect(), i = clamp(Math.floor((ev.clientX - b.left) / b.width * S.n), 0, S.n - 1); let v = Math.round(hi - clamp((ev.clientY - r.top) / r.height, 0, 1) * (hi - lo)); if (Math.abs(v - mid) < (k === 'shp' ? 5 : 4)) v = mid;
          if (was < 0 || was === i) put(i, v); else for (let j = Math.min(was, i); j <= Math.max(was, i); j++) put(j, Math.round(wv + (v - wv) * (j - was) / (i - was))); was = i; wv = v; hand = [k, i]; paint(); };
        go(e); bars.onpointermove = go; bars.onpointerup = bars.onpointercancel = () => { bars.onpointermove = null; hand = null; paint(); }; });
      bars.addEventListener('dblclick', () => { S[k].fill(k === 'shp' ? 0 : 64); paint(); });
      bars.addEventListener('keydown', e => { const s = e.target.closest('.sl'); if (!s) return; const i = [...bars.querySelectorAll('.sl')].indexOf(s), d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); put(i, S[k][i] + d * 4); hand = [k, i]; paint(); });
      bars.addEventListener('focusout', () => { if (hand && hand[0] === k) { hand = null; paint(); } }); });
    // the notes: a key on the keyboard gives the picked warp that note and picks the next; press anywhere in a slot, or draw across them all
    const snap = v => clamp(S.glide ? Math.round(v * 10) / 10 : Math.round(v), -12, 12);
    { const nt = $('.inote'), wake1 = i => { if (Math.abs(S.shp[i]) < .5) S.shp[i] = 50; }; 
      const noteAt = (rw, y) => { const b = rw.getBoundingClientRect(); return snap((b.bottom - y) / b.height * ROWS - 12.5); };
      nt.addEventListener('pointerdown', e => { e.preventDefault(); hook.wake(); const pk = e.target.closest(".pkb"), sl = e.target.closest('.sl');
        if (pk && !sl) { const b = pk.getBoundingClientRect(), fy = clamp((b.bottom - e.clientY) / b.height, 0, .9999) * ROWS; let r = Math.floor(fy); if (isBlk(r) && (e.clientX - b.left) / b.width >= .58) r += fy - r < .5 ? -1 : 1;
          S.note[pick] = clamp(r - 12, -12, 12); wake1(pick); pick = (pick + 1) % S.n; paint(); return; }
        if (!sl) return; nt.setPointerCapture(e.pointerId);
        const go = ev => { const sls = $$('.inote .sl'), bb = nt.querySelector('.pno').getBoundingClientRect(), q = clamp(Math.floor((ev.clientX - bb.right) / ((nt.getBoundingClientRect().right - bb.right) / S.n)), 0, S.n - 1); pick = q; S.note[q] = noteAt(sls[q].querySelector('.rw'), ev.clientY); wake1(q); paint(); };      // a note put on a flat warp makes it round, so it can be heard
        go(e); nt.onpointermove = go;
        nt.onpointerup = nt.onpointercancel = () => { nt.onpointermove = null; }; });
      nt.addEventListener('keydown', e => { const s = e.target.closest('.sl'); if (!s) return; const i = $$('.inote .sl').indexOf(s), d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); pick = i; S.note[i] = clamp(Math.round(S.note[i]) + d, -12, 12); paint(); }); }
    // the box across the top says what each part does
    el.addEventListener('pointerover', e => { const t = e.target.closest('[data-t]'); if (t && e.pointerType === 'mouse') hook.say(t.dataset.t, TELL[t.dataset.t]); });
    el.addEventListener('focusin', e => { const t = e.target.closest('[data-t]'); if (t) hook.say(t.dataset.t, TELL[t.dataset.t]); });
    el.addEventListener('pointerdown', e => { const t = e.target.closest('[data-t]'); if (t && e.pointerType !== 'mouse') hook.say(t.dataset.t, TELL[t.dataset.t]); });
    ttInstr.TELL = TELL;
    paint(true);
  };
})();
