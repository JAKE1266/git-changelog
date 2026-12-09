/**
 * Conventional-commit changelog generator — zero dependencies.
 *
 * Parses `git log` output into structured entries, groups them by type, and
 * renders Markdown following Keep a Changelog conventions. No network, no
 * npm packages, no GitHub token required.
 *
 * Supported subject forms:
 *   feat: add thing            (breaking)
 *   fix(core): repair bug
 *   feat!: breaking change
 *   fix(api)!: breaking fix
 *   docs: update readme
 *
 * Anything not matching is grouped as "other" rather than dropped.
 */

const TYPES = [
  { key: 'feat', title: '新增' },
  { key: 'fix', title: '修复' },
  { key: 'perf', title: '性能' },
  { key: 'refactor', title: '重构' },
  { key: 'docs', title: '文档' },
  { key: 'test', title: '测试' },
  { key: 'chore', title: '杂项' },
  { key: 'style', title: '样式' },
  { key: 'build', title: '构建' },
  { key: 'ci', title: 'CI' },
  { key: 'revert', title: '回滚' },
  { key: 'other', title: '其它' },
];

/** Parse a single commit subject line. */
export function parseSubject(subject) {
  const s = String(subject ?? '').trim();
  // type(scope)!: description
  const m = /^([a-zA-Z]+)(?:\(([^)]+)\))?(!)?:\s*(.+)$/.exec(s);
  if (!m) return { type: 'other', scope: null, breaking: /\bBREAKING\b/i.test(s), description: s, raw: s };
  const type = m[1].toLowerCase();
  return {
    type: TYPES.some((t) => t.key === type) ? type : 'other',
    scope: m[2] || null,
    breaking: m[3] === '!' || /\bBREAKING\b/i.test(m[4]),
    description: m[4].trim(),
    raw: s,
  };
}

/**
 * Parse `git log` pretty output.
 * Expected format (one record, NUL-separated fields, records separated by \x1e):
 *   %H%x00%h%x00%an%x00%ad%x00%s%x00%b%x1e
 */
export function parseLog(raw, { dateFormat } = {}) {
  const text = String(raw ?? '');
  const records = text.split('\x1e').filter((r) => r.trim() !== '');
  return records.map((rec) => {
    // Accept both NUL (used by direct callers) and US (0x1f, used by the git
    // adapter because Node forbids NUL bytes in child_process argv).
    const [hash, short, author, date, subject, body = ''] = rec.split(/\x00|\x1f/);
    const parsed = parseSubject(subject);
    return {
      hash: hash || '',
      short: short || '',
      author: author || '',
      date: date || '',
      subject: subject || '',
      body: body.trim(),
      ...parsed,
      // Breaking changes can also be declared in the body footer.
      breaking: parsed.breaking || /^BREAKING[ -]CHANGE:/m.test(body),
    };
  });
}

/** Group commits by type, then sort each group newest-first (caller order). */
export function groupCommits(commits) {
  const groups = new Map(TYPES.map((t) => [t.key, []]));
  for (const c of commits) {
    const key = groups.has(c.type) ? c.type : 'other';
    groups.get(key).push(c);
  }
  return groups;
}

/** Collect breaking-change lines from commit bodies. */
export function collectBreaking(commits) {
  const out = [];
  for (const c of commits) {
    if (/^BREAKING[ -]CHANGE:/m.test(c.body)) {
      const lines = c.body.split(/\r?\n/).filter((l) => /^BREAKING[ -]CHANGE:/.test(l));
      for (const l of lines) out.push({ commit: c.short, text: l.replace(/^BREAKING[ -]CHANGE:\s*/, '') });
    } else if (c.breaking && /!/.test(c.subject)) {
      out.push({ commit: c.short, text: c.description });
    }
  }
  return out;
}

/**
 * Render a Markdown changelog.
 *
 * @param {object} opts
 *   version      version heading (e.g. "1.2.0")
 *   date         release date (ISO or free text)
 *   repo         "owner/name" used for commit links
 *   groups       Map from groupCommits()
 *   breaking     array from collectBreaking()
 *   compareFrom  previous tag, for a Full Changelog link
 */
export function renderMarkdown(commits, opts = {}) {
  const groups = opts.groups || groupCommits(commits);
  const breaking = opts.breaking || collectBreaking(commits);
  const version = opts.version || 'Unreleased';
  const date = opts.date || new Date().toISOString().slice(0, 10);
  const repo = opts.repo || null;
  const lines = [];

  lines.push(`## [${version}] - ${date}`, '');

  if (breaking.length) {
    lines.push('### ⚠️ 破坏性变更', '');
    for (const b of breaking) lines.push(`- ${b.text}${b.commit ? ` (${commitRef(b.commit, repo)})` : ''}`);
    lines.push('');
  }

  for (const t of TYPES) {
    const items = groups.get(t.key) || [];
    if (!items.length) continue;
    lines.push(`### ${t.title}`, '');
    for (const c of items) {
      const scope = c.scope ? `**${c.scope}**: ` : '';
      const mark = c.breaking ? '⚠️ ' : '';
      const ref = c.short ? ` (${commitRef(c.short, repo)})` : '';
      lines.push(`- ${mark}${scope}${c.description}${ref}`);
    }
    lines.push('');
  }

  if (opts.compareFrom && repo) {
    lines.push(`**Full Changelog**: [${opts.compareFrom}...${version}](https://github.com/${repo}/compare/${opts.compareFrom}...${version})`, '');
  }

  const total = commits.length;
  lines.push(`<!-- ${total} commits -->`);
  return lines.join('\n').trim() + '\n';
}

/** Markdown link to a commit, or plain short hash if no repo is known. */
function commitRef(short, repo) {
  if (!repo) return `\`${short}\``;
  return `[${short}](https://github.com/${repo}/commit/${short})`;
}

/** Plain-text summary for `--format text`. */
export function renderText(commits, opts = {}) {
  const groups = groupCommits(commits);
  const lines = [];
  lines.push(`${opts.version || 'Unreleased'} (${opts.date || ''})`, '');
  for (const t of TYPES) {
    const items = groups.get(t.key) || [];
    if (!items.length) continue;
    lines.push(`${t.title} (${items.length}):`);
    for (const c of items) lines.push(`  - ${c.scope ? `[${c.scope}] ` : ''}${c.description}${c.short ? ` (${c.short})` : ''}`);
    lines.push('');
  }
  return lines.join('\n').trim() + '\n';
}

export { TYPES };
