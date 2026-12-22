/* One set of controls for the journal pages, photographs and vector diagrams.
 * All percentages are relative to the complete image fitted to the reading area.
 */
const readerIcon = (name) => {
  const paths = {
    minus: 'M5 12h14', plus: 'M5 12h14 M12 5v14', close: 'M6 6l12 12M6 18L18 6',
    left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7',
    fit: 'M8 4H4v4 M16 4h4v4 M8 20H4v-4 M16 20h4v-4 M9 8h6v8H9z',
    width: 'M3 5v14 M21 5v14 M6 12h12 M9 9l-3 3 3 3 M15 9l3 3-3 3',
    expand: 'M4 10V4h6 M20 14v6h-6 M4 4l6 6 M20 20l-6-6',
    file: 'M6 3h8l5 5v13H5V3h1 M14 3v6h5 M9 13h6 M9 17h4',
  };
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    paths[name] + '"/></svg>';
};

function zoomTools(kind) {
  const photo = kind === 'image';
  const btn = (icon, label, attrs) =>
    '<button type="button" aria-label="' + label + '" title="' + label + '" ' + attrs +
    '>' + readerIcon(icon) + '</button>';
  return '<div class="zoom-set" role="group" aria-label="Magnification">' +
    btn('minus', 'Zoom out', 'data-scale="-1"' + (photo ? ' id="out"' : '')) +
    '<label class="zoom-value"><input type="text" inputmode="numeric" maxlength="3" ' +
    'aria-label="Zoom percentage relative to fit" title="Enter zoom from 100 to 800 percent" value="100">%</label>' +
    btn('plus', 'Zoom in', 'data-scale="1"' + (photo ? ' id="in"' : '')) +
    '</div><div class="fit-set">' +
    btn('fit', 'Fit ' + kind, 'class="paper-fit"' + (photo ? ' id="fit"' : '')) +
    btn('width', 'Fit width', 'class="reader-width"') + '</div>' +
    btn('close', 'Close ' + kind, 'class="paper-close"');
}

// Only commit a typed value on Enter or blur. An empty field restores the current value.
function numberField(field, commit, restore) {
  field.addEventListener('focus', () => field.select());
  field.addEventListener('click', () => field.select());
  field.addEventListener('blur', () => {
    if (/^\d+$/.test(field.value)) commit(Number(field.value));
    else restore();
  });
  field.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape') restore();
      const scope = field.closest('dialog, .paper-shelf');
      const target = scope?.querySelector('.zoom-pane, .paper-open');
      if (target) target.focus({ preventScroll: true });
      else field.blur();
    }
  });
}

