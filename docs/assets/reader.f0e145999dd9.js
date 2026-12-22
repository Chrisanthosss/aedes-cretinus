const $ = (s, root = document) => root.querySelector(s);
const all = (s, root = document) => Array.from(root.querySelectorAll(s));
const media = JSON.parse($('#media').textContent);
// The portable file routes in place. The hosted version uses ordinary page links.
const webRoutes = window.bookRoutes || null;
const chapters = all('article');
const indexLinks = all('#index a');
const mobile = matchMedia('(max-width:800px)');
let chapter, headings, onPage, activeHeading;
let framePending = false,
  positionsDirty = true;
let headingPositions = [],
  yearPositions = [];
const anchorOf = (link) => (link.dataset.anchor ? '#' + link.dataset.anchor : link.hash);

// Geometry changes on resize, font swaps or an expanded passage.
// During scrolling we only compare document offsets, once per frame.
function measureHeadings() {
  const offset = window.scrollY;
  headingPositions = headings.map((el) => el.getBoundingClientRect().top + offset);
  yearPositions = railPoints.map(([el]) => el.getBoundingClientRect().top + offset);
  positionsDirty = false;
}
function scheduleReading() {
  if (framePending) return;
  framePending = true;
  requestAnimationFrame(() => {
    framePending = false;
    syncReadingLocation();
  });
}
function invalidateReading() {
  positionsDirty = true;
  scheduleReading();
}

// Keep the desktop preference separate from the temporary phone drawer.
const railButton = $('#sidebar-toggle');
const railKey = 'aedes-cretinus:sidebar-collapsed';
let railHidden = false;
try {
  railHidden = localStorage.getItem(railKey) === '1';
} catch {}

function updateRail() {
  const hidden = railHidden && !mobile.matches;
  document.body.classList.toggle('rail-hidden', hidden);
  const label = hidden ? 'Show contents' : 'Hide contents';
  railButton.setAttribute('aria-expanded', String(!hidden));
  railButton.setAttribute('aria-label', label);
  railButton.title = label;
}
function setSidebar(visible, remember = true) {
  if (mobile.matches) {
    menu(visible);
    return;
  }
  // Retain the reader's place when reflow changes the heights of earlier paragraphs.
  const visibleBlock =
    chapter && Array.from(chapter.children).find((el) => el.getBoundingClientRect().bottom > 25);
  const oldTop = visibleBlock?.getBoundingClientRect().top;
  railHidden = !visible;
  updateRail();
  if (remember) {
    try {
      localStorage.setItem(railKey, railHidden ? '1' : '0');
    } catch {}
  }
  if (visibleBlock) window.scrollBy(0, visibleBlock.getBoundingClientRect().top - oldTop);
  if (visible) revealCurrentLink();
}
railButton.onclick = () => setSidebar(railHidden, !window.frameElement);
updateRail();

function menu(open) {
  const shown = mobile.matches && open;
  document.body.classList.toggle('open', shown);
  $('#menu').setAttribute('aria-expanded', String(shown));
  $('#menu-label').textContent = shown ? 'Close' : 'Contents';
  $('main').inert = shown;
  if (shown) {
    revealCurrentLink();
    $('#index a[aria-current]')?.focus({ preventScroll: true });
  }
}
$('#menu').onclick = () => menu(!document.body.classList.contains('open'));
$('#shade').onclick = () => {
  menu(false);
  $('#menu').focus({ preventScroll: true });
};
mobile.onchange = () => {
  menu(false);
  updateRail();
  revealCurrentLink();
};

