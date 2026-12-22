import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { chart, summary } from '../site/chart.mjs';
import { escapeText, groups, projects, searchUrl } from '../site/works.mjs';
import { collect } from './github.mjs';

function contributions(data) {
  const { last, total, active, best } = summary(data);
  const period = `${data.first}..${last}`;
  const repos = groups(data.prs);
  const details = repos.map(({ repo, rows, peek }) => {
    const links = rows.map(pr => `  <li>${pr.date.slice(5)}　<a href="${pr.url}">#${pr.number}　${escapeText(pr.label)}</a></li>`);
    return `<details>
<summary><strong>${repo}</strong>　${rows.length} PR · ${escapeText(peek)}</summary>
<ul>
${links.join('\n')}
</ul>
</details>`;
  });
  return `## 开源贡献

${data.first} 至 ${last}　·　**${total}** 次贡献　·　活跃 **${active}** 天　·　最长连续 **${best}** 天

在 **${repos.length}** 个外部仓库中，[**${data.prs.length}** 个 PR 已合并 ↗](${searchUrl(period)})。

${details.join('\n\n')}`;
}

function works(repos) {
  const card = ({ name }) => `<a href="https://github.com/zxbdzh/${name}"><img src="./site/cards/${name}.svg" width="100%" alt="${projects[name]}"></a>`;
  const stats = ({ name, stars, forks }) => `<a href="https://github.com/zxbdzh/${name}/stargazers">★ ${stars}</a>　·　<a href="https://github.com/zxbdzh/${name}/forks">Fork ${forks}</a>`;
  const cell = repo => `<td width="50%" valign="top">${card(repo)}<br>${stats(repo)}</td>`;
  return `## 我做的工具

<table>
<tr>${cell(repos[0])}${cell(repos[1])}</tr>
<tr>${cell(repos[2])}<td width="50%">${card(repos[3])}<br>${stats(repos[3])}<br>${card(repos[4])}<br>${stats(repos[4])}</td></tr>
</table>`;
}

function cover(version) {
  // GitHub 会把多行内联标签拆成几段，首图与外层链接须保持在同一行。
  const base = 'https://raw.githubusercontent.com/zxbdzh/zxbdzh/main/site';
  return `<a href="https://zxbdzh.github.io/zxbdzh/"><picture><source media="(max-width: 620px)" srcset="${base}/curve-mobile.svg?v=${version}"><img width="100%" src="${base}/curve.svg?v=${version}" alt="zxbdzh · 重复的事做两遍，第三遍写工具。点开逐日贡献与合并记录。"></picture></a>

[按日期查看贡献与作品 ↗](https://zxbdzh.github.io/zxbdzh/)　·　[GitHub 个人主页](https://github.com/zxbdzh)`;
}

export function render(data, readme) {
  const start = '<!-- profile:start -->', end = '<!-- profile:end -->';
  assert(readme.split(start).length === 2 && readme.split(end).length === 2 && readme.indexOf(start) < readme.indexOf(end), 'README 自动区标记异常');
  assert.deepEqual(data.repos.map(r => r.name), Object.keys(projects));
  // 原图会缓存五分钟，只有图形内容变更才更新两种尺寸的地址。
  const desktop = chart(data), mobile = chart(data, true);
  const version = hash('sha256', desktop + mobile).slice(0, 12);
  const next = [
    readme.slice(0, readme.indexOf(start) + start.length),
    cover(version), contributions(data), works(data.repos),
    readme.slice(readme.indexOf(end)),
  ].join('\n\n');
  return {
    'README.md': next,
    'site/data.json': JSON.stringify(data) + '\n',
    'site/curve.svg': desktop,
    'site/curve-mobile.svg': mobile,
  };
}

export function update(data, root = new URL('../', import.meta.url)) {
  const existing = file => readFileSync(new URL(file, root), 'utf8').replaceAll('\r\n', '\n');
  // 所有来源和输出都校验完再落盘。不写采集时间，以免空跑也触发提交。
  const files = render(data, existing('README.md'));
  const changes = [];
  for (const [file, value] of Object.entries(files)) {
    try {
      if (existing(file) === value) continue;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    changes.push(file);
  }
  for (const file of changes) writeFileSync(new URL(file, root), files[file]);
  return changes;
}

if (import.meta.main) {
  const data = await collect();
  const changes = update(data);
  console.log(summary(data).total, '次贡献，', data.prs.length, '个 PR；', changes.join(', ') || '无变化');
}
