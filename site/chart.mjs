export function dateAt(first, i) {
  return new Date(Date.parse(first) + i * 86400000).toISOString().slice(0, 10);
}

export function summary({ first, days }) {
  let best = 0, run = 0;
  for (const n of days) {
    run = n ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return {
    last: dateAt(first, days.length - 1),
    total: days.reduce((sum, n) => sum + n, 0).toLocaleString('en-US'),
    active: days.filter(Boolean).length, best,
    peak: days.lastIndexOf(Math.max(...days)),
  };
}

// 点选指示器和两种尺寸的折线共用同一套坐标，滚动到下一年也不依赖固定日期。
export function layout(days, mobile) {
  const base = mobile ? 460 : 320;
  const height = mobile ? 647 : 448;
  const scale = (mobile ? 224 : 179) / Math.max(1, ...days);
  const x = i => +(48 + 904 * i / (days.length - 1)).toFixed(2);
  const y = i => +(base - days[i] * scale).toFixed(2);
  return { base, height, x, y };
}

export function chart(data, mobile = false) {
  const { first, days } = data;
  const { last, total, active, best, peak } = summary(data);
  const { base, height, x, y } = layout(days, mobile);
  const size = (large, small) => mobile ? small : large;
  const points = days.map((_, i) => `${x(i)},${y(i)}`).join(' ');
  const fmt = date => date.replaceAll('-', '.');
  const ticks = [];
  for (let i = 0; i < days.length; i++) {
    const date = dateAt(first, i);
    if (!date.endsWith('-01')) continue;
    const month = Number(date.slice(5, 7));
    if (mobile && (month - 1) % 3 !== 0) continue;
    ticks.push(`<text class="time" text-anchor="middle" x="${x(i)}" y="${base + size(33, 51)}">${month}月</text>`);
  }
  const peakLabel = `${fmt(dateAt(first, peak).slice(5))} 峰值　${days[peak]} 次`;
  // 峰值也可能出现在年初。左半边的标注放到图表留白，避免压住签名。
  const right = x(peak) > 590;
  const labelX = right ? x(peak) - size(74, 65) : x(peak) + 32;
  const labelY = right ? y(peak) + size(6, 10) : y(peak) + size(50, 42);
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="title desc" width="1000" height="${height}" viewBox="0 0 1000 ${height}">
<title id="title">zxbdzh · 每日贡献</title>
<desc id="desc">${first} 至 ${last}，累计 ${total} 次贡献，活跃 ${active} 天，最长连续 ${best} 天。${peakLabel}。</desc>
<style>
text{font-family:Arial,"Microsoft YaHei",sans-serif;fill:#edf4ff}
.time{font-size:${size(16, 28)}px;fill:#9eb4e1}.num{font-family:Consolas,"Liberation Mono",monospace;letter-spacing:-.045em}.muted{fill:#c1ccec}
@media(prefers-reduced-motion:no-preference){.run{animation:ink 1.55s cubic-bezier(.35,0,.25,1) both}.pin{animation:appear .34s 1.1s both}}
@keyframes ink{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}@keyframes appear{from{opacity:0}to{opacity:1}}
</style>
<defs>
<linearGradient id="ink" x1="0" x2="1" y1="0" y2="0"><stop stop-color="#686fff"/><stop offset=".32" stop-color="#ac7ef8"/><stop offset=".56" stop-color="#697bff"/><stop offset=".78" stop-color="#45abff"/><stop offset="1" stop-color="#6cf5ff"/></linearGradient>
<radialGradient id="sky" cx="63%" cy="62%" r="67%" gradientTransform="translate(0 .17) scale(1 .75)"><stop stop-color="#252662"/><stop offset=".57" stop-color="#111738"/><stop offset="1" stop-color="#060916"/></radialGradient>
</defs>
<rect width="1000" height="${height}" fill="url(#sky)"/>
<text x="45" y="${size(100, 125)}" font-size="${size(75, 95)}" letter-spacing="-3" font-weight="700" textLength="${size(250, 324)}" lengthAdjust="spacingAndGlyphs">zxbdzh</text>
<rect x="${size(306, 380)}" y="${size(94, 117)}" width="${size(36, 47)}" height="${size(6, 8)}" fill="#67f2fe"/>
<text x="48" y="${size(148, 190)}" font-size="${size(23, 35)}" class="muted">重复的事做两遍，第三遍写工具。</text>
<text text-anchor="end" x="954" y="${size(80, 105)}" class="num" font-size="${size(46, 65)}" font-weight="600">${total}<tspan font-family="Arial,Microsoft YaHei,sans-serif" font-weight="400" letter-spacing="0" class="muted" font-size="${size(20, 31)}" dx="14">次贡献</tspan></text>
<line x1="48" x2="952" y1="${base}" y2="${base}" stroke="#455680"/>
<polyline points="48,${base} ${points} 952,${base}" fill="url(#ink)" opacity=".2"/>
<polyline class="run" points="${points}" fill="none" stroke="url(#ink)" stroke-width="${size(2.15, 3.6)}" stroke-linejoin="round" stroke-linecap="round" pathLength="1" stroke-dasharray="1"/>
<g class="pin"><circle cx="${x(peak)}" cy="${y(peak)}" r="${size(5.6, 9)}" fill="#67f2fe" stroke="#060916" stroke-width="2"/>
<text text-anchor="${right ? 'end' : 'start'}" x="${labelX}" y="${labelY}" font-size="${size(18, 29)}" style="fill:#67f2fe">${peakLabel}</text></g>
${ticks.join('\n')}
<g font-size="${size(18.3, 29)}"><text x="48" y="${size(411, 593)}" class="muted">${fmt(first)} – ${fmt(last)}</text><text text-anchor="end" x="952" y="${size(411, 593)}" class="muted">活跃 <tspan fill="#eff5ff" font-weight="600">${active}</tspan> 天　·　最长连续 <tspan fill="#eff5ff" font-weight="600">${best}</tspan> 天</text></g>
</svg>\n`;
}
