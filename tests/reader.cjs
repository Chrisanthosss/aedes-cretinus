/* Logic tests with DOM fixtures. No browser, network or real form submission. */
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  vm = require('node:vm'),
  path = require('node:path');
process.chdir(path.join(__dirname, '..'));
const read = (f) => fs.readFileSync(f, 'utf8');
const readScript = (name) => read('scripts/' + name + '.js');
const webAssets = fs.readdirSync('docs/assets');
const asset = (name) => read('docs/assets/' + webAssets.find((f) => f.startsWith(name + '.')));
const execute = (source, ctx) => vm.runInNewContext(source, ctx);
function node(dataset = {}) {
  const children = [],
    cls = new Set();
  return {
    dataset,
    children,
    style: {
      setProperty(k, v) {
        this[k] = v;
      },
    },
    textContent: '',
    value: '',
    classList: {
      contains: (c) => cls.has(c),
      add: (c) => cls.add(c),
      toggle(c, flag) {
        flag ? cls.add(c) : cls.delete(c);
      },
    },
    addEventListener(name, fn) {
      this[name] = fn;
    },
    append(...a) {
      this.children.push(...a);
      a.forEach((k) => {
        k.parentElement = this;
      });
    },
    replaceChildren(...a) {
      this.children = a;
    },
    querySelector() {
      return this;
    },
    setAttribute(n, v) {
      this[n] = String(v);
    },
    removeAttribute(n) {
      delete this[n];
    },
    getAttribute(n) {
      return this[n];
    },
    getBoundingClientRect() {
      return { top: 0 };
    },
    click() {
      this.onclick?.();
    },
    cloneNode() {
      return node();
    },
    closest() {
      return this;
    },
    remove() {},
    focus() {},
    scrollIntoView() {},
    setCustomValidity(v) {
      this.valid = v;
    },
    showModal() {
      this.open = true;
    },
    close() {
      this.open = false;
    },
  };
}
function only(source, start, end) {
  const i = source.indexOf(start),
    j = source.indexOf(end, i + 1);
  assert(i >= 0 && j > i);
  return source.slice(i, j);
}
const nav = readScript('navigation'),
  photo = readScript('photographs');
