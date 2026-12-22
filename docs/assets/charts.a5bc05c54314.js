const chartNumbers = JSON.parse($('#numbers').textContent);
// Shared scale for both mating comparisons. The female species defines each row.
const charts = {
  eastweeks: {
    ...chartNumbers.eastweeks,
    detail(i, m) {
      const val = this.values[m][i],
        peak = this.peaks[i];
      if (m === 0)
        return (
          this.labels[i] +
          ' · Thesis peak ' +
          val +
          '%.' +
          (i === 0 ? ' With mixed samples, July reaches 30%.' : ' Diagram 4 agrees (' + peak + ').')
        );
      return (
        this.labels[i] +
        ' (peak: ' +
        peak +
        ') · ' +
        val +
        '% (' +
        val / 10 +
        ' of 10 traps) including mixed samples.' +
        (i === 0 ? ' Week 30 combines 20% for Ae. cretinus alone and 10% for both species.' : '')
      );
    },
  },
  belekmonths: {
    ...chartNumbers.belekmonths,
    detail(i) {
      const n = this.values[0][i],
        total = this.totals[i];
      return (
        this.labels[i] +
        ' 1997 · ' +
        n +
        ' of ' +
        total.toLocaleString('en-US') +
        ' adults analysed were Ae. cretinus (' +
        this.values[1][i].toFixed(1) +
        '%). ' +
        (n
          ? 'This month accounted for ' +
            ((100 * n) / this.values[0].reduce((a, b) => a + b, 0)).toFixed(1) +
            '% of the seasonal total.'
          : 'No Ae. cretinus were caught that month.')
      );
    },
  },
  atticayears: {
    ...chartNumbers.atticayears,
    detail(i) {
      return (
        this.labels[i] +
        ' · ' +
        this.values[0][i].toLocaleString('en-US') +
        ' eggs. ' +
        this.positive[i].toLocaleString('en-US') +
        ' of ' +
        this.totals[i].toLocaleString('en-US') +
        ' substrates were positive (' +
        this.values[1][i].toFixed(2) +
        '%). First and last positive checks, ' +
        this.intervals[i].join(' and ') +
        '.'
      );
    },
  },
  mating: {
    ...chartNumbers.mating,
    detail(i, m) {
      const values = this.values[m];
      const gap = values[0] - values[1];
      return (
        this.labels[i] +
        ' × ' +
        this.labels[1 - i].replace('♀', '♂') +
        ' · ' +
        values[i] +
        '% inseminated. The two percentages differ by ' +
        gap +
        ' percentage points.'
      );
    },
  },
  competition: {
    ...chartNumbers.competition,
    detail(i, m) {
      const [lo, hi] = this.ranges[m][i];
      if (m === 1)
        return (
          this.labels[i] +
          ' · ' +
          lo +
          '–' +
          hi +
          '% mean survival to adulthood across all study groups.'
        );
      const magnitude = [Math.abs(lo), Math.abs(hi)].sort((a, b) => a - b);
      return (
        this.labels[i] +
        ' · ' +
        magnitude.join('–') +
        ' days ' +
        (lo < 0 ? 'shorter' : 'longer') +
        ' than in the single-species group under limited food.'
      );
    },
  },
  sites: {
    ...chartNumbers.sites,
    detail(i) {
      return (
        this.labels[i] +
        ' account for ' +
        this.values[0][i] +
        ' of the 40 listed sites (' +
        this.values[1][i] +
        '%).'
      );
    },
  },
  egg: {
    ...chartNumbers.egg,
    detail(i, m) {
      const metric = [
        'Mean egg length',
        'Mean egg width',
        'Mean diameter of large tubercles',
        'Mean number of small projections per cluster',
      ][m];
      const n = this.sample_sizes[m][i];
      return (
        this.labels[i] +
        ' · ' +
        metric +
        ' = ' +
        this.values[m][i] +
        this.units[m] +
        ' · n = ' +
        n +
        ' ' +
        this.sample_units[m] +
        ' · ' +
        this.sources[i] +
        '.'
      );
    },
  },
  season: {
    ...chartNumbers.season,
    detail(i) {
      const area = i === 3 ? 'Chalandri' : 'East (mainly Filothei and Psychiko)';
      const dates = ['August–December 2009', '2010', '2011', '2011'];
      const n = this.values[1][i],
        total = this.totals[i],
        gap = total - n - this.other[i];
      return (
        area +
        ', ' +
        dates[i] +
        ' · ' +
        n +
        ' of ' +
        total.toLocaleString('en-US') +
        ' adults were Ae. cretinus (' +
        this.values[0][i] +
        '%).' +
        (gap ? ' The printed total exceeds the sum of the two species by ' + gap + '.' : '') +
        (i === 0 ? ' The survey did not cover spring.' : '')
      );
    },
  },
  winter: {
    ...chartNumbers.winter,
    detail(i, m) {
      const offset = i < 2 ? 0 : 2;
      const diff = Number((this.values[m][offset] - this.values[m][offset + 1]).toFixed(2));
      return (
        (i < 2 ? 'Females' : 'Males') +
        ' · ' +
        this.modes[m].toLowerCase() +
        ' lifespan was ' +
        diff +
        ' days longer for Ae. cretinus.'
      );
    },
  },
};
// Range endpoints are extrema reported in the article. Do not compute a midpoint.
function rangeRow(data, mode, index) {
  const [lo, hi] = data.ranges[mode][index];
  const [min, max] = data.domains[mode];
  const signed = (n) => (n > 0 ? '+' : '−') + Math.abs(n).toFixed(1);
  return {
    start: (100 * (lo - min)) / (max - min),
    width: (100 * (hi - lo)) / (max - min),
    value: mode === 0 ? signed(lo) + ' to ' + signed(hi) + ' d' : lo + '–' + hi + '%',
  };
}
for (const chart of all('.chart')) {
  const data = charts[chart.dataset.chart];
  const modes = $('.modes', chart),
    bars = $('.barset', chart);
  let measure = 0,
    selected = data.initial || 0;
  function paint() {
    const values = data.values?.[measure];
    const max = data.scaleMax || (values && Math.max(...values));
    const axis = (data.ranges || data.scaleMax) && $('.axis', chart);
    if (axis) {
      const ticks =
        data.ranges && measure === 0 ? ['−2.5 d', '0', '+2.5 d'] : ['0%', '50%', '100%'];
      axis.replaceChildren(
        ...ticks.map((t) => {
          const el = document.createElement('span');
          el.textContent = t;
          return el;
        }),
      );
      chart.dataset.measure = String(measure);
    }
    all('button', modes).forEach((b, i) => b.setAttribute('aria-pressed', i === measure));
    all('button', bars).forEach((b, i) => {
      b.setAttribute('aria-pressed', i === selected);
      const row = data.ranges
        ? rangeRow(data, measure, i)
        : {
            start: 0,
            width: (100 * values[i]) / max,
            value: values[i] + data.units[measure],
          };
      if (chart.dataset.chart === 'atticayears' && measure === 0)
        row.value = values[i].toLocaleString('en-US');
      if (chart.dataset.chart === 'belekmonths' && measure === 1)
        row.value = values[i].toFixed(1) + '%';
      const fill = $('.fill', b);
      fill.style.left = row.start + '%';
      fill.style.width = row.width + '%';
      b.setAttribute('aria-label', data.labels[i] + ', ' + data.modes[measure] + ', ' + row.value);
      $('b', b).textContent = row.value;
    });
    $('.readout', chart).textContent = data.detail(selected, measure);
  }
  data.modes.forEach((mode, i) => {
    const b = document.createElement('button');
    b.textContent = mode;
    b.onclick = () => {
      measure = i;
      paint();
    };
    modes.append(b);
  });
  data.labels.forEach((label, i) => {
    const b = document.createElement('button');
    b.innerHTML = '<span></span><span class="track"><span class="fill"></span></span><b></b>';
    $('span', b).textContent = label;
    b.style.setProperty('--item', String(i));
    if (i > 1 && chart.dataset.chart === 'winter') b.classList.add('male');
    if (label.includes('aegypti')) b.classList.add('third');
    if (label.includes('albopictus')) b.classList.add('alt');
    b.onclick = () => {
      selected = i;
      paint();
    };
    bars.append(b);
  });
  paint();
}
