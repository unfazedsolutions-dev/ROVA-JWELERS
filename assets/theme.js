/* ==========================================================================
   Rova Premium — theme.js
   Vanilla JS, no framework. GSAP + ScrollTrigger (vendored) power the
   scroll-scrubbed effects; everything degrades gracefully without them.
   ========================================================================== */
(() => {
  'use strict';

  const T = window.theme || {};
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  // osReduce: the device asked for reduced motion. reduceMotion: we switch animations off entirely
  // (only when the merchant chose "off"); otherwise we keep gentle motion and drop tilt/parallax/magnetic.
  const osReduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const reduceMotion = osReduce && (T.motion && T.motion.reduced) === 'off';
  const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const isDesktop = () => window.matchMedia('(min-width: 990px)').matches;
  if (reduceMotion) document.documentElement.classList.add('no-motion');

  /* ---------------------------------------------------------------------
     Utilities
  --------------------------------------------------------------------- */
  const debounce = (fn, wait = 250) => {
    let t;
    return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), wait); };
  };

  function formatMoney(cents, format = T.moneyFormat || '{{amount}}') {
    if (typeof cents === 'string') cents = cents.replace('.', '');
    const value = Number(cents) / 100;
    const fmt = (n, dec, th = ',', d = '.') => {
      const parts = n.toFixed(dec).split('.');
      parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, th);
      return parts.join(d);
    };
    const m = format.match(/\{\{\s*(\w+)\s*\}\}/);
    const key = m ? m[1] : 'amount';
    let out;
    switch (key) {
      case 'amount_no_decimals': out = fmt(value, 0); break;
      case 'amount_with_comma_separator': out = fmt(value, 2, '.', ','); break;
      case 'amount_no_decimals_with_comma_separator': out = fmt(value, 0, '.', ','); break;
      case 'amount_with_apostrophe_separator': out = fmt(value, 2, "'", '.'); break;
      default: out = fmt(value, 2);
    }
    return format.replace(/\{\{\s*\w+\s*\}\}/, out);
  }

  function toast(html, ms = 2600) {
    const el = $('#Toast');
    if (!el) return;
    el.innerHTML = html;
    el.hidden = false;
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.hidden = true; }, ms);
  }

  const parseHTML = (html) => new DOMParser().parseFromString(html, 'text/html');

  const sectionIdOf = (el) => {
    const s = el && el.closest('.shopify-section');
    return s ? s.id.replace('shopify-section-', '') : null;
  };

  /* ---------------------------------------------------------------------
     Overlay + drawers + modals
  --------------------------------------------------------------------- */
  const overlay = $('[data-overlay]');
  let openLayer = null;
  let lastFocus = null;

  function lockScroll(lock) {
    document.documentElement.style.overflow = lock ? 'hidden' : '';
  }

  function showOverlay(show) {
    if (!overlay) return;
    if (show) {
      overlay.hidden = false;
      requestAnimationFrame(() => overlay.classList.add('is-visible'));
    } else {
      overlay.classList.remove('is-visible');
      setTimeout(() => { if (!openLayer) overlay.hidden = true; }, 350);
    }
  }

  function openDrawer(id) {
    const d = document.getElementById(id);
    if (!d) return;
    if (openLayer && openLayer !== d) closeLayer(true);
    lastFocus = document.activeElement;
    d.hidden = false;
    requestAnimationFrame(() => d.classList.add('is-open'));
    openLayer = d;
    showOverlay(true);
    lockScroll(true);
    const f = d.querySelector('button, a, input, select, textarea');
    setTimeout(() => f && f.focus({ preventScroll: true }), 80);
  }

  function closeLayer(silent) {
    const d = openLayer;
    if (!d) return;
    if (d.classList.contains('drawer')) {
      d.classList.remove('is-open');
      // Facet sidebar must stay visible on desktop, so only hide real off-canvas drawers
      if (!d.matches('.facets')) setTimeout(() => { if (!d.classList.contains('is-open')) d.hidden = true; }, 500);
    } else {
      d.hidden = true;
    }
    openLayer = null;
    if (!silent) {
      showOverlay(false);
      lockScroll(false);
      lastFocus && lastFocus.focus && lastFocus.focus({ preventScroll: true });
    }
  }

  function openModal(id) {
    const m = document.getElementById(id);
    if (!m) return;
    if (openLayer) closeLayer(true);
    lastFocus = document.activeElement;
    m.hidden = false;
    openLayer = m;
    lockScroll(true);
  }

  document.addEventListener('click', (e) => {
    const opener = e.target.closest('[data-drawer-open]');
    if (opener) { e.preventDefault(); openDrawer(opener.dataset.drawerOpen); return; }
    if (e.target.closest('[data-drawer-close], [data-modal-close]') || e.target === overlay) { closeLayer(); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (openLayer) closeLayer();
      closeSearch();
      $$('[data-dropdown].is-open').forEach(closeDropdown);
      const lb = $('.lightbox'); lb && lb.remove();
    }
  });

  /* ---------------------------------------------------------------------
     Dropdowns (audience switch, delivery ETA)
  --------------------------------------------------------------------- */
  function closeDropdown(dd) {
    dd.classList.remove('is-open');
    const b = dd.querySelector('[data-dropdown-toggle]');
    b && b.setAttribute('aria-expanded', 'false');
  }
  document.addEventListener('click', (e) => {
    const toggle = e.target.closest('[data-dropdown-toggle]');
    $$('[data-dropdown].is-open').forEach((dd) => { if (!dd.contains(e.target)) closeDropdown(dd); });
    if (toggle) {
      const dd = toggle.closest('[data-dropdown]');
      const open = !dd.classList.contains('is-open');
      dd.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      if (open) { const i = dd.querySelector('input'); i && setTimeout(() => i.focus(), 50); }
    }
  });

  /* ---------------------------------------------------------------------
     Tabs (drawer audience tabs, tabbed collections)
  --------------------------------------------------------------------- */
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tab-target]');
    if (!btn) return;
    const target = document.getElementById(btn.dataset.tabTarget);
    if (!target) return;
    const scope = btn.closest('[data-tabs]') || btn.closest('.drawer__panel') || document;
    $$('[data-tab-target]', scope).forEach((b) => {
      const on = b === btn;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', String(on));
    });
    $$('.tabs__panel', scope).forEach((p) => p.classList.toggle('is-active', p === target));
    Motion.refreshIn(target);
    btn.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
  });

  /* ---------------------------------------------------------------------
     Header behaviour
  --------------------------------------------------------------------- */
  function initHeader() {
    const header = $('[data-header]');
    if (!header) return;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        header.classList.toggle('is-scrolled', window.scrollY > 60);
        const top = $('[data-to-top]');
        top && top.classList.toggle('is-visible', window.scrollY > 900);
        ticking = false;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    // Rotating "Search for …" placeholder with a typing effect
    $$('[data-rotating-placeholder]').forEach((input) => {
      const words = (input.dataset.rotatingPlaceholder || '').split('|').map((w) => w.trim()).filter(Boolean);
      if (!words.length || reduceMotion) { if (words.length) input.placeholder = `Search for ${words[0]}`; return; }
      let wi = 0, ci = 0, deleting = false;
      const tick = () => {
        if (document.activeElement === input) { setTimeout(tick, 600); return; }
        const w = words[wi];
        ci += deleting ? -1 : 1;
        input.placeholder = `Search For ${w.slice(0, ci)}`;
        let delay = deleting ? 45 : 95;
        if (!deleting && ci === w.length) { deleting = true; delay = 1500; }
        else if (deleting && ci === 0) { deleting = false; wi = (wi + 1) % words.length; delay = 300; }
        setTimeout(tick, delay);
      };
      tick();
    });
  }

  /* ---------------------------------------------------------------------
     Search overlay + predictive search
  --------------------------------------------------------------------- */
  const searchEl = $('#SearchOverlay');
  function openSearch(prefill = '') {
    if (!searchEl) return;
    searchEl.hidden = false;
    lockScroll(true);
    const input = $('[data-predictive-input]', searchEl);
    if (prefill) input.value = prefill;
    setTimeout(() => input.focus(), 30);
    if (input.value) runPredictive(input.value);
  }
  function closeSearch() {
    if (!searchEl || searchEl.hidden) return;
    searchEl.hidden = true;
    if (!openLayer) lockScroll(false);
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-search-open]')) { e.preventDefault(); openSearch(); }
    else if (e.target.closest('[data-search-close]') || e.target === searchEl) closeSearch();
  });
  $$('[data-search-open-on-focus] input[type="search"]').forEach((i) => {
    i.addEventListener('focus', () => { if (T.routes && canUsePredictive()) { i.blur(); openSearch(i.value); } });
  });
  const canUsePredictive = () => !!searchEl;

  const resultsDefault = searchEl ? $('[data-predictive-results]', searchEl).innerHTML : '';
  let psAbort;
  const runPredictive = debounce(async (q) => {
    const box = $('[data-predictive-results]', searchEl);
    if (!q.trim()) { box.innerHTML = resultsDefault; return; }
    try {
      psAbort && psAbort.abort();
      psAbort = new AbortController();
      const url = `${T.routes.predictiveSearch}?q=${encodeURIComponent(q)}&resources[type]=product,collection,query&resources[limit]=8&resources[options][unavailable_products]=last&section_id=predictive-search`;
      const res = await fetch(url, { signal: psAbort.signal });
      if (!res.ok) throw new Error(res.status);
      const doc = parseHTML(await res.text());
      const ps = doc.querySelector('#PredictiveResults');
      box.innerHTML = ps ? ps.outerHTML : '';
    } catch (err) {
      if (err.name !== 'AbortError') box.innerHTML = `<p class="muted">Press enter to search for “${q.replace(/</g, '&lt;')}”.</p>`;
    }
  }, 220);
  if (searchEl) {
    $('[data-predictive-input]', searchEl).addEventListener('input', (e) => runPredictive(e.target.value));
  }

  /* ---------------------------------------------------------------------
     Cart
  --------------------------------------------------------------------- */
  const Cart = {
    sectionIds() {
      const ids = [];
      if ($('#CartDrawer')) ids.push('cart-drawer');
      const page = $('[data-cart-page]');
      const pid = sectionIdOf(page);
      if (pid) ids.push(pid);
      return ids;
    },

    async add(items, opener) {
      const body = { items, sections: this.sectionIds().join(','), sections_url: window.location.pathname };
      const res = await fetch(`${T.routes.cartAdd}.js`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (!res.ok || data.status) throw new Error(data.description || data.message || 'Could not add to bag');
      await this.refresh(data.sections);
      if (T.cartType === 'drawer' && !opener) openDrawer('CartDrawer');
      else if (T.cartType !== 'drawer') toast(`Added to your bag · <a href="${T.routes.cart}">View bag</a>`);
      return data;
    },

    async change(key, quantity) {
      const line = $(`.cart-item[data-key="${CSS.escape(key)}"]`);
      line && line.classList.add('is-removing');
      const res = await fetch(`${T.routes.cartChange}.js`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ id: key, quantity, sections: this.sectionIds().join(','), sections_url: window.location.pathname })
      });
      const data = await res.json();
      if (!res.ok || data.status) {
        line && line.classList.remove('is-removing');
        toast(data.description || 'Could not update quantity');
        return;
      }
      await this.refresh(data.sections, data);
    },

    async refresh(sections, cartData) {
      if (!sections) {
        const ids = this.sectionIds();
        if (ids.length) {
          const r = await fetch(`${window.location.pathname}?sections=${ids.join(',')}`);
          sections = await r.json();
        }
      }
      if (sections) {
        if (sections['cart-drawer']) {
          const doc = parseHTML(sections['cart-drawer']);
          const fresh = doc.querySelector('#CartDrawerInner');
          const cur = $('#CartDrawerInner');
          if (fresh && cur) cur.innerHTML = fresh.innerHTML;
          this.loadRecs();
        }
        const page = $('[data-cart-page]');
        const pid = sectionIdOf(page);
        if (pid && sections[pid]) {
          const doc = parseHTML(sections[pid]);
          const fresh = doc.querySelector('[data-cart-page]');
          if (fresh) page.innerHTML = fresh.innerHTML;
        }
      }
      const cart = cartData && cartData.item_count !== undefined ? cartData : await (await fetch(`${T.routes.cart}.js`)).json();
      this.updateCounts(cart);
      document.dispatchEvent(new CustomEvent('cart:updated', { detail: cart }));
    },

    updateCounts(cart) {
      $$('[data-cart-count]').forEach((el) => {
        el.textContent = cart.item_count;
        el.hidden = cart.item_count === 0;
        el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
      });
      // Floating reward pill
      const pill = $('[data-reward-pill]');
      if (pill && T.reward && T.reward.threshold > 0) {
        const remaining = T.reward.threshold - cart.total_price;
        const text = $('[data-reward-text]', pill);
        const bar = $('[data-reward-bar]', pill);
        if (remaining > 0) {
          text.innerHTML = (T.reward.message || '').replace(/</g, '&lt;').replace('[amount]', `<b>${formatMoney(remaining)}</b>`);
          pill.classList.remove('is-unlocked');
        } else {
          text.textContent = T.reward.success || '';
          pill.classList.add('is-unlocked');
        }
        if (bar) bar.style.width = `${Math.min(100, (cart.total_price / T.reward.threshold) * 100)}%`;
      }
    },

    async loadRecs() {
      const box = $('[data-cart-recs]');
      if (!box || !box.dataset.productId || box.dataset.loaded) return;
      box.dataset.loaded = '1';
      try {
        const r = await fetch(`${T.routes.recommendations}?product_id=${box.dataset.productId}&limit=6&section_id=cart-recs`);
        const doc = parseHTML(await r.text());
        const sec = doc.querySelector('.shopify-section');
        box.innerHTML = sec ? sec.innerHTML : '';
      } catch (e) { /* recommendations are optional */ }
    }
  };
  window.ThemeCart = Cart;

  // Open cart drawer from header icon / reward pill
  document.addEventListener('click', (e) => {
    const o = e.target.closest('[data-cart-open]');
    if (!o || T.cartType !== 'drawer' || !$('#CartDrawer')) return;
    e.preventDefault();
    openDrawer('CartDrawer');
    Cart.loadRecs();
  });

  // Quantity +/− and remove inside cart
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cart-qty]');
    if (!b) return;
    e.preventDefault();
    Cart.change(b.dataset.cartQty, Math.max(0, parseInt(b.dataset.qtyValue, 10)));
  });
  document.addEventListener('change', (e) => {
    const i = e.target.closest('[data-cart-input]');
    if (i) Cart.change(i.dataset.cartInput, Math.max(0, parseInt(i.value, 10) || 0));
    const note = e.target.closest('[data-cart-note]');
    if (note) fetch(`${T.routes.cartUpdate}.js`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ note: note.value }) });
  });

  // Quick add (single-variant products)
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-quick-add]');
    if (!b) return;
    e.preventDefault();
    b.disabled = true;
    try {
      await Cart.add([{ id: Number(b.dataset.quickAdd), quantity: 1 }], openLayer && openLayer.id === 'CartDrawer');
      b.classList.add('is-added');
      flyToCart(b);
      setTimeout(() => b.classList.remove('is-added'), 1400);
    } catch (err) {
      toast(err.message);
    } finally { b.disabled = false; }
  });

  // A small 3D "fly to bag" flourish
  function flyToCart(from) {
    if (reduceMotion) return;
    const card = from.closest('[data-product-card]');
    const img = card && card.querySelector('.card__img');
    const bag = $('[data-cart-open] .icon');
    if (!img || !bag) return;
    const a = img.getBoundingClientRect();
    const b = bag.getBoundingClientRect();
    const ghost = img.cloneNode();
    Object.assign(ghost.style, { position: 'fixed', left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px`, zIndex: 200, borderRadius: '12px', objectFit: 'cover', pointerEvents: 'none', transition: 'transform .8s cubic-bezier(.6,-0.2,.3,1), opacity .8s ease', transformOrigin: 'center' });
    document.body.appendChild(ghost);
    requestAnimationFrame(() => {
      const dx = b.left + b.width / 2 - (a.left + a.width / 2);
      const dy = b.top + b.height / 2 - (a.top + a.height / 2);
      ghost.style.transform = `translate(${dx}px, ${dy}px) scale(.08) rotate(25deg)`;
      ghost.style.opacity = '.3';
    });
    setTimeout(() => ghost.remove(), 850);
  }

  /* ---------------------------------------------------------------------
     Product form: variants, quantity, add to cart
  --------------------------------------------------------------------- */
  function initProductForm(wrap) {
    if (!wrap || wrap.dataset.ready) return;
    wrap.dataset.ready = '1';
    const jsonEl = $('[data-product-json]', wrap);
    const product = jsonEl ? JSON.parse(jsonEl.textContent) : null;
    const form = $('form[data-product-form]', wrap) || $('form', wrap);
    const idInput = $('[data-variant-id]', wrap);
    const addBtn = $('[data-add-button]', wrap);
    const section = wrap.closest('[data-product-section]') || wrap.parentElement;
    const isMain = !!wrap.closest('[data-main-atc]');

    const selected = () => {
      const opts = [];
      $$('[data-option-index]', wrap).forEach((el) => {
        const i = Number(el.dataset.optionIndex);
        if (el.tagName === 'SELECT') opts[i] = el.value;
        else if (el.checked) opts[i] = el.value;
      });
      return opts;
    };

    function markAvailability(opts) {
      if (!product) return;
      $$('input[data-option-index]', wrap).forEach((input) => {
        const i = Number(input.dataset.optionIndex);
        const test = opts.slice(); test[i] = input.value;
        const ok = product.variants.some((v) => v.available && v.options.every((o, k) => (k === i ? o === input.value : (k < i ? o === test[k] : true))));
        input.classList.toggle('is-unavailable', !ok);
      });
    }

    function update() {
      if (!product) return;
      const opts = selected();
      const v = product.variants.find((x) => x.options.every((o, i) => o === opts[i]));
      opts.forEach((val, i) => { const lbl = $(`[data-option-value="${i}"]`, wrap); if (lbl) lbl.textContent = val; });
      markAvailability(opts);
      if (!v) {
        addBtn.disabled = true;
        $('[data-add-label]', addBtn).textContent = 'Unavailable';
        return;
      }
      idInput.value = v.id;
      addBtn.disabled = !v.available;
      $('[data-add-label]', addBtn).textContent = v.available ? 'Add to bag' : 'Sold out';

      // Price
      const priceBox = $('[data-product-price] [data-price]', section);
      if (priceBox) {
        const pct = v.compare_at_price > v.price ? Math.round(((v.compare_at_price - v.price) * 100) / v.compare_at_price) : 0;
        priceBox.innerHTML = `<span class="price__current">${formatMoney(v.price)}</span>` +
          (pct ? `<s class="price__compare"><span class="visually-hidden">Regular price</span>${formatMoney(v.compare_at_price)}</s><span class="price__badge">${pct}% OFF</span>` : '');
      }
      const sp = $('[data-sticky-price]');
      if (sp && isMain) sp.textContent = formatMoney(v.price);
      const sa = $('[data-sticky-add]');
      if (sa && isMain) { sa.disabled = !v.available; sa.textContent = v.available ? 'Add to bag' : 'Sold out'; }
      const sku = $('[data-sku]', section); if (sku) sku.textContent = v.sku || '';

      // Media
      if (v.featured_media) {
        const gallery = $('[data-gallery]', section);
        gallery && gallery.dispatchEvent(new CustomEvent('gallery:goto', { detail: { mediaId: v.featured_media.id } }));
      }
      // URL (main product only)
      if (isMain) {
        const url = new URL(window.location.href);
        url.searchParams.set('variant', v.id);
        window.history.replaceState({}, '', url.toString());
      }
    }

    wrap.addEventListener('change', (e) => { if (e.target.matches('[data-option-index]')) update(); });
    if (product) markAvailability(selected());

    // Quantity steppers
    $$('[data-qty]', wrap).forEach((q) => {
      const input = $('input', q);
      q.addEventListener('click', (e) => {
        if (e.target.closest('[data-qty-minus]')) input.value = Math.max(1, (parseInt(input.value, 10) || 1) - 1);
        if (e.target.closest('[data-qty-plus]')) input.value = (parseInt(input.value, 10) || 1) + 1;
      });
    });

    form && form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = $('[data-form-error]', wrap);
      err && (err.hidden = true);
      addBtn.classList.add('is-loading');
      try {
        const qty = parseInt((form.querySelector('[name="quantity"]') || {}).value, 10) || 1;
        const props = {};
        $$('[name^="properties["]', form).forEach((p) => { props[p.name.slice(11, -1)] = p.value; });
        await Cart.add([{ id: Number(idInput.value), quantity: qty, properties: props }]);
        if ($('#QuickView') && !$('#QuickView').hidden && T.cartType === 'drawer') { /* drawer opened by add() */ }
      } catch (ex) {
        if (err) { err.textContent = ex.message; err.hidden = false; } else toast(ex.message);
      } finally {
        addBtn.classList.remove('is-loading');
      }
    });
  }

  // Sticky add-to-cart (mobile)
  function initStickyATC() {
    const bar = $('[data-sticky-atc]');
    const main = $('[data-main-atc]');
    if (!bar || !main) return;
    const io = new IntersectionObserver(([en]) => {
      const show = !en.isIntersecting && en.boundingClientRect.top < 0;
      bar.classList.toggle('is-visible', show);
      bar.setAttribute('aria-hidden', String(!show));
    });
    io.observe(main);
    $('[data-sticky-add]', bar).addEventListener('click', () => {
      const f = $('form[data-product-form]', main);
      f && f.requestSubmit ? f.requestSubmit() : f && f.dispatchEvent(new Event('submit', { cancelable: true }));
    });
  }

  /* ---------------------------------------------------------------------
     Gallery: thumbs, arrows, dots, hover zoom, lightbox
  --------------------------------------------------------------------- */
  function initGallery(g) {
    if (!g || g.dataset.ready) return;
    g.dataset.ready = '1';
    const track = $('[data-gallery-track]', g);
    const slides = $$('.gallery__slide', g);
    const thumbs = $$('[data-thumb]', g);
    const dots = $$('.gallery__dots .dot', g);
    if (!track) return;
    let index = Math.max(0, slides.findIndex((s) => s.classList.contains('is-active')));

    const setActive = (i) => {
      index = i;
      slides.forEach((s, k) => s.classList.toggle('is-active', k === i));
      thumbs.forEach((t, k) => t.classList.toggle('is-active', k === i));
      dots.forEach((d, k) => d.classList.toggle('is-active', k === i));
      const t = thumbs[i]; t && t.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      slides.forEach((s, k) => { if (k !== i) { const v = s.querySelector('video'); v && v.pause(); } });
    };
    const goTo = (i) => {
      i = (i + slides.length) % slides.length;
      track.scrollTo({ left: slides[i].offsetLeft, behavior: reduceMotion ? 'auto' : 'smooth' });
      setActive(i);
    };
    if (index > 0) track.scrollLeft = slides[index].offsetLeft;

    track.addEventListener('scroll', debounce(() => {
      const i = Math.round(track.scrollLeft / track.clientWidth);
      if (i !== index && slides[i]) setActive(i);
    }, 60), { passive: true });
    thumbs.forEach((t, k) => t.addEventListener('click', () => goTo(k)));
    const prev = $('[data-gallery-prev]', g); const next = $('[data-gallery-next]', g);
    prev && prev.addEventListener('click', () => goTo(index - 1));
    next && next.addEventListener('click', () => goTo(index + 1));
    g.addEventListener('gallery:goto', (e) => {
      const i = slides.findIndex((s) => String(s.dataset.mediaId) === String(e.detail.mediaId));
      if (i > -1) goTo(i);
    });

    $$('[data-zoom]', g).forEach((z) => {
      const img = z.querySelector('img');
      if (canHover && isDesktop() && img) {
        z.addEventListener('mouseenter', () => z.classList.add('is-zooming'));
        z.addEventListener('mouseleave', () => { z.classList.remove('is-zooming'); img.style.transformOrigin = ''; });
        z.addEventListener('mousemove', (e) => {
          const r = z.getBoundingClientRect();
          img.style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`;
        });
      }
      z.addEventListener('click', () => {
        const lb = document.createElement('div');
        lb.className = 'lightbox';
        lb.innerHTML = `<img src="${z.dataset.zoomSrc}" alt=""><button type="button" class="icon-btn" aria-label="Close">✕</button>`;
        lb.addEventListener('click', () => lb.remove());
        document.body.appendChild(lb);
      });
    });
  }

  /* ---------------------------------------------------------------------
     Quick view
  --------------------------------------------------------------------- */
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-quick-view]');
    if (!b) return;
    e.preventDefault();
    const modal = $('#QuickView');
    const content = $('[data-quick-view-content]', modal);
    content.innerHTML = '<div class="skeleton-qv"><span></span><span></span></div>';
    if (openLayer && openLayer.id === 'CartDrawer') closeLayer(true);
    openModal('QuickView');
    try {
      const url = b.dataset.quickView.split('?')[0];
      const res = await fetch(`${url}?section_id=quick-view`);
      const doc = parseHTML(await res.text());
      const qv = doc.querySelector('.qv');
      content.innerHTML = qv ? qv.outerHTML : '<p class="empty-state">Could not load product.</p>';
      $$('[data-product-form-wrap]', content).forEach(initProductForm);
      $$('[data-gallery]', content).forEach(initGallery);
      Wishlist.paint(content);
    } catch (err) {
      content.innerHTML = `<p class="empty-state">Could not load product. <a class="link-underline" href="${b.dataset.quickView}">Open product page</a></p>`;
    }
  });
  // Close quick view after adding to bag so the cart drawer is visible
  document.addEventListener('cart:updated', () => {
    const qv = $('#QuickView');
    if (qv && !qv.hidden) {
      qv.hidden = true;
      openLayer = null;
      if (T.cartType === 'drawer') openDrawer('CartDrawer'); else lockScroll(false);
    }
  });

  /* ---------------------------------------------------------------------
     Wishlist (guest, persisted in localStorage)
  --------------------------------------------------------------------- */
  const Wishlist = {
    key: 'wishlist',
    get() { try { return JSON.parse(localStorage.getItem(this.key) || '[]'); } catch (e) { return []; } },
    set(list) { try { localStorage.setItem(this.key, JSON.stringify(list)); } catch (e) {} this.paint(); },
    toggle(handle) {
      const list = this.get();
      const i = list.indexOf(handle);
      if (i > -1) list.splice(i, 1); else list.unshift(handle);
      this.set(list);
      return i === -1;
    },
    paint(scope = document) {
      const list = this.get();
      $$('[data-wishlist-toggle]', scope).forEach((b) => {
        const on = list.includes(b.dataset.wishlistToggle);
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      $$('[data-wishlist-count]').forEach((c) => { c.textContent = list.length; c.hidden = list.length === 0; });
    }
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-wishlist-toggle]');
    if (!b) return;
    e.preventDefault();
    const added = Wishlist.toggle(b.dataset.wishlistToggle);
    b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
    toast(added ? 'Saved to your wishlist' : 'Removed from your wishlist', 1600);
    if (!added) {
      const page = b.closest('[data-wishlist-grid]');
      if (page) { const card = b.closest('[data-product-card]'); card && card.remove(); if (!page.children.length) $('[data-wishlist-empty]').hidden = false; }
    }
  });

  async function renderHandles(handles, container) {
    const html = await Promise.all(handles.map(async (h) => {
      try {
        const r = await fetch(`${T.routes.root.replace(/\/$/, '')}/products/${encodeURIComponent(h)}?section_id=card-ajax`);
        if (!r.ok) return '';
        const doc = parseHTML(await r.text());
        const card = doc.querySelector('[data-product-card]');
        return card ? card.outerHTML : '';
      } catch (e) { return ''; }
    }));
    container.innerHTML = html.join('');
    Wishlist.paint(container);
    initTilt(container);
    return html.filter(Boolean).length;
  }

  async function initWishlistPage() {
    const page = $('[data-wishlist-page]');
    if (!page) return;
    const grid = $('[data-wishlist-grid]', page);
    const list = Wishlist.get();
    if (!list.length) { $('[data-wishlist-empty]', page).hidden = false; return; }
    const n = await renderHandles(list, grid);
    if (!n) $('[data-wishlist-empty]', page).hidden = false;
  }

  async function initRecentlyViewed() {
    for (const sec of $$('[data-recently-viewed]')) {
      let list = [];
      try { list = JSON.parse(localStorage.getItem('recentlyViewed') || '[]'); } catch (e) {}
      list = list.filter((h) => h !== sec.dataset.exclude).slice(0, Number(sec.dataset.limit) || 6);
      if (!list.length) continue;
      const n = await renderHandles(list, $('[data-recent-list]', sec));
      if (n) sec.hidden = false;
    }
  }

  /* ---------------------------------------------------------------------
     Product recommendations + frequently bought together
  --------------------------------------------------------------------- */
  function initRecommendations() {
    $$('[data-recommendations]').forEach(async (sec) => {
      if (sec.dataset.loaded || !sec.dataset.url || sec.dataset.url.includes('product_id=&')) return;
      sec.dataset.loaded = '1';
      try {
        const r = await fetch(sec.dataset.url);
        const doc = parseHTML(await r.text());
        const fresh = doc.querySelector('[data-recommendations]');
        if (fresh && fresh.innerHTML.trim()) {
          sec.innerHTML = fresh.innerHTML;
          Wishlist.paint(sec);
          initTilt(sec);
          Motion.observe(sec);
          initFBT(sec);
        } else {
          sec.hidden = true;
        }
      } catch (e) { sec.hidden = true; }
    });
  }
  function initFBT(scope) {
    const box = $('.fbt', scope);
    if (!box) return;
    const total = $('[data-fbt-total]', box);
    const calc = () => {
      const sum = $$('[data-fbt-item]:checked', box).reduce((a, i) => a + Number(i.dataset.price), 0);
      total.textContent = formatMoney(sum);
    };
    box.addEventListener('change', calc);
    calc();
    $('[data-fbt-add]', box).addEventListener('click', async (e) => {
      const items = $$('[data-fbt-item]:checked', box).map((i) => ({ id: Number(i.value), quantity: 1 }));
      if (!items.length) return;
      e.currentTarget.classList.add('is-loading');
      try { await Cart.add(items); } catch (err) { toast(err.message); }
      e.currentTarget.classList.remove('is-loading');
    });
  }

  /* ---------------------------------------------------------------------
     Collection filtering (Section Rendering API) + load more
  --------------------------------------------------------------------- */
  function initFacets() {
    const root = $('[data-collection-section]');
    if (!root) return;
    const sectionId = sectionIdOf(root);

    async function render(url, push = true) {
      const results = $('[data-results]', root);
      results && results.classList.add('is-loading');
      const u = new URL(url, window.location.origin);
      u.searchParams.set('section_id', sectionId);
      try {
        const r = await fetch(u.toString());
        const doc = parseHTML(await r.text());
        const fresh = doc.querySelector('[data-collection-section]');
        if (!fresh) throw new Error('no section');
        const wasOpen = openLayer && openLayer.id === 'FacetDrawer';
        // Preserve which filter groups are open
        const openGroups = $$('details.facet', root).map((d) => d.open);
        root.innerHTML = fresh.innerHTML;
        $$('details.facet', root).forEach((d, i) => { if (openGroups[i] !== undefined) d.open = openGroups[i]; });
        if (wasOpen) { const d = $('#FacetDrawer'); d.hidden = false; d.classList.add('is-open'); openLayer = d; }
        u.searchParams.delete('section_id');
        if (push) window.history.pushState({ facets: true }, '', u.pathname + u.search);
        bindFacetUI();
        Wishlist.paint(root);
        initTilt(root);
        Motion.observe(root);
      } catch (e) {
        window.location.href = url;
      }
    }

    const formUrl = (form) => {
      const fd = new FormData(form);
      const params = new URLSearchParams();
      for (const [k, v] of fd.entries()) if (v !== '') params.append(k, v);
      return `${window.location.pathname}?${params.toString()}`;
    };

    function bindFacetUI() {
      const form = $('[data-facet-form]', root);
      if (form) {
        const submit = debounce(() => render(formUrl(form)), 450);
        form.addEventListener('change', submit);
        form.addEventListener('submit', (e) => { e.preventDefault(); render(formUrl(form)); });
        // Price range sliders <-> inputs
        $$('[data-price-range]', form).forEach((pr) => {
          const rMin = $('[data-range-min]', pr), rMax = $('[data-range-max]', pr);
          const iMin = $('[data-input-min]', pr), iMax = $('[data-input-max]', pr);
          const sync = (e) => {
            let a = Number(rMin.value), b = Number(rMax.value);
            if (a > b) { if (e.target === rMin) a = b; else b = a; rMin.value = a; rMax.value = b; }
            iMin.value = a > 0 ? a : '';
            iMax.value = b < Number(pr.dataset.max) ? b : '';
          };
          rMin.addEventListener('input', sync); rMax.addEventListener('input', sync);
          rMin.addEventListener('change', () => form.dispatchEvent(new Event('change')));
          rMax.addEventListener('change', () => form.dispatchEvent(new Event('change')));
        });
      }
      $$('[data-facet-link]', root).forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); render(a.href); }));
      // Load more
      const more = $('[data-load-more]', root);
      more && more.addEventListener('click', async () => {
        more.classList.add('is-loading');
        try {
          const r = await fetch(more.dataset.loadMore + (more.dataset.loadMore.includes('?') ? '&' : '?') + `section_id=${sectionId}`);
          const doc = parseHTML(await r.text());
          const cards = $$('[data-product-grid] > *', doc);
          const grid = $('[data-product-grid]', root);
          cards.forEach((c, i) => { c.style.setProperty('--si', i % 8); grid.appendChild(c); });
          const nextBox = doc.querySelector('.load-more');
          const cur = $('.load-more', root);
          if (nextBox) cur.replaceWith(nextBox); else cur.remove();
          bindFacetUI();
          Wishlist.paint(grid);
          initTilt(grid);
        } catch (e) { window.location.href = more.dataset.loadMore; }
      }, { once: true });
      // Grid density toggle
      $$('[data-grid-cols]', root).forEach((b) => b.addEventListener('click', () => {
        const grid = $('[data-product-grid]', root);
        grid && grid.style.setProperty('--cols', b.dataset.gridCols);
        $$('[data-grid-cols]', root).forEach((x) => x.classList.toggle('is-active', x === b));
      }));
    }
    bindFacetUI();
    window.addEventListener('popstate', (e) => { if (e.state && e.state.facets) render(window.location.href, false); });
  }

  /* ---------------------------------------------------------------------
     PIN code / delivery estimate (rules from theme settings)
  --------------------------------------------------------------------- */
  function deliveryFor(pin) {
    const d = T.delivery || {};
    const list = (s) => (s || '').split(',').map((x) => x.trim()).filter(Boolean);
    const serviceable = list(d.serviceable);
    if (serviceable.length && !serviceable.some((p) => pin.startsWith(p))) return null;
    const metro = list(d.metro).some((p) => pin.startsWith(p));
    const min = metro ? Number(d.metroDays || 2) : Number(d.minDays || 3);
    const max = metro ? Math.max(min, Number(d.metroDays || 2) + 1) : Math.max(min, Number(d.maxDays || 6));
    const add = (n) => { const x = new Date(); let k = 0; while (k < n) { x.setDate(x.getDate() + 1); if (x.getDay() !== 0) k++; } return x; };
    const f = (x) => x.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
    return { from: f(add(min)), to: f(add(max)), metro };
  }
  document.addEventListener('submit', (e) => {
    const form = e.target.closest('[data-pin-form]');
    if (!form) return;
    e.preventDefault();
    const input = $('input', form);
    const out = form.parentElement.querySelector('[data-pin-result]');
    const pin = (input.value || '').replace(/\D/g, '');
    out.className = 'pin-result';
    if (!/^[1-9]\d{5}$/.test(pin)) { out.textContent = 'Please enter a valid 6-digit PIN code.'; out.classList.add('is-err'); return; }
    const r = deliveryFor(pin);
    if (!r) { out.textContent = `Sorry, we don't deliver to ${pin} yet.`; out.classList.add('is-err'); return; }
    out.innerHTML = `Delivery in ${T.delivery.minDays || 3}–${T.delivery.maxDays || 5} days: <b>${r.from} – ${r.to}</b>`;
    out.classList.add('is-ok');
    try { localStorage.setItem('pincode', pin); } catch (err) {}
    if (form.hasAttribute('data-pin-global')) { const l = $('[data-eta-label]'); if (l) l.textContent = `Deliver to ${pin}`; }
  });
  /* ---------------------------------------------------------------------
     Checkout: the mobile number is asked once, on the sign-in page, and
     saved on the cart so it shows on the order.
  --------------------------------------------------------------------- */
  async function goToCheckout(signedIn) {
    const ask = '/pages/sign-in?checkout=1';
    if (!signedIn) { window.location.href = ask; return; }
    try {
      const cart = await (await fetch('/cart.js')).json();
      if (!(cart.attributes || {})['Mobile number']) {
        const saved = localStorage.getItem('rova-mobile');
        if (!saved) { window.location.href = ask; return; }
        await fetch('/cart/update.js', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ attributes: { 'Mobile number': saved } }) });
      }
    } catch (e) {}
    window.location.href = '/checkout';
  }
  document.addEventListener('click', async (e) => {
    if (e.target.closest('[data-checkout]')) { e.preventDefault(); goToCheckout(true); return; }
    const buy = e.target.closest('[data-buy-now]');
    if (!buy) return;
    const form = buy.closest('form');
    buy.disabled = true;
    try {
      const res = await fetch('/cart/add.js', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ id: Number(form.elements.id.value), quantity: Number(form.elements.quantity ? form.elements.quantity.value : 1) || 1 }) });
      if (!res.ok) throw new Error((await res.json()).description || 'Could not add this piece to your bag.');
      await goToCheckout(!!buy.dataset.signedIn);
    } catch (err) {
      const msg = $('[data-form-error]', form);
      if (msg) { msg.textContent = err.message; msg.hidden = false; }
    }
    buy.disabled = false;
  });

  function restorePin() {
    let pin; try { pin = localStorage.getItem('pincode'); } catch (e) {}
    if (!pin) return;
    $$('[data-pin-form] input').forEach((i) => { i.value = pin; });
    const l = $('[data-eta-label]'); if (l) l.textContent = `Deliver to ${pin}`;
  }

  /* ---------------------------------------------------------------------
     Small widgets
  --------------------------------------------------------------------- */
  document.addEventListener('click', (e) => {
    const c = e.target.closest('[data-copy]');
    if (c) {
      navigator.clipboard && navigator.clipboard.writeText(c.dataset.copy);
      c.classList.add('is-copied');
      toast('Copied!', 1200);
      setTimeout(() => c.classList.remove('is-copied'), 1400);
    }
    const t = e.target.closest('[data-clamp-toggle]');
    if (t) {
      const body = t.parentElement.querySelector('[data-clamp]');
      const open = body.classList.toggle('is-open');
      t.textContent = open ? 'Read less' : 'Read more';
      t.setAttribute('aria-expanded', String(open));
    }
    if (e.target.closest('[data-to-top]')) window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  });

  function initPillRotator() {
    $$('[data-pill-rotator]').forEach((pill) => {
      const words = $$('.pill-statement__pill-word', pill);
      if (words.length < 2 || reduceMotion) return;
      let i = 0;
      setInterval(() => {
        const cur = words[i];
        i = (i + 1) % words.length;
        cur.classList.remove('is-active'); cur.classList.add('is-leaving');
        words[i].classList.remove('is-leaving'); words[i].classList.add('is-active');
        setTimeout(() => cur.classList.remove('is-leaving'), 700);
      }, 2400);
    });
  }

  function initSlideshows() {
    $$('[data-slideshow]').forEach((ss) => {
      if (ss.dataset.ready) return;
      ss.dataset.ready = '1';
      const slides = $$('.slide', ss); const dots = $$('[data-slide-to]', ss);
      if (slides.length < 2) return;
      let i = 0, timer;
      const go = (n) => {
        i = (n + slides.length) % slides.length;
        slides.forEach((s, k) => s.classList.toggle('is-active', k === i));
        dots.forEach((d, k) => d.classList.toggle('is-active', k === i));
      };
      const play = () => { if (ss.dataset.autoplay === 'true' && !reduceMotion) timer = setInterval(() => go(i + 1), (Number(ss.dataset.speed) || 5) * 1000); };
      dots.forEach((d) => d.addEventListener('click', () => { clearInterval(timer); go(Number(d.dataset.slideTo)); play(); }));
      ss.addEventListener('mouseenter', () => clearInterval(timer));
      ss.addEventListener('mouseleave', play);
      let x0 = null;
      ss.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
      ss.addEventListener('touchend', (e) => {
        if (x0 === null) return;
        const dx = e.changedTouches[0].clientX - x0;
        if (Math.abs(dx) > 40) { clearInterval(timer); go(i + (dx < 0 ? 1 : -1)); play(); }
        x0 = null;
      });
      play();
    });
  }

  function initCarousels(scope = document) {
    $$('[data-carousel]', scope).forEach((c) => {
      if (c.dataset.ready) return;
      c.dataset.ready = '1';
      const track = $('[data-carousel-track]', c);
      const prev = $('[data-carousel-prev]', c), next = $('[data-carousel-next]', c);
      const step = () => track.clientWidth * 0.8;
      const state = () => {
        prev.disabled = track.scrollLeft < 5;
        next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 5;
      };
      prev.addEventListener('click', () => track.scrollBy({ left: -step(), behavior: 'smooth' }));
      next.addEventListener('click', () => track.scrollBy({ left: step(), behavior: 'smooth' }));
      track.addEventListener('scroll', debounce(state, 50), { passive: true });
      state();
      // Drag to scroll on desktop
      let down = false, sx = 0, sl = 0, moved = false;
      track.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') return; down = true; moved = false; sx = e.clientX; sl = track.scrollLeft; track.style.scrollSnapType = 'none'; });
      window.addEventListener('pointermove', (e) => { if (!down) return; const dx = e.clientX - sx; if (Math.abs(dx) > 4) moved = true; track.scrollLeft = sl - dx; });
      window.addEventListener('pointerup', () => { if (!down) return; down = false; track.style.scrollSnapType = ''; });
      track.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
    });
  }

  /* ---------------------------------------------------------------------
     3D tilt for cards / tiles (desktop pointer only)
  --------------------------------------------------------------------- */
  function initTilt(scope = document) {
    if (!canHover || osReduce || !(T.motion && T.motion.tilt)) return;
    $$('[data-tilt]', scope).forEach((el) => {
      if (el.dataset.tiltReady) return;
      el.dataset.tiltReady = '1';
      let raf;
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          el.style.transform = `perspective(900px) rotateX(${(-py * 7).toFixed(2)}deg) rotateY(${(px * 9).toFixed(2)}deg) translateY(-6px)`;
        });
      });
      el.addEventListener('pointerleave', () => { cancelAnimationFrame(raf); el.style.transform = ''; });
    });
  }

  /* ---------------------------------------------------------------------
     Magnetic buttons
  --------------------------------------------------------------------- */
  function initMagnetic() {
    if (!canHover || osReduce) return;
    $$('.btn--magnetic').forEach((b) => {
      b.addEventListener('pointermove', (e) => {
        const r = b.getBoundingClientRect();
        b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.18}px, ${(e.clientY - r.top - r.height / 2) * 0.25}px)`;
      });
      b.addEventListener('pointerleave', () => { b.style.transform = ''; });
    });
  }

  /* ---------------------------------------------------------------------
     Motion: split text, reveals, staggers, GSAP scroll effects
  --------------------------------------------------------------------- */
  const Motion = {
    io: null,
    split(scope = document) {
      $$('[data-split]', scope).forEach((el) => {
        if (el.dataset.splitDone) return;
        el.dataset.splitDone = '1';
        const words = el.textContent.trim().split(/\s+/);
        el.setAttribute('aria-label', el.textContent.trim());
        el.innerHTML = words.map((w, i) => `<span class="w" aria-hidden="true"><span style="--wi:${i}">${w.replace(/</g, '&lt;')}</span></span>`).join(' ');
      });
    },
    observe(scope = document) {
      if (reduceMotion || !(T.motion && T.motion.reveal)) {
        $$('[data-reveal], [data-stagger], [data-split]', scope).forEach((el) => el.classList.add('is-in'));
        return;
      }
      this.split(scope);
      $$('[data-stagger]', scope).forEach((g) => Array.from(g.children).forEach((c, i) => c.style.setProperty('--si', i % 8)));
      if (!this.io) {
        this.io = new IntersectionObserver((entries) => {
          entries.forEach((en) => {
            if (en.isIntersecting) { en.target.classList.add('is-in'); this.io.unobserve(en.target); }
          });
        }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
      }
      $$('[data-reveal]:not(.is-in), [data-stagger]:not(.is-in), [data-split]:not(.is-in)', scope).forEach((el) => this.io.observe(el));
    },
    refreshIn(scope) {
      $$('[data-stagger], [data-reveal], [data-split]', scope).forEach((el) => el.classList.add('is-in'));
      initTilt(scope);
    },
    gsapEffects() {
      const gsap = window.gsap;
      const ST = window.ScrollTrigger;
      if (!gsap || !ST || osReduce || !(T.motion && T.motion.parallax)) return;
      gsap.registerPlugin(ST);

      // Parallax layers
      $$('[data-parallax]').forEach((el) => {
        const speed = parseFloat(el.dataset.parallax) || 0.15;
        gsap.fromTo(el, { yPercent: -speed * 40 }, {
          yPercent: speed * 40, ease: 'none',
          scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true }
        });
      });

      // Full-width banners shrink into a title strip as they reach the top (desktop + tablet)
      ST.matchMedia({
        '(min-width: 750px)': () => {
          $$('[data-banner-shrink].is-shrink').forEach((b) => {
            const title = b.querySelector('.showcase__banner-title');
            const tl = gsap.timeline({ scrollTrigger: { trigger: b, start: 'top 18%', end: '+=55%', scrub: 0.6 } });
            tl.to(b, { height: '24vh', ease: 'none' }, 0)
              .to(b.querySelector('.showcase__banner-shade'), { background: 'rgba(0,0,0,.45)', ease: 'none' }, 0)
              .to(title, { scale: 0.8, transformOrigin: 'left bottom', ease: 'none' }, 0);
          });
        }
      });

      // Tilted "Feeling Lost?" visual rotates + words drift with scroll
      $$('[data-tilt-scroll]').forEach((v) => {
        const frame = v.querySelector('.tabbed__frame');
        const w1 = v.querySelector('.tabbed__word--1');
        const w2 = v.querySelector('.tabbed__word--2');
        const st = { trigger: v, start: 'top bottom', end: 'bottom top', scrub: true };
        gsap.fromTo(frame, { rotate: -14, rotateY: 18, scale: 0.86 }, { rotate: 4, rotateY: -10, scale: 1, ease: 'none', scrollTrigger: st, transformPerspective: 900 });
        w1 && gsap.fromTo(w1, { xPercent: -30 }, { xPercent: 10, ease: 'none', scrollTrigger: st });
        w2 && gsap.fromTo(w2, { xPercent: 30 }, { xPercent: -10, ease: 'none', scrollTrigger: st });
      });

      // Pill statement: subtle horizontal drift
      $$('.pill-statement__inner').forEach((el) => {
        gsap.fromTo(el, { x: -30 }, { x: 30, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } });
      });

      // Price buckets fan out in 3D
      $$('.price-buckets__grid').forEach((g) => {
        if (!isDesktop()) return;
        gsap.from(g.children, { rotateX: 35, y: 60, opacity: 0, stagger: 0.08, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: g, start: 'top 85%' } });
      });

      // USP icons pop
      $$('.usp__grid').forEach((g) => {
        gsap.from(g.querySelectorAll('.usp__icon'), { scale: 0, rotate: -90, stagger: 0.1, duration: 0.8, ease: 'back.out(2)', scrollTrigger: { trigger: g, start: 'top 90%' } });
      });

      // Hero copy fades + lifts as the hero scrolls away
      $$('[data-hero3d] .hero3d__copy').forEach((c) => {
        gsap.to(c, { yPercent: -18, opacity: 0.2, ease: 'none', scrollTrigger: { trigger: c.closest('[data-hero3d]'), start: 'top top', end: 'bottom top', scrub: true } });
      });

      window.addEventListener('load', () => ST.refresh());
    },
    hero() {
      $$('[data-hero3d]').forEach((h) => {
        const go = () => requestAnimationFrame(() => h.classList.add('is-in'));
        const pre = $('#Preloader');
        if (pre && document.documentElement.classList.contains('is-loading')) {
          const mo = new MutationObserver(() => { if (pre.classList.contains('is-done')) { mo.disconnect(); setTimeout(go, 300); } });
          mo.observe(pre, { attributes: true });
        } else go();
      });
    }
  };

  /* ---------------------------------------------------------------------
     Boot
  --------------------------------------------------------------------- */
  function init(scope = document) {
    Motion.observe(scope);
    $$('[data-product-form-wrap]', scope).forEach(initProductForm);
    $$('[data-gallery]', scope).forEach(initGallery);
    initCarousels(scope);
    initTilt(scope);
    Wishlist.paint(scope);
  }

  function boot() {
    window.__themeBooted = true;
    initHeader();
    init();
    Motion.hero();
    Motion.gsapEffects();
    initMagnetic();
    initStickyATC();
    initFacets();
    initWishlistPage();
    initRecentlyViewed();
    initRecommendations();
    initPillRotator();
    initSlideshows();
    restorePin();
    if (T.cartType === 'drawer' && $('#CartDrawer')) Cart.updateCounts({ item_count: T.cartCount || 0, total_price: T.cartTotal || 0 });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  // Theme editor support
  document.addEventListener('shopify:section:load', (e) => {
    init(e.target);
    initRecommendations();
    initSlideshows();
    initPillRotator();
    if (window.ScrollTrigger) window.ScrollTrigger.refresh();
  });
  document.addEventListener('shopify:block:select', (e) => {
    const tab = e.target.closest('[data-tab-target]') || e.target.matches('[data-tab-target]') && e.target;
    tab && tab.click();
  });
})();
