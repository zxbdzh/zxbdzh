import { dateAt } from '../site/chart.mjs';
import { escapeText } from '../site/works.mjs';
import icons from './merge-icons.json' with { type: 'json' };

// 固定到上游的应用图标，SVG 作为 README 图片时不能再向外加载子图。
const art = {
  'mytv-android/myMusic': { icon: 'myMusic', brief: '桌面歌词随歌曲封面换色' },
  'kunkundi/crossdesk': { icon: 'crossdesk', brief: '安卓端批量发送文件' },
  'spacering-net/codeg': { icon: 'codeg', brief: '从聊天记录直接打开文件' },
  'beautifulrem/tdl-next': { icon: 'tdl-next', brief: '编写 Telegram 文件操作指南' },
  'CinderDesk/crossdesk': { icon: 'crossdesk', brief: '验证剪贴板 PNG 兼容性' },
};

// 缩略新仓库的长名称和标题；完整内容保留在替代文字和展开列表中。
function short(text, limit) {
  const chars = [...text];
  return escapeText(chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : text);
}
// 固定从日历末日向前看 30 天，各行使用同一纵轴，不能把 1 个 PR 画得和 8 个一样高。
export function mergeRows(repos, last) {
  const dates = Array.from({ length: 30 }, (_, i) => dateAt(last, i - 29));
  const activity = repos.map(({ rows }) => {
    const byDate = Map.groupBy(rows, row => row.date);
    return dates.map(date => byDate.get(date)?.length ?? 0);
  });
  const max = Math.max(1, ...activity.flat());
  const entries = repos.map(({ repo, rows, peek, id }, i) => {
    const [owner, name] = repo.split('/');
    const project = art[repo];
    const icon = project ? `<use href="#icon-${project.icon}"/>` :
      `<text class="name" x="18" y="24" text-anchor="middle">${escapeText(name[0].toUpperCase())}</text>`;
    const bars = activity[i].map((n, j) => n ? `M${j * 4.5} 0v-${4 + Math.round(16 * n / max)}` : '').join('');
    const count = `${rows.length}<tspan class="unit" dx="4">PR</tspan>`;
    return `<g class="row" id="${id}">
<g transform="translate(3 9)">${icon}</g>
<g class="wide">
  <text class="name" x="55" y="23">${short(name, 12)}</text>
  <text class="owner" x="55" y="41">${short(owner, 16)}</text>
  <text class="desc" x="190" y="32">${project ? escapeText(peek) : short(peek, 21)}</text>
</g>
<g class="compact">
  <text class="name" x="50" y="22">${short(name, 10)}<tspan class="owner" dx="7">${short(owner, 13)}</tspan></text>
  <text class="desc" x="50" y="41">${project?.brief ?? short(peek, 12)}</text>
  <text class="count" x="100%" dx="-3" y="22">${count}</text>
</g>
<svg class="wide" x="100%" overflow="visible">
  <g class="trend" transform="translate(-249 34)" stroke-width="3.2" stroke-linecap="round">
    <path class="guide" d="M0 0H131" stroke-dasharray="0 4.5"/>
    <path d="${bars}" stroke="url(#activity)"/>
  </g>
  <use href="#badge"/>
  <text class="count" x="-12" y="32">${count}</text>
</svg>
</g>`;
  });
  // 所有表头共用一份 SVG。README 通过片段选择行，按图片实际宽度换行，不依赖浏览器窗口宽度。
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">
<style>
text{font:14px "Segoe UI",Arial,"Microsoft YaHei",sans-serif;fill:#19243a}
.name{font-size:17px;font-weight:700}.owner{font-size:12px;font-weight:400;fill:#576681}.desc{fill:#354259}
.count{fill:#6846c3;font-size:16px;font-weight:700;text-anchor:end}.unit{font-size:13px;font-weight:500}
.badge{fill:#f3efff}.merge{stroke:#7852d6}.guide{stroke:#dbe3f0}.rule{fill:#e2e9f3}
.row,.compact{display:none}.row:target{display:inline}
@media(max-width:760px){.trend{display:none}}
@media(max-width:610px){.wide{display:none}.compact{display:inline}.name{font-size:16px}.desc{font-size:13px}.owner{font-size:11.5px}.count{font-size:15px}}
@media(max-width:255px){.name{font-size:14px}.owner{font-size:10px}.desc{font-size:12px}.count,.unit{font-size:12px}}
@media(prefers-color-scheme:dark){text{fill:#eff5ff}.desc{fill:#cbd7eb}.owner{fill:#a2b3cd}.badge{fill:#292444}.merge{stroke:#b69aff}.count{fill:#cebaff}.guide{stroke:#35445c}.rule{fill:#303c52}}
</style>
<defs>
${Object.entries(icons).map(([key, { data, source }]) =>
  `<image id="icon-${key}" width="36" height="36" href="${data}"><desc>${source}</desc></image>`).join('\n')}
<linearGradient id="activity" gradientUnits="userSpaceOnUse" x1="0" y1="-20" x2="0" y2="0"><stop stop-color="#a871fb"/><stop offset="1" stop-color="#437bff"/></linearGradient>
<g id="badge" transform="translate(-89 27)">
  <rect class="badge" width="88" height="28" y="-14" rx="14"/>
  <g class="merge" transform="translate(8)" stroke-width="1.8" fill="none">
    <circle cx="5" cy="-6" r="2.4"/><path d="M5 -3.6V4M5 -3.6Q6 1 13 1"/><circle cx="15.5" cy="1" r="2.4"/><circle cx="5" cy="6.4" r="2.4"/>
  </g>
</g>
</defs>
<rect class="rule" width="100%" height="1" y="55"/>
${entries.join('\n')}
</svg>\n`;
}
