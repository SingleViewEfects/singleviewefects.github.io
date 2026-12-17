// Instrument Mode on the website's Turntable: the app's WARP row (Warp Size, Shape, Width, Random pictures, Beat Detect), the No. of WARPS keys,
// the WARP MIXER and the notes with KEY, after src/turntable_ui.mm. Everything here can be played with: the record in the drawing takes the warps,
// and the song on the record bends to each warp's note as the needle rides over it. tt/deck.js builds the switch and calls ttInstr(el, hook).
(function () {
  const INK = '30,47,107', TAU = 2 * Math.PI, NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const S = { size: 5, shape: 5, width: 5, random: 0, beat: false, n: 8, key: 0, free: false,
    mix: Array(32).fill(64), note: [0, 4, 7, 12, 9, 7, 4, 2].concat(Array(24).fill(0)) };      // 8 warps in C: C E G C A G E D, a little tune that goes round with the record
  const TELL = {
    size: ['Warp Size', 'How high every warp rises, from a flat record to a needle that nearly loses the groove. The bars in the Warp Mixer set each one against the others.'],
    shape: ['Shape', 'The shape of each warp: flat, a gentle bump, a round hill, or square, where the needle jumps up and drops straight down. In Instrument Mode it is how the pitch climbs to the note and back.'],
    width: ['Width', 'How long the needle stays on top of each warp: a point, or a long flat top where the note holds.'],
    random: ['Random', 'Off: the warps sit evenly round the record. Turn it up and they move about and change size, like a real warped record.'],
    beat: ['Beat Detect', 'The turntable listens to your music and puts the warps, pops and scratches on the beat. It follows your DAW, a band in the room or any song you play through it, with no metronome and no tempo to type in.'],
    keys: ['No. of WARPS', 'How many warps go round the record, 1 to 32. 1, 2, 4, 8, 16 and 32 are marked: those fit the bar.'],
    mix: ['Warp Mixer', 'A bar for each warp: how big that one is, 0 to 128. Drag in the box, or draw across it to set them all at once.'],
    notes: ['Notes and Key', 'Each warp gets its own note, two octaves down to two octaves up. As the needle rides up a warp, the pitch climbs to that note, holds it across the top and comes back down. KEY sets which note is 0. Drag a note up or down.'],
    mode: ['Instrument Mode or Music Mode', 'Music Mode is for playing songs on the record. Instrument Mode is for playing through it: a guitar, keys, a voice, and each warp becomes a note.'] };
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const rnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };      // the same "random" every time
  // one warp, u from -1 to 1 across it: the app's shape (flat -> gentle bump -> round -> square) and width (point -> flat top)
  function hump(u) { const plat = S.width / 10 * .82, a = Math.abs(u); if (a >= 1) return 0; if (a <= plat * .999 && plat > 0) return 1; const x = (a - plat) / (1 - plat), s = S.shape / 10;
    if (s < .34) { const t = s / .34; return Math.pow(.5 + .5 * Math.cos(Math.PI * x), 1 + (1 - t) * 3) * (.35 + .65 * t); }
    if (s < .67) return .5 + .5 * Math.cos(Math.PI * x);
    const q = 2 + (s - .67) / .33 * 14; return 1 - Math.pow(x, q); }
  // where each warp sits and how big it is (Random moves them about)
  const lay = () => { const n = S.n, r = S.random / 10; return Array.from({ length: n }, (_, i) => ({ c: (i + .5 + (rnd(i + 1) - .5) * .7 * r) / n, w: .46 / n * (1 + (rnd(i + 9) - .5) * .9 * r), g: S.mix[i] / 64 * (1 + (rnd(i + 17) - .5) * r) })); };
  // the record at turn th (0..1): its height and the pitch in semitones
  function at(th, L) { let h = 0, p = 0; for (let i = 0; i < L.length; i++) { let d = th - L[i].c; d -= Math.round(d); const f = hump(d / L[i].w); if (f > 0) { h += f * L[i].g; p += f * Math.min(1, L[i].g) * S.note[i]; } } return [h * S.size / 5, p]; }

  window.ttInstr = function (el, hook) {
    // ---------- the pictures over the sliders ----------
    const W = 168, H = 62, base = 52;
    const curve = (f, x0 = 6, x1 = W - 6, top = 14) => { let d = ''; for (let i = 0; i <= 80; i++) { const x = x0 + (x1 - x0) * i / 80, y = base - (base - top) * f(i / 80 * 2 - 1); d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1); } return d; };
    const fillOf = d => `${d}L${W - 6} ${base}L6 ${base}z`;
    const PIC = {
      size: () => { const t = 14 + (base - 14) * (1 - S.size / 10), d = curve(u => hump(u * 1.6) * S.size / 10, 6, W - 6, 10); return `<line x1="6" x2="${W - 6}" y1="${base}" y2="${base}" stroke="rgba(${INK},.5)"/><line x1="6" x2="${W - 6}" y1="10" y2="10" stroke="rgba(${INK},.25)" stroke-dasharray="3 3"/><path d="${fillOf(d)}" fill="rgba(${INK},.2)"/><path d="${d}" fill="none" stroke="rgb(${INK})" stroke-width="1.6"/><path d="M22 ${base}V${Math.min(base - 4, t + 4)}" stroke="rgb(${INK})" stroke-width="1.3"/><path d="M18 ${t + 9}L22 ${t + 2}L26 ${t + 9}" fill="none" stroke="rgb(${INK})" stroke-width="1.3"/>`; },
      shape: () => { const d = curve(u => hump(u * 1.25)); return `<line x1="6" x2="${W - 6}" y1="${base}" y2="${base}" stroke="rgba(${INK},.5)"/><path d="${fillOf(d)}" fill="rgba(${INK},.2)"/><path d="${d}" fill="none" stroke="rgb(${INK})" stroke-width="1.6"/>`; },
      width: () => { const d = curve(u => hump(u * 1.25)), pl = S.width / 10 * .82 / 1.25 * (W - 12) / 2; return `<line x1="6" x2="${W - 6}" y1="${base}" y2="${base}" stroke="rgba(${INK},.5)"/><path d="${fillOf(d)}" fill="rgba(${INK},.2)"/><path d="${d}" fill="none" stroke="rgb(${INK})" stroke-width="1.6"/><path d="M${W / 2 - pl - 6} 7H${W / 2 + pl + 6}M${W / 2 - pl} 3L${W / 2 - pl - 6} 7L${W / 2 - pl} 11M${W / 2 + pl} 3L${W / 2 + pl + 6} 7L${W / 2 + pl} 11" fill="none" stroke="rgb(${INK})" stroke-width="1.2"/>`; },
      random: () => { const n = 2, r = S.random / 10; let d = ''; for (let i = 0; i <= 120; i++) { const t = i / 120; let h = 0; for (let j = 0; j < n; j++) { const c = (j + .5 + (rnd(j + 1) - .5) * .7 * r) / n, w = .42 / n * (1 + (rnd(j + 9) - .5) * .9 * r), g = 1 + (rnd(j + 17) - .5) * r; let q = t - c; q -= Math.round(q); h = Math.max(h, hump(q / w) * g); } d += (i ? 'L' : 'M') + (6 + (W - 12) * t).toFixed(1) + ' ' + (base - 36 * Math.min(1.2, h)).toFixed(1); }
        return `<line x1="6" x2="${W - 6}" y1="${base}" y2="${base}" stroke="rgba(${INK},.5)"/>${[.25, .75].map(x => `<line x1="${6 + (W - 12) * x}" x2="${6 + (W - 12) * x}" y1="${base}" y2="${base + 6}" stroke="rgba(${INK},.5)"/>`).join('')}<path d="${fillOf(d)}" fill="rgba(${INK},.2)"/><path d="${d}" fill="none" stroke="rgb(${INK})" stroke-width="1.6"/>`; } };
    const WORDS = { size: ['flat', 'medium', 'high'], shape: ['flat', 'round', 'square'], width: ['point', 'medium', 'flat'], random: ['off', 'some', 'anywhere'] };
    const NAMEOF = { size: 'WARP SIZE', shape: 'SHAPE', width: 'WIDTH', random: 'RANDOM' };
    const valOf = { size: () => S.size.toFixed(1), shape: () => S.shape < 1.2 ? 'flat' : S.shape < 3.4 ? 'gentle bump' : S.shape < 6.7 ? 'round hill' : 'square', width: () => Math.round(40 + S.width * 75) + ' ms on top', random: () => S.random < .05 ? 'off: even' : Math.round(S.random * 10) + ' %' };
    const cell = k => `<div class="ip" data-t="${k}"><svg viewBox="0 0 ${W} ${H}" aria-hidden="true"></svg><div class="iw">${WORDS[k].map((w, i) => `<span${i === 1 ? ' class="m"' : ''}>${w}</span>`).join('')}</div><input type="range" min="0" max="10" step="0.1" value="${S[k]}" aria-label="${NAMEOF[k]}"><b>${NAMEOF[k]}</b><small></small></div>`;
    el.innerHTML = `<div class="im imw"><div class="inm" data-t="size"><b>WARP</b><small>how the record bends</small></div>${['size', 'shape', 'width', 'random'].map(cell).join('')}<button type="button" class="ibd" data-t="beat" aria-pressed="false"><span class="bt">BEAT</span><span class="dt">DETECT</span><span class="ol"><i></i>OFF</span></button></div>
      <div class="im imk"><div class="irow"><div class="inm" data-t="keys"><small>No. of</small><b>WARPS <em></em></b></div><div class="ikeys" role="group" aria-label="Number of warps">${Array.from({ length: 32 }, (_, i) => `<button type="button" data-n="${i + 1}"${[1, 2, 4, 8, 16, 32].includes(i + 1) ? ' class="pw"' : ''}>${i + 1}</button>`).join('')}</div></div>
      <div class="irow"><div class="inm" data-t="mix"><b>WARP<br>MIXER</b><small>drag in the box</small><button type="button" class="irs" data-r="mix">reset</button></div><div class="ilane imix" data-t="mix"></div></div>
      <div class="irow"><div class="inm ikey" data-t="notes"><small>KEY</small><span><button type="button" data-kk="-1" aria-label="Key down">&#9664;</button><b class="kn"></b><button type="button" data-kk="1" aria-label="Key up">&#9654;</button></span><span class="two"><button type="button" class="irs ifr" aria-pressed="false">free</button><button type="button" class="irs" data-r="notes">reset</button></span></div><div class="ilane inote" data-t="notes"></div></div></div>`;
    const $ = s => el.querySelector(s), $$ = s => [...el.querySelectorAll(s)];

    // ---------- drawing it all again ----------
    let L = lay();
    const nn = s => { const v = s + S.key, o = Math.round(v), n = NAMES[((o % 12) + 12) % 12]; return S.free && Math.abs(v - o) > .04 ? n + '~' : n; };
    function lanes() {
      const n = S.n, mx = $('.imix'), nt = $('.inote');
      mx.innerHTML = Array.from({ length: n }, (_, i) => `<div class="sl${i % 2 ? ' alt' : ''}" role="slider" tabindex="0" aria-label="Warp ${i + 1} size" aria-valuemin="0" aria-valuemax="128" aria-valuenow="${Math.round(S.mix[i])}"><span class="nb">${Math.round(S.mix[i])}</span><i style="height:${S.mix[i] / 128 * 100}%"></i></div>`).join('');
      nt.innerHTML = `<div class="gl">${[24, 12, 7, 0, -12, -24].map(v => `<i style="top:${(24 - v) / 48 * 100}%"${v === 0 ? ' class="z"' : ''}></i>`).join('')}</div>` + Array.from({ length: n }, (_, i) => { const v = S.note[i]; return `<div class="sl${i % 2 ? ' alt' : ''}" role="slider" tabindex="0" aria-label="Warp ${i + 1} note" aria-valuemin="-24" aria-valuemax="24" aria-valuenow="${v}" aria-valuetext="${nn(v)} ${v > 0 ? '+' : ''}${S.free ? v.toFixed(1) : v}"><span class="nb">${nn(v)} ${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(S.free ? +v.toFixed(1) : v) || (v ? '' : '0')}</span><i style="top:${(24 - v) / 48 * 100}%"></i></div>`; }).join(''); }
    function paint(full) {
      L = lay(); for (const k of ['size', 'shape', 'width', 'random']) { const c = el.querySelector(`.ip[data-t="${k}"]`); c.querySelector('svg').innerHTML = PIC[k](); c.querySelector('small').textContent = valOf[k](); c.querySelector('input').value = S[k]; }
      $('.ikeys').style.setProperty('--x', 0); $$('.ikeys button').forEach(b => { const on = +b.dataset.n === S.n; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      $('.imk em').textContent = S.n; $('.kn').textContent = NAMES[S.key]; const fr = $('.ifr'); fr.classList.toggle('on', S.free); fr.setAttribute('aria-pressed', S.free);
      const bd = $('.ibd'); bd.classList.toggle('on', S.beat); bd.setAttribute('aria-pressed', S.beat); bd.querySelector('.ol').lastChild.textContent = S.beat ? 'ON' : 'OFF';
      if (full) lanes(); else { $$('.imix .sl').forEach((s, i) => { s.querySelector('i').style.height = S.mix[i] / 128 * 100 + '%'; s.querySelector('.nb').textContent = Math.round(S.mix[i]); s.setAttribute('aria-valuenow', Math.round(S.mix[i])); });
        $$('.inote .sl').forEach((s, i) => { const v = S.note[i]; s.querySelector('i').style.top = (24 - v) / 48 * 100 + '%'; s.querySelector('.nb').textContent = `${nn(v)} ${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(S.free ? +v.toFixed(1) : v) || (v ? '' : '0')}`; s.setAttribute('aria-valuenow', Math.round(v)); }); }
      hook.changed(); }
    // the record, for the drawing (height) and the sound (a table of semitones round one turn)
    ttInstr.height = th => at(th, L)[0];
    ttInstr.bend = () => { const T = new Float32Array(1024); for (let i = 0; i < 1024; i++) T[i] = at(i / 1024, L)[1]; return T; };
    ttInstr.state = S;

    // ---------- playing with it ----------
    $$('.ip input').forEach(r => r.addEventListener('input', () => { S[r.closest('.ip').dataset.t] = +r.value; hook.wake(); paint(); }));
    $$('.ip svg').forEach(v => {      // drag sideways on a picture: the same as its slider
      v.addEventListener('pointerdown', e => { const k = v.closest('.ip').dataset.t, b = v.getBoundingClientRect(); v.setPointerCapture(e.pointerId); const go = ev => { S[k] = Math.round(clamp((ev.clientX - b.left) / b.width * 10, 0, 10) * 10) / 10; paint(); }; go(e); hook.wake(); v.onpointermove = go; v.onpointerup = v.onpointercancel = () => { v.onpointermove = null; }; }); });
    $('.ibd').addEventListener('click', () => { S.beat = !S.beat; hook.wake(); paint(); hook.say('beat', TELL.beat); });
    $('.ikeys').addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (!b) return; S.n = +b.dataset.n; hook.wake(); paint(true); });
    $$('[data-kk]').forEach(b => b.addEventListener('click', () => { S.key = (S.key + +b.dataset.kk + 12) % 12; paint(true); }));
    $('.ifr').addEventListener('click', () => { S.free = !S.free; if (!S.free) for (let i = 0; i < 32; i++) S.note[i] = Math.round(S.note[i]); paint(true); });
    $$('[data-r]').forEach(b => b.addEventListener('click', () => { if (b.dataset.r === 'mix') S.mix.fill(64); else { S.note = [0, 4, 7, 12, 9, 7, 4, 2].concat(Array(24).fill(0)); S.key = 0; S.free = false; } hook.wake(); paint(true); }));
    const laneDrag = (cls, set) => { const ln = $(cls); ln.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; e.preventDefault(); ln.setPointerCapture(e.pointerId); hook.wake();
        const go = ev => { const b = ln.getBoundingClientRect(), i = clamp(Math.floor((ev.clientX - b.left) / b.width * S.n), 0, S.n - 1), y = clamp((ev.clientY - b.top) / b.height, 0, 1); set(i, y); paint(); }; go(e); ln.onpointermove = go; ln.onpointerup = ln.onpointercancel = () => { ln.onpointermove = null; }; });
      ln.addEventListener('keydown', e => { const s = e.target.closest('.sl'); if (!s) return; const i = [...ln.querySelectorAll('.sl')].indexOf(s), d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); set(i, null, d); paint(); }); };
    laneDrag('.imix', (i, y, d) => { S.mix[i] = d ? clamp(S.mix[i] + d * 4, 0, 128) : Math.round((1 - y) * 128); });
    laneDrag('.inote', (i, y, d) => { const v = d ? S.note[i] + d : 24 - y * 48; S.note[i] = clamp(S.free && !d ? Math.round(v * 10) / 10 : Math.round(v), -24, 24); });
    // the box across the top says what each part does
    el.addEventListener('pointerover', e => { const t = e.target.closest('[data-t]'); if (t && e.pointerType === 'mouse') hook.say(t.dataset.t, TELL[t.dataset.t]); });
    el.addEventListener('focusin', e => { const t = e.target.closest('[data-t]'); if (t) hook.say(t.dataset.t, TELL[t.dataset.t]); });
    el.addEventListener('pointerdown', e => { const t = e.target.closest('[data-t]'); if (t && e.pointerType !== 'mouse') hook.say(t.dataset.t, TELL[t.dataset.t]); });
    ttInstr.TELL = TELL;
    paint(true);
  };
})();
