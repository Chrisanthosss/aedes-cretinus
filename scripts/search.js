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
