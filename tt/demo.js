// SVE Turntable on the website: a looping sketch of the turntable. The record turns with its warp, the arm swings over, drops, rides the warp up and down, then lifts and goes home.
{
  const cv = document.querySelector('.ttdemo'); if (cv) {
  const INK = '#2E3A72', SOFT = 'rgba(46,58,114,.45)', PAPER = '#EEF0F5', FILL = '#DDE1EC', RED = '#9E2B22';
  const W = 1000, H = 520, cx = 420, cy = 205, R = 290, k = .30, A = 16, LOOP = 12, TURN = 1.8;
  const hand = 'Noteworthy,"Patrick Hand",cursive';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const warp = (th, rot, r) => A * (r / R) * (1 + Math.sin(2 * (th - rot))) / 2;
  const pt = (r, th, rot, lift = 0) => [cx + r * Math.cos(th), cy + k * r * Math.sin(th) - warp(th, rot, r) - lift];
  const ease = x => x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);
  const POST = [868, 238], TOP = [868, 128], REST = [808, 268], AL = 1.05;      /* where the arm sits at rest, near the post */

  function ring(c, r, rot, steps = 120) {
    c.beginPath(); for (let i = 0; i <= steps; i++) { const th = i / steps * 2 * Math.PI, [x, y] = pt(r, th, rot); i ? c.lineTo(x, y) : c.moveTo(x, y); } c.closePath();
  }
  function arm(t) {      /* the arm through the loop: rest, swing over, drop, ride, lift, go home */
    const s = t % LOOP; let on = 0, lift = 22, along = 0;
    if (s < 1.2) { on = 0; lift = 0; }
    else if (s < 2.0) { on = 0; lift = 22 * ease((s - 1.2) / .8); }
    else if (s < 3.4) { on = ease((s - 2) / 1.4); lift = 22; }
    else if (s < 4.2) { on = 1; lift = 22 * (1 - ease((s - 3.4) / .8)); }
    else if (s < 9.6) { on = 1; lift = 0; along = (s - 4.2) / 5.4; }
    else if (s < 10.3) { on = 1; lift = 22 * ease((s - 9.6) / .7); along = 1; }
    else if (s < 11.4) { on = 1 - ease((s - 10.3) / 1.1); lift = 22; along = 1; }
    else { on = 0; lift = 22 * (1 - ease((s - 11.4) / .6)); }
    return { on, lift, along, playing: on === 1 && lift === 0 };
  }
  function draw(c, t) {
    const rot = 2 * Math.PI * t / TURN;
    c.fillStyle = PAPER; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(46,58,114,.06)'; c.lineWidth = 1; for (let y = 24; y < H; y += 24) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    c.lineJoin = c.lineCap = 'round';
    /* the plinth: a box seen from the front, grain on its face, two feet */
    c.strokeStyle = INK; c.lineWidth = 2.2; c.fillStyle = PAPER;
    c.beginPath(); c.rect(70, 200, 860, 260); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(70, 320); c.lineTo(930, 320); c.stroke();
    c.strokeStyle = SOFT; c.lineWidth = 1; for (let y = 332; y < 452; y += 9) { c.beginPath(); c.moveTo(80, y); c.lineTo(80 + 820 - (y * 7) % 90, y); c.stroke(); }
    c.strokeStyle = INK; c.lineWidth = 2; [[150, 474], [850, 474]].forEach(([x, y]) => { c.beginPath(); c.ellipse(x, y, 48, 12, 0, 0, 2 * Math.PI); c.fillStyle = FILL; c.fill(); c.stroke(); });
    /* speed buttons and start-stop, like the module */
    c.font = `22px ${hand}`; c.textBaseline = 'middle'; c.textAlign = 'center';
    [['33', 112], ['45', 172], ['78', 232]].forEach(([s, x], i) => { c.lineWidth = i ? 1.4 : 2.4; c.strokeRect(x - 26, 286, 52, 22); c.fillStyle = INK; c.fillText(s, x, 297); });
    c.fillStyle = RED; c.fillRect(735, 278, 160, 22); c.fillStyle = '#fff'; c.font = `bold 16px ${hand}`; c.fillText('start · stop', 815, 289);
    /* the platter edge with its strobe dots, turning with the record */
    c.fillStyle = FILL; c.strokeStyle = INK; c.lineWidth = 2;
    c.beginPath(); c.ellipse(cx, cy + 14, R * 1.04, k * R * 1.04 + 6, 0, 0, 2 * Math.PI); c.fill(); c.stroke();
    c.fillStyle = INK; for (let i = 0; i < 90; i++) { const th = i / 90 * 2 * Math.PI + rot * .999; if (Math.sin(th) < -.05) continue; c.beginPath(); c.arc(cx + R * 1.03 * Math.cos(th), cy + 14 + (k * R * 1.03 + 6) * Math.sin(th) - 3, 2.2, 0, 7); c.fill(); }
    /* the record: a warped rim, grooves, a sheen that stays put, scuffs that turn */
    c.fillStyle = '#E6E9F1'; ring(c, R, rot); c.fill(); c.lineWidth = 2.4; c.stroke();
    c.strokeStyle = 'rgba(46,58,114,.28)'; c.lineWidth = .9; for (let r = R * .42; r < R * .97; r += R * .024) { ring(c, r, rot, 90); c.stroke(); }
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 10; c.beginPath(); for (let i = 0; i <= 20; i++) { const th = Math.PI * 1.12 + i / 20 * .5, [x, y] = pt(R * .74, th, rot); i ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
    c.strokeStyle = INK; c.lineWidth = 1.3; [[.66, .3], [.83, 2.4], [.55, 4.1]].forEach(([f, a]) => { c.beginPath(); for (let i = 0; i <= 6; i++) { const [x, y] = pt(R * f + i * 1.5, a + rot + i * .035, rot); i ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); });
    /* the label, drawn flat then tipped back, so its words turn in perspective */
    const lw = warp(0, rot, R * .3);
    c.save(); c.translate(cx, cy - lw); c.scale(1, k); c.rotate(rot);
    c.fillStyle = PAPER; c.strokeStyle = INK; c.lineWidth = 2.4; c.beginPath(); c.arc(0, 0, R * .3, 0, 7); c.fill(); c.stroke();
    c.beginPath(); c.arc(0, 0, R * .26, 0, 7); c.lineWidth = 1; c.stroke();
    c.fillStyle = INK; c.font = `bold 30px ${hand}`; const word = 'KB RECORDS'; let tot = 0; const ws = [...word].map(ch => { const w = c.measureText(ch).width; tot += w; return w; }); let p = -tot / 2;
    [...word].forEach((ch, i) => { const ang = (p + ws[i] / 2) / (R * .19); p += ws[i]; c.save(); c.rotate(ang); c.fillText(ch, 0, -R * .19); c.restore(); });
    c.font = `22px ${hand}`; c.save(); c.translate(0, R * .17); c.fillText('side A · 33', 0, 0); c.restore();
    c.beginPath(); c.arc(0, 0, 5, 0, 7); c.fill();
    c.restore();
    /* the arm: post and base, then the tube from the post to the headshell, counterweight behind */
    const a = arm(reduce ? 6 : t), along = a.along;
    const rn = R * (.95 - .2 * along), th = .52 - .12 * along, onPt = pt(rn, th, rot), rest = REST;
    const nx = rest[0] + (onPt[0] - rest[0]) * a.on, ny = rest[1] + (onPt[1] - rest[1]) * a.on - a.lift;
    c.strokeStyle = INK; c.fillStyle = PAPER; c.lineWidth = 2;
    c.beginPath(); c.ellipse(POST[0], POST[1], 46, 13, 0, 0, 2 * Math.PI); c.fill(); c.stroke();
    c.fillRect(POST[0] - 14, TOP[1], 28, POST[1] - TOP[1]); c.beginPath(); c.moveTo(POST[0] - 14, POST[1]); c.lineTo(POST[0] - 14, TOP[1]); c.moveTo(POST[0] + 14, POST[1]); c.lineTo(POST[0] + 14, TOP[1]); c.stroke();
    c.beginPath(); c.ellipse(POST[0], TOP[1], 14, 5, 0, 0, 2 * Math.PI); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(915, 205); c.lineTo(915, 300); c.moveTo(905, 205); c.lineTo(925, 205); c.stroke();      /* the rest post */
    const top = [TOP[0], TOP[1] - a.lift * .25], dx = nx - top[0], dy = ny - top[1], d = Math.hypot(dx, dy), ux = dx / d, uy = dy / d;
    c.save(); c.translate(top[0] - ux * 62, top[1] - uy * 62); c.rotate(Math.atan2(uy, ux));
    c.fillStyle = PAPER; c.beginPath(); c.roundRect(-34, -13, 62, 26, 10); c.fill(); c.stroke(); for (let i = -20; i < 24; i += 9) { c.beginPath(); c.moveTo(i, -13); c.lineTo(i + 6, 13); c.lineWidth = 1; c.stroke(); } c.restore();
    c.lineWidth = 3; c.beginPath(); c.moveTo(top[0] - ux * 30, top[1] - uy * 30); c.lineTo(nx - ux * 30, ny - uy * 30); c.stroke();
    c.save(); c.translate(nx, ny); c.rotate(Math.atan2(uy, ux));
    c.lineWidth = 2; c.fillStyle = PAPER; c.beginPath(); c.rect(-34, -11, 34, 22); c.fill(); c.stroke(); c.beginPath(); c.moveTo(-17, 11); c.lineTo(-17, 22); c.stroke(); c.restore();
    c.lineWidth = 1.2; c.beginPath(); c.moveTo(nx, ny + 12); c.lineTo(nx, ny + 22 + a.lift); c.setLineDash([3, 4]); c.globalAlpha = a.lift > 1 ? .6 : 0; c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
    /* a cue lever that is up while the arm is up */
    c.lineWidth = 2; c.strokeRect(930 - 74, 238, 30, 10); c.beginPath(); c.moveTo(930 - 59, 248); c.lineTo(930 - 59, 270 - Math.min(22, a.lift)); c.stroke();
    /* the readout, top left */
    c.textAlign = 'left'; c.fillStyle = INK; c.font = `bold 34px ${hand}`; c.fillText('turntable', 24, 44);
    c.font = `22px ${hand}`; c.fillStyle = SOFT; c.fillText(a.playing ? '33 1/3 rpm · playing · warp riding' : a.on > 0 && a.lift > 0 ? '33 1/3 rpm · cue up' : '33 1/3 rpm · arm at rest', 24, 78);
  }
  const c = cv.getContext('2d'); let vis = true, t0 = null, last = 0;
  const size = () => { const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.getBoundingClientRect().width || W; cv.width = Math.round(w * dpr); cv.height = Math.round(w * H / W * dpr); c.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0); };
  size(); addEventListener('resize', () => { size(); draw(c, last); });
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { vis = es[0].isIntersecting; }).observe(cv);
  const tick = now => { if (t0 === null) t0 = now; if (vis) { last = reduce ? 3 : (now - t0) / 1000; draw(c, last); } if (!reduce) requestAnimationFrame(tick); };
  if (document.fonts) document.fonts.ready.then(() => draw(c, last));
  requestAnimationFrame(tick);
  }
}
