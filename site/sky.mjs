import { escapeText } from './works.mjs';

export const slogan = '为了少点两下，我能写一晚上。';

// 星位只用于构图，不表示时间或排名。分屏保留触控间距，新增仓库也能逐一选到。
const slots = [[23,37],[69,39],[52,63],[41,19],[90,72],[6,58],[24,78],[36,53],[44,90],[92,20],[81,90],[65,11],[9,13],[63,86],[84,45]];
const paths = [[12,0,3,11,1,14,9],[0,5,6,7,0],[7,2,1],[6,8,2,13,10,4,14]];
export const capacity = slots.length;
export const starTotal = starred => starred.reduce((sum, [, n]) => sum + n, 0);
const repeat = (n, fn) => Array.from({length:n}, (_, i) => fn(i)).join('');

function horizon(w, h, mobile) {
  // 固定随机种子，数据不变时不让山脊和星尘触发新的提交。
  let seed = 970;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function ridge(nodes, fill) {
    let noise = 0;
    const line = repeat(Math.floor(w / 2), i => {
      const x = i * 2 / w;
      const j = nodes.findIndex(([u]) => u > x);
      const [a, b] = nodes[j - 1], [u, v] = nodes[j];
      noise = noise * .75 + (rand() - .5) * 3;
      const y = h - (mobile ? 76 : 104) * (b + (v - b) * (x - a) / (u - a));
      return (i * 2) + ',' + Math.round(y + noise) + ' ';
    });
    return `<polygon fill="${fill}" points="0,${h} ${line} ${w},${h-55} ${w},${h}"/>`;
  }
  const dust = repeat(4, k => {
    const d = repeat(85, () => 'M' + Math.round(rand()*w) + ' ' + Math.round(rand()*h*.9) + 'h.1');
    return `<path d="${d}" stroke="#d7e8ff" stroke-width="${.55+k*.19}" stroke-opacity="${.12+k*.08}" stroke-linecap="round"/>`;
  });
  return dust + ridge([[0,.78],[.08,.61],[.13,.67],[.23,.51],[.34,.83],[.45,.49],[.54,.66],[.62,.45],[.71,.55],[.76,.77],[.8,.62],[1,1.04]],'#303462') +
    ridge([[0,.64],[.13,.57],[.21,.31],[.32,.49],[.36,.45],[.47,.26],[.57,.44],[.75,.3],[.84,.65],[1,.51]],'#162451') +
    ridge([[0,.45],[.08,.35],[.16,.53],[.23,.59],[.29,.55],[.36,.32],[.48,.19],[.61,.24],[.7,.16],[.9,.51],[1,.6]],'#060d20');
}

// 小簇逐颗绘制。密集时直接标数，避免把一大簇星堆在同一个触控区。
function cluster(n) {
  if (n > 6) return '<use href="#spark" x="-8"/><text x="1" y="4" fill="#ffdf93" font-size="12">' + n + '</text>';
  const dots = n === 1 ? [[0,0,1]] : n === 2 ? [[-5,3,1.2],[6,-6,.79]] :
    n === 3 ? [[-7,4,1.03],[1,-8,.75],[8,2,.87]] : Array.from({length:n}, (_,i) => {
      const t = i * 2 * Math.PI/n;
      return [Math.round(Math.sin(t)*10),Math.round(Math.cos(t)*10),.78];
    });
  return dots.map(([x,y,s]) => `<use href="#spark" transform="translate(${x} ${y}) scale(${s})"/>`).join('');
}

