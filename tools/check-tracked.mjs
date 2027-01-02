#!/usr/bin/env node
// tools/check-tracked.mjs — 校验源码的本地 import 都指向「已被 git 跟踪」的文件
//
// 为什么需要（v1.21.52 的真实事故）：`scripts/_main.mjs` 撞上 `.gitignore` 的 `_*.mjs`
// 规则，本地一切正常、CI 全新 checkout 却直接 `Cannot find module`。
// 这类问题不会被 lint / 测试 / 构建在本地发现，只有「跨机器缺文件」才暴露，
// 因此必须有一道用 `git ls-files` 对账的门禁。
//
// 运行：node tools/check-tracked.mjs（非 git 环境自动跳过，便于 tarball 分发场景）

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_EXT = /\.(mjs|js|cjs|ts|tsx)$/;
const IMPORT_RE = /(?:from\s*|import\s*\(\s*)['"](\.[^'"]+)['"]/g;

function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
}

function trackedFiles() {
  try {
    return new Set(git(['ls-files']).split('\n').filter(Boolean));
  } catch {
    return null; // 非 git 环境
  }
}

function resolveImport(fromFile, spec) {
  const base = path.resolve(path.dirname(path.join(ROOT, fromFile)), spec);
  const candidates = [base, `${base}.js`, `${base}.mjs`, `${base}.ts`, path.join(base, 'index.js'), path.join(base, 'index.mjs')];
  return candidates.find((p) => fs.existsSync(p) && SOURCE_EXT.test(p)) || null;
}

function main() {
  const tracked = trackedFiles();
  if (!tracked) {
    console.log('· 跳过：当前不是 git 仓库（或 git 不可用）');
    return;
  }
  const problems = [];
  for (const file of tracked) {
    if (!SOURCE_EXT.test(file)) continue;
    if (file.startsWith('skills/') || file.startsWith('node_modules/')) continue;
    const code = fs.readFileSync(path.join(ROOT, file), 'utf8');
    for (const m of code.matchAll(IMPORT_RE)) {
      const abs = resolveImport(file, m[1]);
      if (!abs) continue; // 解析不到交给 lint / 测试报错，本门禁只管「存在但未入库」
      const rel = path.relative(ROOT, abs).split(path.sep).join('/');
      if (!tracked.has(rel)) problems.push(`${file} → ${m[1]}（解析为 ${rel}，但未被 git 跟踪）`);
    }
  }
  if (problems.length) {
    console.error('✗ 存在指向未跟踪文件的本地 import：');
    for (const p of problems) console.error(`  - ${p}`);
    console.error('  处理：把该文件加入版本控制，或补 `.gitignore` 的 `!` 例外规则。');
    process.exit(1);
  }
  console.log(`✓ 本地 import 全部指向已跟踪文件（${tracked.size} 个已跟踪文件）`);
}

main();
