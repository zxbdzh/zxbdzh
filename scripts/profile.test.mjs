import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempDisposableSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { calendar, merged, repositories } from './github.mjs';
import { sky } from '../site/sky.mjs';
import { refreshIcons } from './merge-icons.mjs';
import { render, update } from './update.mjs';
import { hourCard, cleanCard } from './stats.mjs';
import { chart, dateAt, layout, summary } from '../site/chart.mjs';
import { projects } from '../site/works.mjs';

const first = '2023-12-31';
const last = '2024-12-31';
const days = Array(367).fill(0);
days[59] = 1;
days[60] = 1040;
days[365] = 1;
const sample = {
  first, days, prs: [],
  repos: Object.keys(projects).map(name => ({ name, stars: 1, forks: 2 })),
  starred: Object.keys(projects).map(name => [name, 1]),
};
const stub = '开头\n<!-- profile:start -->\n<!-- profile:end -->\n结尾';

test('访客日历：按日期关联乱序的提示，校验总数和空白首尾日', () => {
  const heading = '<h2 id="js-contribution-activity-description">1,042 contributions</h2>' +
    '<div data-from="2023-12-31 00:00:00 UTC" data-to="2024-12-31 23:59:59 UTC">';
  const cells = days.map((n, i) => '<td data-date="' + dateAt(first, i) + '" id="contribution-day-' + i + '"></td>');
  const tips = days.map((n, i) => '<tool-tip for="contribution-day-' + i + '">' + (n || 'No') + ' contributions on ...</tool-tip>');
  const html = heading + cells.toReversed().join('') + tips.join('');
  assert.deepEqual(calendar(html), { first, days });
  assert.throws(() => calendar(html.replace(tips[3], '')), /缺少日期/);
  assert.throws(() => calendar(html.replace('1,042', '1,041')), /合计/);
  assert.throws(() => calendar(html.replace(cells[0], '').replace(tips[0], '')), /首日/);
  assert.throws(() => calendar(html.replace(cells[366], '').replace(tips[366], '')), /末日/);
  assert.equal(dateAt(first, 60), '2024-02-29');
  assert.deepEqual(summary(sample), { last, peak: 60, active: 3, best: 2, total: '1,042' });
});

test('访客日历：周日换周只接受完整的 53 列，沿用实际首日', () => {
  const start = '2025-12-28';
  const days = Array(365).fill(0);
  days[1] = 2;
  const html = '<h2 id="js-contribution-activity-description">2 contributions</h2>' +
    '<div data-from="2025-12-21 00:00:00 UTC" data-to="2026-12-27 23:59:59 UTC">' +
    days.map((n, i) => `<td data-date="${dateAt(start, i)}" id="contribution-day-${i}"></td>` +
      `<tool-tip for="contribution-day-${i}">${n || 'No'} contributions on ...</tool-tip>`).join('');
  assert.deepEqual(calendar(html), { first: start, days });
  assert.throws(() => calendar(html.replace('2025-12-21', '2025-12-14')), /首日/);
  assert.throws(() => calendar(html.replace('2026-12-27 23', '2026-12-28 23')), /末日/);
  assert.throws(() => calendar(html.replace('2026-01-10', '2026-01-11')), /不连续/);
  assert.throws(() => calendar(html.replace('2 contributions', '3 contributions')), /合计/);
});

test('PR 跨页完整；拒绝接口截断、翻页重叠或意外的个人仓库结果', async () => {
  const items = Array.from({ length: 101 }, (_, i) => ({
    html_url: 'https://github.com/other/project/pull/' + (i + 1),
    title: '改动', user: { login: 'zxbdzh' }, pull_request: { merged_at: last + 'T12:00:00Z' },
  }));
  const get = async path => {
    const page = Number(new URL(path, 'https://api.github.com').searchParams.get('page'));
    return { total_count: 101, incomplete_results: false, items: items.slice((page - 1) * 100, page * 100) };
  };
  const result = await merged(first, last, get);
  assert.equal(result.length, 101);
  assert.equal(result[0].number, 101);
  items[0].pull_request.merged_at = last + 'T20:00:00Z';
  const [latest] = await merged(first, last, get);
  assert.deepEqual(latest, { repo: 'other/project', number: 1, date: last, title: '改动' });
  await assert.rejects(merged(first, last, async () => ({ incomplete_results: true, total_count: 0, items: [] })), /不完整/);
  items[100] = items[0];
  await assert.rejects(merged(first, last, get), /重复/);
  items[0].html_url = 'https://github.com/zxbdzh/test/pull/1';
  await assert.rejects(merged(first, last, get), /非预期/);
});

