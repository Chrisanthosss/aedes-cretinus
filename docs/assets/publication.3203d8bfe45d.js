/* One page at a time, with the original journal PDF available separately. */
(() => {
  const panel = document.querySelector('#winter-paper');
  const source = document.querySelector('#paper-assets');
  if (!panel || !source) return;
  const shelf = panel.querySelector('.paper-shelf');
  const { pdf, pages } = JSON.parse(source.textContent);
  panel.querySelector('.paper-download').href = pdf;
  const dialog = document.createElement('dialog');
  dialog.className = 'paper-dialog';
  dialog.setAttribute('aria-label', 'Giatropoulos et al. (2025a) — original article');
  const pager = '<div class="page-steps" role="group" aria-label="Article pages">' +
    '<button type="button" data-step="-1" aria-label="Previous page">' + readerIcon('left') + '</button>' +
    '<label><input type="text" inputmode="numeric" maxlength="2" value="1" ' +
    'title="Go to page" aria-label="Page number, 1 to ' + pages.length + '">' +
    '<span aria-hidden="true"> / ' + pages.length + '</span></label>' +
    '<button type="button" data-step="1" aria-label="Next page">' + readerIcon('right') + '</button></div>';
  shelf.innerHTML =
    '<div class="paper-stage"><button type="button" class="paper-open" aria-label="Enlarge article page" aria-haspopup="dialog">' +
    '<img alt="" loading="lazy" decoding="async" width="1800" height="2547" draggable="false"></button></div>' +
    '<div class="page-tools">' + pager + '<span class="reader-detail" aria-live="polite"></span>' +
    '<button type="button" class="paper-enlarge" aria-label="Enlarge article page" aria-haspopup="dialog">' +
    readerIcon('expand') + 'Enlarge</button></div>';
  dialog.innerHTML =
    '<div class="page-tools">' + pager + '<span class="reader-detail" aria-live="polite"></span>' +
    zoomTools('page') + '</div><div class="paper-canvas" tabindex="0" role="region" aria-label="Article page">' +
    '<img alt=""></div>';
  document.body.append(dialog);

  const cover = shelf.querySelector('.paper-open img');
  const canvas = dialog.querySelector('.paper-canvas');
  const pageImage = canvas.querySelector('img');
  const zoomer = attachZoom(dialog, canvas, (delta) => show(position + delta));
  let position = 0;
  let revision = 0;
  let activeUrl;

  // Render the original letter shapes and diagrams at the requested size.
  // Start with a bitmap for instant feedback and as a fallback on older devices.
  function releaseVector() {
    if (activeUrl) URL.revokeObjectURL(activeUrl);
    activeUrl = null;
  }
  async function renderPage(page, keepZoom) {
    const id = ++revision;
    releaseVector();
    pageImage.src = page.url;
    pageImage.alt = cover.alt;
    zoomer.mount(pageImage, 595.22 / 842, keepZoom);
    let link;
    try {
      let url = page.vector;
      if (!url && page.compressed && window.DecompressionStream) {
        const bytes = Uint8Array.from(atob(page.compressed), (v) => v.charCodeAt(0));
        const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
        const svg = await new Response(stream).arrayBuffer();
        if (id !== revision || !dialog.open) return;
        link = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
        url = link;
      }
      if (!url) return;
      const next = new Image();
      next.src = url;
      await next.decode();
      if (id !== revision || !dialog.open) return;
      pageImage.src = url;
      activeUrl = link;
      link = null;
    } catch {
      // The WebP and original PDF remain available if a browser cannot decode an SVG.
    } finally {
      if (link) URL.revokeObjectURL(link);
    }
  }

  function show(next, keepZoom = true) {
    position = Math.max(0, Math.min(next, pages.length - 1));
    const page = pages[position];
    cover.alt = 'Page ' + (position + 1) + ' of ' + pages.length + '. ' + page.label;
    cover.src = page.url;
    for (const host of [shelf, dialog]) {
      host.querySelector('.page-steps input').value = String(position + 1);
      host.querySelector('[data-step="-1"]').disabled = position === 0;
      host.querySelector('[data-step="1"]').disabled = position === pages.length - 1;
      const detail = host.querySelector('.reader-detail');
      detail.textContent = page.label;
      detail.title = page.label;
    }
    if (dialog.open) {
      renderPage(page, keepZoom);
      if (document.activeElement === document.body) canvas.focus({ preventScroll: true });
    }
  }
  function openPage() {
    dialog.showModal();
    show(position, false);
    zoomer.close.focus({ preventScroll: true });
  }
  for (const host of [shelf, dialog]) {
    const number = host.querySelector('.page-steps input');
    const restore = () => { number.value = String(position + 1); };
    numberField(number, (value) => {
      if (value !== position + 1 && value >= 1 && value <= pages.length) show(value - 1);
      else restore();
    }, restore);
    for (const btn of host.querySelectorAll('[data-step]')) {
      btn.onclick = () => show(position + Number(btn.dataset.step));
    }
    host.addEventListener('keydown', (event) => {
      if (event.defaultPrevented || event.target.matches('input') || event.altKey || event.metaKey || event.ctrlKey) return;
      const changes = { Home: 0, End: pages.length - 1 };
      if (host === shelf) {
        changes.ArrowLeft = position - 1;
        changes.ArrowRight = position + 1;
      }
      if (Object.hasOwn(changes, event.key)) {
        event.preventDefault();
        show(changes[event.key]);
      }
    });
  }
  dialog.addEventListener('close', () => {
    revision++;
    pageImage.removeAttribute('src');
    releaseVector();
  });
  shelf.querySelector('.paper-open').onclick = openPage;
  shelf.querySelector('.paper-enlarge').onclick = openPage;
  let start;
  cover.addEventListener('touchstart', (e) => {
    start = e.touches.length === 1 ? e.touches[0] : null;
  }, { passive: true });
  cover.addEventListener('touchcancel', () => { start = null; });
  cover.addEventListener('touchend', (e) => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.clientX;
    const dy = e.changedTouches[0].clientY - start.clientY;
    if (Math.abs(dx) > Math.max(55, 2 * Math.abs(dy))) {
      if (e.cancelable) e.preventDefault();
      show(position + (dx > 0 ? -1 : 1));
    }
    start = null;
  }, { passive: false });
  shelf.hidden = false;
  show(0);
})();
