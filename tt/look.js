// Pictures of the app you can slide through (Keith, Dec 24 2026): real pictures of the released app, look/NAME0.webp and up.
// <div class="look" data-look="hall" data-n="7"> has a picture and a slider, or radio buttons. data-mix: fades from one picture to the next (the time of day).
// #day: one slider that moves every .look with data-day. Under a reverb, [data-clip]: the app's own reverb, recorded from the plugin.
(() => {
const V = '.webp?1', all = [...document.querySelectorAll('.look')];
const make = el => { const n = +el.dataset.n, k = el.dataset.look, a = el.querySelector('img'), b = new Image(), P = []; b.alt = ''; b.className = 'over'; a.closest('.pic').append(b); let want = +el.dataset.at || 0, asked = false;
  const src = i => 'look/' + k + i + V, load = () => { if (asked) return; asked = true; for (let i = 0; i < n; i++) { P[i] = new Image(); P[i].onload = show; P[i].src = src(i); } };
  const ready = i => P[i] && P[i].complete && P[i].naturalWidth;
  function show() { const i = Math.min(n - 1, Math.floor(want + 1e-6)), f = want - i; if (!ready(i)) return; if (a.getAttribute('src') !== src(i)) { const s = a.closest('picture'); a.src = src(i); if (s) s.querySelectorAll('source').forEach(q => q.remove()); } if (f > .01 && i + 1 < n && ready(i + 1)) { if (b.getAttribute('src') !== src(i + 1)) b.src = src(i + 1); b.style.opacity = f; } else b.style.opacity = 0; }
  if ('IntersectionObserver' in window) new IntersectionObserver((e, o) => { if (e[e.length - 1].isIntersecting) { o.disconnect(); load(); } }, { rootMargin: '500px 0px' }).observe(el); else load();
  return v => { want = v; load(); show(); }; };
const day = [];
for (const el of all) { const go = make(el), r = el.querySelector('input[type=range]'), o = el.querySelector('output'); if (el.hasAttribute('data-day')) day.push(go);
  const words = o && o.dataset.w ? o.dataset.w.split('|') : null, say = () => { go(+r.value); if (words) { const w = words[Math.round(+r.value)]; o.textContent = w; r.setAttribute('aria-valuetext', w); } };
  if (r) { r.addEventListener('input', say); if (+r.value !== (+el.dataset.at || 0)) r.value = +el.dataset.at || 0; if (words) o.textContent = words[Math.round(+r.value)]; }
  el.querySelectorAll('input[type=radio]').forEach((q, i) => { q.checked = i === (+el.dataset.at || 0); q.addEventListener('change', () => go(+q.value)); }); }
const D = document.getElementById('day'); if (D) { const w = document.getElementById('dayword'), N = ['Morning', 'Morning', 'Mid-afternoon', 'Mid-afternoon', 'Late afternoon', 'Late afternoon', 'Night']; const s = () => { const v = +D.value, t = N[Math.round(v)]; day.forEach(f => f(v)); w.textContent = t; D.setAttribute('aria-valuetext', t); }; D.addEventListener('input', s); D.addEventListener('change', () => { D.value = Math.round(+D.value); s(); }); D.value = 2; w.textContent = N[2]; }
document.querySelectorAll('.lookbar').forEach(e => { e.hidden = false; });
// the recorded reverbs
let au = null, on = null; const stop = () => { if (au) au.pause(); if (on) on.classList.remove('on'); on = null; };
document.querySelectorAll('.revhear[data-clip]').forEach(row => { const b = row.querySelector('button'), say = row.querySelector('i'); row.hidden = false; b.hidden = false; b.addEventListener('click', () => { stop(); window.dispatchEvent(new CustomEvent('sve-sound', { detail: 'clip' })); say.textContent = ''; au = au || new Audio(); au.onended = stop; au.src = 'look/rev-' + row.dataset.clip + '.mp4?1'; on = b; b.classList.add('on'); au.play().catch(e => { if (e && e.name === 'AbortError') return; stop(); say.textContent = 'The sound could not load. Press again.'; }); }); });
window.addEventListener('sve-sound', e => { if (e.detail !== 'clip') stop(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
})();
