#!/usr/bin/env node
/**
 * git-changelog — 零依赖的 Conventional Commits 变更日志生成器。
 *
 * Reads the local git log (no network, no token, no npm install) and renders
 * a Keep-a-Changelog style Markdown file grouped by commit type.
 */
import fs from 'node:fs';
import path from 'node:path';
import { readCommits, repoInfo, latestTag, packageVersion } from './lib/git.js';
import { renderMarkdown, renderText, groupCommits, collectBreaking } from './lib/changelog.js';

const VERSION = '0.1.0';

const HELP = `git-changelog ${VERSION} — 零依赖的变更日志生成器

用法:
  git-changelog [目录] [选项]

选项:
      --version <v>      版本号(默认读 package.json 的 version)
      --date <YYYY-MM-DD> 发布日期(默认今天)
      --since <date>     只取该日期之后的提交
      --until <date>     只取该日期之前的提交
      --range <a..b>     git 提交范围
      --max-count <n>    最多取 n 条提交
      --repo <owner/name> 用于生成 commit / compare 链接(默认从 remote 推断)
      --compare-from <tag> 生成 Full Changelog 对比链接
      --format md|text   输出格式(默认 md)
      --output <file>    写入文件(默认输出到 stdout)
      --tag              使用最新 tag 作为版本号
      --version-flag     显示工具版本
  -h, --help

示例:
  git-changelog .
  git-changelog . --tag --compare-from v1.0.0
  git-changelog . --since 2026-01-01 --format text

退出码: 0 成功 / 2 用法错误
`;

class UsageError extends Error {}

function parseArgs(argv) {
  const opts = {
    versionFlag: false, help: false,
    version: null, date: null, since: null, until: null, range: null,
    maxCount: 0, repo: null, compareFrom: null,
    format: 'md', output: null, useTag: false,
  };
  let dir = process.cwd();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => {
      const v = argv[++i];
      if (v === undefined) throw new UsageError(`${a} 需要一个值`);
      return v;
    };
    if (a === '-h' || a === '--help') opts.help = true;
    else if (a === '--version-flag') opts.versionFlag = true;
    else if (a === '--tag') opts.useTag = true;
    else if (a === '--version') opts.version = val();
    else if (a === '--date') opts.date = val();
    else if (a === '--since') opts.since = val();
    else if (a === '--until') opts.until = val();
    else if (a === '--range') opts.range = val();
    else if (a === '--max-count') {
      opts.maxCount = Number(val());
      if (!Number.isInteger(opts.maxCount) || opts.maxCount <= 0) throw new UsageError('--max-count 需要正整数');
    } else if (a === '--repo') opts.repo = val();
    else if (a === '--compare-from') opts.compareFrom = val();
    else if (a === '--format') opts.format = val();
    else if (a === '--output') opts.output = val();
    else if (a.startsWith('-')) throw new UsageError(`未知选项: ${a}`);
    else dir = a;
  }
  if (!['md', 'text'].includes(opts.format)) throw new UsageError(`无效的 --format: ${opts.format}`);
  return { opts, dir };
}

async function main() {
  let parsed;
  try { parsed = parseArgs(process.argv.slice(2)); }
  catch (e) {
    if (e instanceof UsageError) { console.error(`错误: ${e.message}\n\n${HELP}`); process.exitCode = 2; return; }
    throw e;
  }
  const { opts, dir } = parsed;
  if (opts.versionFlag) { console.log(VERSION); return; }
  if (opts.help) { console.log(HELP); return; }

  const abs = path.resolve(dir);
  if (!fs.existsSync(path.join(abs, '.git'))) {
    console.error(`错误: ${dir} 不是 git 仓库`);
    process.exitCode = 2;
    return;
  }

  const info = repoInfo(abs);
  const tag = latestTag(abs);
  const commits = readCommits(abs, {
    range: opts.range,
    since: opts.since,
    until: opts.until,
    maxCount: opts.maxCount,
  });

  const renderOpts = {
    version: opts.version || (opts.useTag ? tag : null) || packageVersion(abs) || 'Unreleased',
    date: opts.date || new Date().toISOString().slice(0, 10),
    repo: opts.repo || info.slug,
    compareFrom: opts.compareFrom,
    groups: groupCommits(commits),
    breaking: collectBreaking(commits),
  };

  const output = opts.format === 'text'
    ? renderText(commits, renderOpts)
    : renderMarkdown(commits, renderOpts);

  if (opts.output) {
    fs.writeFileSync(path.resolve(opts.output), output, 'utf8');
    console.log(`已写入 ${opts.output} (${commits.length} 条提交)`);
  } else {
    process.stdout.write(output);
  }
}

await main();