test('星图与精选用同一份跨页公开数据，不计 Fork 或零星，缺作品、重复或非公开就停止', async () => {
  const repo = (name, n) => ({ name, full_name: 'zxbdzh/' + name, fork: false, private: false, stargazers_count: n, forks_count: 0 });
  const first = Array.from({length:100}, (_, i) => repo('r' + i, i < 17 ? 1 : 0));
  first[0].fork = true;
  first[0].language = 'Java';
  first[1] = { ...repo('QuickPane', 7), language: 'Rust' };
  first[2].language = first[3].language = 'Go';
  const second = ['oh-mygo-music', 'shunshou', 'yein', 'agent-guard', 'toolnest'].map((name, i) => repo(name, i ? 0 : 7));
  const get = async path => path.endsWith('&page=1') ? first : second;
  const { repos, starred, primaryLanguages } = await repositories(get);
  assert.deepEqual(primaryLanguages, [['Go', 2]]);
  assert.deepEqual(repos.map(r => r.name), Object.keys(projects));
  assert.deepEqual(repos.map(r => r.name), second.map(r => r.name));
  assert(!starred.some(([name]) => name === 'QuickPane'));
  assert.equal(starred.length, 16);
  assert.deepEqual(starred[0], ['oh-mygo-music', 7]);
  assert.equal(starred.reduce((n, r) => n + r[1], 0), 22);
  assert.match(sky(starred, true, 15, true).svg, /role="button"/);
  assert.doesNotMatch(sky([], false).svg, /NaN|undefined/);
  second.push(first[1]);
  await assert.rejects(repositories(get), /重复/);
  second.pop();
  second.pop();
  await assert.rejects(repositories(get), /缺少精选/);
  first[1].private = true;
  await assert.rejects(repositories(get), /公开/);
});

test('个人介绍、常用技术、精选作品和开源经历按选稿顺序刷新，每行指向对应仓库', () => {
  const files = render(sample, stub);
  const md = files['README.md'];
  const sections = ['hello.svg?', '为了少点两下，我能写一晚上。', '博客', '常用技术', 'stack.svg?',
    '我给自己做的工具', '更多工具', '也给别人的项目写代码', '我的 GitHub 数据', 'overview.svg?', 'languages.svg?',
    '写代码的日子', 'curve.svg?', '我到底几点在写代码？', 'hours.svg?'];
  let last = -1;
  for (const section of sections) {
    assert(md.indexOf(section) > last, section);
    last = md.indexOf(section);
  }
  const svg = name => readFileSync(new URL(`../site/${name}.svg`, import.meta.url), 'utf8');
  assert.match(svg('hello'), /为了少点两下，我能写一晚上。/);
  assert.match(files['site/stars.svg'], /为了少点两下，我能写一晚上。/);
  const social = [...md.matchAll(/<a href="([^"]+)"><picture><img [^>]*src="[^"]*social\.svg\?v=[a-f0-9]+#([a-z]+)" alt="([^"]+)"><\/picture><\/a>/g)];
  assert.deepEqual(social.map(([, url, id, label]) => [id, label, url]), [
    ['blog', '博客', 'https://blog.zxbdwy.online'],
    ['bilibili', 'B 站', 'https://space.bilibili.com/106360063'],
    ['gitee', 'Gitee', 'https://gitee.com/zxbdzh'],
    ['repositories', '全部仓库', 'https://github.com/zxbdzh?tab=repositories'],
  ]);
  for (const [, , id] of social) assert(svg('social').includes(`class="link" id="${id}"`));
  const stack = svg('stack');
  const links = [...md.matchAll(/<a href="([^"]+)"><picture><img [^>]*src="[^"]*stack\.svg\?v=[a-f0-9]+#([a-z]+)" alt="([^"]+)"><\/picture><\/a>/g)];
  assert.deepEqual(links.map(([, url, , label]) => [label, url]), [
    ['Go', 'https://go.dev/'], ['MyGo', 'https://mygo.run/'], ['TypeScript', 'https://www.typescriptlang.org/'],
    ['JavaScript', 'https://developer.mozilla.org/zh-CN/docs/Web/JavaScript'], ['Python', 'https://www.python.org/'],
    ['Node.js', 'https://nodejs.org/'], ['React', 'https://react.dev/'], ['Vue', 'https://vuejs.org/'],
    ['Svelte', 'https://svelte.dev/'],
  ]);
  for (const [, , id, label] of links) {
    const item = stack.split(`class="tech" id="${id}"`)[1]?.split('</text>')[0];
    assert(item?.endsWith('>' + label) && item.includes('fill="#424951"') && item.includes('<image '), id);
  }
  assert.doesNotMatch(md, /QuickPane/i);
  assert.deepEqual([...md.matchAll(/href="https:\/\/github.com\/zxbdzh\/([\w-]+)" title="★/g)].map(m => m[1]),
    ['oh-mygo-music', 'shunshou', 'yein', 'agent-guard', 'toolnest']);
  assert.equal(md.match(/github\.com\/zxbdzh\/toolnest/g)?.length, 1);
  const list = svg('showcase');
  for (const name of Object.keys(projects)) {
    const row = md.split('\n').find(line => line.includes(`href="https://github.com/zxbdzh/${name}"`));
    assert(row?.includes(`alt="${projects[name]}"`), name);
    assert(row.includes('height="82"') && row.includes('showcase.svg?v=') && row.includes(`#${name}"`), name);
    assert(list.includes(`class="project" id="${name}"`), name);
    const card = svg('cards/' + name);
    assert.match(card, /@media\(prefers-reduced-motion:no-preference\)/);
  }
  assert.equal(files['site/stars.svg'].match(/href="#spark"/g).length, 5);
});

