import { dateAt, summary } from '../site/chart.mjs';
import { escapeText } from '../site/works.mjs';

// 日历投影改编自 lowlighter/metrics 的 isocalendar（MIT），使用已有访客日历，不另取私有贡献。
// https://github.com/lowlighter/metrics/blob/366f8b9dfe3a59656c67d5dcad9950f59c9bc96d/source/plugins/isocalendar/index.mjs
/*
MIT License

Copyright (c) 2020-present lowlighter

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/

const style = `<style>
  text{font:14px "Segoe UI",Arial,"Microsoft YaHei",sans-serif;fill:#59636e}
  .title{font-size:18px;font-weight:650;fill:#0969da}.n{font-size:28px;font-weight:650;fill:#1f2328}
  .frame{fill:#fff;stroke:#d1d9e0}.empty{fill:#ebeff4}.grid{stroke:#d8e0e8}
  @media(prefers-color-scheme:dark){text{fill:#b7c2cf}.title{fill:#58a6ff}.n{fill:#f0f6fc}
    .frame{fill:#0d1117;stroke:#30363d}.empty{fill:#273544}.grid{stroke:#384657}}
</style>`;

function panel(title, body, width = 392, height = 230) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">
<title>${title}</title>
${style}
<rect class="frame" x=".5" y=".5" width="${width-1}" height="${height-1}" rx="10"/>
${body}
</svg>\n`;
}

// GitHub 日历按周日开列。最后一列可以不足七天，不能把未来日期画成零贡献。
export function calendarCard({ first, days }) {
  const { last, best, total, peak } = summary({ first, days });
  const start = new Date(first).getUTCDay();
  const max = Math.max(1, days[peak]);
  const colors = ['#b5ddff', '#78b9fc', '#3b90f4', '#1667ce', '#0b4fa8'];
  const blocks = new Map();
  const months = [];
  const cells = days.map((n, i) => {
    const week = Math.floor((i + start) / 7), day = (i + start) % 7;
    const date = dateAt(first, i);
    // 对数分档避免一两个高峰把其他活跃日全部压成平地。颜色、柱高共用同一尺度。
    const level = n ? Math.max(1, Math.round(20 * Math.log1p(n) / Math.log1p(max))) : 0;
    if (!blocks.has(level)) {
      const h = level * 3;
      const face = level ? `fill="${colors[Math.floor((level-1) / 4)]}"` : 'class="empty"';
      blocks.set(level, `<g id="d${level}" ${face}>
  <path d="M0 0l12 2 -9 6 -12 -2Z" transform="translate(0 -${h})"/>
  <path d="M-9 ${6-h}l12 2v${h}l-12 -2Z M3 ${8-h}l9 -6v${h}l-9 6Z"/>
  <path d="M-9 ${6-h}l12 2v${h}l-12 -2Z" fill="#082b62" opacity=".18"/>
  <path d="M3 ${8-h}l9 -6v${h}l-9 6Z" fill="#082b62" opacity=".43"/>
</g>`);
    }
    const x = 88 + 13 * week, y = 132 + 2 * week;
    if (date.endsWith('-01') && days.length-i > 10) {
      months.push(`<text class="${months.length % 3 ? 'minor' : 'quarter'}" x="${x-60}" y="${y+73}">${Number(date.slice(5,7))}月</text>`);
    }
    return `<use href="#d${level}" x="${x-10*day}" y="${y+7*day}"/>`;
  });
  const milestones = [[total, '累计贡献（次）'], [best, '最长连续（天）'], [days[peak], '单日最高（次）']];
  return panel('立体贡献日历', `<defs>${[...blocks.values()].join('\n')}</defs>
<style>
  @media(max-width:560px){
    text{font-size:24px}.minor{display:none}.title{font-size:30px}.n{font-size:36px}
  }
</style>
<text class="title" x="24" y="41">立体贡献日历</text>
<text text-anchor="end" x="763" y="41">${first} 至 ${last}</text>
${cells.join('\n')}
${months.join('\n')}
<path class="grid" d="M24 325H764"/>
${milestones.map(([n, label], i) => `<g text-anchor="middle" transform="translate(${135+259*i} 371)"><text class="n">${n}</text><text y="33">${label}</text></g>`).join('\n')}`, 788, 428);
}

export function weekCard({first, days}) {
  const counts = Array(7).fill(0);
  const monday = (new Date(first).getUTCDay() + 6) % 7;
  days.forEach((n, i) => { counts[(i + monday) % 7] += n; });
  const max = Math.max(1, ...counts);
  return panel('每周贡献节奏', `<text class="title" x="22" y="34">每周贡献节奏</text>
<text x="22" y="60">按星期汇总本期贡献次数</text>
<path class="grid" d="M19 183H373"/>
${counts.map((n, i) => {
    const h = Math.round(n * 88 / max);
    return `<g text-anchor="middle" transform="translate(${43+51*i} 183)"><rect x="-14" y="-${h}" width="28" height="${h}" rx="4" fill="${n === max ? '#d99312' : '#388bfd'}"/><text y="-${h+9}">${n}</text><text y="25">周${'一二三四五六日'[i]}</text></g>`;
  }).join('\n')}`);
}

export function repoCard({primaryLanguages = []}) {
  const total = primaryLanguages.reduce((n, [, count]) => n + count, 0);
  const rows = primaryLanguages.slice(0, 5).map(([name, n], i) => {
    const width = Math.round(187 * n / primaryLanguages[0][1]);
    const label = name.length > 13 ? name.slice(0,12) + '…' : name;
    return `<g transform="translate(22 ${87 + i*29})"><text>${escapeText(label)}</text><rect class="empty" x="113" y="-10" width="187" height="9" rx="4"/><rect x="113" y="-10" width="${width}" height="9" rx="4" fill="#388bfd"/><text x="347" text-anchor="end">${n}</text></g>`;
  });
  return panel('仓库主语言', `<text class="title" x="22" y="34">仓库主语言</text>
<text x="22" y="60">${total ? '按主语言统计 ' + total + ' 个公开非 Fork 仓库 · 前五' : '暂无可识别的主语言'}</text>
${rows.join('\n')}`);
}
