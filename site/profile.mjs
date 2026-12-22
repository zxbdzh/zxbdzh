import { chart, dateAt, layout, summary } from './chart.mjs';
import { escapeText, groups, projects, searchUrl } from './works.mjs';

const byId = id => document.getElementById(id);
const range = byId('range');
const map = byId('daymap');
const mobile = matchMedia('(max-width:620px)');

function display(data) {
  const { days, first, prs, repos } = data;
  const { peak, last } = summary(data);
  const date = i => dateAt(first, i);
  const columns = Math.ceil(days.length / 7);
  const ledger = groups(prs);
  byId('ledger').innerHTML = `<div class="lead"><h2>我参与的 <b>${ledger.length}</b> 个仓库</h2>
    <a href="${searchUrl(first + '..' + last)}">${prs.length} 个已合并 PR ↗</a></div>
    <p class="sub">点开仓库，查看合并记录。</p>` +
    ledger.map(({ repo, rows, peek }) => `<details>
      <summary><b>${repo}</b><span class="peek">${escapeText(peek)}</span><span class="count">${rows.length} PR</span></summary>
      <div class="list">${rows.map(pr => `<a class="row" href="${pr.url}"><span class="pr">#${pr.number} ↗</span><span>${escapeText(pr.label)}</span><time datetime="${pr.date}">${pr.date.slice(5)}</time></a>`).join('')}</div>
    </details>`).join('');
  byId('C').innerHTML = repos.map(({ name, stars, forks }) => {
    const url = 'https://github.com/zxbdzh/' + name;
    return `<section><a class="tile" href="${url}"><img src="./cards/${name}.svg" alt="${projects[name]}"></a>
      <div class="stats"><a href="${url}/stargazers">★ ${stars}</a><a href="${url}/forks">Fork ${forks}</a></div></section>`;
  }).join('');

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
      const repo = pr.closest('details').querySelector('b').textContent.split('/')[1];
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
  byId('terrain').hidden = byId('content').hidden = false;
}

try {
  const res = await fetch('./data.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  display(await res.json());
} catch (error) {
  byId('status').innerHTML = '贡献明细暂时不可用。<a href="./">重新加载</a> 或 <a href="https://github.com/zxbdzh">去 GitHub 查看</a>。';
  console.error(error);
}
