import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dateAt, layout, summary } from '../site/chart.mjs';
import { sky, slogan } from '../site/sky.mjs';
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
  return `### 也给别人的项目写代码

**${repos.length}** 个外部仓库 · [**${data.prs.length}** 个已合并的 PR](${searchUrl(period)})

${details.join('\n\n')}`;
}

function works(repos) {
  // 同一张自适应图按仓库片段选行，整行始终是对应项目的原生链接。
  const showcase = asset('showcase');
  const rows = repos.map(({ name, stars, forks }) =>
    `<a href="https://github.com/zxbdzh/${name}" title="★ ${stars} · Fork ${forks}"><picture><img width="100%" height="82" src="${showcase}#${name}" alt="${projects[name]}"></picture></a>`);
  return `### 我给自己做的工具

${rows.join('\n')}

<details>
<summary>更多工具：笔记、开发、教学</summary>

- **写笔记**　用 [思源发布](https://github.com/zxbdzh/siyuan-publish) 分享文章，或用 [S3 Export & Assets](https://github.com/zxbdzh/siyuan-plugin-export-s3-markdown) 把图片和附件一起导出。
- **写代码**　[统一搜索](https://github.com/zxbdzh/unified-search-mcp) 让助手能查网页、仓库和论文。想给别人看本机页面时，用 [PassNAT CLI](https://github.com/zxbdzh/passnat-cli) 分享预览。
- **用 Pi**　直接在终端[看图](https://github.com/zxbdzh/pi-show-image)、[查余额](https://github.com/zxbdzh/pi-newapi-balance)，任务结束时[接收桌面通知](https://github.com/zxbdzh/pi-notify)。
- **配环境**　改 Windows 的 PATH 之前，用 [ToolNest](https://github.com/zxbdzh/toolnest) 留个快照，改乱了能对比、恢复。
- **在教室**　[广播机房屏幕](https://github.com/zxbdzh/lan-classroom-control)，把 [PDF 笔记变成练习题](https://github.com/zxbdzh/xige-quiz-nuxt)。

</details>`;
}

function cover(version, first, { last, total, active, best }) {
  const alt = `${first} 至 ${last}，${total} 次贡献，活跃 ${active} 天，最长连续 ${best} 天。点击按日期查看。`;
  return `### 写代码的日子

<a href="https://zxbdzh.github.io/zxbdzh/#activity"><picture><source media="(max-width: 920px)" srcset="${base}/curve-mobile.svg?v=${version}"><img width="100%" src="${base}/curve.svg?v=${version}" alt="${alt}"></picture></a>`;
}

// 只对提交到仓库的静态图取内容版本；换图后 GitHub 的旧缓存不会盖住新稿。
function asset(name) {
  const file = readFileSync(new URL(`../site/${name}.svg`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  return `${base}/${name}.svg?v=${hash('sha256', file).slice(0, 12)}`;
}

function intro() {
  return `<picture><img width="100%" height="200" src="${asset('hello')}" alt="嗨，我是 zxbdzh。${slogan}我喜欢听歌，也喜欢给自己写软件。找书签、存视频、切歌，哪里麻烦就改哪里。"></picture>

[博客](https://blog.zxbdwy.online)　·　[B 站](https://space.bilibili.com/106360063)　·　[Gitee](https://gitee.com/zxbdzh)　·　[全部仓库 ↗](https://github.com/zxbdzh?tab=repositories)

### 常用技术

<picture><img width="100%" height="96" src="${asset('stack')}" alt="Go、Rust、TypeScript、Python、Tauri、React、Svelte、Node.js"></picture>`;
}

// README 只展示活跃天数和原始折线；点开后仍是 Pages 的完整逐日图表。
function activity({ first, days }, mobile = false) {
  const { last, active, peak, total, best } = summary({ first, days });
  const { x, y, base } = layout(days, false);
  const points = days.map((_, i) => `${x(i)},${y(i)}`).join(' ');
  const label = dateAt(first, peak).slice(5).replace('-', '.') + ' 峰值　' + days[peak] + ' 次';
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="title desc" viewBox="0 0 ${mobile ? '480 175' : '900 160'}">
<title id="title">${first} 至 ${last}，${total} 次贡献，最长连续 ${best} 天</title>
<desc id="desc">${label}</desc>
<style>
text{font:14px "Segoe UI","Microsoft YaHei",sans-serif;fill:#536271}.count{font-size:32px;font-weight:700;fill:#20242a}
svg{color:#1c64bc}@media(prefers-color-scheme:dark){svg{color:#58a6ff}text{fill:#b5c3d3}.count{fill:#f0f6fc}}
</style>
<defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".42"/><stop offset="1" stop-color="currentColor" stop-opacity=".03"/></linearGradient></defs>
<text class="count" x="2" y="${mobile ? 32 : 68}">${active} 天</text>
<text x="${mobile ? 136 : 2}" y="${mobile ? 30 : 96}">有贡献记录</text>
<svg x="${mobile ? 2 : 150}" y="${mobile ? 46 : 4}" width="${mobile ? 476 : 746}" height="${mobile ? 98 : 123}" viewBox="44 72 912 160" preserveAspectRatio="none">
  <path stroke="currentColor" opacity=".24" stroke-dasharray="5 6" d="M48 78H952 M48 128H952 M48 178H952 M48 228H952"/>
  <polyline fill="url(#fade)" points="48,${base} ${points} 952,${base}"/>
  <polyline points="${points}" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" fill="none"/>
</svg>
<text x="${mobile ? 2 : 152}" y="${mobile ? 166 : 152}">${first}</text><text x="${mobile ? 478 : 895}" text-anchor="end" y="${mobile ? 166 : 152}">${last}</text>
</svg>\n`;
}

export function render(data, readme, icons = cache) {
  const start = '<!-- profile:start -->', end = '<!-- profile:end -->';
  assert(readme.split(start).length === 2 && readme.split(end).length === 2 && readme.indexOf(start) < readme.indexOf(end), 'README 自动区标记异常');
  assert.deepEqual(data.repos.map(r => r.name), Object.keys(projects));
  // 原图会缓存五分钟，只有图形内容变更才更新两种尺寸的地址。
  const desktop = activity(data), mobile = activity(data, true);
  const version = hash('sha256', desktop + mobile).slice(0, 12);
  const stars = sky(data.starred, false).svg, smallStars = sky(data.starred, true).svg;
  // 用仓库名而非排名定位图片，旧 README 遇到新排序也不会展开另一个仓库。
  const repos = groups(data.prs).sort((a, b) => b.rows.length - a.rows.length)
    .map(group => ({ ...group, id: group.repo.replace('/', '.'), logo: icons[group.repo] }));
  const stats = summary(data);
  const merges = mergeRows(repos, stats.last);
  const mergeVersion = hash('sha256', merges).slice(0, 12);
  const next = [
    readme.slice(0, readme.indexOf(start) + start.length),
    intro(), works(data.repos), contributions(data, repos, mergeVersion, stats.last),
    cover(version, data.first, stats),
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
