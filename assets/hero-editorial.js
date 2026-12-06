/* Editorial hero slideshow — sections/hero-editorial.liquid */
(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Follow the theme's "Reduced motion" setting: 'off' means fully static for reduce-motion users,
  // anything else ('gentle', the default) keeps a calm slide rotation without the parallax.
  var staticMode = reduce && document.documentElement.dataset.reducedMotion === 'off';

  function init(root) {
    if (root.dataset.heInit) return;
    root.dataset.heInit = '1';

    var dots = Array.prototype.slice.call(root.querySelectorAll('[data-goto]'));
    var count = dots.length || 1;
    var current = 0;
    var timer = null;
    var speed = (parseFloat(root.dataset.speed) || 6) * 1000;
    var autoplay = root.dataset.autoplay === 'true' && count > 1 && !staticMode;
    var counter = root.querySelector('[data-hero-current]');

    // entrance
    requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.add('is-ready'); }); });

    function setGroup(selector, i) {
      root.querySelectorAll(selector).forEach(function (el) {
        var n = Number(el.dataset.slide);
        // outgoing slide stays visible underneath while the incoming one wipes in over it
        el.classList.toggle('is-prev', n === current);
        el.classList.toggle('is-active', n === i);
        el.querySelectorAll('a').forEach(function (a) { a.tabIndex = n === i ? 0 : -1; });
      });
    }

    function go(i, user) {
      i = (i + count) % count;
      if (i === current) return;
      setGroup('.hero-ed__frame--main .hero-ed__slide', i);
      setGroup('.hero-ed__frame--detail .hero-ed__slide', i);
      setGroup('.hero-ed__tags', i);
      dots.forEach(function (d, n) {
        d.classList.toggle('is-active', n === i);
        d.setAttribute('aria-selected', n === i ? 'true' : 'false');
      });
      current = i;
      if (counter) counter.textContent = String(i + 1).padStart(2, '0');
      if (user) restart();
      else if (autoplay) restartProgress();
    }

    function restartProgress() {
      // retrigger the CSS progress animation on the active dot
      var active = dots[current];
      if (!active) return;
      var bar = active.querySelector('span');
      bar.style.display = 'none'; void bar.offsetWidth; bar.style.display = '';
    }

    function stop() { clearInterval(timer); timer = null; }
    function start() {
      if (!autoplay) return;
      stop();
      root.dataset.playing = 'true';
      timer = setInterval(function () { go(current + 1); }, speed);
    }
    function restart() { stop(); start(); restartProgress(); }

    dots.forEach(function (d) {
      d.addEventListener('click', function () { go(Number(d.dataset.goto), true); });
    });

    // keyboard on the dots
    root.addEventListener('keydown', function (e) {
      if (!e.target.closest('[data-goto]')) return;
      if (e.key === 'ArrowRight') { go(current + 1, true); dots[current].focus(); }
      if (e.key === 'ArrowLeft') { go(current - 1, true); dots[current].focus(); }
    });

    // swipe on the photo
    var visual = root.querySelector('.hero-ed__visual');
    var x0 = null;
    if (visual) {
      visual.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
      visual.addEventListener('touchend', function (e) {
        if (x0 === null) return;
        var dx = e.changedTouches[0].clientX - x0;
        if (Math.abs(dx) > 45) go(current + (dx < 0 ? 1 : -1), true);
        x0 = null;
      }, { passive: true });
    }

    // pause on hover and when off-screen / tab hidden
    var hovering = false, visible = true;
    function sync() {
      var paused = hovering || !visible || document.hidden;
      root.dataset.paused = paused ? 'true' : 'false';
      if (paused) stop(); else if (!timer) start();
    }
    root.addEventListener('mouseenter', function () { hovering = true; sync(); });
    root.addEventListener('mouseleave', function () { hovering = false; sync(); });
    document.addEventListener('visibilitychange', sync);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { visible = en[0].isIntersecting; sync(); }, { threshold: 0.2 }).observe(root);
    }

    // subtle pointer parallax on desktop
    if (!reduce && window.matchMedia('(hover: hover) and (min-width: 990px)').matches) {
      var main = root.querySelector('.hero-ed__frame--main');
      var detail = root.querySelector('.hero-ed__frame--detail');
      var ring = root.querySelector('.hero-ed__ring');
      var raf = null;
      root.addEventListener('pointermove', function (e) {
        if (raf) return;
        raf = requestAnimationFrame(function () {
          raf = null;
          var r = root.getBoundingClientRect();
          var px = (e.clientX - r.left) / r.width - 0.5;
          var py = (e.clientY - r.top) / r.height - 0.5;
          if (main) main.style.translate = (px * -10).toFixed(1) + 'px ' + (py * -8).toFixed(1) + 'px';
          if (detail) detail.style.translate = (px * 18).toFixed(1) + 'px ' + (py * 14).toFixed(1) + 'px';
          if (ring) ring.style.translate = (px * 8).toFixed(1) + 'px ' + (py * 8).toFixed(1) + 'px';
        });
      });
    }

    start();
  }

  function boot() { document.querySelectorAll('[data-hero-ed]').forEach(init); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  // theme editor: re-init when the section is re-rendered
  document.addEventListener('shopify:section:load', boot);
})();
