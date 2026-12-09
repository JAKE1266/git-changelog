/** Git adapter tests against a real temporary repository. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readCommits, repoInfo, latestTag, packageVersion } from '../lib/git.js';

let n = 0;
const test = (name, fn) => {
  try { fn(); console.log(`ok   ${name}`); n++; }
  catch (e) { console.error(`FAIL ${name}\n     ${e.stack}`); process.exitCode = 1; }
};

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'git-changelog-'));
const git = (...args) => {
  const r = spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};

git('init', '-q');
git('config', 'user.name', 'Alice');
git('config', 'user.email', 'alice@example.com');
fs.writeFileSync(path.join(dir, 'package.json'), '{"version":"1.2.3"}');
fs.writeFileSync(path.join(dir, 'a.txt'), 'a');
git('add', '-A');
git('commit', '-qm', 'chore: initial commit');
fs.writeFileSync(path.join(dir, 'b.txt'), 'b');
git('add', '-A');
git('commit', '-qm', 'feat(core): add feature');
fs.writeFileSync(path.join(dir, 'c.txt'), 'c');
git('add', '-A');
git('commit', '-qm', 'fix: repair bug');

test('readCommits returns all commits', () => {
  const commits = readCommits(dir);
  assert.equal(commits.length, 3);
});

test('readCommits parses conventional types', () => {
  const commits = readCommits(dir);
  assert.ok(commits.some((c) => c.type === 'feat' && c.scope === 'core'));
  assert.ok(commits.some((c) => c.type === 'fix'));
});

test('readCommits includes author and short hash', () => {
  const c = readCommits(dir)[0];
  assert.equal(c.author, 'Alice');
  assert.match(c.short, /^[0-9a-f]{4,}$/);
  assert.match(c.date, /^\d{4}-\d{2}-\d{2}$/);
});

test('readCommits honours maxCount', () => {
  assert.equal(readCommits(dir, { maxCount: 2 }).length, 2);
});

test('readCommits honours a range', () => {
  const commits = readCommits(dir);
  const range = `${commits[commits.length - 1].short}..HEAD`;
  assert.equal(readCommits(dir, { range }).length, 2);
});

test('repoInfo reads branch', () => {
  assert.ok(repoInfo(dir).branch);
});

test('repoInfo reports no remote', () => {
  assert.equal(repoInfo(dir).remote, null);
  assert.equal(repoInfo(dir).slug, null);
});

test('packageVersion reads package.json', () => {
  assert.equal(packageVersion(dir), '1.2.3');
});

test('latestTag is null with no tags', () => {
  assert.equal(latestTag(dir), null);
});

test('latestTag finds a tag', () => {
  git('tag', 'v1.0.0');
  assert.equal(latestTag(dir), 'v1.0.0');
});

fs.rmSync(dir, { recursive: true, force: true });
console.log(`\n${n} passed${process.exitCode ? ', some FAILED' : ', 0 failed'}`);
