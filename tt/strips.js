// Short looping clips made from the app: one picture holds every frame, stacked top to bottom. Nothing to click; they play while on screen.
// <canvas class="strip" data-src="img/x.jpg" data-n="24" data-ms="60" data-mode="loop|bounce" data-hold="0">   data-seq="0*20 1-10 10-1": its own order: frame*how many ticks, or a run of frames
{
  const reduce = false;
  document.querySelectorAll('canvas.strip').forEach(cv => {
    const N = +cv.dataset.n, ms = +cv.dataset.ms || 60, bounce = cv.dataset.mode === 'bounce', hold = +cv.dataset.hold || 0;
    const seq = []; if (cv.dataset.seq) cv.dataset.seq.split(' ').forEach(p => { const [r, n] = p.split('*'), [a, b] = r.split('-').map(Number); if (b === undefined) for (let i = 0; i < (+n || 1); i++) seq.push(a); else for (let i = a; a < b ? i <= b : i >= b; i += a < b ? 1 : -1) seq.push(i); }); else for (let i = 0; i < N; i++) seq.push(i); if (bounce) { for (let h = 0; h < hold; h++) seq.push(N - 1); for (let i = N - 2; i > 0; i--) seq.push(i); for (let h = 0; h < hold; h++) seq.push(0); }
    const c = cv.getContext('2d'), img = new Image(); let vis = false, k = 0, last = 0, ready = false;
    const show = f => { if (!ready) return; const fh = img.naturalHeight / N; if (cv.width !== img.naturalWidth) { cv.width = img.naturalWidth; cv.height = Math.round(fh); } c.drawImage(img, 0, f * fh, img.naturalWidth, fh, 0, 0, cv.width, cv.height); };
    const go = () => { ready = true; show(seq[0]); };      // until now the still behind the canvas (its first frame, img/first/) was showing
    img.onload = () => { img.decode ? img.decode().then(go, go) : go(); };
    const load = () => { if (!img.src) img.src = cv.dataset.src; };
    if ('IntersectionObserver' in window) new IntersectionObserver(es => { vis = es[0].isIntersecting; if (vis) load(); }, { rootMargin: '400px 0px' }).observe(cv); else { vis = true; load(); }
    const tick = t => { if (vis && ready && !reduce && t - last >= ms) { last = t - last > 3 * ms ? t : last + ms; k = (k + 1) % seq.length; show(seq[k]); } requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
}
