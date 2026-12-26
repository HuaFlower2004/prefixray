let traceData,
  runData,
  pageStart = 0,
  chosen = 0,
  sampleTrace = true;
const pageSize = 50;
const pct = (n) => (n === null ? '—' : n.toFixed(1) + '%');
const names = () => ({
  reuse: tr('Reuse', '可复用'),
  cold: tr('Cold', '首次'),
  expired: tr('Expired', '过期'),
  capacity: tr('Evicted', '被淘汰'),
  'server-history': tr('No history', '历史未知'),
  'below-minimum': tr('Too short', '过短'),
});
function meter(value) {
  const track = node('i'),
    fill = node('u');
  fill.style.width = (value || 0) + '%';
  track.append(fill);
  return track;
}
function chooseRow(index) {
  chosen = index;
  const row = runData.outcomes[index],
    pair = $('tracePair');
  pair.replaceChildren(
    node(
      'span',
      'R' + row.row + ' · ' + names()[row.reason] + ' · ' + row.credited + ' / ' + row.bytes + ' B',
    ),
  );
  if (row.source) {
    pair.append(document.createTextNode(' ← R' + row.source + (row.path ? ' · ' + row.path : '')));
    const inspect = node('button', tr('Inspect this pair', '检查这两条'));
    inspect.onclick = () => {
      load([traceData.rows[row.source - 1].request, traceData.rows[index].request]);
      $('example').value = 'custom';
      $('lab').close();
    };
    pair.append(inspect);
  }
  if (row.actual)
    pair.append(
      node(
        'div',
        tr('Observed read tokens · ', '实际读取 Token · ') +
          row.actual.read +
          ' / ' +
          row.actual.total,
      ),
    );
  for (const el of $('traceChart').children)
    el.classList.toggle('selected', Number(el.dataset.id) === index);
}
function drawPage() {
  const list = $('traceChart');
  list.replaceChildren();
  const rows = runData.outcomes.slice(pageStart, pageStart + pageSize);
  for (const [i, row] of rows.entries()) {
    const b = node('button');
    b.dataset.id = pageStart + i;
    b.append(
      node('span', 'R' + row.row),
      node('span', 'G' + row.group),
      meter((row.credited * 100) / row.bytes),
      node('span', row.credited + ' B'),
      node('span', names()[row.reason]),
    );
    b.title = '+' + row.at_ms + 'ms · ' + row.bytes + ' B';
    b.onclick = () => chooseRow(pageStart + i);
    list.append(b);
  }
  list.scrollTop = 0;
  $('back').disabled = !pageStart;
  $('forward').disabled = pageStart + rows.length >= runData.count;
  $('pagination').textContent =
    pageStart + 1 + '–' + (pageStart + rows.length) + ' / ' + runData.count;
  chooseRow(chosen);
}
function simulate(records, synthetic = sampleTrace) {
  try {
    const data = records ? prepareTrace(records) : traceData;
    const opts = Object.fromEntries(
      ['ttl', 'capacity', 'block', 'minimum'].map((k) => [k, Number($(k).value)]),
    );
    const run = replayTrace(data, opts);
    traceData = data;
    runData = run;
    sampleTrace = synthetic;
    pageStart = 0;
    chosen = Math.max(
      0,
      runData.outcomes.slice(0, pageSize).findIndex((r) => r.source),
    );
    const s = runData.simulation,
      m = runData.measured;
    $('labMessage').textContent =
      (sampleTrace ? tr('Synthetic demo · ', '虚构数据 · ') : '') +
      (runData.clock === 'recorded'
        ? tr('Supplied timestamps', '使用输入时间戳')
        : tr('Assumed spacing 1 s', '假定间隔为 1 秒')) +
      ' · ' +
      runData.groups +
      tr(' groups · ', ' 组 · ') +
      s.evictions +
      tr(' evictions · ', ' 次淘汰 · ') +
      s.expired +
      tr(' expired · ', ' 项过期 · ') +
      runData.excluded +
      tr(' excluded', ' 条排除');
    const sim = node('div', tr('Simulated byte reuse', '模拟字节复用率')),
      obs = node('div', tr('Reported cached tokens', '服务商缓存读取率'));
    sim.append(node('b', pct(s.share)), node('span', s.reusableBytes + ' / ' + s.bytes + ' B'));
    obs.append(
      node('b', pct(m.share)),
      node(
        'span',
        m.readTokens +
          ' / ' +
          m.inputTokens +
          ' · ' +
          m.provided +
          '/' +
          runData.count +
          tr(' metered', ' 条有计量'),
      ),
    );
    $('labMetrics').replaceChildren(sim, obs);
    $('scenarios').replaceChildren();
    $('labExport').disabled = $('sweep').disabled = false;
    drawPage();
  } catch (e) {
    labError(e);
  }
}
function labError(e) {
  $('labMessage').textContent = inputError(e);
  $('labExport').disabled = $('sweep').disabled = true;
  for (const k of ['labMetrics', 'traceChart', 'tracePair', 'scenarios', 'pagination'])
    $(k).replaceChildren();
  $('forward').disabled = $('back').disabled = true;
}
$('workload').onclick = () => {
  $('lab').showModal();
  if (!traceData) simulate(demoTrace(), true);
  else simulate();
};
$('labDemo').onclick = () => simulate(demoTrace(), true);
$('labCurrent').onclick = () => simulate(preview ? result.candidate.requests : input, false);
$('simulate').onclick = () => simulate();
$('labLoad').onclick = () => $('labFile').click();
$('labFile').onchange = async (event) => {
  const f = event.target.files[0];
  event.target.value = '';
  if (!f) return;
  try {
    if (f.size > 8000000) throw Error('8 MB maximum.');
    simulate(parseRequests(await f.text()), false);
  } catch (e) {
    labError(e);
  }
};
$('labExport').onclick = () => download('trace-metrics.json', runData);
$('back').onclick = () => {
  pageStart -= pageSize;
  chosen = pageStart;
  drawPage();
};
$('forward').onclick = () => {
  pageStart += pageSize;
  chosen = pageStart;
  drawPage();
};
$('sweep').onclick = () => {
  const grid = scenarioGrid(traceData, runData.settings);
  const entries = grid.map((item, i) => {
    const row = node('div');
    row.className = 'alternative';
    row.append(
      node(
        'span',
        [
          tr('Selected', '当前'),
          tr('TTL ÷ 4', '有效期 ÷ 4'),
          tr('TTL × 4', '有效期 × 4'),
          tr('Slots × 4', '容量 × 4'),
          tr('Byte precision', '按字节'),
        ][i],
      ),
      meter(item.share),
      node('span', pct(item.share)),
    );
    return row;
  });
  runData.grid = grid;
  $('scenarios').replaceChildren(...entries);
  $('scenarios').scrollIntoView({ block: 'nearest' });
};
