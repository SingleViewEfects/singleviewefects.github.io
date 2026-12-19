// Instrument Mode on the website's Turntable: the app's WARP row (Warp Size, Shape, Width, Random pictures, Beat Detect), the No. of WARPS keys,
// the WARP MIXER and the notes with KEY, after src/turntable_ui.mm. Everything here can be played with: the record in the drawing takes the warps,
// and the song on the record bends to each warp's note as the needle rides over it. tt/deck.js builds the switch and calls ttInstr(el, hook).
(function () {
  const INK = '30,47,107', TAU = 2 * Math.PI, NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const S = { size: 5, shape: 2, width: 5, random: 0, beat: false, n: 8, key: 0, free: false,
    mix: Array(32).fill(64), note: [0, 4, 7, 12, 9, 7, 4, 2].concat(Array(24).fill(0)) };      // 8 warps in C: C E G C A G E D, a little tune that goes round with the record
  const TELL = {
    size: ['Warp Size', 'How high every warp rises, from a flat record to a needle that nearly loses the groove. The bars in the Warp Mixer set each one against the others.'],
    shape: ['Shape', 'The shape of each warp: flat, a gentle bump, a round hill in the middle, or square, where the needle jumps up and drops straight down. In Instrument Mode it is how the pitch climbs to the note and back. The red vib marks at 1 and 8 are the best places for a vibrato.'],
    width: ['Width', 'How long the needle stays on top of each warp: a point, or a long flat top where the note holds.'],
    random: ['Random', 'Off: the warps sit evenly round the record. Turn it up and they move about and change size, like a real warped record.'],
    beat: ['Beat Detect', 'The turntable listens to your music and puts the warps, pops and scratches on the beat. It follows your DAW, a band in the room or any song you play through it, with no metronome and no tempo to type in.'],
    keys: ['No. of WARPS', 'How many warps go round the record, 1 to 32. 1, 2, 4, 8, 16 and 32 are marked: those fit the bar.'],
    mix: ['Warp Mixer', 'A fader for each warp: how big that one is, 0 to 128. Drag a fader, or draw across the box to set them all at once.'],
    notes: ['Notes and Key', 'Each warp gets its own note, two octaves down to two octaves up. As the needle rides up a warp, the pitch climbs to that note, holds it across the top and comes back down. Click a key on the keyboard: the picked warp takes that note, and the next warp is picked. A dot on the keyboard shows the picked warp\'s note. Or click a row in a warp\'s slot, and drag up or down, past the top into the next octave. KEY sets which note is 0.'],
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
  const now = () => form(S.shape / 10, S.width / 10, S.n, S.note.slice(0, S.n).some(v => v));
  // where each warp sits and how big it is (Random moves them about)
  const lay = () => { const n = S.n, r = S.random / 10; return Array.from({ length: n }, (_, i) => ({ c: (i + .5 + (rnd(i + 1) - .5) * .7 * r) / n, w: 1 + (rnd(i + 9) - .5) * .9 * r, g: S.mix[i] / 64 * (1 + (rnd(i + 17) - .5) * r) })); };
  // the record at turn th (0..1): its height and the pitch in semitones
  function at(th, L, z) { let h = 0, p = 0, sum = 0; for (let i = 0; i < L.length; i++) { let d = th - L[i].c; d -= Math.round(d); const f = rise(d, z, L[i].w); if (f > 0) { sum += f; h += f * L[i].g; p += f * Math.min(1, L[i].g) * S.note[i]; } } if (sum > 1) { h /= sum; p /= sum; } return [h * S.size / 5, p]; }

  window.ttInstr = function (el, hook) {
    // ---------- the pictures over the sliders ----------
    const W = 168, H = 62, base = 52;
    const curve = (f, x0 = 6, x1 = W - 6, top = 14) => { let d = ''; for (let i = 0; i <= 240; i++) { const x = x0 + (x1 - x0) * i / 240, y = base - (base - top) * f(i / 240 * 2 - 1); d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1); } return d; };
    const fillOf = d => `${d}L${W - 6} ${base}L6 ${base}z`;
    const SZ = form(.2, .5, 2);      // each picture shows only its own slider, as in the app: SHAPE at one width, WIDTH at one shape, WARP SIZE and RANDOM as a round hill
    const PIC = {
      size: () => { const t = 14 + (base - 14) * (1 - S.size / 10), d = curve(u => rise(u * .25, SZ) * S.size / 10, 6, W - 6, 10); return `<line x1="6" x2="${W - 6}" y1="${base}" y2="${base}" stroke="rgba(${INK},.5)"/><line x1="6" x2="${W - 6}" y1="10" y2="10" stroke="rgba(${INK},.25)" stroke-dasharray="3 3"/><path d="${fillOf(d)}" fill="rgba(${INK},.2)"/><path d="${d}" fill="none" stroke="rgb(${INK})" stroke-width="1.6"/><path d="M22 ${base}V${Math.min(base - 4, t + 4)}" stroke="rgb(${INK})" stroke-width="1.3"/><path d="M18 ${t + 9}L22 ${t + 2}L26 ${t + 9}" fill="none" stroke="rgb(${INK})" stroke-width="1.3"/>`; },
      shape: () => { const z = form(S.shape / 10, .7, 2), d = curve(u => rise(u * .25, z)); return `<line x1="6" x2="${W - 6}" y1="${base}" y2="${base}" stroke="rgba(${INK},.5)"/><path d="${fillOf(d)}" fill="rgba(${INK},.2)"/><path d="${d}" fill="none" stroke="rgb(${INK})" stroke-width="1.6"/>`; },
      width: () => { const z = form(.35, S.width / 10, 2), d = curve(u => rise(u * .25, z)), pl = z.on / .25 * (W - 12) / 2; return `<line x1="6" x2="${W - 6}" y1="${base}" y2="${base}" stroke="rgba(${INK},.5)"/><path d="${fillOf(d)}" fill="rgba(${INK},.2)"/><path d="${d}" fill="none" stroke="rgb(${INK})" stroke-width="1.6"/><path d="M${W / 2 - pl - 6} 7H${W / 2 + pl + 6}M${W / 2 - pl} 3L${W / 2 - pl - 6} 7L${W / 2 - pl} 11M${W / 2 + pl} 3L${W / 2 + pl + 6} 7L${W / 2 + pl} 11" fill="none" stroke="rgb(${INK})" stroke-width="1.2"/>`; },
      random: () => { const n = 2, r = S.random / 10; let d = ''; for (let i = 0; i <= 120; i++) { const t = i / 120; let h = 0; for (let j = 0; j < n; j++) { const c = (j + .5 + (rnd(j + 1) - .5) * .7 * r) / n, w = 1 + (rnd(j + 9) - .5) * .9 * r, g = 1 + (rnd(j + 17) - .5) * r; let q = t - c; q -= Math.round(q); h = Math.max(h, rise(q, SZ, w) * g); } d += (i ? 'L' : 'M') + (6 + (W - 12) * t).toFixed(1) + ' ' + (base - 42 * Math.min(1.5, h) / 1.5).toFixed(1); }
        return `<line x1="6" x2="${W - 6}" y1="${base}" y2="${base}" stroke="rgba(${INK},.5)"/>${[.25, .75].map(x => `<line x1="${6 + (W - 12) * x}" x2="${6 + (W - 12) * x}" y1="${base}" y2="${base + 6}" stroke="rgba(${INK},.5)"/>`).join('')}<path d="${fillOf(d)}" fill="rgba(${INK},.2)"/><path d="${d}" fill="none" stroke="rgb(${INK})" stroke-width="1.6"/>`; } };
    const WORDS = { size: ['flat', 'medium', 'high'], shape: ['flat', 'round', 'square'], width: ['point', 'medium', 'flat'], random: ['off', 'some', 'anywhere'] };
    const NAMEOF = { size: 'WARP SIZE', shape: 'SHAPE', width: 'WIDTH', random: 'RANDOM' };
    // (app, Dec 18) a number first, then what it means
    const sec = () => { const z = now(), rpm = window.ttDeck ? [100 / 3, 45, 78][ttDeck().sel] : 100 / 3; return (2 * z.hold + 2.4 * z.half) * 60 / rpm; };
    const valOf = { size: () => S.size < .05 ? '0.0 · flat' : `${S.size.toFixed(1)} · ${(tall(S.size / 10) / (140 / 6) * 25.4 * .25).toFixed(1)} mm up`,
      shape: () => `${S.shape.toFixed(1)} · ${S.shape < .05 ? 'flat' : S.shape < 1.5 ? 'gentle bump' : S.shape < 3.5 ? 'round hill' : S.shape < 6 ? 'rounded' : S.shape < 8.5 ? 'flat-topped' : 'square'}`,
      width: () => { const t = sec(); return `${S.width.toFixed(1)} · ${t < .995 ? Math.round(t * 1000) + ' ms' : t.toFixed(2) + ' s'} long`; },
      random: () => `${S.random.toFixed(1)} · ${S.random < .05 ? 'off: even' : Math.round(S.random * 10) + ' %'}` };
    const vib = k => k === 'shape' ? [1, 8].map(v => `<i class="vb" style="left:calc(8px + (100% - 16px) * ${posOf(v)})">vib</i>`).join('') : '';
    const cell = k => `<div class="ip" data-t="${k}"><svg viewBox="0 0 ${W} ${H}" aria-hidden="true"></svg><div class="iw">${WORDS[k].map((w, i) => `<span${i === 1 ? ' class="m"' : ''}>${w}</span>`).join('')}</div><div class="itr">${vib(k)}<input type="range" min="0" max="10" step="0.1" value="${pos(k)}" aria-label="${NAMEOF[k]}"></div><b>${NAMEOF[k]}</b><small></small></div>`;
    el.innerHTML = `<div class="im imw"><div class="inm" data-t="size"><b>WARP</b><small>how the record bends</small></div>${['size', 'shape', 'width', 'random'].map(cell).join('')}<button type="button" class="ibd" data-t="beat" aria-pressed="false"><span class="bt">BEAT</span><span class="dt">DETECT</span><span class="ol"><i></i>OFF</span></button></div>
      <div class="im imk"><div class="irow"><div class="inm" data-t="keys"><small>No. of</small><b>WARPS <em></em></b></div><div class="ikeys" role="group" aria-label="Number of warps">${Array.from({ length: 32 }, (_, i) => `<button type="button" data-n="${i + 1}"${[1, 2, 4, 8, 16, 32].includes(i + 1) ? ' class="pw"' : ''}>${i + 1}</button>`).join('')}</div></div>
      <div class="irow"><div class="inm" data-t="mix"><b>WARP<br>MIXER</b><small>drag in the box</small><button type="button" class="irs" data-r="mix">reset</button></div><div class="ilane imix" data-t="mix"></div></div>
      <div class="irow"><div class="inm ikey" data-t="notes"><small>KEY</small><span><button type="button" data-kk="-1" aria-label="Key down">&#9664;</button><b class="kn"></b><button type="button" data-kk="1" aria-label="Key up">&#9654;</button></span><span class="two"><button type="button" class="irs ifr" aria-pressed="false">free</button><button type="button" class="irs" data-r="notes">reset</button></span></div><div class="ilane inote" data-t="notes"></div></div></div>`;
    const $ = s => el.querySelector(s), $$ = s => [...el.querySelectorAll(s)];

    // ---------- drawing it all again ----------
    let L = lay(), Z = now();
    const nn = s => { const v = s + S.key, o = Math.round(v), n = NAMES[((o % 12) + 12) % 12]; return S.free && Math.abs(v - o) > .04 ? n + '~' : n; };
    // THE KEYBOARD (app, Dec 18): one octave standing on its side, C at the bottom, the black keys on the left; a row for each note in every warp's slot
    const BLK = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0], WHITE = [0, 2, 4, 5, 7, 9, 11];
    const rowOf = v => (((v + S.key) % 12) + 12) % 12, rowTop = v => (11.5 - rowOf(v)) / 12 * 100;
    const STRIPES = `linear-gradient(to top,${BLK.map((b, r) => `${b ? 'rgba(30,47,107,.075)' : 'rgba(30,47,107,0)'} ${r / 12 * 100}% ${(r + 1) / 12 * 100}%`).join(',')})`;
    const tag = v => `${nn(v)} ${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(S.free ? +v.toFixed(1) : v) || (v ? '' : '0')}`;
    let pick = 0;
    const piano = () => `<div class="pkb">${WHITE.map((_, w) => `<b style="bottom:${w / 7 * 100}%;height:${100 / 7}%"></b>`).join('')}${BLK.map((b, r) => b ? `<i style="bottom:${r / 12 * 100}%;height:${100 / 12}%"></i>` : '').join('')}<small>C</small><u></u></div>`;
    function lanes() {
      const n = S.n, mx = $('.imix'), nt = $('.inote'); pick = Math.min(pick, n - 1);
      mx.innerHTML = Array.from({ length: n }, (_, i) => `<div class="sl${i % 2 ? ' alt' : ''}" role="slider" tabindex="0" aria-label="Warp ${i + 1} size" aria-valuemin="0" aria-valuemax="128" aria-valuenow="${Math.round(S.mix[i])}"><span class="nb">${Math.round(S.mix[i])}</span><i style="height:${S.mix[i] / 128 * 100}%"></i><em style="bottom:${S.mix[i] / 128 * 100}%"></em></div>`).join('');
      nt.innerHTML = `<div class="pno" title="">${piano()}</div>` + Array.from({ length: n }, (_, i) => { const v = S.note[i]; return `<div class="sl${i % 2 ? ' alt' : ''}${i === pick ? ' pk' : ''}" role="slider" tabindex="0" aria-label="Warp ${i + 1} note" aria-valuemin="-24" aria-valuemax="24" aria-valuenow="${v}" aria-valuetext="${tag(v)}"><span class="nb">${tag(v)}</span><div class="rw" style="background:${STRIPES}"><i style="top:${rowTop(v)}%"></i></div></div>`; }).join('');
      dot(); }
    function dot() { const u = el.querySelector('.pno u'); if (!u) return; const r = rowOf(Math.round(S.note[pick] || 0)); u.style.bottom = (r + .5) / 12 * 100 + '%'; u.style.left = BLK[r] ? '29%' : '79%'; u.classList.toggle('w', !!BLK[r]); }
    function paint(full) {
      L = lay(); Z = now(); for (const k of ['size', 'shape', 'width', 'random']) { const c = el.querySelector(`.ip[data-t="${k}"]`); c.querySelector('svg').innerHTML = PIC[k](); c.querySelector('small').textContent = valOf[k](); c.querySelector('input').value = pos(k); const v = S[k], home = k === 'shape' ? [0, 2, 10] : [0, 5, 10]; c.querySelectorAll('.iw span').forEach((w, i) => w.classList.toggle('m', Math.abs(v - home[i]) < (k === 'shape' && i < 2 ? .6 : 1.3))); }
      $('.ikeys').style.setProperty('--x', 0); $$('.ikeys button').forEach(b => { const on = +b.dataset.n === S.n; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      $('.imk em').textContent = S.n; $('.kn').textContent = NAMES[S.key]; const fr = $('.ifr'); fr.classList.toggle('on', S.free); fr.setAttribute('aria-pressed', S.free);
      const bd = $('.ibd'); bd.classList.toggle('on', S.beat); bd.setAttribute('aria-pressed', S.beat); bd.querySelector('.ol').lastChild.textContent = S.beat ? 'ON' : 'OFF';
      if (full) lanes(); else { $$('.imix .sl').forEach((s, i) => { s.querySelector('i').style.height = S.mix[i] / 128 * 100 + '%'; s.querySelector('em').style.bottom = S.mix[i] / 128 * 100 + '%'; s.querySelector('.nb').textContent = Math.round(S.mix[i]); s.setAttribute('aria-valuenow', Math.round(S.mix[i])); });
        $$('.inote .sl').forEach((s, i) => { const v = S.note[i]; s.querySelector('.rw i').style.top = rowTop(v) + '%'; s.querySelector('.nb').textContent = tag(v); s.classList.toggle('pk', i === pick); s.setAttribute('aria-valuenow', Math.round(v)); s.setAttribute('aria-valuetext', tag(v)); }); dot(); }
      hook.changed(); }
    // the record, for the drawing (height) and the sound (a table of semitones round one turn)
    ttInstr.height = th => at(th, L, { ...Z, half: Math.max(Z.half, .011) })[0];      // the drawn record bends in short steps, so a warp thinner than a step is drawn one step wide; the sound has its true width
    ttInstr.bend = () => { const T = new Float32Array(1024); for (let i = 0; i < 1024; i++) T[i] = at(i / 1024, L, Z)[1]; return T; };
    ttInstr.state = S;

    // ---------- playing with it ----------
    $$('.ip input').forEach(r => r.addEventListener('input', () => { const k = r.closest('.ip').dataset.t; S[k] = k === 'shape' ? Math.round(valAt(r.value / 10) * 10) / 10 : +r.value; hook.wake(); paint(); }));
    $$('.ip svg').forEach(v => {      // drag sideways on a picture: the same as its slider
      v.addEventListener('pointerdown', e => { const k = v.closest('.ip').dataset.t, b = v.getBoundingClientRect(); v.setPointerCapture(e.pointerId); const go = ev => { const t = clamp((ev.clientX - b.left) / b.width, 0, 1); S[k] = Math.round((k === 'shape' ? valAt(t) : t * 10) * 10) / 10; paint(); }; go(e); hook.wake(); v.onpointermove = go; v.onpointerup = v.onpointercancel = () => { v.onpointermove = null; }; }); });
    $('.ibd').addEventListener('click', () => { S.beat = !S.beat; hook.wake(); paint(); hook.say('beat', TELL.beat); });
    $('.ikeys').addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (!b) return; S.n = +b.dataset.n; hook.wake(); paint(true); });
    $$('[data-kk]').forEach(b => b.addEventListener('click', () => { S.key = (S.key + +b.dataset.kk + 12) % 12; paint(true); }));
    $('.ifr').addEventListener('click', () => { S.free = !S.free; if (!S.free) for (let i = 0; i < 32; i++) S.note[i] = Math.round(S.note[i]); paint(true); });
    $$('[data-r]').forEach(b => b.addEventListener('click', () => { if (b.dataset.r === 'mix') S.mix.fill(64); else { S.note = [0, 4, 7, 12, 9, 7, 4, 2].concat(Array(24).fill(0)); S.key = 0; S.free = false; } hook.wake(); paint(true); }));
    const laneDrag = (cls, set) => { const ln = $(cls); ln.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; e.preventDefault(); ln.setPointerCapture(e.pointerId); hook.wake();
        const go = ev => { const b = ln.getBoundingClientRect(), i = clamp(Math.floor((ev.clientX - b.left) / b.width * S.n), 0, S.n - 1), y = clamp((ev.clientY - b.top) / b.height, 0, 1); set(i, y); paint(); }; go(e); ln.onpointermove = go; ln.onpointerup = ln.onpointercancel = () => { ln.onpointermove = null; }; });
      ln.addEventListener('keydown', e => { const s = e.target.closest('.sl'); if (!s) return; const i = [...ln.querySelectorAll('.sl')].indexOf(s), d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); set(i, null, d); paint(); }); };
    laneDrag('.imix', (i, y, d) => { S.mix[i] = d ? clamp(S.mix[i] + d * 4, 0, 128) : Math.round((1 - y) * 128); });
    // the notes: a key on the keyboard gives the picked warp that note and picks the next; a row in a slot sets that warp's note, in the octave it is in; drag up or down a row a semitone
    const semiAt = (r, was) => { const base = Math.floor((S.key + was) / 12) * 12 - S.key; let v = base + r; if (v > 24) v -= 12; if (v < -24) v += 12; return v; };
    { const nt = $('.inote'); let dq = -1, y0 = 0, v0 = 0;
      const rowAt = (rw, y) => { const b = rw.getBoundingClientRect(), r = clamp((b.bottom - y) / (b.height / 12) - .5, 0, 11.99); return S.free ? Math.round(r * 10) / 10 : Math.round(r); };
      nt.addEventListener('pointerdown', e => { e.preventDefault(); hook.wake(); const pk = e.target.closest(".pkb"), sl = e.target.closest('.sl');
        if (pk && !sl) { const b = pk.getBoundingClientRect(), fy = clamp((b.bottom - e.clientY) / b.height, 0, .999), r = Math.floor(fy * 12), x = (e.clientX - b.left) / b.width; const note = x < .58 && BLK[r] ? r : WHITE[Math.floor(fy * 7)];
          S.note[pick] = semiAt(note, S.note[pick]); pick = (pick + 1) % S.n; paint(); return; }
        if (!sl) return; const sls = $$('.inote .sl'), i = sls.indexOf(sl); pick = i; nt.setPointerCapture(e.pointerId); S.note[i] = semiAt(rowAt(sl.querySelector('.rw'), e.clientY), S.note[i]); dq = i; y0 = e.clientY; v0 = S.note[i]; paint();
        nt.onpointermove = ev => { const sls = $$('.inote .sl'), bb = nt.querySelector('.pno').getBoundingClientRect(), w = (nt.getBoundingClientRect().right - bb.right) / S.n, q = clamp(Math.floor((ev.clientX - bb.right) / w), 0, S.n - 1), rh = sls[q].querySelector('.rw').getBoundingClientRect().height / 12;
          if (q === dq) { const d = (y0 - ev.clientY) / rh; S.note[q] = clamp(v0 + (S.free ? Math.round(d * 10) / 10 : Math.round(d)), -24, 24); } else { S.note[q] = semiAt(rowAt(sls[q].querySelector('.rw'), ev.clientY), S.note[q]); dq = q; y0 = ev.clientY; v0 = S.note[q]; pick = q; } paint(); };
        nt.onpointerup = nt.onpointercancel = () => { nt.onpointermove = null; }; });
      nt.addEventListener('keydown', e => { const s = e.target.closest('.sl'); if (!s) return; const i = $$('.inote .sl').indexOf(s), d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); pick = i; S.note[i] = clamp(Math.round(S.note[i]) + d, -24, 24); paint(); }); }
    // the box across the top says what each part does
    el.addEventListener('pointerover', e => { const t = e.target.closest('[data-t]'); if (t && e.pointerType === 'mouse') hook.say(t.dataset.t, TELL[t.dataset.t]); });
    el.addEventListener('focusin', e => { const t = e.target.closest('[data-t]'); if (t) hook.say(t.dataset.t, TELL[t.dataset.t]); });
    el.addEventListener('pointerdown', e => { const t = e.target.closest('[data-t]'); if (t && e.pointerType !== 'mouse') hook.say(t.dataset.t, TELL[t.dataset.t]); });
    ttInstr.TELL = TELL;
    paint(true);
  };
})();
