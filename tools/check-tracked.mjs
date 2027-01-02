#!/usr/bin/env node
// tools/check-tracked.mjs — 校验「源码都在版本控制里，且本地 import 都指向已入库文件」
//
// 为什么需要（v1.21.52 的真实事故）：`scripts/_main.mjs` 撞上 `.gitignore` 的 `_*.mjs`
// 规则，本地一切正常、CI 全新 checkout 却直接 `Cannot find module`。
// 这类问题不会被 lint / 测试 / 构建在本地发现，只有「跨机器缺文件」才暴露。
//
// v1.21.54 补两处盲区（旧版只扫已跟踪文件，会漏掉未入库的新文件与它引用的目标）：
//   1. 被 .gitignore 命中的源码文件 → 直接判失败（事故本体）；
//   2. 未跟踪但未被忽略的源码也纳入扫描，它引用的未入库目标同样会被发现。
//
// 运行：node tools/check-tracked.mjs（非 git 环境自动跳过，便于 tarball 分发场景）

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isSourceFile, findIgnoredSources, checkImports } from './lib/tracked-check.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IMPORT_RE = /(?:from\s*|import\s*\(\s*)['"](\.[^'"]+)['"]/g;

function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
}

function list(args) {
  return git(args).split('\n').map((s) => s.trim()).filter(Boolean);
}

const resolveImport = (fromFile, spec) => {
  const base = path.resolve(path.dirname(path.join(ROOT, fromFile)), spec);
  const candidates = [base, `${base}.js`, `${base}.mjs`, `${base}.ts`, path.join(base, 'index.js'), path.join(base, 'index.mjs')];
  const hit = candidates.find((p) => fs.existsSync(p) && isSourceFile(path.relative(ROOT, p).split(path.sep).join('/')));
  return hit ? path.relative(ROOT, hit).split(path.sep).join('/') : null;
};

const readSpecs = (file) => [...fs.readFileSync(path.join(ROOT, file), 'utf8').matchAll(IMPORT_RE)].map((m) => m[1]);

function main() {
  let trackedArr;
  try {
    trackedArr = list(['ls-files']);
  } catch {
    console.log('· 跳过：当前不是 git 仓库（或 git 不可用）');
    return;
  }
  const tracked = new Set(trackedArr);
  const ignored = findIgnoredSources(list(['ls-files', '--others', '--ignored', '--exclude-standard']));
  const untracked = list(['ls-files', '--others', '--exclude-standard']).filter(isSourceFile);

  const problems = ignored.map((rel) => `${rel}（存在于磁盘，但被 .gitignore 忽略，未入库）`);
  const sources = trackedArr.filter((rel) => isSourceFile(rel) && !rel.startsWith('skills/')).concat(untracked);
  problems.push(...checkImports(sources, tracked, resolveImport, readSpecs));

  if (problems.length) {
    console.error('✗ 源码入库不完整：');
    for (const p of [...new Set(problems)]) console.error(`  - ${p}`);
    console.error('  处理：`git add` 该文件，或补 `.gitignore` 的 `!` 例外规则。');
    process.exit(1);
  }
  console.log(`✓ 源码全部入库，且本地 import 均指向已跟踪文件（${tracked.size} 个已跟踪文件，${untracked.length} 个待提交）`);
}

main();