// Tablet and phone share chapter 4's year links in the existing outline drawer.
function syncPhoneYears(page, outline) {
  if (!outline || page.id !== 'seasonal-ecology') return;
  const label = outline.closest('details').querySelector('summary');
  label.textContent = 'Years in this chapter';
  outline.id = 'phone-years';
  outline.setAttribute('aria-label', 'Years in this chapter');
  outline.replaceChildren(
    ...railPoints.map((point) => {
      const twin = point[1].cloneNode(true);
      point[2] = twin;
      return twin;
    }),
  );
}
// The year rail is attached only while chapter 4 is open.
// The undated items follow the rail without markers.
const yearPoints = [
  ['baseline', '2000–2002', 'Attica baseline'],
  ['baseline-3', 'September 2008', 'First record of Ae. albopictus'],
  ['year-2009', '2009', 'East · August to December'],
  ['year-2010', '2010', 'East · Filothei and Psychiko'],
  ['coexistence-2', '2011', 'East and Chalandri'],
  ['decline', '2014–2018', 'LIFE CONOPS survey'],
  ['decline-2', '2020–2023', 'Recent records in Attica'],
  ['observations', 'Unpublished observations', ''],
  ['refs-3', 'References', ''],
];
let railPoints = [],
  previousYear = -1;
