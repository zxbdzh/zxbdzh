import { chart, dateAt, layout, summary } from './chart.mjs?v=sqrt';
import { capacity, sky } from './sky.mjs';
import { escapeText, groups, projects, searchUrl } from './works.mjs?v=tools';

const byId = id => document.getElementById(id);
const range = byId('range');
const map = byId('daymap');
const mobile = matchMedia('(max-width:696px)');
const home = 'https://github.com/zxbdzh/';

function atlas(starred) {
  const map = byId('stars'), link = byId('readout'), more = byId('moreStars');
  let offset = 0, selected;
  function draw() {
    const { svg, coords, start, ox, oy, aim } = sky(starred, mobile.matches, offset, true);
    map.innerHTML = svg;
    link.hidden = !coords.length;
    if (!coords.length) return;
    const dots = [...map.querySelectorAll('.dot')];
    function choose(i) {
      selected = i;
      const [name, n] = starred[offset+i];
      for (const [k, dot] of dots.entries()) dot.setAttribute('aria-pressed', k === i);
      link.href = home + name;
      link.innerHTML = `<span>${escapeText(name)}</span> ★ ${n} ↗`;
      const angle = aim(coords[i]);
      map.querySelector('.scope').style.transform = `rotate(${angle}deg)`;
      const [x,y] = coords[i];
      const length = Math.hypot(x-ox, y-oy);
      map.querySelector('.rays').innerHTML = `<path class="beam" transform="translate(${ox} ${oy}) rotate(${angle})" d="M${mobile.matches?20:30} 0H${length}" pathLength="1"/>`;
    }
    for (const [i,dot] of dots.entries()) {
      dot.addEventListener('click', () => choose(i));
      dot.addEventListener('keydown', e => {
        if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); choose(i); }
      });
    }
    choose(selected ?? start);
    more.hidden = starred.length <= capacity;
    more.textContent = `切换星区 · ${1 + offset / capacity} / ${Math.ceil(starred.length / capacity)} →`;
  }
  more.onclick = () => {
    offset = offset + capacity >= starred.length ? 0 : offset + capacity;
    selected = undefined;
    draw();
    map.querySelector('[aria-pressed="true"]').focus();
  };
  mobile.addEventListener('change', draw);
  draw();
}

function works(repos) {
  const motion = byId('motion'), reduce = matchMedia('(prefers-reduced-motion:reduce)');
  function draw() {
    const still = document.body.classList.contains('still');
    motion.hidden = reduce.matches;
    motion.textContent = still ? '开启动画' : '关闭动画';
    // 外部 SVG 在独立文档里播放，通过片段选择静止帧，不依赖页面 CSS 穿透。
    for (const [i, img] of [...byId('deck').querySelectorAll('img')].entries()) {
      const name = repos[i].name;
      const small = mobile.matches && (name === 'agent-guard' || name === 'toolnest');
      img.src = `./cards/${name}${small ? '-mobile' : ''}.svg?v=tools${still ? '#still' : ''}`;
    }
  }
  byId('deck').innerHTML = repos.map(({name, stars, forks}) =>
    `<a href="${home + name}" title="★ ${stars} · Fork ${forks}"><img alt="${projects[name]}"></a>`).join('');
  motion.onclick = () => { document.body.classList.toggle('still'); draw(); };
  mobile.addEventListener('change', draw);
  reduce.addEventListener('change', draw);
  draw();
}