const content = read('docs/seasonality-in-attica.html');
{
  const src = only(readScript('search'), 'const normalizeQuery', 'function search() {');
  const context = {};
  execute(src, context);
  const records = context.prepareRows(JSON.parse(asset('search-index')));
  const chapters = records.filter((row) => /^[1-8] /.test(row.head));
  assert.equal(chapters.length, 8);
  for (const chapter of chapters) {
    const title = chapter.head.slice(2);
    assert.notEqual(chapter.id, 'preface');
    assert.equal(context.rankMatches(records, title)[0].row.id, chapter.id, title);
  }
  for (const query of [
    'Kaplan',
    'Stiles 0.06%',
    'Chalandri 2011',
    'Turkiye',
    'Patsoula',
    'Belek',
    'Koliopoulos',
    'hydroperiod',
    'non-choice',
    'Aedes cretinus',
  ]) {
    const hits = context.rankMatches(records, query.toLowerCase());
    assert(hits.length > 0, query);
  }
  assert.equal(context.rankMatches(records, 'unmatchedtest1234567').length, 0);
  const routes = {};
  execute(asset('routes'), { window: routes });
  assert.equal(routes.bookRoutes['adult-identification'], 'identification.html');
}
{
  let q = [node(), node(), node()],
    all = node(),
    box = {};
  const rows = Array.from({ length: 12 }, (_, i) => {
    const e = node();
    e['aria-controls'] = 't' + i;
    e['aria-expanded'] = 'true';
    box['t' + i] = node();
    return e;
  });
  box['topic-directory'] = { querySelectorAll: () => rows, querySelector: () => all };
  execute(nav.slice(nav.indexOf('// Subtopics link')), {
    document: { getElementById: (id) => box[id] },
  });
  for (const row of rows) {
    row.click();
    assert.equal(box[row['aria-controls']].hidden, true);
    row.click();
  }
  all.click();
  assert(rows.every((r) => r['aria-expanded'] === 'false'));
  all.click();
  assert(rows.every((r) => r['aria-expanded'] === 'true'));
}
{
  const a = node(),
    local = node(),
    phone = node(),
    margin = node(),
    sections = node();
  let counters = 0,
    callbacks = [];
  const ctx = {
    document: {
      createElement: () => node(),
      documentElement: { scrollHeight: 9999 },
      getElementById(id) {
        assert(content.includes('id="' + id + '"'));
        let j = counters++;
        return {
          getBoundingClientRect() {
            return { top: 280 * j - ctx.scrollY };
          },
        };
      },
    },
    $: (s) => ({ '.margin': margin, '#local': local, '#archive-sections': sections })[s] || a,
    all: () => [],
    scrollY: 0,
    innerHeight: 750,
    window: null,
    requestAnimationFrame: (cb) => callbacks.push(cb),
    syncReadingLocation() {},
  };
  ctx.window = ctx;
  const src =
    only(nav, 'let chapter,', '// Keep the desktop') +
    only(nav, '// Tablet and phone', 'function revealCurrentLink()') +
    '\nheadings=[];';
  execute(src, ctx);
  for (let i = 0; i < 100; i++) ctx.scheduleReading();
  assert.equal(callbacks.length, 1);
  callbacks.shift()();
  execute(
    'chapter={id:"seasonal-ecology"};syncChapter();setYearRail(chapter);measureHeadings()',
    ctx,
  );
  ctx.syncPhoneYears({ id: 'seasonal-ecology' }, phone);
  assert.equal(phone.children.length, 9);
  assert.equal(sections.hidden, true);
  for (let i = 0; i < 9; i++) {
    ctx.scrollY = 280 * i;
    ctx.updateYearRail();
    for (const menu of [margin.children[0], phone]) {
      assert.equal(menu.children.filter((el) => el['aria-current']).length, 1);
      assert.equal(menu.children[i]['aria-current'], 'location');
    }
  }
  execute('chapter={id:"archive"};syncChapter();setYearRail(chapter)', ctx);
  assert.equal(local.hidden, false);
  assert.equal(sections.hidden, false);
}
{
  let actions = 0;
  const numbers = JSON.parse(read('content/chart-values.json'));
  const figures = Object.keys(numbers).map((chart) => node({ chart }));
  const groups = new Map();
  function $(key, root) {
    if (key === '#numbers') return { textContent: JSON.stringify(numbers) };
    if (!groups.has(root)) groups.set(root, {});
    return (groups.get(root)[key] ??= node());
  }
  execute(readScript('charts'), {
    $,
    all: (s, el) => (s === '.chart' ? figures : el.children),
    document: { createElement: () => node() },
  });
  for (const chart of figures) {
    const cfg = numbers[chart.dataset.chart],
      modes = $('.modes', chart),
      bars = $('.barset', chart);
    assert.equal(modes.children.length, cfg.modes.length);
    assert.equal(bars.children.length, cfg.labels.length);
    for (let m of modes.children) {
      m.click();
      assert.equal(m['aria-pressed'], 'true');
      for (let b of bars.children) {
        b.click();
        actions++;
        assert.equal(b['aria-pressed'], 'true');
        const fill = $('.fill', b).style;
        assert(parseFloat(fill.width) >= 0 && parseFloat(fill.width) <= 100);
        assert(!/NaN|undefined/.test($('.readout', chart).textContent));
      }
    }
  }
  console.log('Chart selections:', actions);
}
{
  const src = only(photo, "all('.sequence').forEach", 'for (const slider');
  for (const n of [2, 4, 5, 14]) {
    const slides = Array.from({ length: n }, () => node()),
      tabs = slides.map(() => node()),
      back = node(),
      next = node(),
      seq = node(),
      count = node();
    const ctx = {
      all: (s) =>
        s === '.sequence'
          ? [seq]
          : s === '.slide'
            ? slides
            : s === '.thumbs button'
              ? tabs
              : [back, next],
      $: (s) => (s === '.current-count' ? count : s === 'img' ? null : node()),
    };
    execute(src, ctx);
    back.click();
    assert.equal(count.textContent, String(n).padStart(2, '0'));
    next.click();
    assert.equal(count.textContent, '01');
    tabs.forEach((b, i) => {
      b.click();
      assert.equal(slides[i].hidden, false);
      assert.equal(slides.filter((a) => !a.hidden).length, 1);
    });
  }
}
{
  const form = node({ words: 300 }),
    msg = node(),
    submit = node(),
    status = node(),
    count = node();
  form.querySelectorAll = () => [msg];
  form.reportValidity = () => false;
  const els = {
    'feedback-form': form,
    'feedback-text': msg,
    'feedback-status': status,
    'submit-feedback': submit,
    'word-count': count,
  };
  execute(readScript('feedback'), { document: { getElementById: (id) => els[id] } });
  for (let n of [0, 1, 299, 300, 301, 325, 300]) {
    msg.value = ' δοκιμή\n'.repeat(n);
    form.input();
    assert.equal(+count.textContent, n);
    assert.equal(msg['aria-invalid'], String(n > 300));
  }
}
console.log(
  'Index, ranked search, navigation, scroll scheduling, photo sequences, chart modes and word limits passed.',
);
