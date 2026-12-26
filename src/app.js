const $ = (id) => document.getElementById(id);
let input,
  result,
  preview = false,
  masked = false,
  zh = false;
const tr = (en, cn) => (zh ? cn : en);
function node(tag, value) {
  const el = document.createElement(tag);
  if (value !== undefined) el.textContent = value;
  return el;
}
function download(name, object) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(object, null, 2) + '\n'], { type: 'application/json' }),
  );
  const a = node('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function load(requests) {
  const analysis = analyze(requests);
  result = analysis;
  input = requests;
  preview = false;
  $('chart').replaceChildren();
  draw();
}

function chart(stats) {
  const { sizes, common, percent, changed } = stats;
  const max = Math.max(...sizes);
  $('percent').textContent = percent.toFixed(1) + '%';
  $('bytes').textContent = common + ' / ' + max + ' B';
  $('count').textContent = sizes.length + tr(' requests', ' 个请求');
  const container = $('chart');
  sizes.forEach((n, i) => {
    let row = container.children[i];
    if (!row) {
      row = node('div');
      row.className = 'row';
      const track = node('div');
      track.className = 'track';
      track.append(node('i'), node('u'), node('b'));
      row.append(node('span', 'R' + (i + 1)), track, node('span'));
      container.append(row);
    }
    const [full, match, marker] = row.children[1].children;
    full.style.width = (100 * n) / max + '%';
    match.style.width = (100 * common) / max + '%';
    marker.hidden = !changed;
    marker.style.left = (100 * common) / max + '%';
    row.lastChild.textContent = n + ' B';
  });
}

function differenceCard(stats, requests) {
  const diff = stats.changed;
  const fragments = $('fragments');
  fragments.replaceChildren();
  fragments.hidden = !diff || masked;
  $('hide').hidden = !diff;
  $('hide').textContent = masked ? tr('Show values', '显示内容') : tr('Hide values', '隐藏内容');
  $('path').textContent = diff ? pointer(diff.path, masked) : tr('No change', '未发现差异');
  if (!diff) {
    $('detail').textContent = tr(
      'All included fields are identical. Excluded fields may still vary.',
      '参与比较的字段完全一致，未参与的字段仍可能不同。',
    );
    return;
  }
  const samples = requests.map((x) => (diff.path.length ? at(x, diff.path) : project(x)));
  const texts = samples.map((v) =>
    v === undefined ? tr('(absent)', '（不存在）') : typeof v === 'string' ? v : JSON.stringify(v),
  );
  const offset = commonLength(texts);
  const seen = new Set();
  // Select distinct excerpts even if the first few requests are identical.
  texts.forEach((value, i) => {
    if (masked || seen.size === 4 || seen.has(value)) return;
    seen.add(value);
    const line = node('div');
    line.className = 'snippet';
    const code = node('code');
    const before = Array.from(value.slice(0, offset)).slice(-22).join('');
    const tail = Array.from(value.slice(offset, offset + 68));
    const cut = tail.slice(0, 8).join('') || '∅';
    const end = tail.slice(8, 24).join('');
    const visible = (s) => s.replaceAll('\n', '↵').replaceAll('\r', '␍').replaceAll('\t', '⇥');
    code.dir = 'ltr';
    code.append(
      (before.length < offset ? '…' : '') + visible(before),
      node('mark', visible(cut)),
      visible(end) + (tail.length > 24 ? '…' : ''),
    );
    line.append(node('span', 'R' + (i + 1)), code);
    fragments.append(line);
  });
  const prefix = texts[0].slice(0, offset).split('\n');
  const reasons = {
    keys: tr('Object keys appear in a different order.', '对象的键顺序不同。'),
    shape: tr('The set of fields changed.', '对象的字段集合发生了变化。'),
    length: tr('An item is absent in at least one request.', '至少有一个请求缺少这项内容。'),
    value: tr('Values start to differ here.', '字段值从这里开始不同。'),
  };
  const place = samples.every((v) => typeof v === 'string')
    ? tr(
        'Line ' +
          prefix.length +
          ' · column ' +
          (Array.from(prefix.at(-1)).length + 1) +
          ' in the field.',
        '字段内第 ' + prefix.length + ' 行，第 ' + (Array.from(prefix.at(-1)).length + 1) + ' 列。',
      )
    : reasons[diff.reason];
  $('detail').textContent =
    (masked ? reasons[diff.reason] : place) +
    ' ' +
    (seen.size === 4 ? tr('Up to four samples.', '最多展示四个样本。') : '');
}

