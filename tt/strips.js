// Short looping clips made from the app; nothing to click, they play while on screen. Each shows a tiny blurred preview (in the page), then a still (data-still), then moves.
// Desktop: one picture holds every frame, stacked top to bottom. Phones get a small video instead (data-v); if the phone won't play it, they get the stacked picture too.
// <canvas class="strip" data-src="img/x.jpg" data-n="24" data-ms="60">   data-seq="0*20 1-10 10-1": its own order: frame*how many ticks, or a run of frames
{
  const phone = matchMedia('(max-width:760px)').matches;
  const near = (el, margin, fn) => { if ('IntersectionObserver' in window) new IntersectionObserver(es => fn(es[es.length - 1].isIntersecting), { rootMargin: margin + 'px 0px' }).observe(el); else fn(true); };
  const still = el => { const f = phone ? el.dataset.s : el.dataset.still; if (!f) return; let done = false;
    near(el, 1200, v => { if (!v || done) return; done = true; const im = new Image(); im.onload = () => { el.style.backgroundImage = 'url(' + f + ')'; }; im.src = f; }); };
  const frames = cv => {
    const N = +cv.dataset.n, ms = +cv.dataset.ms || 60;
    const seq = []; if (cv.dataset.seq) cv.dataset.seq.split(' ').forEach(p => { const [r, n] = p.split('*'), [a, b] = r.split('-').map(Number); if (b === undefined) for (let i = 0; i < (+n || 1); i++) seq.push(a); else for (let i = a; a < b ? i <= b : i >= b; i += a < b ? 1 : -1) seq.push(i); }); else for (let i = 0; i < N; i++) seq.push(i);
    const c = cv.getContext('2d'), img = new Image(); let vis = false, k = 0, last = 0, ready = false;
    const show = f => { if (!ready) return; const fh = img.naturalHeight / N; if (cv.width !== img.naturalWidth) { cv.width = img.naturalWidth; cv.height = Math.round(fh); } c.drawImage(img, 0, f * fh, img.naturalWidth, fh, 0, 0, cv.width, cv.height); };
    const go = () => { ready = true; show(seq[0]); };
    img.onload = () => { img.decode ? img.decode().then(go, go) : go(); };
    near(cv, 400, v => { vis = v; if (v && !img.src) img.src = cv.dataset.src; });
    const tick = t => { if (vis && ready && t - last >= ms) { last = t - last > 3 * ms ? t : last + ms; k = (k + 1) % seq.length; show(seq[k]); } requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  };
  const video = cv => {
    const v = document.createElement('video'); v.muted = v.loop = v.playsInline = true; v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.preload = 'none'; v.disableRemotePlayback = true;
    v.className = cv.className; v.style.cssText = cv.style.cssText; v.style.objectFit = 'fill'; v.dataset.s = cv.dataset.s; for (const a of ['role', 'aria-label', 'aria-hidden']) if (cv.hasAttribute(a)) v.setAttribute(a, cv.getAttribute(a));
    let gone = false; const back = () => { if (gone) return; gone = true; cv.style.backgroundImage = v.style.backgroundImage; v.replaceWith(cv); if (cv.dataset.src) frames(cv); else tap(cv); };      // no video here (Low Power Mode, or it can't be played)
    v.onerror = () => { if (v.error && v.error.code !== 2) back(); };
    cv.replaceWith(v); still(v);
    near(v, 300, on => { if (gone) return; if (!on) { v.pause(); return; } if (!v.src) v.src = phone ? cv.dataset.v : cv.dataset.film; const p = v.play(); if (p) p.catch(e => { if (e.name === 'NotAllowedError' || e.name === 'NotSupportedError') back(); }); });
  };
  const tap = cv => {      // a film with no stacked picture, where it may not start by itself: its still, with a Play button
    const b = document.createElement('button'), w = document.createElement('div'); w.className = 'filmbox'; b.type = 'button'; b.className = 'plays'; b.textContent = 'Play'; cv.replaceWith(w); w.append(cv, b); still(cv);
    b.onclick = () => { b.remove(); const v = document.createElement('video'); v.muted = v.loop = v.playsInline = v.controls = true; v.className = cv.className; v.style.cssText = cv.style.cssText; v.src = phone ? cv.dataset.v : cv.dataset.film; cv.replaceWith(v); v.play().catch(() => {}); }; };
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  document.querySelectorAll('canvas.strip').forEach(cv => { if (cv.dataset.film && calm) tap(cv); else if ((phone || cv.dataset.film) && cv.dataset.v) video(cv); else { still(cv); frames(cv); } });
}
