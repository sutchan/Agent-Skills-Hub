// tools/check-version.mjs v1.21.13
// 校验「package.json 版本 == CHANGELOG 最新小节版本 == (可选) git tag 版本」一致性。
// 不一致或缺失直接以非 0 退出，阻断 CI 发布流程。
import { readFileSync } from 'node:fs';
import { cnToNumber, numberToCn } from './lib/cn-numeral.mjs';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const pkgVersion = pkg.version;
if (!pkgVersion) {
  console.error('✗ package.json 缺少 version 字段');
  process.exit(1);
}

const changelog = readFileSync('CHANGELOG.md', 'utf8');
// 首个版本小节标题：## [1.14.96] - ... 或 ## 1.14.96
const headingMatch = changelog.match(/^##\s+\[?v?(\d+\.\d+\.\d+)\]?/m);
if (!headingMatch) {
  console.error('✗ CHANGELOG.md 未找到版本小节（## x.y.z）');
  process.exit(1);
}
const changelogVersion = headingMatch[1];

// 变更类型标注（§7.1）：最新小节内第一个三级标题须为 Conventional Commits 类型
// （feat/fix/docs/chore/refactor/perf/test/ci/build/revert，可带 scope）。缺失即失败，避免「裸改动」入记录。
const latestSection = changelog.slice(changelog.indexOf(headingMatch[0]));
const nextHeadingIndex = latestSection.slice(headingMatch[0].length).search(/^##\s/m);
const latestBody = nextHeadingIndex === -1 ? latestSection : latestSection.slice(0, headingMatch[0].length + nextHeadingIndex);
const TYPE_RE = /^###\s+(feat|fix|docs|chore|refactor|perf|test|ci|build|revert)(\([^)]+\))?[:：]/m;
const hasType = TYPE_RE.test(latestBody);

// git tag 版本：优先取 GITHUB_REF（refs/tags/v1.14.96），其次命令行参数
let tagVersion = null;
const ref = process.env.GITHUB_REF || '';
const tagMatch = ref.match(/^refs\/tags\/v?(\d+\.\d+\.\d+)$/);
if (tagMatch) tagVersion = tagMatch[1];
if (process.argv[2]) tagVersion = process.argv[2].replace(/^v/, '');

const errors = [];
if (pkgVersion !== changelogVersion) {
  errors.push(`package.json 版本(${pkgVersion}) 与 CHANGELOG 最新小节(${changelogVersion}) 不一致`);
}
if (tagVersion && tagVersion !== pkgVersion) {
  errors.push(`git tag 版本(v${tagVersion}) 与 package.json 版本(${pkgVersion}) 不一致`);
}
if (!hasType) {
  errors.push(`CHANGELOG 最新小节(${changelogVersion}) 缺少变更类型标注（### feat: / ### fix: / ### docs: …）`);
}

// 扩展（1.16.7）：校验 README 徽章与文档头版本与 package.json 一致，防止展示位漂移。
// v1.21.0：补入 docs/AGENTS.md 与 prototype/COMPONENTS.md（此前两处版本头长期滞后）。
// v1.21.13：全量覆盖 docs/、.github/ 与 prototype/ 的版本展示位（见 docs/README.md 索引）。
const BADGE_RE = /version-v(\d+\.\d+\.\d+)-blue/;
const HEADER_RE = /^>\s*路径：.*版本：(\d+\.\d+\.\d+)/m;
const HTML_HEADER_RE = /^<!--\s*prototype\/[^ ]+\.html\s+v(\d+\.\d+\.\d+)/m;
const APP_HEADER_RE = /^<!--\s*src\/index\.html\s+v(\d+\.\d+\.\d+)/m;
const APP_META_RE = /<meta\s+name="app-version"\s+content="(\d+\.\d+\.\d+)"\s*\/>/;
const docChecks = [
  { file: 'README.md', re: BADGE_RE },
  { file: 'README.en.md', re: BADGE_RE },
  { file: 'docs/spec.md', re: HEADER_RE },
  { file: 'docs/project.md', re: HEADER_RE },
  { file: 'docs/AGENTS.md', re: HEADER_RE },
  { file: 'docs/README.md', re: HEADER_RE },
  { file: 'docs/tasks.md', re: HEADER_RE },
  { file: 'docs/tasks-done.md', re: HEADER_RE },
  { file: 'docs/blob-storage.md', re: HEADER_RE },
  { file: 'docs/production-readiness.md', re: HEADER_RE },
  { file: 'docs/runbook-rollback.md', re: HEADER_RE },
  { file: 'docs/review-log.md', re: HEADER_RE },
  { file: 'docs/repo-settings.md', re: HEADER_RE },
  { file: 'docs/skill-intake.md', re: HEADER_RE },
  { file: 'docs/launch-readiness.md', re: HEADER_RE },

  { file: '.github/CODE_OF_CONDUCT.md', re: HEADER_RE },
  { file: '.github/CONTRIBUTING.md', re: HEADER_RE },
  { file: '.github/SECURITY.md', re: HEADER_RE },
  { file: '.github/SUPPORT.md', re: HEADER_RE },
  { file: 'prototype/DESIGN.md', re: HEADER_RE },
  { file: 'prototype/COMPONENTS.md', re: HEADER_RE },
  { file: 'prototype/states.html', re: HTML_HEADER_RE },
  { file: 'prototype/wireframes.html', re: HTML_HEADER_RE },
  { file: 'prototype/template.html', re: HTML_HEADER_RE },
  // 自包含单页应用的两处版本展示位（头注释 + meta[name=app-version]），避免构建注入与源文件漂移
  { file: 'src/index.html', re: APP_HEADER_RE },
  { file: 'src/index.html', re: APP_META_RE },
];
for (const { file, re: r } of docChecks) {
  let content;
  try {
    content = readFileSync(file, 'utf8');
  } catch {
    errors.push(`${file} 读取失败`);
    continue;
  }
  const mm = content.match(r);
  if (!mm) {
    errors.push(`${file} 未找到版本标注`);
    continue;
  }
  if (mm[1] !== pkgVersion) {
    errors.push(`${file} 版本(${mm[1]}) 与 package.json(${pkgVersion}) 不一致`);
  }
}

// v1.21.47：状态页头部的「当前 vX」「最后更新…（vX）」与迭代计数不做校验时长期滞后，
// 这里补两条纯文本断言，避免 tasks.md / tasks-done.md 与 package.json 各说各话。
const readOrEmpty = (file) => {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return '';
  }
};
const tasksSrc = readOrEmpty('docs/tasks.md');
const doneSrc = readOrEmpty('docs/tasks-done.md');
const stateErrors = [];
if (!tasksSrc.includes(`当前 **v${pkgVersion}**`)) {
  stateErrors.push(`docs/tasks.md 的「版本单一来源（当前 **v${pkgVersion}**）」未同步`);
}
if (!tasksSrc.includes(`（v${pkgVersion}）。`) && !tasksSrc.includes(`（v${pkgVersion}）`)) {
  stateErrors.push(`docs/tasks.md 的「最后更新 … （v${pkgVersion}）」未同步`);
}
const ITER_RE = /迭代一至([一二三四五六七八九十百零]+)/;
const iterTasks = (tasksSrc.match(ITER_RE) || [])[1] || '';
const iterDone = (doneSrc.match(ITER_RE) || [])[1] || '';
if (!iterTasks || !iterDone) {
  stateErrors.push('docs/tasks.md 与 docs/tasks-done.md 需同时标注「迭代一至<中文数字>」');
} else if (iterTasks !== iterDone) {
  stateErrors.push(`迭代计数不一致：tasks.md「一至${iterTasks}」 vs tasks-done.md「一至${iterDone}」`);
}
if (!doneSrc.includes(`截至 v${pkgVersion}，`)) {
  stateErrors.push(`docs/tasks-done.md 的「截至 v${pkgVersion}」未同步`);
}

// v1.21.48：计数与正文交叉校验——`## 迭代七十一：…` 的最高编号必须等于「迭代一至七十一」，
// 否则说明新增迭代只写了标题、忘改头部计数（历史上有重复编号，故只比最高值不比条数）。
const iterNumbers = [...doneSrc.matchAll(/^##\s*迭代([一二三四五六七八九十百零]+)/gm)].map((m) => cnToNumber(m[1])).filter(Boolean);
const statedCount = cnToNumber(iterTasks);
if (statedCount && iterNumbers.length) {
  const maxIter = Math.max(...iterNumbers);
  if (maxIter !== statedCount) {
    stateErrors.push(`迭代计数与正文不符：头部「一至${iterTasks}」（${statedCount}），正文最高为「${numberToCn(maxIter)}」（${maxIter}）`);
  }
}

if (stateErrors.length) {
  console.error('✗ 状态页一致性校验失败：');
  stateErrors.forEach((e) => console.error('  - ' + e));
  process.exit(1);
}
if (errors.length) {
  console.error('✗ 版本一致性校验失败：');
  errors.forEach((e) => console.error('  - ' + e));
  process.exit(1);
}

const scope = tagVersion ? `（tag v${tagVersion}）` : '';
console.log(`✓ 版本一致性校验通过：${pkgVersion} ${scope}`);
