/** Git log adapter — zero dependencies. */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseLog } from './changelog.js';

// Node's child_process rejects NUL bytes in argv, so use printable ASCII
// separators that are vanishingly unlikely in commit messages. A unit
// separator (\x1f) is fine on stdout but cannot be passed as an argument.
const SEP = '\x1e';
const FIELD = '\x1f';

/** Run git in `cwd` with a fixed date format, returning parsed commits. */
export function readCommits(repoDir, { range = null, since = null, until = null, maxCount = 0, date = 'short' } = {}) {
  const abs = path.resolve(repoDir);
  // `--date=short` already formats %ad; do not append a literal "(short)".
  const fmt = ['%H', '%h', '%an', '%ad', '%s', '%b'].join(FIELD);
  const args = ['log', `--pretty=format:${fmt}${SEP}`, '--date=short'];
  if (since) args.push(`--since=${since}`);
  if (until) args.push(`--until=${until}`);
  if (maxCount > 0) args.push(`-n${maxCount}`);
  if (range) args.push(range);
  const out = execFileSync('git', args, { cwd: abs, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return parseLog(out);
}

/** Repository metadata used by the changelog renderer. */
export function repoInfo(repoDir) {
  const abs = path.resolve(repoDir);
  const git = (...a) => execFileSync('git', a, { cwd: abs, encoding: 'utf8' }).trim();
  let remote = '';
  try { remote = git('remote', 'get-url', 'origin'); } catch { /* no remote */ }
  const m = /github\.com[/:]([^/]+)\/([^/.]+)/.exec(remote);
  return {
    remote: remote || null,
    slug: m ? `${m[1]}/${m[2]}` : null,
    branch: (() => { try { return git('branch', '--show-current'); } catch { return null; } })(),
  };
}

/** Most recent tag reachable from HEAD, or null. */
export function latestTag(repoDir) {
  const abs = path.resolve(repoDir);
  try {
    // A repo with no tags makes git print "No names found" to stderr; silence
    // it so a normal `--tag` run on a fresh repo is not noisy.
    return execFileSync('git', ['describe', '--tags', '--abbrev=0'], {
      cwd: abs, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    }).trim() || null;
  } catch { return null; }
}

/** Guess the current package version from package.json (if present). */
export function packageVersion(repoDir) {
  const p = path.join(path.resolve(repoDir), 'package.json');
  try {
    const pkg = JSON.parse(fs.readFileSync(p, 'utf8'));
    return pkg.version || null;
  } catch { return null; }
}
