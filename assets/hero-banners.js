/* Banner carousel hero — sections/hero-banners.liquid
   Infinite peek carousel: two clones on each side so the neighbouring banners are always there. */
(function () {
  'use strict';
  var CLONES = 2;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // follow the theme's "Reduced motion" setting: only 'off' stops rotation for reduce-motion users
  var staticMode = reduce && document.documentElement.dataset.reducedMotion === 'off';

  function init(root) {
    if (root.dataset.hbInit) return;
    var track = root.querySelector('[data-hb-track]');
    var viewport = root.querySelector('[data-hb-viewport]');
    var real = Array.prototype.slice.call(track.querySelectorAll('[data-hb-slide]'));
    var n = real.length;
    if (!n) return;
    root.dataset.hbInit = '1';
    var dots = Array.prototype.slice.call(root.querySelectorAll('[data-hb-dot]'));

    if (n > 1) {
      var mk = function (el) {
        var c = el.cloneNode(true);
        c.setAttribute('aria-hidden', 'true'); c.dataset.clone = '1'; c.removeAttribute('data-shopify-editor-block');
        c.querySelectorAll('a, button').forEach(function (a) { a.tabIndex = -1; });
        c.querySelectorAll('img').forEach(function (i) { i.loading = 'lazy'; i.removeAttribute('fetchpriority'); });
        return c;
      };
      for (var i = 0; i < CLONES; i++) {
        track.insertBefore(mk(real[(n - 1 - i + n * 2) % n]), track.firstChild);
        track.appendChild(mk(real[i % n]));
      }
    }
    var all = Array.prototype.slice.call(track.children);
    var offset = n > 1 ? CLONES : 0;
    var pos = offset;            // index into `all`
    var timer = null;
    var speed = (parseFloat(root.dataset.speed) || 5) * 1000;
    var autoplay = root.dataset.autoplay === 'true' && n > 1 && !staticMode;

    function metrics() {
      var w = all[0].getBoundingClientRect().width;
      var gap = parseFloat(getComputedStyle(track).columnGap || getComputedStyle(track).gap) || 0;
      return { w: w, step: w + gap, vw: viewport.getBoundingClientRect().width };
    }
    function xFor(p) { var m = metrics(); return -(p * m.step) + (m.vw - m.w) / 2; }
    function place(p, animate) {
      track.classList.toggle('is-animating', !!animate);
      track.style.transform = 'translate3d(' + xFor(p) + 'px,0,0)';
    }
    function realIndex(p) { return ((p - offset) % n + n) % n; }
    function mark() {
      var r = realIndex(pos);
      all.forEach(function (el) {
        var on = Number(el.dataset.index) === r;
        el.classList.toggle('is-active', on);
        if (!el.dataset.clone) el.querySelectorAll('.hb__btn').forEach(function (a) { a.tabIndex = on ? 0 : -1; });
      });
      dots.forEach(function (d, i) {
        d.classList.toggle('is-active', i === r);
        d.setAttribute('aria-selected', i === r ? 'true' : 'false');
      });
    }
    function go(p) {
      pos = p; place(pos, true); mark();
    }
    track.addEventListener('transitionend', function (e) {
      if (e.target !== track) return;
      // landed on a clone: jump to the matching real slide without animation
      if (pos < offset) { pos += n; place(pos, false); }
      else if (pos >= offset + n) { pos -= n; place(pos, false); }
    });
    function next() { go(pos + 1); }
    function prev() { go(pos - 1); }

    // autoplay
    function stop() { clearInterval(timer); timer = null; }
    function start() { if (!autoplay || timer) return; timer = setInterval(next, speed); }
    function restart() { stop(); start(); }
    var hovering = false, visible = true, dragging = false;
    function sync() { if (hovering || dragging || !visible || document.hidden) stop(); else start(); }
    root.addEventListener('mouseenter', function () { hovering = true; sync(); });
    root.addEventListener('mouseleave', function () { hovering = false; sync(); });
    document.addEventListener('visibilitychange', sync);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { visible = en[0].isIntersecting; sync(); }, { threshold: 0.25 }).observe(root);
    }

    // controls
    var p = root.querySelector('[data-hb-prev]'), nx = root.querySelector('[data-hb-next]');
    if (p) p.addEventListener('click', function () { prev(); restart(); });
    if (nx) nx.addEventListener('click', function () { next(); restart(); });
    dots.forEach(function (d) { d.addEventListener('click', function () { go(offset + Number(d.dataset.hbDot)); restart(); }); });
    root.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { next(); restart(); }
      if (e.key === 'ArrowLeft') { prev(); restart(); }
    });

    // drag / swipe
    var x0 = 0, y0 = 0, dx = 0, base = 0, moved = false, pid = null, horizontal = null;
    track.addEventListener('pointerdown', function (e) {
      if (n < 2 || (e.pointerType === 'mouse' && e.button !== 0)) return;
      pid = e.pointerId; x0 = e.clientX; y0 = e.clientY; dx = 0; moved = false; horizontal = null;
      base = xFor(pos); dragging = true; sync();
      track.classList.remove('is-animating');
    });
    window.addEventListener('pointermove', function (e) {
      if (e.pointerId !== pid) return;
      var mx = e.clientX - x0, my = e.clientY - y0;
      if (horizontal === null && (Math.abs(mx) > 6 || Math.abs(my) > 6)) horizontal = Math.abs(mx) > Math.abs(my);
      if (!horizontal) return;
      dx = mx; moved = true;
      track.classList.add('is-dragging');
      track.style.transform = 'translate3d(' + (base + dx) + 'px,0,0)';
    });
    function end(e) {
      if (e.pointerId !== pid) return;
      pid = null; dragging = false; track.classList.remove('is-dragging');
      var limit = Math.min(80, metrics().w * 0.12);
      if (moved && dx < -limit) next(); else if (moved && dx > limit) prev(); else place(pos, true);
      sync();
    }
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    // a drag must not count as a click on the banner link
    track.addEventListener('click', function (e) { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
    track.addEventListener('dragstart', function (e) { e.preventDefault(); });

    var rt;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { place(pos, false); }, 80); });

    place(pos, false); mark();
    start();
  }

  function boot() { document.querySelectorAll('[data-hb]').forEach(init); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  document.addEventListener('shopify:section:load', boot);
  // theme editor: jump to the banner being edited
  document.addEventListener('shopify:block:select', function (e) {
    var el = e.target.closest && e.target.closest('[data-hb]');
    if (el) { var dot = el.querySelector('[data-hb-dot="' + e.target.dataset.index + '"]'); if (dot) dot.click(); }
  });
})();
