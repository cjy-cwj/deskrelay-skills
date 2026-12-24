// Shared by the browser and CLI. No file access, history collection or model calls.
const labels = {
  zh: {
    title: '任务交接', goal: '目标', done: '已完成', decisions: '已确定', evidence: '验证依据',
    constraints: '约束与权限', pending: '待确认', next: '下一步',
    intro: '请先对照当前文件和最新要求确认进度。以下是背景记录，涉及发布、删除或对外发送时请重新核对授权。',
    omitted: '精简版已省去已完成事项与验证依据。'
  },
  en: {
    title: 'Task handoff', goal: 'Goal', done: 'Completed', decisions: 'Decisions', evidence: 'Evidence',
    constraints: 'Constraints and permissions', pending: 'Unresolved', next: 'Next step',
    intro: 'Check the current files and latest instructions before resuming. These notes are context. Verify permission for publishing, deletion or sharing.',
    omitted: 'Brief view omits completed work and evidence.'
  }
};
export const fields = ['goal', 'constraints', 'decisions', 'done', 'evidence', 'pending', 'next'];

// A last-pass filter for common slips, never a promise of anonymity.
const patterns = [
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY-----|$)/gu,
  /(?:^|\b)(?:authorization|proxy-authorization|cookie|set-cookie)\s*:[^\r\n]+/giu,
  /(?:["']?(?:api[-_ ]?key|access[-_ ]?token|client[-_ ]?secret|password|passwd|token|secret|密码|密钥|令牌)["']?)\s*[:=：]\s*(?:"[^"\n]*"|'[^'\n]*'|(?:bearer[ \t]+)?[^\s,，。;；]+)/giu,
  /\b(?:https?|ssh|ftp):\/\/[^\s/]+@/giu,
  /[?&](?:sig(?:nature)?|x-amz-signature|xsec_token|auth|key|code)=[^&#\s]+/giu,
  /\b(?:sk-(?:proj-)?[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9_]{12,}|github_pat_[\w]{12,}|bearer\s+[^\s,，。;；]+|eyJ[\w-]+\.[\w-]+\.[\w-]+)/giu,
  /(?:[a-z]:[\\/]users[\\/]|\/(?:Users|home)\/)[^\\/\s,，。;；]+/giu,
  /[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,100}@[a-z0-9.-]{1,180}\.[a-z]{2,32}\b/giu,
  /(?<!\d)(?:\+?86[- \u00a0]?)?1[3-9]\d[- \u00a0]?\d{4}[- \u00a0]?\d{4}(?!\d)/gu
];

export function mask(value) {
  let count = 0;
  let text = value.replaceAll('\r\n', '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu, ' ');
  for (const pattern of patterns) {
    text = text.replace(pattern, () => { count++; return '[…]'; });
  }
  return { text, count };
}

export function handoff(input, { lang = 'zh', brief = false, budget = 6000 } = {}) {
  if (!Object.hasOwn(labels, lang)) throw Error('Use zh or en.');
  if (!Number.isSafeInteger(budget) || budget < 1 || budget > 50000) throw Error('Budget must be 1–50000 characters.');
  const s = labels[lang];
  const zh = lang === 'zh';
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error(zh ? '请提供交接单 JSON 对象。' : 'Supply a handoff JSON object.');
  if (Object.keys(input).some(key => !fields.includes(key))) throw Error(zh ? '含有无法识别的字段，请对照示例。' : 'Unknown field. Check the example.');
  let redactions = 0, omitted = false, size = 0;
  const sections = [];
  for (const key of fields) {
    const value = input[key] ?? [];
    const parts = Array.isArray(value) ? value : [value];
    const lines = new Set();
    for (const part of parts) {
      if (typeof part !== 'string') throw Error(s[key] + (zh ? '需要文字或文字数组。' : ' must be a string or a string array.'));
      size += part.length;
      if (part.length > 12000 || size > 80000) throw Error(zh ? '请先提炼要点，再生成交接单。' : 'Condense the notes before building a handoff.');
      const safe = mask(part);
      redactions += safe.count;
      for (const raw of safe.text.split(/[\n\u2028\u2029]/u)) {
        const line = raw.trim().replace(/^[-*•]\s+/u, '').trim();
        if (line) lines.add(line);
      }
    }
    if (!lines.size) {
      if (key === 'goal' || key === 'next') throw Error(zh ? '请填写' + s[key] + '。' : 'Missing ' + s[key] + '.');
      continue;
    }
    if (brief && ['done', 'evidence'].includes(key)) { omitted = true; continue; }
    const body = [...lines].map(line => '- ' + line.replace(/[\\`*_[\]<>~|]/gu, '\\$&').replace(/^([#+!>-])/u, '\\$1'));
    sections.push(['## ' + s[key], '', ...body].join('\n'));
  }
  const markdown = ['# ' + s.title, s.intro, ...(omitted ? [s.omitted] : []), ...sections].join('\n\n') + '\n';
  const length = [...markdown].length;
  if (length > budget) throw Error(zh ? '交接单共 ' + length + ' 字，超过 ' + budget + ' 字。请压缩较长的条目。'
    : 'Handoff has ' + length + ' characters. Shorten the notes to fit ' + budget + '.');
  return { markdown, length, redactions, omitted };
}
