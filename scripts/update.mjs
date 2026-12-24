import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { chart, summary } from '../site/chart.mjs';
import { sky, starTotal } from '../site/sky.mjs';
import { escapeText, groups, projects, searchUrl } from '../site/works.mjs';
import { collect } from './github.mjs';
import { mergeRows } from './merge-rows.mjs';
import { refreshIcons } from './merge-icons.mjs';
import cache from './merge-icons.json' with { type: 'json' };

const base = 'https://raw.githubusercontent.com/zxbdzh/zxbdzh/main/site';

function contributions(data, repos, version, last) {
  const period = `${data.first}..${last}`;
  const details = repos.map(({ repo, rows, peek, id, logo }) => {
    const links = rows.map(pr => `  <li><code>${pr.date.slice(5)}</code>　<a href="${pr.url}">#${pr.number}　${escapeText(pr.label)}</a></li>`);
    const avatar = logo && !logo.path ? ' · 图为仓库所属账号头像' : '';
    const alt = `${repo} · ${escapeText(peek).replaceAll('"', '&quot;')} · ${rows.length} 个已合并 PR${avatar}`;
    // 图片须放在 picture 中，否则 GitHub 会自动加原图链接，点整行就不能展开。
    return `<details>
<summary><picture><img width="92%" height="56" align="absmiddle" src="${base}/merges.svg?v=${version}#${id}" alt="${alt}" title="${repo} 的合并记录${avatar} · 柱形图为近 30 天每日合并数"></picture></summary>
<ul>
${links.join('\n')}
</ul>
</details>`;
  });
  return `## 开源足迹

**${repos.length}** 个外部仓库 · [**${data.prs.length}** 个已合并的 PR](${searchUrl(period)})

${details.join('\n\n')}`;
}

function works(repos) {
  // 用图片固有宽度和自然换行，不在手机上用表格挤成两列。
  const cards = repos.map(({ name, stars, forks }) => {
    const wide = name === 'agent-guard';
    const mobile = wide ? `<source media="(max-width: 920px)" srcset="${base}/cards/agent-guard-mobile.svg?v=sky">` : '';
    return `<a href="https://github.com/zxbdzh/${name}" title="★ ${stars} · Fork ${forks}"><picture>${mobile}<img width="${wide ? '100%' : 412}" src="${base}/cards/${name}.svg?v=sky" alt="${projects[name]}"></picture></a>`;
  });
  return `## 我做的工具

<p align="center">
${cards.join('\n')}
</p>

<details>
<summary>更多工具：笔记、开发、教学</summary>

- **写笔记**　用 [思源发布](https://github.com/zxbdzh/siyuan-publish) 分享文章，或用 [S3 Export & Assets](https://github.com/zxbdzh/siyuan-plugin-export-s3-markdown) 把图片和附件一起导出。
- **写代码**　[统一搜索](https://github.com/zxbdzh/unified-search-mcp) 让助手能查网页、仓库和论文。想给别人看本机页面时，用 [PassNAT CLI](https://github.com/zxbdzh/passnat-cli) 分享预览。
- **用 Pi**　直接在终端[看图](https://github.com/zxbdzh/pi-show-image)、[查余额](https://github.com/zxbdzh/pi-newapi-balance)，任务结束时[接收桌面通知](https://github.com/zxbdzh/pi-notify)。
- **配环境**　改 Windows 的 PATH 之前，用 [ToolNest](https://github.com/zxbdzh/toolnest) 留个快照，改乱了能对比、恢复。
- **在教室**　[广播机房屏幕](https://github.com/zxbdzh/lan-classroom-control)，把 [PDF 笔记变成练习题](https://github.com/zxbdzh/xige-quiz-nuxt)。

平时写 TypeScript、Go、Python 和 Java / Spring。网页用 React 和 Vue，桌面端用 Tauri 和 Electron。

</details>`;
}

