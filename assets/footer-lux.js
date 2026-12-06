/* ROVA footer: scroll reveals, letter-roll links, wordmark spotlight, back to top */
(() => {
  const splitRoll = (el) => {
    if (el.dataset.fxRolled) return;
    el.dataset.fxRolled = '1';
    const text = el.textContent.trim();
    el.setAttribute('aria-label', text);
    el.textContent = '';
    [...text].forEach((c, i) => {
      const ch = document.createElement('span');
      ch.className = 'ch';
      ch.setAttribute('aria-hidden', 'true');
      const inner = document.createElement('span');
      inner.style.setProperty('--c', i);
      inner.textContent = c === ' ' ? ' ' : c;
      inner.dataset.c = c === ' ' ? ' ' : c;
      ch.appendChild(inner);
      el.appendChild(ch);
    });
  };

  const init = (root) => {
    const fx = root.querySelector('[data-fx]');
    if (!fx || fx.__fx) return;
    fx.__fx = true;

    fx.querySelectorAll('[data-fx-roll]').forEach(splitRoll);

    const items = fx.querySelectorAll('[data-fx-reveal], [data-fx-mark]');
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
      }, { threshold: 0.2 });
      items.forEach((el) => io.observe(el));
    } else items.forEach((el) => el.classList.add('is-in'));

    // wordmark fills with gold only where the pointer is
    const mark = fx.querySelector('[data-fx-mark]');
    if (mark && window.matchMedia('(hover: hover)').matches) {
      fx.addEventListener('pointermove', (e) => {
        mark.style.setProperty('--sx', `${e.clientX}px`);
        mark.style.setProperty('--sy', `${e.clientY}px`);
      });
      fx.addEventListener('pointerleave', () => { mark.style.removeProperty('--sx'); mark.style.removeProperty('--sy'); });
    }

    const top = fx.querySelector('[data-fx-totop]');
    top && top.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  };

  init(document);
  document.addEventListener('shopify:section:load', (e) => init(e.target));
})();