function setYearRail(page) {
  const area = $('.margin'),
    title = $('strong', area),
    original = $('#local');
  const show = page.id === 'seasonal-ecology';
  area.classList.toggle('has-years', show);
  title.textContent = show ? 'Years in this chapter' : 'Table of contents';
  original.hidden = show;
  $('#year-rail')?.remove();
  railPoints = [];
  previousYear = -1;
  if (!show) return;
  const track = document.createElement('nav');
  track.id = 'year-rail';
  track.setAttribute('aria-label', 'Years in this chapter');
  for (const [id, year, caption] of yearPoints) {
    const link = document.createElement('a');
    link.href = '#' + id;
    link.className = caption ? 'dated' : 'undated';
    const date = document.createElement('b');
    date.textContent = year;
    link.append(date);
    if (caption) {
      const text = document.createElement('span');
      text.textContent = caption;
      link.append(text);
    }
    track.append(link);
    railPoints.push([document.getElementById(id), link]);
  }
  area.append(track);
}
function updateYearRail() {
  if (!railPoints.length) return;
  let active = 0;
  yearPositions.forEach((y, i) => {
    if (y <= scrollY + Math.max(112, innerHeight * 0.19)) active = i;
  });
  if (scrollY + innerHeight >= document.documentElement.scrollHeight - 3)
    active = railPoints.length - 1;
  if (active === previousYear) return;
  previousYear = active;
  railPoints.forEach(([, primary, twin], i) => {
    for (const link of [primary, twin].filter(Boolean)) {
      link.classList.toggle('past', i < active);
      if (i === active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  });
  const el = railPoints[active][1],
    track = el.parentElement;
  const top = el.getBoundingClientRect().top - track.getBoundingClientRect().top;
  if (track.clientHeight && (top < 0 || top + el.offsetHeight > track.clientHeight))
    track.scrollTop += top - 0.32 * track.clientHeight;
}

const bookGroups = all('.chapter-group');
function syncChapter() {
  const showArchive = chapter.id === 'archive';
  $('#archive-sections').hidden = !showArchive;
  $('#index .standalone-archive > a').setAttribute('aria-expanded', String(showArchive));
  for (const entry of bookGroups) {
    const active = anchorOf($('.nav-title a', entry)) === '#' + chapter.id;
    $('.unit-list', entry).hidden = !active;
    entry.classList.toggle('current', active);
  }
}
function revealCurrentLink() {
  if (mobile.matches ? !document.body.classList.contains('open') : railHidden) return;
  const target = $('#index a[aria-current]');
  if (!target) return;
  const nav = $('#index');
  const gap = target.getBoundingClientRect().top - nav.getBoundingClientRect().top;
  if (gap < 0 || gap > nav.clientHeight - 45) nav.scrollTop += gap - nav.clientHeight / 3;
}
// A heading may cite a source. The outline always points to the heading
// itself. Keep italics and chapter numbers without nesting links or IDs.
function outlineLink(heading) {
  const link = document.createElement('a');
  link.href = '#' + heading.id;
  const copy = heading.cloneNode(true);
  for (const anchor of all('a', copy)) anchor.replaceWith(...anchor.childNodes);
  for (const child of all('[id]', copy)) child.removeAttribute('id');
  link.append(...copy.childNodes);
  if (heading.matches('h3')) link.classList.add('sub');
  return link;
}
function route(hash) {
  if (hash?.type === 'hashchange' && !location.hash && webRoutes) {
    invalidateReading();
    return;
  }
  if (typeof hash !== 'string' && location.hash === '#table-list') hash = '#subject-index';
  menu(false);
  const id = (typeof hash === 'string' ? hash : location.hash).slice(1);
  if (id === 'book-main' && chapter) {
    $('main').focus({ preventScroll: true });
    return;
  }
  const target = document.getElementById(id);
  if (!target && webRoutes && Object.prototype.hasOwnProperty.call(webRoutes, id)) {
    // Honour bookmarks from older single-file editions.
    location.replace(webRoutes[id] + '#' + encodeURIComponent(id));
    return;
  }
  chapter = target?.closest('article') || chapters[0];
  syncChapter();
  chapters.forEach((a) => (a.hidden = a !== chapter));
  if (!webRoutes)
    document.title =
      chapter.id === 'preface'
        ? 'Aedes cretinus in Greece'
        : $('h1', chapter).textContent + ' · Aedes cretinus';
  if (!webRoutes)
    for (const img of all('[data-src]', chapter)) {
      if (img.localName === 'image') {
        // SVG viewports share the high-resolution photograph with the archive.
        if (!img.hasAttribute('href')) img.setAttribute('href', media[img.dataset.src]);
      } else if (!img.hasAttribute('src')) {
        if (!img.hasAttribute('loading')) img.loading = 'lazy';
        img.decoding = 'async';
        img.src = media[img.dataset.src];
      }
    }
  headings = all('h2,h3[id]', chapter);
  let group = '';
  onPage = headings.map((h) => {
    const a = outlineLink(h);
    if (h.matches('h2')) group = h.id;
    a.dataset.group = group;
    return a;
  });
  $('#local').replaceChildren(...onPage);
  setYearRail(chapter);
  $('.margin').hidden = chapter.id === 'my-hypotheses' || onPage.length === 0;
  const inlineContents = $('.phone-outline nav', chapter);
  if (inlineContents) {
    inlineContents.replaceChildren(...headings.map(outlineLink));
    inlineContents.closest('details').open = false;
  }
  syncPhoneYears(chapter, inlineContents);
  activeHeading = -2;
  positionsDirty = true;
  if (target || typeof hash === 'string') chapter.focus({ preventScroll: true });
  if (target && target !== chapter) {
    const block = target.closest('details');
    if (block) block.open = true;
    target.scrollIntoView({ block: 'start' });
  } else if (!webRoutes || chapter === target) window.scrollTo(0, 0);
  syncReadingLocation();
  revealCurrentLink();
}
function syncReadingLocation() {
  if (!headings) return;
  if (positionsDirty) measureHeadings();
  updateYearRail();
  const top = window.scrollY;
  const max = document.documentElement.scrollHeight - innerHeight;
  let idx = -1;
  for (let i = 0; i < headingPositions.length && headingPositions[i] < top + 105; i++) idx = i;
  if (top >= max - 2 && top > 0) idx = headings.length - 1;
  if (!headings || idx === activeHeading) return;
  activeHeading = idx;
  const group = onPage[Math.max(0, idx)]?.dataset.group;
  onPage.forEach((a, i) => {
    a.hidden = a.classList.contains('sub') && a.dataset.group !== group;
    a.classList.toggle('active', i === idx);
    if (i === idx) a.setAttribute('aria-current', 'location');
    else a.removeAttribute('aria-current');
  });
  const exact =
    chapter.id === 'archive' &&
    idx >= 0 &&
    indexLinks.find((a) => anchorOf(a) === '#' + headings[idx].id);
  const current =
    exact ||
    (idx >= 0 && indexLinks.find((a) => anchorOf(a) === '#' + group)) ||
    indexLinks.find(
      (a) => anchorOf(a) === '#' + (chapter.id === 'references' ? 'works' : chapter.id),
    );
  for (const a of indexLinks) {
    if (a === current) a.setAttribute('aria-current', 'location');
    else a.removeAttribute('aria-current');
  }
  if (!mobile.matches) revealCurrentLink();
  if (idx >= 0) {
    if (chapter.id === 'seasonal-ecology' || chapter.id === 'my-hypotheses') return;
    const nav = $('#local');
    const y = onPage[idx].getBoundingClientRect().top - nav.getBoundingClientRect().top;
    if (y < 0 || y > nav.clientHeight - 36) nav.scrollTop += y - nav.clientHeight / 2;
  }
}
if (!webRoutes) history.scrollRestoration = 'manual';
window.addEventListener('hashchange', route);
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  menu(false);
  if (a.hash === '#book-main') return;
  if (a.hash === location.hash) {
    e.preventDefault();
    route();
  }
});

