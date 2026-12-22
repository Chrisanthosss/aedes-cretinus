const viewer = $('#viewer'),
  frame = $('#frame'),
  large = $('img', frame);
let items, at;
$('.tools', viewer).insertAdjacentHTML('beforeend', zoomTools('image'));
const photoZoom = attachZoom(viewer, frame, (delta) => display(at + delta));
let activeImage = large;
const plateSwitch = $('.annotation-switch');
const viewerSwitch = $('#viewer-marks');
function updateMarks(visible) {
  $('#panels')?.classList.toggle('no-indicators', !visible);
  frame.classList.toggle('no-indicators', !visible);
  for (const control of [plateSwitch, viewerSwitch].filter(Boolean)) {
    control.setAttribute('aria-pressed', String(visible));
    control.textContent = visible ? 'Hide marks' : 'Show marks';
  }
}
for (const control of [plateSwitch, viewerSwitch].filter(Boolean)) {
  control.onclick = () => updateMarks(control.getAttribute('aria-pressed') !== 'true');
}
function description(button) {
  return button.dataset.alt || $('img', button)?.alt || '';
}
function display(i) {
  at = (i + items.length) % items.length;
  const btn = items[at];
  const seq = btn.closest('.sequence');
  if (seq?.selectPhoto) seq.selectPhoto(at);
  const plate = $('.study-window', btn);
  if (activeImage !== large) activeImage.remove();
  activeImage = large;
  large.hidden = Boolean(plate);
  viewerSwitch.hidden = !plate?.querySelector('.indicator');
  if (plate) {
    activeImage = plate.cloneNode(true);
    activeImage.removeAttribute('aria-hidden');
    activeImage.setAttribute('role', 'img');
    activeImage.setAttribute('aria-label', description(btn));
    frame.append(activeImage);
  } else {
    // Show the loaded web rendition while the original is decoded.
    const original = media[btn.dataset.image];
    const preview = $('img', btn)?.currentSrc;
    if (webRoutes && preview && preview !== new URL(original, document.baseURI).href) {
      large.src = preview;
      const full = new Image();
      full.decoding = 'async';
      const position = at;
      const batch = items;
      full.onload = () => {
        if (viewer.open && at === position && batch === items && activeImage === large)
          large.src = original;
      };
      full.src = original;
    } else large.src = original;
    large.alt = description(btn);
  }
  const figure = btn.closest('figure');
  const caption = $('figcaption', figure)?.textContent || '';
  const number = caption.match(/^(?:Figure|Plate) [0-9]+[.][0-9]+[A-Z]?/u)?.[0];
  const detail =
    $('.subcap', btn.parentElement)?.textContent || (btn.closest('.duo') ? large.alt : '');
  const fallback = plate ? [description(btn), btn.dataset.credit] : [detail, caption];
  $('#legend').textContent = btn.dataset.legend
    ? [number, btn.dataset.legend].filter(Boolean).join(' · ')
    : fallback.filter(Boolean).join(' · ');
  $('#counter').textContent = at + 1 + ' / ' + items.length;
  $('#prev').hidden = $('#next').hidden = items.length < 2;
  if (plate) {
    const bounds = activeImage.viewBox.baseVal;
    photoZoom.mount(activeImage, bounds.width / bounds.height);
  } else {
    const source = $('img', btn);
    const aspect = Number(source?.getAttribute('width')) / Number(source?.getAttribute('height'));
    photoZoom.mount(large, aspect || 1);
    large.onload = () => {
      if (viewer.open && activeImage === large && large.naturalWidth)
        photoZoom.mount(large, large.naturalWidth / large.naturalHeight, true);
    };
  }
}
all('.view').forEach((button) => {
  button.setAttribute('aria-label', 'Enlarge image. ' + description(button));
  button.onclick = () => {
    const sequence = button.closest('.sequence');
    const unit = button.closest('.comparison-set');
    items = unit
      ? all('.comparison-set .view', chapter)
      : sequence
        ? all('.view', sequence)
        : all('.view', chapter).filter((x) => !x.closest('.sequence'));
    const albumRoot = $('#archive') || $('#related-photos')?.content;
    if (items.length === 1 && albumRoot) {
      const album = all('.view', albumRoot);
      const linked = album.findIndex((item) => item.dataset.image === button.dataset.image);
      if (linked >= 0) {
        album[linked] = button;
        items = album;
      }
    }
    viewer.showModal();
    display(items.indexOf(button));
    photoZoom.close.focus({ preventScroll: true });
  };
});
$('#prev').onclick = () => display(at - 1);
$('#next').onclick = () => display(at + 1);
viewer.onclose = () => {
  if (activeImage !== large) activeImage.remove();
  activeImage = large;
  large.hidden = false;
  large.removeAttribute('src');
  if (items?.[at]?.closest('.sequence') && items[at].closest('article') === chapter)
    items[at].focus({ preventScroll: true });
};
document.addEventListener('keydown', (e) => {
  if (!viewer.open && !find.open) {
    if (
      e.key === '/' &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !e.target?.closest('input,textarea,select,dialog,form')
    ) {
      e.preventDefault();
      openSearch();
    }
    if (e.key === 'Escape' && document.body.classList.contains('open')) {
      menu(false);
      $('#menu').focus({ preventScroll: true });
    }
  }
});
all('.sequence').forEach((seq) => {
  const slides = all('.slide', seq),
    tabs = all('.thumbs button', seq);
  let index = 0,
    swipe = null,
    ready = false;
  const controls = $('.slide-control', seq);
  const [back, next] = all('button', controls);
  const number = (n) => String(n).padStart(2, '0');
  function show(i) {
    index = (i + slides.length) % slides.length;
    slides.forEach((slide, j) => {
      slide.hidden = j !== index;
      if (j === index && ready) {
        const current = $('img', slide);
        if (current && current.hasAttribute('src')) current.loading = 'eager';
      }
      tabs[j].setAttribute('aria-pressed', String(index === j));
      tabs[j].classList.toggle('selected', index === j);
    });
    $('.current-count', controls).textContent = number(index + 1);
    $('.meter-fill', controls).style.width = ((index + 1) * 100) / slides.length + '%';
    $('.announcement', seq).textContent =
      'Photograph ' +
      (index + 1) +
      ' of ' +
      slides.length +
      '. ' +
      $('.subcap', slides[index]).textContent;
  }
  seq.selectPhoto = show;
  tabs.forEach((b, i) => (b.onclick = () => show(i)));
  back.onclick = () => show(index - 1);
  next.onclick = () => show(index + 1);
  seq.onkeydown = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || !['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
    e.preventDefault();
    show(index + (e.key === 'ArrowRight' ? 1 : -1));
    if (e.target !== back && e.target !== next) {
      const onThumb = e.target?.closest('.thumbs');
      (onThumb ? tabs[index] : $('.view', slides[index])).focus({ preventScroll: true });
    }
  };
  const plate = $('.slides', seq);
  plate.ontouchstart = (e) => {
    swipe = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null;
  };
  plate.ontouchcancel = () => {
    swipe = null;
  };
  plate.ontouchend = (e) => {
    if (!swipe || e.touches?.length) return;
    const dx = e.changedTouches[0].clientX - swipe[0],
      dy = e.changedTouches[0].clientY - swipe[1];
    swipe = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (e.cancelable) e.preventDefault();
      show(index + (dx < 0 ? 1 : -1));
    }
  };
  show(0);
  ready = true;
});
for (const slider of all('.wipe input')) {
  slider.oninput = () => slider.closest('.wipe').style.setProperty('--pct', slider.value + '%');
}