function cover(version, first, { last, total, active, best }) {
  const alt = `${first} 至 ${last}，${total} 次贡献，活跃 ${active} 天，最长连续 ${best} 天。点击按日期查看。`;
  return `## 开发动态

<a href="https://zxbdzh.github.io/zxbdzh/#activity"><picture><source media="(max-width: 920px)" srcset="${base}/curve-mobile.svg?v=${version}"><img width="100%" src="${base}/curve.svg?v=${version}" alt="${alt}"></picture></a>`;
}

function intro(starred, version) {
  const alt = `zxbdzh · 重复的事做两遍，第三遍写工具。${starred.length} 个公开非 Fork 项目收到 ${starTotal(starred)} 颗星。打开交互星图。`;
  return `<a href="https://zxbdzh.github.io/zxbdzh/"><picture><source media="(max-width: 920px)" srcset="${base}/stars-mobile.svg?v=${version}"><img width="100%" src="${base}/stars.svg?v=${version}" alt="${alt}"></picture></a>

[博客](https://blog.zxbdwy.online)　·　[B 站](https://space.bilibili.com/106360063)　·　[Gitee](https://gitee.com/zxbdzh)　·　[GitHub](https://github.com/zxbdzh?tab=repositories)`;
}

export function render(data, readme, icons = cache) {
  const start = '<!-- profile:start -->', end = '<!-- profile:end -->';
  assert(readme.split(start).length === 2 && readme.split(end).length === 2 && readme.indexOf(start) < readme.indexOf(end), 'README 自动区标记异常');
  assert.deepEqual(data.repos.map(r => r.name), Object.keys(projects));
  // 原图会缓存五分钟，只有图形内容变更才更新两种尺寸的地址。
  const desktop = chart(data), mobile = chart(data, true);
  const version = hash('sha256', desktop + mobile).slice(0, 12);
  const stars = sky(data.starred, false).svg, smallStars = sky(data.starred, true).svg;
  const skyVersion = hash('sha256', stars + smallStars).slice(0, 12);
  // 用仓库名而非排名定位图片，旧 README 遇到新排序也不会展开另一个仓库。
  const repos = groups(data.prs).sort((a, b) => b.rows.length - a.rows.length)
    .map(group => ({ ...group, id: group.repo.replace('/', '.'), logo: icons[group.repo] }));
  const stats = summary(data);
  const merges = mergeRows(repos, stats.last);
  const mergeVersion = hash('sha256', merges).slice(0, 12);
  const next = [
    readme.slice(0, readme.indexOf(start) + start.length),
    intro(data.starred, skyVersion), works(data.repos), cover(version, data.first, stats),
    contributions(data, repos, mergeVersion, stats.last),
    readme.slice(readme.indexOf(end)),
  ].join('\n\n');
  return {
    'README.md': next,
    'site/data.json': JSON.stringify(data) + '\n',
    'site/stars.svg': stars,
    'site/stars-mobile.svg': smallStars,
    'site/curve.svg': desktop,
    'site/curve-mobile.svg': mobile,
    'site/merges.svg': merges,
    'scripts/merge-icons.json': JSON.stringify(icons, null, 2) + '\n',
  };
}

export function update(data, root = new URL('../', import.meta.url), icons = cache) {
  const existing = file => readFileSync(new URL(file, root), 'utf8').replaceAll('\r\n', '\n');
  // 所有来源和输出都校验完再落盘。不写采集时间，以免空跑也触发提交。
  const files = render(data, existing('README.md'), icons);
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
  const root = new URL('../', import.meta.url);
  const data = await collect();
  const previous = JSON.parse(readFileSync(new URL('site/data.json', root), 'utf8'));
  const icons = await refreshIcons(data, previous, cache, { manual: process.env.GITHUB_EVENT_NAME === 'workflow_dispatch' });
  const changes = update(data, root, icons);
  console.log(summary(data).total, '次贡献，', data.prs.length, '个 PR；', changes.join(', ') || '无变化');
}