// Subtopics link to the original heading or table. Target IDs never depend on the layout.
(() => {
  const box = document.getElementById('topic-directory');
  if (!box) return;
  const controls = Array.from(box.querySelectorAll('button[aria-controls]'));
  const bulk = box.querySelector('.fold-topics');
  function toggle(button, show) {
    button.setAttribute('aria-expanded', String(show));
    document.getElementById(button.getAttribute('aria-controls')).hidden = !show;
  }
  function updateLabel() {
    const expanded = controls.every((b) => b.getAttribute('aria-expanded') === 'true');
    bulk.textContent = expanded ? 'Collapse all' : 'Expand all';
  }
  for (const button of controls) {
    button.addEventListener('click', () => {
      toggle(button, button.getAttribute('aria-expanded') !== 'true');
      updateLabel();
    });
  }
  bulk.addEventListener('click', () => {
    const show = controls.some((b) => b.getAttribute('aria-expanded') !== 'true');
    controls.forEach((button) => toggle(button, show));
    updateLabel();
  });
  updateLabel();
})();

;
// The network index is requested only on demand. A local fallback works for
// the standalone HTML and keeps the open chapter searchable during outages.
const find = $('#search'),
  field = $('input', find),
  results = $('#results');
const resultStatus = $('#search-status');
let records = null,
  remoteIndex = false,
  pending = null,
  inputTimer;
let maximum = 20;
const normalizeQuery = (value) =>
  String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
