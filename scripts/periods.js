// Reflect the selected period, including direct links to a row and history navigation.
(() => {
  const links = Array.from(document.querySelectorAll('.period-links a'));
  if (!links.length) return;
  const syncPeriod = () => {
    const row = document.getElementById(location.hash.slice(1));
    const period = row?.closest('#table-1 tbody')?.querySelector('.period-row');
    for (const link of links) {
      if (period && link.hash === '#' + period.id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  };
  window.addEventListener('hashchange', syncPeriod);
  syncPeriod();
})();