function suggestion() {
  const c = result.candidate;
  const actions = {
    tools: [
      tr('Use a consistent tool order', '固定工具顺序'),
      tr(
        'The lists contain the same definitions. Try one deterministic order and retest tool selection.',
        '这些列表包含相同的工具定义。试用统一顺序，并重新测试模型的工具选择。',
      ),
    ],
    keys: [
      tr('Align object keys', '统一对象键顺序'),
      tr(
        'Only the order differs in this object. Use the same serializer across requests.',
        '这个对象仅有键顺序不同。各次请求可使用相同的序列化方式。',
      ),
    ],
    lines: [
      tr('Move changing lines to the end', '将变化的行放在末尾'),
      tr(
        'Keep stable lines first in the same text field. Check that the new order preserves meaning.',
        '在同一个文本字段中把稳定内容放在前面。请确认调整后语义不变。',
      ),
    ],
    none: [
      tr('No automatic rearrangement', '没有可自动调整的内容'),
      tr(
        'Review the first change manually. Roles and conversation turns stay in their original order.',
        '请检查首个变化位置。工具保留角色及对话轮次顺序。',
      ),
    ],
    same: [
      tr('The projections match', '请求投影相同'),
      tr(
        'If cache usage differs, check routing, model, expiry, and provider-specific constraints.',
        '若实际缓存命中情况不同，请检查路由、模型、过期时间和服务商的约束。',
      ),
    ],
  };
  const [action, explain] = actions[c?.kind || (result.changed ? 'none' : 'same')];
  $('action').textContent = action;
  $('explain').textContent = explain;
  $('gain').textContent = c ? result.common + ' → ' + c.stats.common + ' B' : '';
  $('try').textContent = preview
    ? tr('Show original', '查看原始结果')
    : tr('Preview change', '预览调整');
  $('view').hidden = $('try').hidden = !c;
  $('new').disabled = !c;
  $('orig').setAttribute('aria-pressed', !preview);
  $('new').setAttribute('aria-pressed', preview);
}
function draw() {
  const stats = preview ? result.candidate.stats : result;
  const requests = preview ? result.candidate.requests : input;
  chart(stats);
  differenceCard(stats, requests);
  suggestion();
  const original = result.common / Math.max(...result.sizes);
  const proposed = result.candidate
    ? result.candidate.stats.common / Math.max(...result.candidate.stats.sizes)
    : original;
  const bars = $('gainBars');
  bars.hidden = !result.candidate;
  bars.replaceChildren(
    ...[original, proposed].map((fraction) => {
      const track = node('i'),
        fill = node('u');
      fill.style.width = 100 * fraction + '%';
      track.append(fill);
      return track;
    }),
  );
  if (stats.changed) {
    const pathText = $('path').textContent;
    const copy = node('button', tr('Copy path', '复制路径'));
    copy.className = 'copyPath';
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(pathText);
        copy.textContent = tr('Copied', '已复制');
      } catch {
        const range = document.createRange();
        range.selectNodeContents($('path').firstChild);
        getSelection().removeAllRanges();
        getSelection().addRange(range);
        copy.textContent = tr('Selected', '已选中');
      }
    };
    $('path').append(copy);
  }
  const warning = {
    model: tr(
      'Models differ. Compare requests to the same model.',
      '模型不同，请优先比较相同模型的请求。',
    ),
    history: tr('Server-side history is unavailable.', '未包含服务端保存的历史。'),
    routing: tr('Routing keys differ.', '缓存路由键不同。'),
  };
  const skipped = result.skipped
    ? tr(
        ' · ' +
          result.skipped +
          ' top-level ' +
          (result.skipped === 1 ? 'key' : 'keys') +
          ' excluded',
        ' · 已排除 ' + result.skipped + ' 个顶层字段',
      )
    : '';
  $('count').textContent += skipped;
  $('warnings').textContent = result.warnings
    .map((k) => warning[k])
    .filter(Boolean)
    .join(' ');
}