function prepareRows(rows) {
  return rows.map(({ id, heading, text }) => ({
    id,
    heading,
    text,
    head: normalizeQuery(heading),
    body: normalizeQuery(text),
  }));
}
function fromChapter() {
  const rows = [];
  for (const page of chapters) {
    let row;
    const elements = Array.from(page.children).flatMap((el) => {
      if (el.classList.contains('opening')) return [...el.children];
      // The optional Welcome counter wraps the Abstract heading on small screens.
      if (el.classList.contains('ac08-intro')) return [...el.querySelectorAll(':scope > h2')];
      return [el];
    });
    for (const item of elements) {
      if (item.matches('h1,h2,h3')) {
        row = { id: item.id || page.id, heading: item.textContent, text: '' };
        rows.push(row);
      } else if (item.id === 'table-1') {
        for (const tr of all('tbody tr[id]:not(.period-row)', item)) {
          const [date, place, entry] = Array.from(tr.cells, (c) => c.textContent.trim());
          rows.push({ id: tr.id, heading: date + ' · ' + place, text: entry });
        }
      } else if (item.matches('.ref[id]')) {
        rows.push({
          id: item.id,
          heading: 'References · ' + item.textContent.split('(')[0].slice(0, 65),
          text: item.textContent,
        });
      } else if (row && !item.matches('footer,.sources,.list,.rights35,form'))
        row.text += ' ' + item.textContent;
    }
  }
  return prepareRows(rows);
}
function rankMatches(rows, query) {
  const words = query.split(' ').filter(Boolean);
  const matches = [];
  for (const row of rows) {
    if (!words.every((w) => row.head.includes(w) || row.body.includes(w))) continue;
    const score =
      row.head === query
        ? 0
        : row.head.includes(query)
          ? 1
          : words.every((w) => row.head.includes(w))
            ? 2
            : row.body.includes(query)
              ? 3
              : 4;
    matches.push({ row, score });
  }
  return matches.sort((a, b) => a.score - b.score);
}
function search() {
  results.replaceChildren();
  const query = normalizeQuery(field.value);
  const hint = pending
    ? 'Loading full index… '
    : webRoutes && !remoteIndex
      ? 'Showing this chapter only. '
      : '';
  if (!query) {
    resultStatus.textContent = hint + 'Search by species, place, author or year.';
    return;
  }
  const found = rankMatches(records || [], query);
  resultStatus.textContent =
    hint +
    (found.length
      ? found.length + ' match' + (found.length === 1 ? '' : 'es')
      : 'No matches. Try a place or surname.');
  const fragment = document.createDocumentFragment();
  for (const { row } of found.slice(0, maximum)) {
    const a = document.createElement('a'),
      small = document.createElement('small');
    a.href = (webRoutes?.[row.id] || '') + '#' + encodeURIComponent(row.id);
    a.textContent = row.heading;
    const start = Math.max(0, row.body.indexOf(query.split(' ')[0]) - 45);
    small.textContent =
      (start ? '…' : '') +
      row.text.slice(start, start + 148) +
      (row.text.length > start + 148 ? '…' : '');
    if (row.text) a.append(small);
    fragment.append(a);
  }
  if (found.length > maximum) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Show more results';
    button.onclick = () => {
      const first = maximum;
      maximum += 20;
      search();
      results.children[first]?.focus();
    };
    fragment.append(button);
  }
  results.append(fragment);
}
async function loadIndex() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(window.bookIndexURL, { signal: controller.signal });
    if (!response.ok) throw Error('Search index unavailable');
    const data = await response.json();
    if (!Array.isArray(data) || !data.length) throw Error('Invalid search index');
    records = prepareRows(data);
    remoteIndex = true;
  } catch {
    /* The current chapter is still usable. Retry on the next open. */
  } finally {
    clearTimeout(timeout);
  }
}
function openSearch() {
  menu(false);
  if (!find.open) find.showModal();
  field.focus();
  field.select();
  maximum = 20;
  if (!records) records = fromChapter();
  if (webRoutes && !remoteIndex && !pending && location.protocol !== 'file:') {
    pending = loadIndex().finally(() => {
      pending = null;
      if (find.open) search();
    });
  }
  search();
}
field.oninput = () => {
  clearTimeout(inputTimer);
  maximum = 20;
  inputTimer = setTimeout(search, 85);
};
field.onkeydown = async (e) => {
  // Native search fields may consume Escape just to clear the query.
  if (e.key === 'Escape' && !e.isComposing) {
    e.preventDefault();
    clearTimeout(inputTimer);
    find.close();
    return;
  }
  if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault();
    clearTimeout(inputTimer);
    const query = field.value;
    if (pending) await pending;
    if (!find.open || field.value !== query) return;
    search();
    $('a', results)?.click();
  }
};
results.onclick = (e) => {
  if (e.target.closest('a')) find.close();
};
all('[data-close]').forEach((b) => (b.onclick = () => b.closest('dialog').close()));
for (const modal of all('dialog'))
  modal.onclick = (e) => {
    const box = modal.getBoundingClientRect();
    if (
      e.target === modal &&
      (e.clientX < box.left ||
        e.clientX > box.right ||
        e.clientY < box.top ||
        e.clientY > box.bottom)
    )
      modal.close();
  };

;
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

;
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

;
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

;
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
