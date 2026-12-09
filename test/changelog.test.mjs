/** Changelog parsing/rendering tests. */
import assert from 'node:assert/strict';
import {
  parseSubject, parseLog, groupCommits, collectBreaking,
  renderMarkdown, renderText, TYPES,
} from '../lib/changelog.js';

let n = 0;
const test = (name, fn) => {
  try { fn(); console.log(`ok   ${name}`); n++; }
  catch (e) { console.error(`FAIL ${name}\n     ${e.stack}`); process.exitCode = 1; }
};

test('parse simple conventional subject', () => {
  assert.deepEqual(
    (({ type, scope, description, breaking }) => ({ type, scope, description, breaking }))(parseSubject('feat: add thing')),
    { type: 'feat', scope: null, description: 'add thing', breaking: false },
  );
});

test('parse scoped subject', () => {
  const p = parseSubject('fix(core): repair bug');
  assert.equal(p.type, 'fix');
  assert.equal(p.scope, 'core');
  assert.equal(p.description, 'repair bug');
});

test('parse breaking change with !', () => {
  const p = parseSubject('feat!: breaking change');
  assert.equal(p.breaking, true);
  assert.equal(p.type, 'feat');
});

test('parse scoped breaking change', () => {
  const p = parseSubject('fix(api)!: change contract');
  assert.equal(p.breaking, true);
  assert.equal(p.scope, 'api');
});

test('unknown type falls back to other', () => {
  assert.equal(parseSubject('wip: something').type, 'other');
});

test('non-conventional subject is preserved as other', () => {
  const p = parseSubject('random commit message');
  assert.equal(p.type, 'other');
  assert.equal(p.description, 'random commit message');
});

test('parseLog splits NUL fields and record separators', () => {
  const raw = 'h1\x00s1\x00Alice\x002026-01-01\x00feat: one\x00\x1e' +
              'h2\x00s2\x00Bob\x002026-01-02\x00fix: two\x00\x1e';
  const commits = parseLog(raw);
  assert.equal(commits.length, 2);
  assert.equal(commits[0].type, 'feat');
  assert.equal(commits[1].author, 'Bob');
});

test('parseLog honours BREAKING CHANGE footer', () => {
  const raw = 'h\x00s\x00A\x002026-01-01\x00feat: x\x00BREAKING CHANGE: api removed\x1e';
  const c = parseLog(raw)[0];
  assert.equal(c.breaking, true);
});

test('groupCommits buckets by type', () => {
  const commits = [
    parseSubject('feat: a'), parseSubject('feat: b'),
    parseSubject('fix: c'), parseSubject('docs: d'),
  ];
  const g = groupCommits(commits);
  assert.equal(g.get('feat').length, 2);
  assert.equal(g.get('fix').length, 1);
  assert.equal(g.get('chore').length, 0);
});

test('groupCommits has buckets for every known type', () => {
  assert.equal(groupCommits([]).size, TYPES.length);
});

test('collectBreaking extracts footer text', () => {
  const commits = [{
    short: 'abc1234', subject: 'feat: x', description: 'x', breaking: true,
    body: 'BREAKING CHANGE: old API removed',
  }];
  const b = collectBreaking(commits);
  assert.equal(b.length, 1);
  assert.equal(b[0].text, 'old API removed');
});

test('renderMarkdown groups and orders sections', () => {
  const commits = [
    { short: 'a1', type: 'feat', scope: null, description: 'new feature', breaking: false },
    { short: 'b2', type: 'fix', scope: 'core', description: 'bug fixed', breaking: false },
    { short: 'c3', type: 'docs', scope: null, description: 'readme', breaking: false },
  ];
  const md = renderMarkdown(commits, { version: '1.2.0', date: '2026-12-09' });
  assert.match(md, /## \[1\.2\.0\] - 2026-12-09/);
  assert.ok(md.indexOf('### 新增') < md.indexOf('### 修复'));
  assert.ok(md.indexOf('### 修复') < md.indexOf('### 文档'));
  assert.match(md, /\*\*core\*\*: bug fixed/);
  assert.match(md, /3 commits/);
});

test('renderMarkdown links commits when repo given', () => {
  const commits = [{ short: 'abc1234', type: 'fix', scope: null, description: 'x', breaking: false }];
  const md = renderMarkdown(commits, { repo: 'JAKE1266/demo' });
  assert.match(md, /https:\/\/github\.com\/JAKE1266\/demo\/commit\/abc1234/);
});

test('renderMarkdown renders breaking changes first', () => {
  const commits = [{ short: 'x', type: 'feat', scope: null, description: 'x', breaking: true, body: 'BREAKING CHANGE: dropped' }];
  const md = renderMarkdown(commits, {});
  assert.ok(md.indexOf('破坏性变更') < md.indexOf('### 新增'));
  assert.match(md, /dropped/);
});

test('renderMarkdown includes compare link', () => {
  const md = renderMarkdown([], { repo: 'o/r', version: '2.0.0', compareFrom: '1.0.0' });
  assert.match(md, /compare\/1\.0\.0\.\.\.2\.0\.0/);
});

test('renderText produces a summary', () => {
  const commits = [
    { short: 'a', type: 'feat', scope: null, description: 'one', breaking: false },
    { short: 'b', type: 'fix', scope: 'api', description: 'two', breaking: false },
  ];
  const text = renderText(commits, { version: '1.0', date: '2026-01-01' });
  assert.match(text, /新增 \(1\)/);
  assert.match(text, /\[api\] two/);
});

test('empty commit list still renders a valid heading', () => {
  assert.match(renderMarkdown([], { version: '0.1.0' }), /## \[0\.1\.0\]/);
});

console.log(`\n${n} passed${process.exitCode ? ', some FAILED' : ', 0 failed'}`);