function attachZoom(dialog, pane, stepPage) {
  dialog.classList.add('reader-window');
  pane.classList.add('zoom-pane');
  const box = dialog.querySelector('.zoom-value input');
  const less = dialog.querySelector('[data-scale="-1"]');
  const more = dialog.querySelector('[data-scale="1"]');
  const fit = dialog.querySelector('.paper-fit');
  const width = dialog.querySelector('.reader-width');
  const close = dialog.querySelector('.paper-close');
  const pointers = new Map();
  let item, ratio, percent = 100, fitWide = false, drag, pinch;
  const readout = () => { box.value = String(percent); };
  const measure = () => {
    const w = Math.max(1, pane.clientWidth - 24);
    const h = Math.max(1, pane.clientHeight - 24);
    return { fitted: Math.min(w, h * ratio), width: w };
  };

  function size(value, anchor, dest, mode = false) {
    if (!dialog.open || !item) return;
    fitWide = mode;
    const { fitted, width: available } = measure();
    percent = Math.max(100, Math.min(800, Math.round(fitWide ? available / fitted * 100 : value)));
    const pixels = fitWide ? Math.min(available, fitted * 8) : fitted * percent / 100;
    item.style.width = pixels + 'px';
    item.style.height = pixels / ratio + 'px';
    item.style.marginLeft = item.style.marginTop = 'auto';
    if (anchor && !fitWide && percent > 100) {
      // With spare room on either axis there is no scroll offset to adjust.
      // Move the image within that space, clamping the edges to the frame.
      const bounds = pane.getBoundingClientRect();
      const spareX = pane.clientWidth - 24 - pixels;
      const spareY = pane.clientHeight - 24 - pixels / ratio;
      if (spareX > 0) {
        const x = dest.x - bounds.left - 12 - anchor.x * pixels;
        item.style.marginLeft = Math.min(spareX, Math.max(0, x)) + 'px';
      }
      if (spareY > 0) {
        const y = dest.y - bounds.top - 12 - anchor.y * pixels / ratio;
        item.style.marginTop = Math.min(spareY, Math.max(0, y)) + 'px';
      }
      // Preserve the actual point on the media, including letterboxing on either axis.
      const rect = item.getBoundingClientRect();
      pane.scrollLeft += rect.left + rect.width * anchor.x - dest.x;
      pane.scrollTop += rect.top + rect.height * anchor.y - dest.y;
    }
    pane.classList.toggle('is-zoomed', percent > 100);
    less.disabled = percent === 100;
    more.disabled = percent === 800;
    fit.setAttribute('aria-pressed', String(percent === 100 && !fitWide));
    width.setAttribute('aria-pressed', String(fitWide));
    readout();
  }
  function centre() {
    const rect = pane.getBoundingClientRect();
    return { x: rect.left + pane.clientWidth / 2, y: rect.top + pane.clientHeight / 2 };
  }
  function fraction(point) {
    const rect = item.getBoundingClientRect();
    const clamp = (n) => Math.min(1, Math.max(0, n));
    return { x: clamp((point.x - rect.left) / rect.width), y: clamp((point.y - rect.top) / rect.height) };
  }
  function set(value, point = centre(), wide = false) {
    if (item && dialog.open) size(value, fraction(point), point, wide);
  }
  function mount(media, aspect, keep = false) {
    item = media;
    ratio = aspect || 1;
    item.draggable = false;
    size(keep ? percent : 100, null, null, keep && fitWide);
    pane.scrollTo((pane.scrollWidth - pane.clientWidth) / 2, 0);
  }
  function step(direction) {
    set(percent + direction * 10);
  }
  numberField(box, (n) => { if (n !== percent) set(n); else readout(); }, readout);
  less.onclick = () => step(-1);
  more.onclick = () => step(1);
  fit.onclick = () => set(100);
  function fitWidth() {
    const startAtTop = percent === 100;
    set(100, centre(), true);
    if (startAtTop) pane.scrollTop = 0;
  }
  width.onclick = fitWidth;
  close.onclick = () => dialog.close();
  document.addEventListener('keydown', (event) => {
    if (!dialog.open || event.defaultPrevented) return;
    if (event.target.matches('input') || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key;
    if (key === '+' || key === '=') step(1);
    else if (key === '-') step(-1);
    else if (key === '0') set(100);
    else if (key.toLowerCase() === 'w') fitWidth();
    else if (stepPage && (key === 'ArrowLeft' || key === 'ArrowRight')) stepPage(key === 'ArrowLeft' ? -1 : 1);
    else return;
    event.preventDefault();
    event.stopPropagation();
  });
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    item = drag = pinch = null;
    pointers.clear();
    pane.classList.remove('dragging');
  });
  pane.addEventListener('wheel', (e) => {
    if ((!e.ctrlKey && !e.metaKey) || !item) return;
    e.preventDefault();
    const delta = e.deltaY * (e.deltaMode ? 16 : 1);
    set(percent * Math.exp(-delta * 0.003), { x: e.clientX, y: e.clientY });
  }, { passive: false });

  const point = (e) => ({ x: e.clientX, y: e.clientY });
  function gesture() {
    const [a, b] = Array.from(pointers.values());
    return {
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
    };
  }
  pane.addEventListener('pointerdown', (event) => {
    if (!item || event.button !== 0 || !item.contains(event.target)) return;
    event.preventDefault();
    pane.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, point(event));
    if (pointers.size === 1) {
      drag = { start: point(event), left: pane.scrollLeft, top: pane.scrollTop, moved: false };
    } else if (pointers.size === 2) {
      drag = null;
      const { mid, distance } = gesture();
      pinch = { anchor: fraction(mid), distance, initial: percent };
    }
  });
  pane.addEventListener('pointermove', (event) => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, point(event));
    if (pinch && pointers.size === 2) {
      const { mid, distance } = gesture();
      size(pinch.initial * distance / pinch.distance, pinch.anchor, mid);
    } else if (drag && pointers.size === 1) {
      const dx = event.clientX - drag.start.x;
      const dy = event.clientY - drag.start.y;
      if (Math.hypot(dx, dy) > 5) drag.moved = true;
      if (drag.moved && percent > 100) {
        pane.classList.add('dragging');
        pane.scrollTo(drag.left - dx, drag.top - dy);
      }
    }
  });
  function finish(event) {
    if (!pointers.delete(event.pointerId)) return;
    pane.classList.remove('dragging');
    if (event.type === 'pointerup' && drag) {
      const x = event.clientX - drag.start.x;
      const y = event.clientY - drag.start.y;
      if (!drag.moved && Math.hypot(x, y) <= 5) set(percent === 100 ? 225 : 100, point(event));
      else if (stepPage && percent === 100 && Math.abs(x) > Math.max(50, Math.abs(y) * 1.6))
        stepPage(x > 0 ? -1 : 1);
    }
    pinch = drag = null;
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) pane.addEventListener(name, finish);
  const refresh = () => {
    if (item && dialog.open) set(percent, centre(), fitWide);
  };
  if (window.ResizeObserver) new ResizeObserver(refresh).observe(pane);
  else window.addEventListener('resize', refresh);
  return { mount, close };
}
