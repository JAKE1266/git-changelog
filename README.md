> **宸插苟鍏?[devkit](https://github.com/JAKE1266/devkit)锛岃浣跨敤 `devkit changelog`** 鈥?鏈粨搴撲繚鐣欎负鍘嗗彶鍙傝€冦€俙n
# git-changelog

> 零依赖的 Conventional Commits 变更日志生成器 —— 读本地 git log，自动分组、提取破坏性变更、生成 GitHub 链接，输出 Markdown 或纯文本。

## 为什么需要它

写 release notes 时最烦的就是翻 `git log`、人工分类、补链接。`git-changelog` 把这件事变成一条命令：无需网络、无需 token、无需 `npm install`，直接读本地提交历史。

## 快速开始

```bash
git clone https://github.com/JAKE1266/git-changelog.git
cd git-changelog
node cli.js .

# 或全局安装
npm install -g .
git-changelog . --tag --compare-from v1.0.0
```

## 用法

```
git-changelog [目录] [选项]

选项:
      --version <v>       版本号(默认读 package.json / 最新 tag)
      --date <YYYY-MM-DD> 发布日期(默认今天)
      --tag               使用最新 tag 作为版本号
      --since / --until   日期过滤
      --range <a..b>      git 提交范围
      --max-count <n>     最多取 n 条
      --repo <owner/name> commit / compare 链接(默认从 remote 推断)
      --compare-from <tag> Full Changelog 对比链接
      --format md|text    输出格式(默认 md)
      --output <file>     写入文件(默认 stdout)
      --version-flag / -h
```

## 输出示例

```markdown
## [2.1.0] - 2026-12-09

### ⚠️ 破坏性变更

- drop legacy API (`abc1234`)

### 新增

- **core**: add alpha (`be82eaf`)

### 修复

- repair beta (`c3d2e1f`)

### 文档

- write readme (`f4a3b2c`)

**Full Changelog**: [v2.0.0...2.1.0](https://github.com/o/r/compare/v2.0.0...2.1.0)

<!-- 4 commits -->
```

## 支持的提交格式

遵循 [Conventional Commits](https://www.conventionalcommits.org/)：

```
feat: add thing
fix(core): repair bug
feat!: breaking change
fix(api)!: breaking fix
docs: update readme
```

按类型分组为：新增 / 修复 / 性能 / 重构 / 文档 / 测试 / 杂项 / 样式 / 构建 / CI / 回滚 / 其它。**不匹配的提交归入「其它」而不是丢弃**——历史提交不总是规范的，但都不该凭空消失。

破坏性变更有两种声明方式：subject 里的 `!`，或正文里的 `BREAKING CHANGE:` 页脚。

## 设计取舍

**只读本地 git log。** 不调 GitHub API、不需要 token，离线可用；链接只是根据 remote URL 拼出来的。

**Node 的 argv 不能含 NUL。** git 适配器用 `0x1f`（US）而非 `0x00` 做字段分隔——`execFileSync` 会直接拒绝含 NUL 的参数。解析器同时接受两种分隔符。

**`git describe` 在无 tag 仓库会往 stderr 打印 "No names found"。** 已静默处理，`--tag` 在全新仓库上也不会有噪音。

## 作为库使用

```js
import { parseSubject, groupCommits, renderMarkdown } from 'git-changelog';
import { readCommits, repoInfo } from 'git-changelog/git';

const commits = readCommits('.', { maxCount: 20 });
const md = renderMarkdown(commits, {
  version: '1.0.0', date: '2026-12-09', repo: 'JAKE1266/demo',
  groups: groupCommits(commits),
});
```

## 文件结构

```
git-changelog/
├── cli.js               命令行入口
├── lib/
│   ├── changelog.js     提交解析、分组、Markdown/文本渲染
│   └── git.js           git log 适配器
└── test/
    ├── changelog.test.mjs  17 项
    ├── git.test.mjs        10 项(真实 git 仓库)
    └── cli.test.mjs        13 项(真实进程 E2E)
```

## 测试

```bash
npm test
```

40 项测试，含真实 git 仓库与真实进程 E2E。

## License

MIT