$('lang').onclick = () => {
  zh = !zh;
  document.documentElement.lang = zh ? 'zh-CN' : 'en';
  for (const el of document.querySelectorAll('[data-zh]')) {
    el.dataset.en ??= el.textContent;
    el.textContent = tr(el.dataset.en, el.dataset.zh);
  }
  $('lang').textContent = tr('中文', 'EN');
  draw();
};
$('about').onclick = () => $('method').showModal();
$('keys').textContent = fields.join(' → ');
$('example').onchange = (e) => load(examples[e.target.value]);
$('hide').onclick = () => {
  masked = !masked;
  draw();
};
$('orig').onclick = () => {
  preview = false;
  draw();
};
$('new').onclick = () => {
  preview = true;
  draw();
};
$('try').onclick = () => {
  preview = !preview;
  draw();
};
$('report').onclick = () => download('prefix-report.json', report(result));
$('view').onclick = () => {
  $('candidate').value = JSON.stringify(result.candidate.requests, null, 2);
  $('inspect').showModal();
};
$('save').onclick = () => download('proposed-requests.json', result.candidate.requests);
function editor(data) {
  $('data').value = data ? JSON.stringify(data, null, 2) : '';
  $('error').textContent = '';
  $('editor').showModal();
  $('data').focus();
}
$('inspect').onclose = () => {
  $('candidate').value = '';
};
$('editor').onclose = () => {
  $('data').value = '';
};
$('edit').onclick = () => {
  $('inspect').close();
  editor(result.candidate.requests);
};
$('open').onclick = () => editor();
$('review').onclick = () => editor(input);
$('upload').onclick = () => $('files').click();
$('empty').onclick = () => {
  $('data').value = '';
  $('error').textContent = '';
  $('data').focus();
};
function inputError(e) {
  if (!zh) return e.message;
  const line = /Check line (\d+)/.exec(e.message);
  if (line) return '请输入 JSON 对象、数组或 JSONL，请检查第 ' + line[1] + ' 行。';
  const messages = {
    'Empty input.': '请先输入请求体。',
    'Compare 2 to 200 requests.': '请提供 2–200 个请求。',
    'JSON nesting exceeds 80 levels.': 'JSON 嵌套超过 80 层。',
    'Numbers must be finite.': '数字必须为有限值。',
    'Each request needs input, messages, instructions, system or prompt.':
      '每个请求需要 input、messages、instructions、system 或 prompt 字段。',
  };
  return messages[e.message] || e.message;
}
$('files').onchange = async (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  if (!files.length) return;
  try {
    if (files.reduce((n, f) => n + f.size, 0) > 8_000_000)
      throw Error(tr('Limit: 8 MB.', '请将总大小控制在 8 MB 以内。'));
    const rows = (await Promise.all(files.map((f) => f.text()))).flatMap(parseRequests);
    $('data').value = JSON.stringify(rows);
    $('error').textContent = '';
  } catch (e) {
    $('error').textContent = inputError(e);
  }
};
$('analyze').onclick = () => {
  try {
    if (bytes($('data').value) > 8_000_000)
      throw Error(tr('Limit: 8 MB.', '请将总大小控制在 8 MB 以内。'));
    load(parseRequests($('data').value));
    $('example').value = 'custom';
    $('editor').close();
  } catch (e) {
    $('error').textContent = inputError(e);
  }
};
load(examples.timestamp);
if (new URLSearchParams(location.search).get('lang') === 'zh') $('lang').click();