test('贡献刻度拉开小数值，README、交互图和指示器保留真实贡献数', () => {
  const data = { ...sample, days: [0, 1, 4, 16] };
  const files = render(data, stub);
  for (const mobile of [false, true]) {
    const { base, y } = layout(data.days, mobile);
    assert.equal(y(0), base);
    assert.equal(base - y(1), (base - y(3)) / 4);
    assert.equal(base - y(2), (base - y(3)) / 2);
    const svg = files[mobile ? 'site/curve-mobile.svg' : 'site/curve.svg'];
    assert.match(svg, /平方根刻度/);
    assert.match(svg, /峰值　16 次/);
    assert.match(chart(data, mobile), /平方根刻度/);
    assert.doesNotMatch(chart({ ...data, days: [0, 0] }, mobile), /NaN|Infinity/);
  }
});

test('统计卡窄屏只合并第六至八种语言，桌面保留全部图例', () => {
  const entries = [40, 18, 16, 11, 7, 5, 2, 1].map((n, i) =>
    `<circle fill="#102030"/><text data-testid="lang-name">语言${i} ${n}%</text>`);
  const svg = cleanCard(`<svg role="img">${entries.join('')}</svg>`, 'languages');
  const [wide, small] = svg.split('<g class="small">');
  assert.match(wide, /语言7/);
  assert.doesNotMatch(small, /语言5/);
  assert.match(small, /其他<\/text>\s*<text[^>]*>8.00%/);
  assert.throws(() => cleanCard(`<svg role="img">${entries[0]}</svg>`, 'languages'));
});

test('统计卡保留双主题并拒绝限流错误图和错误类型', () => {
  for (const name of ['overview', 'languages']) {
    const svg = readFileSync(new URL(`../site/${name}.svg`, import.meta.url), 'utf8');
    assert.match(cleanCard(svg, name), /prefers-color-scheme:\s*dark/);
    assert.throws(() => cleanCard(svg, name === 'overview' ? 'languages' : 'overview'));
    assert.throws(() => cleanCard('<svg>Something went wrong</svg>', name));
  }
});

test('提交时段按北京时间跨日分桶，拒绝私有、重复和不完整结果', () => {
  const items = ['2026-12-31T16:30:00Z', '2027-01-01T00:10:00+08:00', '2027-01-01T15:59:00Z'].map((date, i) => ({
    author: { login: 'zxbdzh' }, commit: { author: { date } }, sha: String(i).repeat(40),
    repository: { full_name: 'zxbdzh/demo', private: false },
  }));
  const sample = { items, incomplete_results: false, total_count: 3 };
  const svg = hourCard(sample, '2027-01-01');
  assert.match(svg, /<title>0 时：2 次/);
  assert.match(svg, /<title>23 时：1 次/);
  assert.equal(svg.match(/<rect /g).length, 24);
  assert.throws(() => hourCard({ ...sample, incomplete_results: true }, first));
  assert.throws(() => hourCard({ ...sample, items: [items[0], items[0], items[2]] }, first));
  items[1].repository.private = true;
  assert.throws(() => hourCard(sample, first));
});

