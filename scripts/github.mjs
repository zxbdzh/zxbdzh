import { strict as assert } from 'node:assert';
import { dateAt } from '../site/chart.mjs';
import { projects } from '../site/works.mjs';

// 不带登录信息读公开日历，避免把所有者可见的记录带进主页。
export function calendar(html) {
  const counts = new Map();
  for (const [, id, raw] of html.matchAll(/<tool-tip\b[^>]*\bfor="(contribution-day-[^"]+)"[^>]*>\s*(No|[\d,]+) contributions? on /g)) {
    assert(!counts.has(id), '贡献日提示重复');
    counts.set(id, raw === 'No' ? 0 : Number(raw.replaceAll(',', '')));
  }
  const cells = [];
  for (const [tag] of html.matchAll(/<td\b[^>]*\bdata-date="[^>]+>/g)) {
    const date = tag.match(/\bdata-date="([\d-]+)"/)?.[1];
    const count = counts.get(tag.match(/\bid="([^"]+)"/)?.[1]);
    assert(date && Number.isSafeInteger(count), '缺少日期或贡献数');
    cells.push([date, count]);
  }
  // GitHub 按星期分行，必须先按日期排序；首周补齐会多出几天。
  cells.sort(([a], [b]) => a.localeCompare(b));
  assert(cells.length >= 365 && cells.length <= 373 && cells.length === counts.size, '贡献日历不完整');
  const first = cells[0][0];
  const from = html.match(/\bdata-from="([\d-]+) /)?.[1];
  const last = cells.at(-1)[0];
  assert.equal(last, html.match(/\bdata-to="([\d-]+) /)?.[1], '日历末日缺失');
  // 周日切换时 data-from 可能滞后一周。仅接受从周日到周日的 52 整周加当天，仍逐日核对日期和总数。
  const rollover = cells.length === 365 && new Date(last).getUTCDay() === 0 &&
    first === dateAt(last, -364) && from === dateAt(first, -7);
  if (!rollover) assert.equal(first, from, '日历首日缺失');
  const days = cells.map(([date, n], i) => {
    assert.equal(date, dateAt(first, i), '贡献日历日期不连续');
    return n;
  });
  const total = html.match(/id="js-contribution-activity-description"[^>]*>\s*([\d,]+)\s+contributions?\b/)?.[1];
  assert.equal(days.reduce((a, b) => a + b), Number(total?.replaceAll(',', '')), '日历合计不符');
  return { first, days };
}

export async function request(path, timeout = 20000) {
  const headers = { 'Accept-Language': 'en', 'User-Agent': 'zxbdzh-profile' };
  // 只给 GitHub API 发送当前作业的令牌，网页请求与本地运行均不需要个人凭据。
  const api = path.startsWith('/');
  if (api && process.env.GITHUB_ACTIONS && process.env.GITHUB_TOKEN) {
    headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
  }
  const res = await fetch(api ? 'https://api.github.com' + path : path, {
    headers, redirect: 'error', signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) throw Object.assign(new Error(path + ': HTTP ' + res.status), { status: res.status });
  if (path.startsWith('https://avatars.githubusercontent.com/')) return Buffer.from(await res.arrayBuffer());
  return api ? res.json() : res.text();
}

export async function merged(first, last, get = request) {
  const q = 'is:pr is:merged is:public author:zxbdzh -user:zxbdzh merged:' + first + '..' + last;
  const records = new Map();
  let expected;
  for (let page = 1; ; page++) {
    const { total_count, incomplete_results, items } = await get('/search/issues?' + new URLSearchParams({
      q, sort: 'created', order: 'desc', per_page: 100, page,
    }));
    expected ??= total_count;
    // 搜索最多可遍历 1000 条。结果截断或翻页时发生变化，不发布半份记录。
    assert(Number.isInteger(expected) && expected >= 0 && expected <= 1000 && expected === total_count && incomplete_results === false, 'PR 检索不完整');
    assert.equal(items.length, Math.min(100, expected - records.size), 'PR 分页数量不符');
    for (const item of items) {
      const { html_url, title, pull_request, user } = item;
      const match = /^https:\/\/github\.com\/([\w-]+\/[\w.-]+)\/pull\/(\d+)$/.exec(html_url);
      const date = pull_request?.merged_at?.slice(0, 10);
      assert(match && !/^zxbdzh\//i.test(match[1]) && user.login === 'zxbdzh' && title?.trim() && date >= first && date <= last, '非预期 PR');
      assert(!records.has(html_url), 'PR 翻页重复');
      records.set(html_url, { repo: match[1], number: Number(match[2]), date, title, mergedAt: pull_request.merged_at });
    }
    if (records.size === expected) break;
  }
  // 同一天先开的 PR 也可能最后合并，摘要按实际合并时刻取最新一条。
  return [...records.values()]
    .sort((a, b) => b.mergedAt.localeCompare(a.mergedAt) || a.repo.localeCompare(b.repo) || b.number - a.number)
    .map(({ mergedAt, ...pr }) => pr);
}

export async function collect(get = request) {
  const { first, days } = calendar(await get('https://github.com/users/zxbdzh/contributions'));
  const prs = await merged(first, dateAt(first, days.length - 1), get);
  return { first, days, prs, ...await repositories(get) };
}

// 星图和精选共用公开仓库数据；主动撤下的作品也不通过星图重新展示。
export async function repositories(get = request) {
  const owned = new Map(), counts = new Map();
  for (let page = 1; ; page++) {
    const items = await get('/users/zxbdzh/repos?type=owner&per_page=100&sort=full_name&direction=asc&page=' + page);
    assert(Array.isArray(items) && items.length <= 100, '仓库分页异常');
    for (const repo of items) {
      const { name, stargazers_count: stars, forks_count: forks } = repo;
      assert(repo.private === false && repo.full_name === 'zxbdzh/' + name && /^[\w.-]+$/.test(name) && !/^\.{1,2}$/.test(name), '不是预期公开仓库');
      if (repo.fork !== false) continue;
      assert(!owned.has(name), '仓库翻页重复');
      assert([stars, forks].every(n => Number.isSafeInteger(n) && n >= 0), '缺少 Star 或 Fork');
      owned.set(name, { name, stars, forks });
      // 一个公开非 Fork 仓库只计一次主语言；没有识别到语言时不计入分母。
      if (name !== 'QuickPane' && repo.language) {
        assert(typeof repo.language === 'string', '主语言格式异常');
        counts.set(repo.language, (counts.get(repo.language) ?? 0) + 1);
      }
    }
    if (items.length < 100) break;
  }
  const repos = Object.keys(projects).map(name => {
    assert(owned.has(name), '缺少精选作品：' + name);
    return owned.get(name);
  });
  const starred = [...owned.values()].filter(r => r.stars > 0 && r.name !== 'QuickPane')
    .sort((a, b) => b.stars - a.stars || a.name.localeCompare(b.name, 'en'))
    .map(({ name, stars }) => [name, stars]);
  const primaryLanguages = [...counts].sort(([a, n], [b, m]) => m - n || a.localeCompare(b, 'en'));
  return { repos, starred, primaryLanguages };
}
