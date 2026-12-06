/* Brand statement — words light up as the section scrolls through the screen; stats count up. */
(function () {
  'use strict';
  // follow the theme's "Reduced motion" setting: only 'off' makes it fully static for reduce-motion users
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches && document.documentElement.dataset.reducedMotion === 'off';

  function init(root) {
    if (root.dataset.bsInit) return;
    root.dataset.bsInit = '1';
    var words = Array.prototype.slice.call(root.querySelectorAll('[data-bs-word]'));
    var statement = root.querySelector('[data-bs-statement]');
    var sign = root.querySelector('[data-bs-sign]');
    var counts = Array.prototype.slice.call(root.querySelectorAll('[data-bs-count]'));

    function lightAll() {
      words.forEach(function (w) { w.classList.add('is-lit'); });
      if (sign) sign.classList.add('is-lit');
    }

    if (reduce || !statement) {
      lightAll();
    } else {
      var lit = -1, ticking = false;
      var update = function () {
        ticking = false;
        var r = statement.getBoundingClientRect();
        var vh = window.innerHeight;
        // 0 when the sentence's top reaches 85% of the screen, 1 when its bottom reaches 62%
        var start = vh * 0.85, end = vh * 0.62;
        var p = (start - r.top) / ((start - end) + r.height);
        p = Math.max(0, Math.min(1, p));
        var target = Math.round(p * words.length) - 1;
        if (target === lit) return;
        words.forEach(function (w, i) { w.classList.toggle('is-lit', i <= target); });
        lit = target;
        if (sign) sign.classList.toggle('is-lit', p >= 1);
      };
      var onScroll = function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onScroll);
      update();
    }

    // count-up stats the first time they come into view
    if (!counts.length) return;
    var run = function () {
      counts.forEach(function (el) {
        var to = parseFloat(el.dataset.bsCount) || 0;
        if (reduce || to <= 0) { el.textContent = format(to); return; }
        var t0 = null, dur = 1600;
        var step = function (t) {
          if (t0 === null) t0 = t;
          var k = Math.min(1, (t - t0) / dur);
          var eased = 1 - Math.pow(1 - k, 3);
          el.textContent = format(Math.round(to * eased));
          if (k < 1) requestAnimationFrame(step);
        };
        el.textContent = '0';
        requestAnimationFrame(step);
      });
    };
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (en) {
        if (en[0].isIntersecting) { run(); io.disconnect(); }
      }, { threshold: 0.4 });
      io.observe(root.querySelector('.bs__stats') || root);
    } else run();
  }

  function format(n) { return Number(n).toLocaleString('en-IN'); }

  function boot() { document.querySelectorAll('[data-bs]').forEach(init); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  document.addEventListener('shopify:section:load', boot);
})();
