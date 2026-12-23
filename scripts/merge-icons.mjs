import { request } from './github.mjs';

// 只把 README 当作路径提示，不访问其中的任意网址，也不把徽章、截图当作 Logo。
function logoPath(repo, readme) {
  const name = repo.split('/')[1].toLowerCase();
  const dir = readme.path.slice(0, readme.path.lastIndexOf('/') + 1);
  const head = Buffer.from(readme.content, 'base64').toString('utf8', 0, 12000);
  for (const [tag, alt, url] of head.matchAll(/<img\b[^>]{1,1500}>|!\[([^\]]{0,160})\]\(([^\s)]+)/gi)) {
    const src = url ?? tag.match(/\bsrc\s*=\s*["']([^"']+)/i)?.[1];
    if (!src) continue;
    const label = (alt ?? tag.match(/\balt\s*=\s*["']([^"']+)/i)?.[1] ?? '').trim().toLowerCase();
    let path = src.split(/[?#]/)[0];
    const absolute = path.match(/^https:\/\/(?:raw\.githubusercontent\.com\/([^/]+\/[^/]+)\/|github\.com\/([^/]+\/[^/]+)\/(?:blob|raw)\/)[^/]+\/(.+)$/i);
    if (absolute) {
      if ((absolute[1] ?? absolute[2]).toLowerCase() !== repo.toLowerCase()) continue;
      path = absolute[3];
    } else path = path.startsWith('/') ? path.slice(1) : dir + path.replace(/^\.\//, '');
    if (!/^(?:[\w.-]+\/)*[\w.-]+\.(?:png|svg|jpe?g)$/i.test(path) || path.split('/').some(p => p === '.' || p === '..')) continue;
    const stem = path.split('/').at(-1).replace(/\.[^.]+$/, '').toLowerCase();
    if (['logo', 'icon', name, name + '-logo', name + '-icon', 'ic_launcher'].includes(stem) ||
        ['logo', name + ' logo', 'logo ' + name].includes(label)) return path;
  }
}

// 外部内容只作为隔离的图片嵌入，不将上游 SVG 拼成主页元素。
function image(bytes) {
  if (!bytes.length || bytes.length > 160 * 1024) throw Error('图片大小不合适');
  let type;
  if (bytes.toString('hex', 0, 8) === '89504e470d0a1a0a' && bytes.subarray(-8, -4).toString() === 'IEND') type = 'png';
  else if (bytes.toString('hex', 0, 3) === 'ffd8ff' && bytes.subarray(-2).toString('hex') === 'ffd9') type = 'jpeg';
  else {
    const svg = bytes.toString('utf8');
    if (!/^\s*(?:<\?xml[^>]*>\s*)?<svg\b/i.test(svg) || !/<\/svg>\s*$/i.test(svg) ||
        /<!DOCTYPE|<!ENTITY|<\s*(?:script|foreignObject|image|iframe|animate|set)\b|\bon\w+\s*=|@import|(?:href\s*=|url\()\s*["']?\s*[^#\s"']/i.test(svg)) throw Error('不是可内嵌的静态图标');
    type = 'svg+xml';
  }
  return `data:image/${type};base64,${bytes.toString('base64')}`;
}

async function lookup(repo, old, get) {
  const base = '/repos/' + repo;
  const readme = await get(base + '/readme', 5000).catch(error => {
    if (error.status !== 404) throw error;
  });
  const path = (readme?.content && logoPath(repo, readme)) || old?.path;
  if (path) {
    try {
      const file = await get(base + '/contents/' + path, 5000);
      if (file.sha && file.sha === old?.sha && path === old.path) return old;
      if (file.type !== 'file' || file.path !== path || file.encoding !== 'base64') throw Error('图标文件不可用');
      const data = image(Buffer.from(file.content, 'base64'));
      return { path, sha: file.sha, source: `https://github.com/${repo}/blob/HEAD/${path}`, data };
    } catch (error) {
      if (old?.path) throw error;
      // 首次遇到过大、失效或不支持的图片，改用真实的仓库所属账号头像。
    }
  }
  const source = `https://avatars.githubusercontent.com/${repo.split('/')[0]}?s=96`;
  return { source, data: image(await get(source, 5000)) };
}

export async function refreshIcons(data, previous, cache, { get = request, manual = false } = {}) {
  const icons = { ...cache };
  // 借用已提交的日历边界判断换日，避免为检查时间额外提交。新仓库和新 PR 不用等到次日。
  const daily = data.first !== previous.first || data.days.length !== previous.days.length;
  const known = new Set(previous.prs.map(pr => pr.repo + '#' + pr.number));
  const changed = new Set(data.prs.filter(pr => !known.has(pr.repo + '#' + pr.number)).map(pr => pr.repo));
  const repos = new Set(data.prs.map(pr => pr.repo));
  const deadline = Date.now() + 60000;
  for (const repo of repos) {
    if (icons[repo] && !daily && !manual && !changed.has(repo)) continue;
    if (Date.now() >= deadline) break;
    try {
      icons[repo] = await lookup(repo, icons[repo], get);
    } catch (error) {
      // 取图失败不抹掉旧图、不阻断贡献刷新；没有缓存的仓库下一轮继续尝试。
      console.warn(`${repo} 暂未更新图标：${error.message}`);
    }
  }
  return icons;
}
