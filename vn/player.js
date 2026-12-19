// Vinyl Night on the website: the app's screen, playing the app's own sound engine (vn/core.js), five minutes a play, then a Buy the app note, in every .vnapp on the page (one sound, one timer). Sleep | Wake at the top turns the page to Sunny Day (vn/day.js).
{
  const LIMIT = 300, INK = '#B89E7E', LABEL = '#CDB493';
  const K = { on: 0, speed: 1, sn: 2, hush: 3, scratch: 4, popTone: 5, tone: 6, rumble: 7, volume: 8 };
  const PRESETS = [[0, 2, 0, 0, 0, 4, 0, 10, 10], [0, 2, 6.9, 5, 3, 4, 2.9, 4.2, 9], [0, 1, 6, 4, 1.5, 4, 4.6, 4.9, 7]];
  const KNOBS = [['SURFACE', K.sn], ['HUSH', K.hush], ['SCRATCH', K.scratch], ['VOLUME', K.volume], ['RUMBLE', K.rumble], ['TONE', K.tone]];
  const SPEEDS = ['33', '45', '7.8'], RPM = [100 / 3, 45, 7.8];
  const v = PRESETS[0].slice();
    const UI = '<div class="vnh"><b>Vinyl Night</b><span>record noise for relaxing</span><button class="vnsw" role="switch" aria-checked="false" aria-label="Sleep or Wake"><i>Sleep</i><i>Wake</i></button></div><div class="vnN"><canvas class="vnrec" aria-label="The record. Drag it round to scratch it. With the record stopped, give it a push and it spins on by itself. Drag the tone arm across it for the needle scrape."></canvas><div class="vnr two"><button class="vnGo">start</button><div class="vnleft">5:00 left</div></div><div class="vnknobs"></div><div class="vnr three vnSpd"></div><div class="vnr three vnPre"></div></div><div class="vnD" hidden></div><p class="vnmsg" role="status"></p>';
  const mounts = [], say = t => mounts.forEach(m => { m.msg.textContent = t; });
  let armPhi = null, armHeld = false, armGrab = 0, armLastR = 0, armLastT = 0, armMoved = 0;
  let dayOn = false, again = false;
  const day = SunnyDay({ audio: () => audio(), ctx: () => ctx, say, over: () => over, start: () => { if (!day.sounding) used = 0; } });
  function turnTo(w) { if (w === dayOn) return; dayOn = w; if (w) { again = !!v[K.on] && sounding(); v[K.on] = 0; mounts.forEach(m => { const h = m.app.querySelector('.vnhint'); if (h) h.classList.remove('in'); }); } else if (again && !over) { v[K.on] = 1; audio(); }
    mounts.forEach(m => m.turn(w)); say(''); day.show(w); push(); }      // Sleep | Wake: the record stops on the way to Sunny Day, and carries on when you come back
  let ctx = null, node = null, sp = null, player = null, used = 0, over = false, spin = 0, rpm = 0, coast = false, lastCoast = -1, angle = 0, held = false, scrPos = 0, quiet = 0;

  // the sound: the engine in an AudioWorklet, or (older browsers) on the page
  const send = m => { if (node) node.port.postMessage(m); else if (player) { if (m.v) player.v = m.v; if ('fadeTo' in m) player.fadeTo = m.fadeTo; if ('scr' in m) { player.scratching = m.scr; player.scratchPos = m.pos; } if ('arm' in m) { player.armRate = m.arm; player.armLabel = m.lab; } } };
  let ready = null, heard = false;
  const sounding = () => !!v[K.on] && !over && !!ctx && ctx.state === 'running';      /* on, and the browser is letting the sound out */
  function init() {      /* build the engine as the page opens (no sound yet), so a press of start can switch it on at once */
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (err) { say('This browser could not start the sound.'); ready = Promise.resolve(false); return; }
    ctx.onstatechange = () => { if (ctx.state === 'suspended' && (v[K.on] || day.busy) && !over && heard) ctx.resume(); if (ctx.state === 'running') { heard = true; mounts.forEach(m => { const h = m.app.querySelector('.vnhint'); if (h) h.classList.remove('in'); }); } paint(); };      /* the button follows the real sound; a start pressed just as the sound went to rest wakes it again */
    ready = (async () => {
      try {
        await ctx.audioWorklet.addModule('vn/core.js');
        node = new AudioWorkletNode(ctx, 'vinyl-night', { numberOfInputs: 0, outputChannelCount: [2] });
        node.port.onmessage = e => { spin = e.data.spin; rpm = e.data.rpm; coast = e.data.coast; if (e.data.last > 0) lastCoast = e.data.last; };
        node.connect(ctx.destination);
      } catch (_) {
        node = null; player = new VNPlayer(); player.v = v.slice(); player.prepare(ctx.sampleRate);
        sp = ctx.createScriptProcessor(2048, 0, 2);
        sp.onaudioprocess = e => { const o = e.outputBuffer; player.render(o.getChannelData(0), o.getChannelData(1), o.length); spin = player.spinOut; rpm = player.rpmOut; coast = player.coastOut; if (player.lastCoast > 0) lastCoast = player.lastCoast; };
        sp.connect(ctx.destination);
      }
      send({ v: v.slice() }); return true;
    })();
  }
  window.addEventListener('sve-sound', e => { if (e.detail !== 'vinyl' && sounding() && !dayOn) { v[K.on] = 0; push(); } });      // another sound on the page started: the record stops (one sound at a time)
  function audio() {      /* called straight from a tap: wake the sound in that same moment, before anything waits */
    if (!ctx) init(); if (!ctx) return Promise.resolve(false); window.dispatchEvent(new CustomEvent('sve-sound', { detail: 'vinyl' }));
    if (ctx.state !== 'running') { ctx.resume();
      try { const b = ctx.createBuffer(1, 1, ctx.sampleRate), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0); } catch (_) {} }
    return ready.then(ok => { if (ok) { send({ v: v.slice() }); if (ctx.state !== 'running') ctx.resume(); } return ok; });
  }
  const push = () => { send({ v: v.slice() }); paint(); };
  const paint = () => mounts.forEach(m => m.paint());

  function mount(app) {
    app.innerHTML = UI; const N = app.querySelector('.vnN'), D = app.querySelector('.vnD'), sw = app.querySelector('.vnsw'), ph = app.closest('.phone'), T = app.querySelector('.vnh b'), B = app.querySelector('.vnh span');
    day.mount(D, s => { B.textContent = s; }); sw.onclick = () => turnTo(!dayOn);
    const turn = w => { N.hidden = w; D.hidden = !w; app.classList.toggle('day', w); if (ph) ph.classList.toggle('day', w); sw.setAttribute('aria-checked', w); T.textContent = w ? 'Sunny Day' : 'Vinyl Night'; if (!w) B.textContent = 'record noise for relaxing'; else if (ph) { const c = D.querySelector('.sdsky'); ph.style.setProperty('--sill', c.getBoundingClientRect().bottom - ph.getBoundingClientRect().top - ph.clientTop - 41 + 'px'); } };
    const cv = app.querySelector('.vnrec'), go = app.querySelector('.vnGo'), left = app.querySelector('.vnleft'), msg = app.querySelector('.vnmsg'), spd = app.querySelector('.vnSpd'), pre = app.querySelector('.vnPre');
    const m = { app, cv, msg, turn };
  // the knobs
  const kn = app.querySelector('.vnknobs');
  kn.innerHTML = KNOBS.map(([n, i]) => `<div class="vk"><div class="vkd" role="slider" tabindex="0" aria-label="${n.toLowerCase()}" aria-valuemin="0" aria-valuemax="10" data-i="${i}"><svg viewBox="0 0 100 100">${Array.from({ length: 11 }, (_, t) => { const a = (-150 + 30 * t) * Math.PI / 180; return `<line x1="${50 + 40 * Math.sin(a)}" y1="${50 - 40 * Math.cos(a)}" x2="${50 + 47 * Math.sin(a)}" y2="${50 - 47 * Math.cos(a)}"/>`; }).join('')}<circle cx="50" cy="50" r="31"/><circle class="in" cx="50" cy="50" r="25"/><line class="p" x1="50" y1="50" x2="50" y2="22"/></svg></div><b>${n}</b><span></span></div>`).join('');
  const kd = [...kn.querySelectorAll('.vkd')];
  kd.forEach(d => {
    const i = +d.dataset.i; let y0 = 0, v0 = 0;
    d.addEventListener('pointerdown', e => { d.setPointerCapture(e.pointerId); y0 = e.clientY; v0 = v[i]; e.preventDefault(); });
    d.addEventListener('pointermove', e => { if (!d.hasPointerCapture(e.pointerId)) return; v[i] = Math.round(Math.min(10, Math.max(0, v0 + (y0 - e.clientY) / 24)) * 10) / 10; push(); });
    d.addEventListener('keydown', e => { const s = e.shiftKey ? 1 : .1, k = e.key; if (!['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].includes(k)) return; e.preventDefault(); v[i] = Math.round(Math.min(10, Math.max(0, v[i] + (k === 'ArrowUp' || k === 'ArrowRight' ? s : -s))) * 10) / 10; push(); });
  });
  spd.innerHTML = SPEEDS.map((s, i) => `<button data-s="${i}">${s}</button>`).join('');
  pre.innerHTML = PRESETS.map((_, i) => `<button data-p="${i}">${i + 1}</button>`).join('');
  spd.onclick = e => { const b = e.target.closest('button'); if (b) { v[K.speed] = +b.dataset.s; push(); } };
  pre.onclick = e => { const b = e.target.closest('button'); if (b) { const on = v[K.on]; PRESETS[+b.dataset.p].forEach((x, i) => { v[i] = x; }); v[K.on] = on; push(); } };

  m.paint = () => {
    kd.forEach(d => { const i = +d.dataset.i, a = -150 + 30 * v[i]; d.querySelector('.p').setAttribute('transform', `rotate(${a} 50 50)`); d.setAttribute('aria-valuenow', v[i]); d.nextElementSibling.nextElementSibling.textContent = i === K.volume ? Math.round(v[i]) : v[i].toFixed(1); });
    const s = Math.round(v[K.speed]); [...spd.children].forEach((b, i) => b.classList.toggle('lit', i === s));
    [...pre.children].forEach((b, p) => b.classList.toggle('lit', PRESETS[p].every((x, i) => i === K.on || i === K.popTone || Math.abs(x - v[i]) < .05)));
    go.textContent = over ? "time's up" : sounding() ? 'stop' : 'start'; go.classList.toggle('lit', sounding()); go.disabled = over;
    const r = Math.max(0, LIMIT - used); left.textContent = over ? '0:00 left' : `${Math.floor(r / 60)}:${String(Math.floor(r % 60)).padStart(2, '0')} left`;
  };
  // the page switches the record on by itself, but the browser keeps it silent until the first press: that press must play, never stop (Keith, Dec 18)
  let silent = null; const press = () => { silent = !sounding(); }; go.addEventListener('pointerdown', press); go.addEventListener('keydown', press);
  go.onclick = async () => { if (over) return; const play = silent === null ? !sounding() : silent; silent = null; v[K.on] = play ? 1 : 0; if (v[K.on]) used = 0; push(); if (v[K.on]) await audio(); };

  // the record: drag it to scratch; with the motor off, give it a push and it spins on
  const ang = e => { const b = cv.getBoundingClientRect(), S = b.height; return Math.atan2(e.clientY - b.top - S / 2, e.clientX - b.left - S / 2); };
  const onRec = e => { const b = cv.getBoundingClientRect(), S = b.height; return Math.hypot(e.clientX - b.left - S / 2, e.clientY - b.top - S / 2) < S * .44; };
  let a0 = 0;
  // the tone arm: drag it round its pivot and the needle rips across the grooves (softly over the label)
  const G = S => { const R = S * .44, px = S * .93, py = S * .13, AL = S * .65, d = Math.hypot(S / 2 - px, S / 2 - py);
    const phiAt = rN => Math.atan2(S / 2 - py, S / 2 - px) - Math.acos(Math.min(1, Math.max(-1, (d * d + AL * AL - rN * rN) / (2 * d * AL))));
    return { R, px, py, AL, phiAt, rOf: phi => Math.hypot(px + AL * Math.cos(phi) - S / 2, py + AL * Math.sin(phi) - S / 2) }; };
  const local = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top, b.height]; };
  const onArm = e => { const [x, y, S] = local(e), g = G(S); if (armPhi === null) return false; const dx = x - g.px, dy = y - g.py, c = Math.cos(-armPhi), s = Math.sin(-armPhi), u = dx * c - dy * s, w = dx * s + dy * c;
    const seg = (ax, ay, bx, by) => { const vx = bx - ax, vy = by - ay, t = Math.min(1, Math.max(0, ((u - ax) * vx + (w - ay) * vy) / (vx * vx + vy * vy))); return Math.hypot(u - ax - t * vx, w - ay - t * vy); };
    const bx = S * .437, by = -S * .127; return Math.min(seg(-S * .096, S * .028, bx, by), seg(bx, by, g.AL, 0)) < S * .05; };
  const armSend = (rate, r, R) => send({ arm: rate, lab: r < R * .36 ? 1 : 0 });
  cv.addEventListener('pointerdown', async e => { if (over || !onArm(e)) return; e.preventDefault(); e.stopImmediatePropagation(); cv.setPointerCapture(e.pointerId); armHeld = true;
    const [x, y, S] = local(e), g = G(S); armGrab = Math.atan2(y - g.py, x - g.px) - armPhi; armLastR = g.rOf(armPhi); armLastT = performance.now(); await audio(); }, true);
  cv.addEventListener('pointermove', e => { if (!armHeld) return; const [x, y, S] = local(e), g = G(S), lo = g.phiAt(g.R * .98), hi = g.phiAt(g.R * .14);
    armPhi = Math.min(Math.max(lo, hi), Math.max(Math.min(lo, hi), Math.atan2(y - g.py, x - g.px) - armGrab));
    const r = g.rOf(armPhi), t = performance.now(), dt = Math.max(.004, (t - armLastT) / 1000); armSend(Math.abs(r - armLastR) / g.R / dt, r, g.R); armLastR = r; armLastT = t; armMoved = t; });
  const armUp = () => { if (!armHeld) return; armHeld = false; send({ arm: 0, lab: 0 }); };
  cv.addEventListener('pointerup', armUp); cv.addEventListener('pointercancel', armUp);
  cv.addEventListener('touchstart', e => { const t = e.touches[0]; if (!over && t && (onArm(t) || onRec(t))) e.preventDefault(); }, { passive: false });      /* elsewhere on the canvas the page still scrolls */
  cv.addEventListener('pointerdown', async e => { if (over || armHeld || !onRec(e)) return; e.preventDefault(); cv.setPointerCapture(e.pointerId); held = true; a0 = ang(e); if (!(await audio())) return; send({ scr: true, pos: scrPos }); });
  cv.addEventListener('pointermove', e => { if (!held) return; let a = ang(e), d = a - a0; a0 = a; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); angle += d;
    const s = Math.round(v[K.speed]); scrPos += d / (2 * Math.PI) * 60 / RPM[s] * (s === 2 ? .1 : 1) * (ctx ? ctx.sampleRate : 48000); send({ scr: true, pos: scrPos }); });
  const up = () => { if (!held) return; held = false; send({ scr: false, pos: scrPos }); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

    mounts.push(m);
  }
  const font = (w, px, fam) => `${w} ${px}px ${fam}`;
  function arc(c, s, r, f, col, top, off = 0) {
    c.font = f; c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle';
    const ws = [...s].map(ch => c.measureText(ch).width), tot = ws.reduce((a, b) => a + b, 0); let pos = 0;
    [...s].forEach((ch, k) => { const o = (pos + ws[k] / 2 - tot / 2) / r + off, th = top ? -Math.PI / 2 + o : Math.PI / 2 - o; pos += ws[k];
      c.save(); c.rotate(th); c.translate(r, 0); c.rotate(top ? Math.PI / 2 : -Math.PI / 2); c.fillText(ch, 0, 0); c.restore(); });
    return tot / r;
  }
  function drawLabel(c, L, lw, ms) {
    c.fillStyle = LABEL; c.strokeStyle = '#000'; c.lineWidth = 1.6 * lw; c.beginPath(); c.arc(0, 0, L, 0, 7); c.fill(); c.stroke();
    const title = '“SPIN THE NIGHT AWAY”', tf = font(700, L * .245, '"Futura Condensed ExtraBold","Futura-CondensedExtraBold",Oswald,"Arial Narrow",sans-serif');
    const time = `${String(Math.min(99, Math.floor(ms / 100))).padStart(2, '0')}:${String(ms % 100).padStart(2, '0')}`;
    const zf = font(700, L * .22, 'Athelas,"Libre Baskerville",Georgia,serif'), nf = font(700, L * .19, 'Noteworthy,"Patrick Hand",cursive');
    c.font = tf; const aT = Math.min(200 * Math.PI / 180, c.measureText(title).width / (L * .84)); c.font = zf; const aZ = c.measureText('ZZZ Records').width / (L * .82); c.font = nf; const aN = c.measureText(time).width / (L * .82);
    const gap = Math.max(.05, (2 * Math.PI - aT - aZ - aN) / 3), B = aZ + gap + aN;
    arc(c, title, L * .84, tf, '#3D342C', true);
    arc(c, 'ZZZ Records', L * .82, zf, '#1E1A16', false, aZ / 2 - B / 2);
    arc(c, time, L * .82, nf, '#000', false, aZ + gap + aN / 2 - B / 2);
    c.fillStyle = '#000'; c.beginPath(); c.arc(0, 0, 3.5 * lw, 0, 7); c.fill();
  }
  function draw(cv) {
    const b = cv.getBoundingClientRect(); if (!b.height || b.bottom < 0 || b.top > innerHeight) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), S = b.height;
    const key = [b.width, S, dpr, angle.toFixed(4), armPhi === null ? 0 : armPhi.toFixed(4), lastCoast].join();
    if (cv._key === key) return; cv._key = key;      /* nothing moved: keep the last picture */
    if (cv.width !== Math.round(b.width * dpr) || cv.height !== Math.round(b.height * dpr)) { cv.width = Math.round(b.width * dpr); cv.height = Math.round(b.height * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, b.width, S);
    const R = S * .44, L = R * .36, lw = S / 330, cx = S / 2, cy = S / 2;
    c.save(); c.translate(cx, cy);
    c.fillStyle = '#000'; c.strokeStyle = INK; c.lineWidth = 2 * lw; c.beginPath(); c.arc(0, 0, R * 1.02, 0, 7); c.fill(); c.stroke();
    c.fillStyle = INK; for (let k = 0; k < 90; k++) { const a = k * Math.PI / 45; c.beginPath(); c.arc(R * .985 * Math.cos(a), R * .985 * Math.sin(a), .9 * lw, 0, 7); c.fill(); }
    c.beginPath(); c.arc(0, 0, R * .95, 0, 7); c.stroke(); c.fillStyle = '#0b0b0b'; c.beginPath(); c.arc(0, 0, R * .94, 0, 7); c.fill();
    c.lineWidth = .7 * lw; for (let g = .42; g < .92; g += .016) { c.strokeStyle = 'rgba(255,255,255,.07)'; c.beginPath(); c.arc(0, 0, R * g, 0, 7); c.stroke(); }
    c.lineWidth = lw; c.strokeStyle = 'rgba(184,158,126,.35)'; [.5, .64, .78, .9].forEach(g => { c.beginPath(); c.arc(0, 0, R * g, 0, 7); c.stroke(); });
    c.strokeStyle = 'rgba(255,255,255,.17)'; c.lineCap = 'round'; c.lineWidth = R * .07; c.beginPath(); c.arc(0, 0, R * .74, Math.PI * 1.08, Math.PI * 1.36); c.stroke();
    c.rotate(angle);
    const ms = lastCoast > 0 ? Math.round(lastCoast * 100) : 0, lk = [S, dpr, ms].join();
    if (!cv._lab || cv._labKey !== lk) { cv._labKey = lk; const lc = cv._lab || (cv._lab = document.createElement('canvas')), sz = Math.ceil(2 * L * 1.06);
      lc.width = lc.height = Math.ceil(sz * dpr); const c2 = lc.getContext('2d'); c2.setTransform(dpr, 0, 0, dpr, 0, 0); c2.translate(sz / 2, sz / 2); drawLabel(c2, L, lw, ms); cv._labSz = sz; }
    c.drawImage(cv._lab, -cv._labSz / 2, -cv._labSz / 2, cv._labSz, cv._labSz);
    c.restore();
    // the tone arm, where the app has it at rest
    const px = S * .93, py = S * .13, AL = S * .65, bx = S * .437, by = -S * .127, d = Math.hypot(cx - px, cy - py), rN = R * .675;
    if (armPhi === null) armPhi = Math.atan2(cy - py, cx - px) - Math.acos(Math.min(1, Math.max(-1, (d * d + AL * AL - rN * rN) / (2 * d * AL)))); const phi = armPhi;
    c.save(); c.translate(px, py); c.rotate(phi); c.strokeStyle = INK; c.fillStyle = INK; c.lineCap = 'round'; c.lineJoin = 'round';
    c.save(); c.rotate(Math.atan2(by, bx) + Math.PI); c.beginPath(); c.roundRect(S * .03, -S * .026, S * .075, S * .052, 4 * lw); c.fill(); c.lineWidth = 4 * lw; c.beginPath(); c.moveTo(0, 0); c.lineTo(S * .03, 0); c.stroke(); c.restore();
    c.lineWidth = 4 * lw; c.beginPath(); c.moveTo(0, 0); c.lineTo(bx, by); c.lineTo(AL - (AL - bx) * .12, by * .12); c.stroke();
    c.save(); c.translate(AL, 0); c.rotate(Math.atan2(-by, AL - bx));
    c.fillStyle = '#000'; c.lineWidth = 2 * lw; c.beginPath(); c.roundRect(-S * .07, -S * .024, S * .075, S * .048, 4 * lw); c.fill(); c.stroke();
    c.fillStyle = INK; c.beginPath(); c.moveTo(-S * .045, -S * .014); c.lineTo(-S * .008, -S * .009); c.lineTo(-S * .008, S * .009); c.lineTo(-S * .045, S * .014); c.closePath(); c.fill();
    c.lineWidth = 2.4 * lw; c.beginPath(); c.moveTo(-S * .01, -S * .024); c.lineTo(S * .004, -S * .05); c.stroke(); c.restore();
    c.restore();
    c.fillStyle = '#000'; c.strokeStyle = INK; c.lineWidth = 2 * lw; c.beginPath(); c.arc(px, py, S * .036, 0, 7); c.fill(); c.stroke(); c.fillStyle = INK; c.beginPath(); c.arc(px, py, 4 * lw, 0, 7); c.fill();
  }

  let t0 = performance.now();
  function tick(t) {
    const real = Math.min(2, (t - t0) / 1000), dt = Math.min(.1, real); t0 = t;
    if (!held) angle += dt * rpm / 60 * 2 * Math.PI; day.tick(dt);
    if ((v[K.on] || day.sounding) && !over && ctx && ctx.state === 'running') { const was = Math.floor(used); used += real; if (Math.floor(used) !== was) paint();
      if (used >= LIMIT) { v[K.on] = 0; used = 0; if (day.sounding) day.off(); push(); mounts.forEach(m => { let p = m.app.querySelector('.vnpop'); if (!p) { p = document.createElement('div'); p.className = 'vnpop'; p.setAttribute('role', 'status'); p.innerHTML = '<div><span class="a">Buy the app, $2.99</span><span class="b">Continue</span></div>'; m.app.appendChild(p); } p.className = 'vnpop'; void p.offsetWidth; p.classList.add('in'); setTimeout(() => p.classList.add('swap'), 2000); setTimeout(() => p.classList.remove('in'), 4000); }); } }
    if (armHeld && performance.now() - armMoved > 60) send({ arm: 0, lab: 0 });      // held still: no scrape
    if (ctx && ctx.state === 'running' && !v[K.on] && !day.busy && !held && !armHeld && !coast && Math.abs(spin) < .001) { quiet += dt; if (quiet > 2) { quiet = 0; ctx.suspend(); } } else quiet = 0;
    if (!dayOn) mounts.forEach(m => draw(m.cv)); requestAnimationFrame(tick);
  }
  document.querySelectorAll('.vnapp').forEach(mount);
  if (mounts.length) init();
  if (document.fonts) { const fresh = () => mounts.forEach(m => { m.cv._labKey = m.cv._key = null; }); document.fonts.ready.then(fresh); document.fonts.addEventListener('loadingdone', fresh); }
  if (mounts.length && 'IntersectionObserver' in window) {      /* it starts by itself when it scrolls into view; a browser lets the sound in only after a tap, so the first tap anywhere brings it in */
    let auto = false; const wake = () => { if (ctx && ctx.state === 'running') hint(false); if (v[K.on] && !over && (!ctx || ctx.state !== 'running')) Promise.resolve(audio()).then(() => { if (ctx && ctx.state === 'running') { say(''); hint(false); } }); };
    const hint = on => mounts.forEach(m => { let p = m.app.querySelector('.vnhint'); if (!p && on) { p = document.createElement('div'); p.className = 'vnpop vnhint'; p.setAttribute('role', 'status'); p.innerHTML = '<div><span class="a">' + (matchMedia('(hover: none)').matches ? 'Tap' : 'Click') + ' anywhere to hear it</span></div>'; m.app.appendChild(p); void p.offsetWidth; } if (p) p.classList.toggle('in', on); });      /* the browser holds the sound back until the visitor taps or clicks: say so, big, over the record (Keith, Dec 14) */
    ['pointerdown', 'touchend', 'keydown'].forEach(t => addEventListener(t, wake, { passive: true }));
    let parked = false; const io = new IntersectionObserver(es => { if (dayOn || (auto && !parked) || over || !es.some(e => e.isIntersecting)) return; auto = true; parked = false; v[K.on] = 1; push(); audio(); setTimeout(() => { if (v[K.on] && ctx && ctx.state !== 'running') hint(true); }, 700); }, { threshold: 1, rootMargin: '0px 0px -25% 0px' });
    mounts.forEach(m => io.observe(m.app.querySelector('.vnGo')));
    const away = new IntersectionObserver(es => { if (dayOn && !es.some(e => e.intersectionRatio > .15)) { day.off(); return; } if (over || !v[K.on] || es.some(e => e.intersectionRatio > .15)) return; parked = true; v[K.on] = 0; push(); hint(false); }, { threshold: [0, .15] });
    mounts.forEach(m => away.observe(m.app));
    mounts.forEach(m => m.app.querySelector('.vnGo').addEventListener('click', () => { parked = false; })); }
  paint(); requestAnimationFrame(tick);
}
