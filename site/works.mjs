export const projects = {
  'oh-mygo-music': 'Oh MyGo Music · 多个音源，一个播放器。',
  'shunshou': '顺手收了 · 收藏 B 站视频时，AI 帮我挑收藏夹。',
  'yein': '页引 · 记得用途，就能找回书签。',
  'agent-guard': 'agent-guard · 电脑忙时，让 AI 任务排队。',
  'toolnest': 'ToolNest · 对比 Windows PATH 快照，按需恢复。',
};

// 已手写的成果描述优先保留，新合并的 PR 自动使用原始标题。
const labels = {
  "kunkundi/crossdesk#705": "安卓端批量发送文件，逐个保存",
  "kunkundi/crossdesk#706": "在安卓和鸿蒙上用双指轻点模拟右键",
  "kunkundi/crossdesk#510": "在手机上用双指滚动远程桌面",
  "mytv-android/myMusic#164": "收藏歌曲时，AI 帮你挑选已有的云歌单",
  "mytv-android/myMusic#159": "修好损坏的图片样本，避免图片输入测试误报",
  "mytv-android/myMusic#153": "歌曲封面从列表滑入详情页",
  "mytv-android/myMusic#152": "给收藏联动加总开关",
  "mytv-android/myMusic#151": "窄屏下保留音质信息",
  "mytv-android/myMusic#150": "电视设置页按窗口宽度分栏",
  "mytv-android/myMusic#149": "让读屏工具能识别更新按钮",
  "mytv-android/myMusic#130": "按平台和收听轨迹调整推荐频率",
  "mytv-android/myMusic#118": "批量保存歌曲封面到相册",
  "mytv-android/myMusic#103": "给桌面歌词加半透明背景",
  "mytv-android/myMusic#102": "桌面歌词太长时分成两行",
  "mytv-android/myMusic#101": "分开控制翻译、音译和下一句",
  "mytv-android/myMusic#99": "给锁定的媒体卡换上锁图标",
  "mytv-android/myMusic#98": "把收藏写回歌曲所在的平台",
  "mytv-android/myMusic#97": "按 Wi-Fi 和移动网络分别设置音质",
  "mytv-android/myMusic#96": "只有普通 LRC 时也能显示原文歌词",
  "mytv-android/myMusic#93": "拖动分享卡上的二维码",
  "mytv-android/myMusic#92": "从播放页找相似歌曲",
  "mytv-android/myMusic#91": "连上蓝牙播放时，系统媒体栏跟着唱词走",
  "mytv-android/myMusic#90": "按时间配对双语歌词",
  "mytv-android/myMusic#85": "锁定桌面歌词后，鼠标可以点到下层窗口",
  "mytv-android/myMusic#83": "让逐字歌词和多行译文对齐",
  "mytv-android/myMusic#81": "桌面歌词跟着封面换色",
  "mytv-android/myMusic#79": "点歌手名直达歌手页",
  "mytv-android/myMusic#71": "漫游时跨平台推荐音乐",
  "mytv-android/myMusic#69": "在系统媒体卡上收藏和切换桌面歌词",
  "mytv-android/myMusic#60": "分享卡二维码直达原曲",
  "mytv-android/myMusic#48": "将收藏同步回音乐平台账号",
  "spacering-net/codeg#1345": "在聊天里点文件引用，用系统默认应用打开",
  "beautifulrem/tdl-next#2": "给编程助手写了一份 tdl-next 操作指南",
  "CinderDesk/crossdesk#1": "验证 Windows 剪贴板两种 PNG 格式的回读结果"
};

const highlights = {
  "kunkundi/crossdesk": ["安卓手机一次发多个文件，接收时逐个保存", "安卓端批量发送文件"],
  "mytv-android/myMusic": ["桌面歌词跟着封面换色，蓝牙播放时也能看歌词", "桌面歌词随歌曲封面换色"],
  "spacering-net/codeg": ["点聊天里的文件引用，交给系统默认应用打开", "从聊天记录直接打开文件"],
  "beautifulrem/tdl-next": ["给编程助手写了 Telegram 文件操作指南", "编写 Telegram 文件操作指南"],
  "CinderDesk/crossdesk": ["测试 Windows 剪贴板的两种 PNG 格式", "验证剪贴板 PNG 兼容性"]
};

export function groups(prs) {
  const byRepo = new Map();
  for (const pr of prs) {
    if (!byRepo.has(pr.repo)) byRepo.set(pr.repo, []);
    const key = pr.repo + '#' + pr.number;
    byRepo.get(pr.repo).push({
      ...pr, label: labels[key] ?? pr.title,
      url: 'https://github.com/' + pr.repo + '/pull/' + pr.number,
    });
  }
  const order = Object.keys(highlights);
  return [...byRepo].sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
    .map(([repo, rows]) => {
      // 手写概括只覆盖已整理的 PR；新合并的内容直接展示原题，不继续沿用旧成果。
      const latest = rows[0];
      const featured = labels[repo + '#' + latest.number] && highlights[repo];
      return { repo, rows, peek: featured?.[0] ?? latest.label, brief: featured?.[1] };
    });
}

export function searchUrl(period) {
  return 'https://github.com/search?type=pullrequests&q=' +
    encodeURIComponent('is:pr is:merged author:zxbdzh -user:zxbdzh is:public merged:' + period);
}

export function escapeText(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replace(/[\r\n]+/g, ' ');
}