test('更多开发者数据默认折叠：日历按真实天数，星期按日期，主语言按仓库数', () => {
  const data = { ...sample, first: '2026-12-27', days: [3, 5, 0, 0, 0, 2, 1, 7], primaryLanguages: [['C&C', 4], ['Go', 2]] };
  const files = render(data, stub);
  const md = files['README.md'];
  const section = md.split('<details>\n<summary><strong>更多开发者数据')[1].split('</details>')[0];
  for (const name of ['calendar', 'weekdays', 'repo-languages']) assert(section.includes(name + '.svg?v='));
  assert.equal(files['site/calendar.svg'].match(/<use href="#d/g).length, 8);
  assert.match(section, /18 次贡献，最长连续 3 天，单日最高 7 次/);
  const week = files['site/weekdays.svg'];
  assert.match(week, />10<\/text><text y="25">周日/);
  assert.match(week, />5<\/text><text y="25">周一/);
  assert.match(files['site/repo-languages.svg'], /C&amp;C/);
  const zero = render({ ...sample, days: days.map(() => 0) }, stub);
  for (const name of ['calendar', 'weekdays', 'repo-languages']) {
    assert.doesNotMatch(zero['site/' + name + '.svg'], /NaN|Infinity|undefined/);
  }
  assert.match(zero['site/repo-languages.svg'], /暂无可识别/);
});

test('按仓库合并数排列，图片、展开记录和近 30 天走势对应同一仓库', () => {
  const prs = [
    { repo: 'other/b', date: last, number: 3, title: 'A "quote" < B & C' },
    { repo: 'other/a', date: '2024-12-02', number: 2, title: '窗口首日' },
    { repo: 'other/a', date: '2024-12-01', number: 1, title: '更早的记录' },
  ];
  const files = render({ ...sample, prs }, stub);
  const svg = files['site/merges.svg'];
  const details = files['README.md'].split('### 也给别人的项目写代码')[1].split('### 我的 GitHub 数据')[0].split('<details>').slice(1);
  assert.equal(details.length, 2);
  assert.match(details[0], /#other\.a" alt="other\/a .*2 个已合并 PR/);
  assert.match(details[1], /#other\.b" alt="other\/b .*&quot;quote&quot; &lt; B &amp; C/);
  for (const { repo, number } of prs) {
    assert(details[repo === 'other/a' ? 0 : 1].includes('href="https://github.com/' + repo + '/pull/' + number + '"'));
  }
  assert.match(svg, /A "quote" &lt; B &amp; C/);
  const [, firstRow, secondRow] = svg.split('<g class="row"');
  assert.match(firstRow, /id="other\.a"/);
  assert.match(secondRow, /id="other\.b"/);
  assert.match(firstRow, /d="M0 0v-\d+" stroke="url\(#activity\)"/);
  assert.match(secondRow, /d="M130\.5 0v-\d+" stroke="url\(#activity\)"/);
});

test('新仓库自动取同仓库 Logo；同名项目互不覆盖，无标志时明确显示所属账号头像', async () => {
  const data = { ...sample, prs: ['team/app', 'other/app'].map(repo => ({ repo, number: 1, title: '添加中文说明', date: last })) };
  const calls = [];
  const encode = text => Buffer.from(text).toString('base64');
  const logo = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="5"/></svg>';
  const get = async path => {
    calls.push(path);
    if (path === '/repos/team/app/readme') return { path: 'README.md', content: encode('<img src="./docs/icon.svg" alt="App Logo">') };
    if (path === '/repos/team/app/contents/docs/icon.svg') return { type: 'file', path: 'docs/icon.svg', encoding: 'base64', content: encode(logo), sha: 'a' };
    if (path === '/repos/other/app/readme') return { path: 'README.md', content: encode('![logo](https://outside.example/icon.png) ![logo](../icon.svg)') };
    if (path === 'https://avatars.githubusercontent.com/other?s=96') return Buffer.from('<svg><path d="M0 0"/></svg>');
    throw Error('不应读取：' + path);
  };
  const icons = await refreshIcons(data, sample, {}, { get });
  assert.equal(icons['team/app'].data, 'data:image/svg+xml;base64,' + encode(logo));
  assert.equal(icons['other/app'].source, 'https://avatars.githubusercontent.com/other?s=96');
  assert.equal(calls.length, 4);
  const files = render(data, stub, icons);
  assert(files['site/merges.svg'].includes(icons['team/app'].data));
  assert.match(files['README.md'], /other\/app · 添加中文说明 · 1 个已合并 PR · 图为仓库所属账号头像/);
  assert.deepEqual(JSON.parse(files['scripts/merge-icons.json']), icons);
  assert.deepEqual(await refreshIcons(data, data, icons, { get }), icons);
  assert.equal(calls.length, 4, '相同快照不重复取图');
});

test('新合并替换旧摘要；换日检查新标志；取图失败保留旧图且不丢贡献', async t => {
  const repo = 'spacering-net/codeg';
  const previous = { ...sample, prs: [{ repo, number: 1345, date: last, title: '旧记录' }] };
  const data = { ...sample, prs: [{ repo, number: 1500, date: last, title: '新增文件预览' }, ...previous.prs] };
  const cached = { [repo]: { path: 'public/icon.svg', sha: 'old', data: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=', source: 'cached' } };
  const calls = [];
  const get = async path => {
    calls.push(path);
    if (path.endsWith('/readme')) return { path: 'README.md', content: Buffer.from('![Logo](https://raw.githubusercontent.com/spacering-net/codeg/main/new.svg)').toString('base64') };
    return { type: 'file', path: 'new.svg', encoding: 'base64', sha: 'new', content: Buffer.from('<svg><circle r="8"/></svg>').toString('base64') };
  };
  const icons = await refreshIcons(data, previous, cached, { get });
  assert.equal(icons[repo].path, 'new.svg');
  assert.deepEqual(calls, ['/repos/spacering-net/codeg/readme', '/repos/spacering-net/codeg/contents/new.svg']);
  const next = { ...data, days: [...days, 0] };
  assert.deepEqual(await refreshIcons(next, data, cached, { get }), icons);
  const warnings = t.mock.method(console, 'warn', () => {});
  const failed = await refreshIcons(data, previous, cached, { get: async () => { throw Error('离线'); } });
  assert.deepEqual(failed, cached);
  assert.equal(warnings.mock.callCount(), 1);
  const files = render(data, stub, failed);
  assert(files['site/merges.svg'].includes(cached[repo].data));
  assert.equal(files['site/merges.svg'].split('新增文件预览').length - 1, 2, '宽窄屏都采用最新合并标题');
  assert.match(files['README.md'], /新增文件预览 · 2 个已合并 PR/);
  assert.match(files['README.md'], /codeg\/pull\/1500/);
  assert.notEqual(render(data, stub, icons)['README.md'], files['README.md'], '仅换图也刷新 README 图片地址');
  // 缺图时新仓库仍可展开，下一次普通定时刷新不必等到换日就会补齐。
  const empty = await refreshIcons(data, previous, {}, { get: async () => { throw Error('离线'); } });
  assert.match(render(data, stub, empty)['README.md'], /codeg\/pull\/1500/);
  assert.deepEqual(await refreshIcons(data, data, empty, { get }), icons);
  const unsafe = async path => {
    const file = await get(path);
    if (file.type === 'file') file.content = Buffer.from('<svg><script>void 0</script></svg>').toString('base64');
    return file;
  };
  assert.deepEqual(await refreshIcons(data, data, cached, { get: unsafe, manual: true }), cached);
  assert.equal(warnings.mock.callCount(), 3);
});

test('同数据不写；仅改 Star 不重画曲线；日期、记录和峰值能滚动，手工内容保留', t => {
  const dir = mkdtempDisposableSync(join(tmpdir(), 'profile-check-'));
  t.after(() => dir.remove());
  const root = pathToFileURL(dir.path + sep);
  mkdirSync(new URL('site/', root));
  mkdirSync(new URL('scripts/', root));
  const readme = new URL('README.md', root);
  writeFileSync(readme, stub);
  const data = structuredClone(sample);
  assert.equal(update(data, root).length, 11);
  assert.deepEqual(update(data, root), []);
  const cover = md => md.split('\n').find(line => line.includes('curve.svg?v='));
  const before = cover(readFileSync(readme, 'utf8'));
  assert.equal(before?.match(/curve(-mobile)?\.svg\?v=[a-f\d]+/g)?.length, 2);
  data.repos[0].stars++;
  data.starred[0][1]++;
  assert.deepEqual(update(data, root), ['README.md', 'site/data.json', 'site/stars.svg', 'site/stars-mobile.svg']);
  assert.equal(cover(readFileSync(readme, 'utf8')), before);
  data.days.push(1234);
  data.prs.push({ repo: 'example/repo', number: 5, title: 'A < B & C', date: '2025-01-01' });
  assert.equal(update(data, root).length, 7);
  assert.deepEqual(update(data, root), []);
  const md = readFileSync(readme, 'utf8');
  assert.notEqual(cover(md), before);
  assert(md.startsWith('开头') && md.endsWith('结尾'));
  assert.match(md, /A &lt; B &amp; C/);
  assert.match(md, /2025-01-01/);
  assert.match(readFileSync(new URL('site/curve-mobile.svg', root), 'utf8'), /01\.01 峰值　1234 次/);
  assert.throws(() => render(data, '没有标记'), /标记异常/);
});
