// Render charts before scrolling to deep links on a first visit.
function startBook() {
  route();
}
if (document.readyState === 'complete') startBook();
else document.addEventListener('DOMContentLoaded', startBook, { once: true });
window.addEventListener('scroll', scheduleReading, { passive: true });
window.addEventListener('resize', invalidateReading, { passive: true });
window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    menu(false);
    invalidateReading();
  }
});
if (window.ResizeObserver) new ResizeObserver(invalidateReading).observe($('main'));
document.addEventListener('toggle', invalidateReading, true);
document.addEventListener(
  'load',
  (event) => {
    if (event.target instanceof HTMLImageElement) invalidateReading();
  },
  true,
);
if (document.fonts) document.fonts.ready.then(invalidateReading);

// Chapter 8 uses the same controls as the photographs and the journal article.
(() => {
  const triggers = all('#my-hypotheses .eco-open');
  if (!triggers.length) return;
  const box = document.createElement('dialog');
  box.id = 'eco-zoom';
  box.setAttribute('aria-labelledby', 'eco-zoom-title');
  box.innerHTML = '<div class="eco-toolbar"><span id="eco-zoom-title"></span>' +
    zoomTools('diagram') + '</div><div class="eco-content" tabindex="0"></div>';
  document.body.append(box);
  const surface = $('.eco-content', box);
  const zoomer = attachZoom(box, surface);
  for (const trigger of triggers) {
    trigger.onclick = () => {
      const graphic = $('.eco-graph', trigger).cloneNode(true);
      $('#eco-zoom-title').textContent = $('figcaption', trigger.closest('figure')).textContent;
      surface.replaceChildren(graphic);
      box.showModal();
      const bounds = graphic.viewBox.baseVal;
      zoomer.mount(graphic, bounds.width / bounds.height);
      zoomer.close.focus({ preventScroll: true });
    };
  }
  box.addEventListener('close', () => surface.replaceChildren());
})();

// A brief cue only when the table extends beyond the visible column.
(() => {
  const tables = all('#long-surveys .evidence');
  if (!tables.length) return;
  const sync = (table) =>
    table.toggleAttribute(
      'data-scrollable',
      table.clientWidth > 0 && table.scrollWidth > table.clientWidth + 1,
    );
  const refresh = () => tables.forEach(sync);
  if (window.ResizeObserver) {
    const watch = new ResizeObserver((entries) => entries.forEach((e) => sync(e.target)));
    tables.forEach((t) => watch.observe(t));
  } else {
    addEventListener('resize', refresh);
    addEventListener('hashchange', refresh);
  }
  refresh();
})();
