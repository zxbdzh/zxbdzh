import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempDisposableSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { calendar, merged } from './github.mjs';
import { render, update } from './update.mjs';
import { dateAt, summary } from '../site/chart.mjs';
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
  await assert.rejects(merged(first, last, async () => ({ incomplete_results: true, total_count: 0, items: [] })), /不完整/);
  items[100] = items[0];
  await assert.rejects(merged(first, last, get), /重复/);
  items[0].html_url = 'https://github.com/zxbdzh/test/pull/1';
  await assert.rejects(merged(first, last, get), /非预期/);
});

test('按仓库合并数排列，图片、展开记录和近 30 天走势对应同一仓库', () => {
  const prs = [
    { repo: 'other/b', date: last, number: 3, title: 'A "quote" < B & C' },
    { repo: 'other/a', date: '2024-12-02', number: 2, title: '窗口首日' },
    { repo: 'other/a', date: '2024-12-01', number: 1, title: '更早的记录' },
  ];
  const files = render({ ...sample, prs }, stub);
  const svg = files['site/merges.svg'];
  const details = files['README.md'].split('<details>').slice(1);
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

test('同数据不写；仅改 Star 不重画；日期、记录和峰值能滚动，手工内容保留', t => {
  const dir = mkdtempDisposableSync(join(tmpdir(), 'profile-check-'));
  t.after(() => dir.remove());
  const root = pathToFileURL(dir.path + sep);
  mkdirSync(new URL('site/', root));
  const readme = new URL('README.md', root);
  writeFileSync(readme, stub);
  const data = structuredClone(sample);
  assert.equal(update(data, root).length, 5);
  assert.deepEqual(update(data, root), []);
  const cover = md => md.match(/<a href="https:\/\/zxbdzh\.github\.io\/zxbdzh\/"><picture>.*?<\/picture><\/a>/)?.[0];
  const before = cover(readFileSync(readme, 'utf8'));
  assert.equal(before?.match(/curve(-mobile)?\.svg\?v=[a-f\d]+/g)?.length, 2);
  data.repos[0].stars++;
  assert.deepEqual(update(data, root), ['README.md', 'site/data.json']);
  assert.equal(cover(readFileSync(readme, 'utf8')), before);
  data.days.push(1234);
  data.prs.push({ repo: 'example/repo', number: 5, title: 'A < B & C', date: '2025-01-01' });
  assert.equal(update(data, root).length, 5);
  assert.deepEqual(update(data, root), []);
  const md = readFileSync(readme, 'utf8');
  assert.notEqual(cover(md), before);
  assert(md.startsWith('开头') && md.endsWith('结尾'));
  assert.match(md, /A &lt; B &amp; C/);
  assert.match(md, /2025-01-01/);
  assert.match(readFileSync(new URL('site/curve-mobile.svg', root), 'utf8'), /01\.01 峰值　1234 次/);
  assert.throws(() => render(data, '没有标记'), /标记异常/);
});
