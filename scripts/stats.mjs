import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { request } from './github.mjs';

// 搜索只返回 GitHub 已索引的提交。按作者时间换算北京时间，不把推送时间或贡献次数当作工时。
export function hourCard({ items, total_count, incomplete_results }, day) {
  assert(incomplete_results === false && Number.isSafeInteger(total_count) && total_count > 0 &&
    items.length === Math.min(100, total_count), '公开提交结果不完整');
  const hours = Array(24).fill(0);
  const seen = new Set();
  for (const { sha, author, commit, repository } of items) {
    const date = commit.author.date;
    const key = `${repository.full_name}/${sha}`;
    assert(repository.private === false && author?.login === 'zxbdzh' && /^[a-f0-9]{40}$/.test(sha) &&
      !seen.has(key) && /(?:Z|[+-]\d\d:\d\d)$/.test(date) && Number.isFinite(Date.parse(date)), '非预期公开提交');
    seen.add(key);
    hours[(new Date(date).getUTCHours() + 8) % 24]++;
  }
  const max = Math.max(...hours);
  const bars = hours.map((n, i) => {
    const h = n * 80 / max;
    const x = 22 + i * 32;
    return `<rect x="${x}" y="${(125 - h).toFixed(1)}" width="22" height="${h.toFixed(1)}" rx="3" fill="${n === max ? '#d99312' : '#388bfd'}"><title>${i} 时：${n} 次</title></rect>`;
  });
  const ticks = hours.map((_, i) => i % 3 ? '' :
    `<text class="${i % 6 ? 'minor' : 'tick'}" x="${i ? 33 + i * 32 : 16}" y="154" text-anchor="${i ? 'middle' : 'start'}">${String(i).padStart(2, '0')}:00</text>`);
  const peaks = hours.flatMap((n, i) => n === max ? [i] : []);
  const peakLabel = peaks.length <= 2 ? peaks.join('、') + ' 点 · ' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 802 168" data-day="${day}" role="img" aria-labelledby="title desc">
<title id="title">最近 ${items.length} 次公开提交的作者时段（北京时间）</title>
<desc id="desc">从零时起每小时的提交次数：${hours.join('、')}</desc>
<style>
  text{font:16px 'Segoe UI','Microsoft YaHei',sans-serif;fill:#59636e}.peak{font-weight:600;fill:#24292f}
  @media(max-width:540px){text{font-size:25px}.minor{display:none}}
  @media(prefers-color-scheme:dark){text{fill:#adbaca}.peak{fill:#f0f6fc}}
</style>
<text x="16" y="23">北京时间 · 最近 ${items.length} 次公开提交</text>
<text class="peak" x="784" y="23" text-anchor="end">${peakLabel}峰值 ${max} 次</text>
<path d="M16 45H786 M16 85H786 M16 125H786" stroke="#8494a6" stroke-dasharray="4 5" opacity=".35"/>
${bars.join('\n')}
${ticks.join('')}
</svg>\n`;
}

// 只接受锁定版本的完整图例。解析失败就沿用上一次成功的图片。
function languageCard(source) {
  const entries = [...source.matchAll(/<circle\b[^>]*fill="(#[\da-f]{6})"[^>]*\/>\s*<text data-testid="lang-name"[^>]*>\s*([^<>]+?)\s+([\d.]+)%\s*<\/text>/gi)]
    .map(([, color, label, value]) => ({ color, label, value: Number(value) }));
  const sum = entries.reduce((n, e) => n + e.value, 0);
  assert(entries.length >= 1 && entries.length <= 8 && Math.abs(sum - 100) < .1, '语言图例不完整');
  // 只合并第六至第八项，不重算前五项占比。末行吸收四舍五入误差。
  const small = entries.slice(0, 5);
  if (entries.length > 5) {
    const remainder = 100 - small.reduce((n, e) => n + e.value, 0);
    small.push({ color: '#8794a8', label: '其他', value: Math.max(0, remainder) });
  }
  function legend(rows, compact) {
    let offset = 0;
    const bar = rows.map(({color, value}) => {
      const start = offset;
      offset += value;
      return `<rect fill="${color}" x="${start.toFixed(2)}%" width="${value.toFixed(2)}%" height="8"/>`;
    });
    const labels = rows.map(({color, label, value}, i) => {
      const y = 74 + (compact ? i * 21 : i % 4 * 30);
      const right = !compact && i >= 4;
      const text = label.length <= 14 ? label : label.slice(0, 13) + '…';
      return `<g transform="translate(0 ${y})">
  <circle cx="${right ? '53%' : '5%'}" cy="-4" r="4.5" fill="${color}"/>
  <text x="${right ? '53%' : '5%'}" dx="11">${text}</text>
  <text text-anchor="end" x="${compact || right ? '96%' : '48%'}">${value.toFixed(2)}%</text>
</g>`;
    });
    return `<g class="${compact ? 'small' : 'wide'}">
<svg x="5%" y="43" width="90%" height="8">${bar.join('')}</svg>
${labels.join('\n')}
</g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" role="img" data-testid="lang-name" data-layout="responsive">
<title>开源代码语言分布</title>
<desc>前八种语言的代码字节占比：${entries.map(e => e.label + ' ' + e.value + '%').join('、')}</desc>
<style>
  text{font:13px 'Segoe UI',Arial,sans-serif;fill:#475569}.heading{font-size:17px;font-weight:600;fill:#0969da}
  .frame{fill:#fff;stroke:#d1d9e0}.small{display:none}
  @media(max-width:319px){.small{display:inline}.wide{display:none}text{font-size:14px}}
  @media(prefers-color-scheme:dark){.frame{fill:#0d1117;stroke:#3d444d}text{fill:#b7c2cf}.heading{fill:#58a6ff}}
</style>
<rect class="frame" x=".5" y=".5" width="99.5%" height="195" rx="10"/>
<text class="heading" x="5%" y="29">开源代码语言分布</text>
${legend(entries, false)}
${legend(small, true)}
</svg>\n`;
}

// 两张 Extended 卡必须同时有效才覆盖上一对，避免把限流错误图写进主页。
export function cleanCard(source, kind) {
  const marker = kind === 'overview' ? 'prs_merged' : 'lang-name';
  assert(/^\s*<svg\s/.test(source) && /<\/svg>\s*$/.test(source) && source.includes(`data-testid="${marker}"`) &&
    !/Something went wrong|<script|<foreignObject/i.test(source), '统计卡不可用');
  if (source.includes('data-layout="responsive"')) return source;
  if (kind === 'languages') return languageCard(source);
  // 固定高度、按实际图宽排版，避免在手机上缩小整张卡的文字。
  assert(source.includes('viewBox="0 0 392 190"') && source.includes('width="391"'), '统计卡尺寸变化');
  return source.trim().replace(/, Rank: [^<]+<\/title>/, '</title>')
    .replace(/width="392"\s+height="190"\s+viewBox="0 0 392 190"/, 'width="100%" height="100%" data-layout="responsive"')
    .replace('width="391"', 'width="99.5%"').replace('height="99%"', 'height="195"')
    .replace('translate(25, 35)', 'translate(16, 29)')
    .replaceAll('translate(25, 0)', 'translate(16, 0)')
    .replaceAll('x="174.01"', 'x="100%" dx="-32" text-anchor="end"')
    .replace('</style>', `  .stat{font-size:15px}.header{font-size:17px}
          @media(max-width:259px){.stat{font-size:13px}}
          @media(prefers-color-scheme:dark){.stat{fill:#b7c2cf}}
        </style>`)
    .replace(/[ \t]+$/gm, '') + '\n';
}

if (import.meta.main) {
  const dir = new URL('../site/', import.meta.url);
  let cards;
  try {
    cards = ['overview', 'languages'].map(name => [name, cleanCard(readFileSync(name + '.svg', 'utf8'), name)]);
  } catch {
    console.warn('统计卡生成未完成，保留上次成功的双卡。');
  }
  // 落盘出错必须中断工作流，不能让后续步骤提交半对图片。
  for (const [name, svg] of cards ?? []) writeFileSync(new URL(name + '.svg', dir), svg);
  try {
    const response = await request('/search/commits?q=author:zxbdzh+is:public&sort=author-date&order=desc&per_page=100');
    const day = new Date().toISOString().slice(0, 10);
    writeFileSync(new URL('hours.svg', dir), hourCard(response, day));
  } catch {
    console.warn('公开提交时段暂不可用，保留旧图。');
  }
}