export function sky(starred, mobile, offset = 0, interactive = false) {
  const [w,h] = mobile ? [380,534] : [900,358];
  const entries = starred.slice(offset, offset + capacity);
  const coords = entries.map((_,i) => {
    const [x,y] = slots[i];
    return mobile ? [Math.round(18+x*3.44),Math.round(201+y*2.32)] : [Math.round(387+x*4.95),Math.round(18+y*2.47)];
  });
  const lines = paths.map(ids => ids.filter(i => i < coords.length)).filter(ids => ids.length > 1)
    .map(ids => `<polyline points="${ids.map(i=>coords[i]).join(' ')}"/>`).join('');
  const start = Math.max(0,entries.findIndex(([name]) => name === 'QuickPane'));
  const [ox,oy] = mobile ? [72,475] : [237,271];
  const stars = entries.map(([name,n],i) => {
    const [x,y] = coords[i];
    const showName = !mobile && [1,3,4,12].includes(i) && name.length <= 13;
    const label = showName ? `<text x="${i===4?-22:i===12?12:0}" y="-22" fill="#dee7ff" font-size="12" text-anchor="middle">${escapeText(name)}</text>` : '';
    const attrs = interactive ? `role="button" tabindex="0" aria-label="${escapeText(name)} · ${n} 颗星" aria-pressed="${i===start}" data-star="${i}"` : '';
    return `<g class="dot" transform="translate(${x} ${y})" ${attrs}>
      <circle r="22" fill="transparent"/><circle class="ring" r="18" fill="none" stroke="#ffe3a2" opacity="${i===start?'.75':'0'}"/>
      <g class="shine" style="animation-delay:${200+i*83}ms">${cluster(n)}</g>${label}</g>`;
  }).join('\n');
  const angle = aim(coords[start] || [w/2,0]);
  function aim([x,y]) { return Math.atan2(y-oy,x-ox)*180/Math.PI; }
  const left = mobile ? 21 : 34;
  const tip = interactive ? '点亮一簇星，看看是哪个项目。' : '点击星图，去看看每颗星属于谁。';
  const button = !interactive ? `<g transform="translate(${w-167} ${h-56})"><rect width="142" height="37" rx="8" fill="#090f21" stroke="#394368"/><text x="71" y="24" font-size="15" fill="#fff2cb" text-anchor="middle">打开交互星图 ↗</text></g>` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" class="sky" role="${interactive?'group':'img'}" aria-label="zxbdzh · 公开非 Fork 仓库收到的 Star">
<style>
.sky{font-family:'Segoe UI','Microsoft YaHei',sans-serif}.sky .dot{outline:none;cursor:pointer}.sky .dot:hover .ring,.sky .dot:focus-visible .ring{opacity:1;stroke-width:2}
.sky .dot[aria-pressed=false] .ring{opacity:0}.sky .dot[aria-pressed=true] .ring,.sky .dot[aria-pressed=false]:is(:focus-visible,:hover) .ring{opacity:1}
.sky .beam{opacity:0;stroke:#d1ebff;stroke-width:1;stroke-dasharray:1}
@media(prefers-reduced-motion:no-preference){
.sky .shine{animation:kindle .65s both,glimmer 6s ease-in-out infinite}.sky .threads{animation:weave 2.3s ease both}.sky .meteor{animation:shoot 8s ease-in infinite}.sky .scope{transition:transform .38s ease-out}.sky .beam{animation:trace 1.65s both}
}
@keyframes kindle{from{opacity:0;transform:scale(.15)}70%{transform:scale(1.25)}to{opacity:1;transform:scale(1)}}
@keyframes glimmer{0%,40%,80%,100%{filter:brightness(1)}58%{filter:brightness(1.7)}}
@keyframes weave{from{clip-path:inset(-5px 100% -5px -5px)}to{clip-path:inset(-5px)}}
@keyframes shoot{0%,15%{opacity:0;transform:none}18%{opacity:1}24%,100%{opacity:0;transform:translate(-170px,81px)}}
@keyframes trace{0%{stroke-dashoffset:1;opacity:0}40%,55%{stroke-dashoffset:0;opacity:.75}100%{stroke-dashoffset:-1;opacity:0}}
</style>
<defs>
<clipPath id="edge"><rect width="100%" height="100%" rx="15"/></clipPath>
<linearGradient id="dusk" x2="0" y2="1"><stop stop-color="#03091c"/><stop offset=".38" stop-color="#0c1b40"/><stop offset=".68" stop-color="#263c79"/><stop offset=".84" stop-color="#705f9e"/><stop offset="1" stop-color="#faa181"/></linearGradient>
<linearGradient id="shade" x2="${mobile?0:.72}" y2="${mobile?.67:0}"><stop stop-color="#050a1c" stop-opacity=".94"/><stop offset=".6" stop-color="#050c20" stop-opacity=".65"/><stop offset="1" stop-color="#050a1c" stop-opacity="0"/></linearGradient>
<radialGradient id="haze"><stop stop-color="#477fea" stop-opacity=".49"/><stop offset="1" stop-color="#4179dd" stop-opacity="0"/></radialGradient>
<radialGradient id="halo"><stop stop-color="#ffcd70" stop-opacity=".53"/><stop offset="1" stop-color="#ffc662" stop-opacity="0"/></radialGradient>
<linearGradient id="tail"><stop stop-color="#faf6ff"/><stop offset="1" stop-color="#e2efff" stop-opacity="0"/></linearGradient>
<g id="spark"><circle r="12" fill="url(#halo)"/><path fill="#ffdf93" d="M0-7C1-1.9 1.6-1 6 0 1.6 1 1 2 0 7-1 2-1.6 1-6 0-1.6-1-1-1.9 0-7"/></g>
</defs>
<g clip-path="url(#edge)">
<rect width="100%" height="100%" fill="url(#dusk)"/>
<ellipse cx="70%" cy="40%" rx="49%" ry="36%" fill="url(#haze)" transform="rotate(-29 ${w*.7} ${h*.4})"/>
<rect width="100%" height="100%" fill="url(#shade)"/>
${horizon(w,h,mobile)}
<g transform="translate(${ox} ${oy}) scale(${mobile?.68:1})" fill="#060d20">
  <path d="M-38 41V24h11V12a21 21 0 0 1 42 0v12h12v17Z"/><path d="M-29 12h46" stroke="#31416b"/>
  <path class="scope" style="transform:rotate(${angle}deg)" d="M-5-4h32v-1h3V5h-3V4H-5Z"/>
  <circle cx="6" cy="22" r="15" fill="url(#halo)"/><path d="M5 19v6m5-6v6" stroke="#ffdf97" stroke-width="3"/>
</g>
<g transform="translate(${w*.7} ${mobile?226:64})"><path class="meteor" d="M0 0l125-63-118 62Z" fill="url(#tail)" opacity="0"/></g>
<g transform="translate(${left} 0)" fill="#eff4ff">
<text y="${mobile?63:81}" font-size="${mobile?47:63}" font-weight="750" letter-spacing="-3">zxbdzh<tspan fill="#73e7ff" dx="5">_</tspan></text>
<text y="${mobile?93:119}" fill="#d1d9ee" font-size="${mobile?15:18}">${slogan}</text>
<text y="${mobile?165:219}" font-size="16"><tspan fill="#ffdf93">★</tspan>　<tspan font-size="24" font-weight="650">${starTotal(starred)}</tspan> 颗星　·　<tspan font-size="24" font-weight="650">${starred.length}</tspan> 个项目</text>
<text y="${mobile?189:248}" font-size="14" fill="#c3d6f0">${starred.length?tip:'公开作品收到的第一颗星将在这里点亮。'}</text>
</g>
<g class="threads" stroke="#b6d5ff" stroke-width="1.1" stroke-opacity=".45" fill="none">${lines}</g>
<g class="rays" pointer-events="none"/>${stars}${button}
</g></svg>\n`;
  return { svg, coords, start, ox, oy, aim };
}
