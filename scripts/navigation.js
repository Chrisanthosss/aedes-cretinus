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
