/* Counter 08 | No cookies, web storage, account credentials or page URLs. */
(() => {
  'use strict';
  const base = __COUNTER_ORIGIN__;
  if (location.protocol !== 'https:' || window.top !== window || window.__acVisits08) return;
  window.__acVisits08 = true;
  const welcome = document.getElementById('preface');
  const nav = document.getElementById('local');
  const heading = document.getElementById('abstract');
  const narrow = matchMedia('(max-width: 1100px)');
  const fmt = new Intl.NumberFormat('en-US');
  const interval = 45000;
  let timer, pending, lastGood = null, badge, rail, intro, styles;
  const isWelcome = () => welcome && !welcome.hidden && nav && heading;

  // Measure the rendered text, including grouping commas and the current font.
  // Never abbreviate the total or move the desktop badge away from the outline.
  let measuredWidth = -1;
  function fit() {
    if (!badge?.isConnected) return;
    const container = badge.parentElement;
    const width = container.getBoundingClientRect().width;
    if (!width) return;
    measuredWidth = width;
    const remaining = container === intro
      ? width - heading.getBoundingClientRect().width - parseFloat(getComputedStyle(intro).columnGap)
      : width;
    const fits = limit => badge.getBoundingClientRect().width <= limit - 1;
    badge.style.maxWidth = 'none';
    for (const key of ['compact','stack','tight','extra']) badge.removeAttribute('data-'+key);
    if (!fits(remaining)) badge.setAttribute('data-compact','');
    if (!fits(remaining)) badge.setAttribute('data-stack','');
    if (!fits(remaining)) badge.setAttribute('data-tight','');
    if (!fits(width)) badge.setAttribute('data-extra','');
    badge.style.removeProperty('max-width');
  }
  const resize = welcome && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => {
    if (badge?.isConnected && badge.parentElement.getBoundingClientRect().width !== measuredWidth) fit();
  }) : null;

  function removeBadge() {
    resize?.disconnect();
    rail?.remove();
    if (intro?.isConnected) intro.replaceWith(heading);
    badge?.remove();
    styles?.remove();
  }
  function draw() {
    if (!isWelcome() || !lastGood) { removeBadge(); return; }
    if (!badge) {
      styles = document.createElement('style');
      styles.textContent = __COUNTER_STYLE__;
      const template = document.createElement('template');
      template.innerHTML = __COUNTER_BADGE__;
      badge = template.content.firstElementChild;
      rail = document.createElement('div');
      rail.className = 'welcome-stats';
      intro = document.createElement('div');
      intro.className = 'ac08-intro';
    }
    if (!styles.isConnected) document.head.append(styles);
    if (!intro.isConnected) { heading.before(intro); intro.append(heading); }
    if (narrow.matches) {
      if (badge.parentNode !== intro) intro.append(badge);
      rail.remove();
    } else {
      if (!rail.isConnected) nav.after(rail);
      if (badge.parentNode !== rail) rail.append(badge);
    }
    const {visits,online} = lastGood;
    const total = fmt.format(visits);
    const live = fmt.format(online);
    badge.querySelector('.v .dig').textContent = total;
    badge.querySelector('.o .dig').textContent = live;
    badge.querySelector('.unit').textContent = visits === 1 ? 'visit' : 'visits';
    fit();
    resize?.disconnect();
    resize?.observe(badge.parentElement);
    badge.setAttribute('aria-label', total+' estimated visits, '+live+' online in the last two minutes');
  }

  async function pulse() {
    if (document.visibilityState !== 'visible' || pending) return;
    clearTimeout(timer);
    const controller = new AbortController();
    pending = controller;
    const timeout = setTimeout(() => controller.abort(),8000);
    try {
      const response = await fetch(base+'/visit',{
        method:'POST', credentials:'omit', cache:'no-store', referrerPolicy:'no-referrer',
        redirect:'error', signal:controller.signal
      });
      if (!response.ok) throw Error();
      const {visits,online} = await response.json();
      if (![visits,online].every(n=>Number.isSafeInteger(n) && n>=0) || online>visits) throw Error();
      lastGood = {visits, online};
    } catch {
      // Unavailable is not zero. Never display a fabricated or stale count.
      lastGood = null;
    } finally {
      clearTimeout(timeout);
      pending = null;
      draw();
      if (document.visibilityState==='visible') timer=setTimeout(pulse,interval);
    }
  }
  function stop() {
    clearTimeout(timer);
    pending?.abort();
  }
  document.addEventListener('visibilitychange',() => {
    if (document.visibilityState==='visible') pulse();
    else stop();
  });
  window.addEventListener('pagehide',stop);
  window.addEventListener('pageshow',e=>{ if(e.persisted) pulse(); });
  if (welcome) {
    new MutationObserver(draw).observe(welcome,{attributes:true,attributeFilter:['hidden']});
    narrow.addEventListener('change',draw);
    document.fonts?.ready.then(fit);
    if (!resize) window.addEventListener('resize', fit, {passive:true});
  }
  pulse();
})();