function display(data) {
  const { days, first, prs, repos } = data;
  const { peak, last } = summary(data);
  const date = i => dateAt(first, i);
  const columns = Math.ceil(days.length / 7);
  const ledger = groups(prs);
  atlas(data.starred);
  works(repos);
  byId('merged').href = searchUrl(first + '..' + last);
  byId('merged').textContent = prs.length + ' 个已合并的 PR ↗';
  byId('footprints').innerHTML = ledger.map(({ repo, rows }, i) => {
    const [org, name] = repo.split('/');
    return `<button aria-expanded="false" aria-controls="repo-${i}">
      <img src="./merges.svg#icon-${org}.${name}" width="36" height="36" alt="">
      <strong>${name}</strong><small>${org}</small><span>${rows.length} PR</span></button>`;
  }).join('');
  byId('ledger').innerHTML = ledger.map(({ repo, rows, peek }, i) =>
    `<section id="repo-${i}" hidden><h3>${repo}</h3><p>${escapeText(peek)}</p>
      ${rows.map(pr => `<a class="row" href="${pr.url}"><span class="pr">#${pr.number} ↗</span><span>${escapeText(pr.label)}</span><time datetime="${pr.date}">${pr.date.slice(5)}</time></a>`).join('')}
    </section>`).join('');
  const buttons = [...byId('footprints').children];
  for (const button of buttons) button.onclick = () => {
    const open = button.getAttribute('aria-expanded') !== 'true';
    for (const item of buttons) {
      item.setAttribute('aria-expanded', item === button && open);
      byId(item.getAttribute('aria-controls')).hidden = item !== button || !open;
    }
    if (open) byId(button.getAttribute('aria-controls')).scrollIntoView({ block:'nearest' });
  };
  document.querySelector('footer').append(document.querySelector('.social').cloneNode(true));
  function dates(open) {
    byId('content').hidden = !open;
    byId('dates').setAttribute('aria-expanded', open);
    byId('dates').textContent = open ? '收起日期 ↑' : '按日期查看 ↓';
  }
  byId('dates').onclick = () => dates(byId('content').hidden);

  const colors = ['#192843', '#26477c', '#3a61b6', '#6288ee', '#9971f9', '#45c7f6', '#86fff5'];
  map.setAttribute('viewBox', '0 0 ' + columns * 18 + ' 126');
  map.innerHTML = days.map((n, i) => {
    const color = colors[[1, 6, 13, 26, 51, 101].filter(k => k <= n).length];
    return `<rect x="${Math.floor(i / 7) * 18 + 1}" y="${i % 7 * 18 + 1}" width="15" height="15" rx="2.4" fill="${color}"><title>${date(i)} · ${n} 次</title></rect>`;
  }).join('');
  range.max = days.length - 1;
  const cursor = byId('cursor');
  const rows = [...document.querySelectorAll('#ledger .row')];
  function show(i) {
    i = Math.max(0, Math.min(days.length - 1, i));
    range.value = i;
    const day = date(i);
    byId('when').innerHTML = day.replaceAll('-', '.') + '　<strong>' + days[i] + ' 次</strong>';
    range.setAttribute('aria-valuetext', byId('when').textContent);
    byId('prev').disabled = !i;
    byId('next').disabled = i === days.length - 1;
    map.querySelector('.on')?.classList.remove('on');
    map.children[i].classList.add('on');
    const { x, y, height } = layout(days, mobile.matches);
    cursor.hidden = i === peak;
    cursor.style.left = x(i) / 10 + '%';
    cursor.style.top = y(i) * 100 / height + '%';
    cursor.dataset.label = day.slice(5).replace('-', '.') + ' · ' + days[i] + ' 次';
    cursor.classList.toggle('first', x(i) < 210);
    cursor.classList.toggle('last', x(i) > 790);

    const records = rows.filter(row => row.querySelector('time').dateTime === day);
    const msg = document.createElement('span');
    msg.className = 'where';
    if (records.length) {
      const pr = records[0];
      const repo = pr.closest('section').querySelector('h3').textContent.split('/')[1];
      const link = document.createElement('a');
      link.href = pr.href;
      link.textContent = repo + ' ' + pr.querySelector('.pr').textContent.replace(' ↗', '') + '　' + pr.children[1].textContent;
      msg.append(records.length + ' 个 PR 被合并　', link);
    } else {
      msg.textContent = days[i] ? '当天没有合入其他账号仓库的公开 PR。' : '这一天的公开贡献为 0。';
    }
    const jump = document.createElement('a');
    jump.textContent = records.length > 1 ? '看当天全部 ' + records.length + ' 条 ↗' : '当天动态 ↗';
    jump.href = records.length > 1 ? searchUrl(day) : 'https://github.com/zxbdzh?tab=overview&from=' + day + '&to=' + day;
    byId('selected').replaceChildren(msg, jump);
  }

  range.oninput = () => show(range.valueAsNumber);
  byId('prev').onclick = () => show(range.valueAsNumber - 1);
  byId('next').onclick = () => show(range.valueAsNumber + 1);
  byId('reset').onclick = () => show(peak);
  byId('cal').ontoggle = ({ target }) => {
    target.querySelector('summary').textContent = (target.open ? '收起' : '展开') + '逐日贡献日历';
  };
  byId('terrain').onclick = e => {
    dates(true);
    const b = e.currentTarget.getBoundingClientRect();
    show(Math.round((days.length - 1) * (e.clientX - b.left) / b.width));
  };
  map.onclick = e => {
    const b = map.getBoundingClientRect();
    const i = Math.floor(columns * (e.clientX - b.left) / b.width) * 7 + Math.floor(7 * (e.clientY - b.top) / b.height);
    if (i < days.length) show(i);
  };
  // 折线、日历和 PR 同读一次请求的快照，避免各文件的浏览器缓存不同步。
  const draw = () => { byId('cover').innerHTML = chart(data, mobile.matches); };
  mobile.onchange = () => { draw(); show(range.valueAsNumber); };
  draw();
  show(peak);
  byId('status').hidden = true;
  byId('profile').hidden = false;
  // 作品墙之后才出现曲线，进入视口时再播放描边动画。
  const cover = byId('cover');
  cover.classList.add('waiting');
  const reveal = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    cover.classList.remove('waiting');
    reveal.disconnect();
  });
  reveal.observe(cover);
  if (location.hash === '#activity') {
    dates(true);
    byId('activity').scrollIntoView();
  }
}

try {
  const res = await fetch('./data.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  display(await res.json());
} catch (error) {
  byId('status').innerHTML = '主页数据暂时不可用。<a href="./">重新加载</a> 或 <a href="https://github.com/zxbdzh">去 GitHub 查看</a>。';
  console.error(error);
}
