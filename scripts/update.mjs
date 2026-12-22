import assert from 'node:assert/strict';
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

在其他账号的 **${repos.length}** 个仓库里，[**${data.prs.length}** 个 PR 已合并 ↗](${searchUrl(period)})。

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

export function render(data, readme) {
  const start = '<!-- profile:start -->', end = '<!-- profile:end -->';
  assert(readme.split(start).length === 2 && readme.split(end).length === 2 && readme.indexOf(start) < readme.indexOf(end), 'README 自动区标记异常');
  assert.deepEqual(data.repos.map(r => r.name), Object.keys(projects));
  const next = [readme.slice(0, readme.indexOf(start) + start.length), contributions(data), works(data.repos), readme.slice(readme.indexOf(end))].join('\n\n');
  return {
    'README.md': next,
    'site/data.json': JSON.stringify(data) + '\n',
    'site/curve.svg': chart(data),
    'site/curve-mobile.svg': chart(data, true),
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
