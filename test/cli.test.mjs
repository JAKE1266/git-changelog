/** CLI end-to-end tests against a real repository. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(ROOT, 'cli.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'git-changelog-cli-'));

let n = 0;
const test = (name, fn) => {
  try { fn(); console.log(`ok   ${name}`); n++; }
  catch (e) { console.error(`FAIL ${name}\n     ${e.stack}`); process.exitCode = 1; }
};

const git = (...args) => {
  const r = spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
};
const run = (...args) => {
  const r = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '' };
};
const commit = (file, msg) => {
  fs.writeFileSync(path.join(dir, file), file);
  git('add', file);
  git('commit', '-qm', msg);
};

git('init', '-q');
git('config', 'user.name', 'Alice');
git('config', 'user.email', 'alice@example.com');
fs.writeFileSync(path.join(dir, 'package.json'), '{"version":"2.1.0"}');
git('add', 'package.json');
git('commit', '-qm', 'chore: init');
commit('a', 'feat(core): add alpha');
commit('b', 'fix: repair beta');
commit('c', 'docs: write readme');

test('default output groups commits by type', () => {
  const r = run(dir);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /## \[2\.1\.0\]/);
  assert.match(r.out, /### 新增/);
  assert.match(r.out, /\*\*core\*\*: add alpha/);
  assert.match(r.out, /### 修复/);
  assert.match(r.out, /### 文档/);
});

test('--version overrides the detected version', () => {
  assert.match(run(dir, '--version', '3.0.0').out, /## \[3\.0\.0\]/);
});

test('--date is rendered in the heading', () => {
  assert.match(run(dir, '--date', '2026-12-09').out, /\] - 2026-12-09/);
});

test('--format text produces a plain summary', () => {
  const r = run(dir, '--format', 'text');
  assert.equal(r.code, 0);
  assert.match(r.out, /新增 \(1\)/);
  assert.doesNotMatch(r.out, /^## /m);
});

test('--max-count limits commits', () => {
  assert.match(run(dir, '--max-count', '1').out, /1 commits/);
});

test('--repo produces commit links', () => {
  assert.match(run(dir, '--repo', 'JAKE1266/demo').out, /github\.com\/JAKE1266\/demo\/commit\//);
});

test('--compare-from produces a compare link', () => {
  assert.match(run(dir, '--repo', 'o/r', '--compare-from', 'v2.0.0').out, /compare\/v2\.0\.0\.\.\.2\.1\.0/);
});

test('--tag uses the latest tag as version', () => {
  git('tag', 'v9.9.9');
  assert.match(run(dir, '--tag').out, /## \[v9\.9\.9\]/);
});

test('--output writes a file', () => {
  const out = path.join(dir, 'CHANGELOG.md');
  const r = run(dir, '--output', out);
  assert.equal(r.code, 0);
  assert.ok(fs.existsSync(out));
  assert.match(fs.readFileSync(out, 'utf8'), /## \[2\.1\.0\]/);
});

test('breaking footer is highlighted', () => {
  commit('d', 'feat!: drop legacy API');
  const r = run(dir);
  assert.match(r.out, /破坏性变更/);
  assert.match(r.out, /drop legacy API/);
});

test('non-git directory exits 2', () => {
  const r = run(os.tmpdir());
  assert.equal(r.code, 2);
  assert.match(r.err, /不是 git 仓库/);
});

test('--version-flag and --help', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(run('--version-flag').out.trim(), pkg.version);
  assert.equal(run('--help').code, 0);
});

test('invalid --format exits 2', () => {
  assert.equal(run(dir, '--format', 'html').code, 2);
});

fs.rmSync(dir, { recursive: true, force: true });
console.log(`\n${n} passed${process.exitCode ? ', some FAILED' : ', 0 failed'}`);
