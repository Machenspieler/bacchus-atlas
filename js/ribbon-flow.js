/* RibbonFlow — keeps the catalogue / list filter row clear of the current
 * page's ribbon. That ribbon hangs from the header into the first row of
 * .catalog-bar; on a narrower window it would cover a filter. Instead, any
 * item that would sit under it gets a margin-left that starts it just past the
 * ribbon, and an item that then no longer fits wraps to the next row (which the
 * ribbon doesn't reach), the others keeping their order. Layout only: nothing
 * is stored, no markup is added, and the margin is dropped again when there is
 * nothing to avoid (narrow layout, other routes, ribbon not overlapping). */
(function () {
  'use strict';

  let scheduled = false;
  /* A font arriving or a status text changing resizes an item without any window
   * event; margins never change an item's own size, so this can't loop. */
  const sizeWatch = typeof ResizeObserver === 'function' ? new ResizeObserver(() => schedule()) : null;

  function items(bar) {
    return Array.from(bar.querySelectorAll(
      '.list-context-title, .search-field, .filter-toggle, .toolbar-filters > .field, .result-count'
    ));
  }

  function clear(bar) {
    items(bar).forEach(el => { el.style.marginLeft = ''; el.style.maxWidth = ''; el.style.minWidth = ''; });
  }

  function apply() {
    scheduled = false;
    const bar = document.querySelector('.catalog-bar');
    if (!bar) return;
    clear(bar);
    if (sizeWatch) items(bar).forEach(el => sizeWatch.observe(el));
    const route = document.body.dataset.route;
    if ((route !== 'catalog' && route !== 'list') || window.innerWidth < 641) return; /* a phone's ribbons are short */
    const ribbon = document.querySelector('.header-nav .ribbon.on');
    if (!ribbon) return;

    const r = ribbon.getBoundingClientRect();
    /* Under CSS zoom, rects are in screen px but margins in the bar's own units. */
    const zoom = parseFloat(getComputedStyle(bar).zoom) || 1;
    const header = document.querySelector('.site-header').getBoundingClientRect();
    const rest = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rb-t2')) || 28;
    const bottom = header.bottom + rest; /* the ribbon's resting length */
    /* The ribbon is spaced from its neighbours like any two filters: the bar's column gap. */
    const gap = (parseFloat(getComputedStyle(bar).columnGap) || 0) * zoom;
    const left = r.left - gap, right = r.right + gap;

    const place = () => {
      for (const el of items(bar)) {
        if (!el.offsetParent) continue;
        let b = el.getBoundingClientRect();
        if (b.top >= bottom || b.right <= left || b.left >= right) continue;
        /* A list's name sits in the ribbon's row too: a long one wraps before the ribbon. */
        if (el.classList.contains('list-context-title') && b.left + 140 * zoom <= left) {
          el.style.maxWidth = ((left - b.left) / zoom) + 'px';
          continue;
        }
        /* Up to two columns of cards, the search field stops at the ribbon rather than
         * being pushed past it, which left a hole at the row's start (unless that would
         * leave it too small). */
        if (window.innerWidth < 1092 && el.classList.contains('search-field') && b.left + 140 * zoom <= left) {
          el.style.maxWidth = 'min(420px, ' + ((left - b.left) / zoom) + 'px)';
          continue;
        }
        el.style.marginLeft = ((right - b.left) / zoom) + 'px';
        b = el.getBoundingClientRect();
        if (b.top >= bottom) el.style.marginLeft = ''; /* wrapped below the ribbon */
      }
    };
    place();

    /* Desktop (PD-047): the status stays on the controls' row. When stepping round
     * the ribbon leaves it a few px short (1280-1366 px windows), the search
     * field — the one control with slack — gives up some width instead of the
     * status wrapping and the pinned bar growing a row (BUG-CAT-505). */
    const all = items(bar);
    const search = all.find(el => el.classList.contains('search-field'));
    const status = all.find(el => el.classList.contains('result-count'));
    const wrapped = () => status.getBoundingClientRect().top >= search.getBoundingClientRect().bottom;
    if (window.innerWidth >= 901 && search && status && status.offsetParent && search.offsetParent && wrapped()) {
      const full = search.getBoundingClientRect().width / zoom;
      for (const width of [full - 30, full - 60, full - 90].filter(w => w >= 150)) {
        clear(bar);
        search.style.maxWidth = width + 'px';
        search.style.minWidth = '150px';
        place();
        if (!wrapped()) return;
      }
      clear(bar);
      place();
    }
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(apply, 0);
  }

  window.RibbonFlow = { update: schedule };
  window.addEventListener('resize', schedule);
  window.addEventListener('hashchange', schedule);
  window.addEventListener('load', schedule);
  /* The ribbons drop in on a route change; measure again once they have settled. */
  document.addEventListener('animationend', e => {
    if (e.target.closest && e.target.closest('.header-nav')) schedule();
  }, true);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(schedule);
})();
