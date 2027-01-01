// tools/check-style.mjs — 轻量风格门禁（production-readiness §1.1 / §1.4）
// 不引入 ESLint/Prettier 的取舍：本仓库自有源码规模小（≤30 文件），
// 用一条无依赖脚本固化「可机器判定」的规则，其余风格由人工审查与 PR 清单承担。
// 规则：自有源码单文件 ≤200 行；禁止 `debugger`；`server/`（除 log.js）、`api/`、`edge-worker.js` 禁止 `console.log`；
// 所有文本文件必须 LF（`ensure-lf` 已归一，这里是兜底校验）。
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const MAX_LINES = 200;
/** 自有源码范围（`skills/` 为上游内容、`src/index.html` 为豁免的单文件应用，均不在此列） */
const ROOTS = ['server', 'api', 'tools', 'scripts', 'e2e'];
const ROOT_FILES = ['edge-worker.js', 'playwright.config.ts'];

/** console.log 允许的文件（统一日志出口或 CLI 输出） */
const CONSOLE_ALLOWED = new Set(['server/log.js']);
/** 行数豁免：边缘函数必须单文件部署（EdgeOne 约束，见 docs/spec.md §7 红线 10） */
const LINE_EXEMPT = new Set(['edge-worker.js']);
/** `debugger` 探测用动态构造，避免本文件自身命中 */
const DEBUGGER_RE = new RegExp('\\bdebug' + 'ger\\b');

const problems = [];

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name).replace(/\\/g, '/');
    if (entry.isDirectory()) walk(full);
    else if (/\.(mjs|js|ts)$/.test(entry.name)) check(full);
  }
}

function check(file) {
  // 本文件自身持有规则描述的字符串常量，跳过以免自命中
  if (file === 'tools/check-style.mjs') return;
  const text = readFileSync(file, 'utf8');
  const lines = text.split('\n');
  if (lines.length > MAX_LINES + 1 && !LINE_EXEMPT.has(file)) {
    problems.push(`${file}: ${lines.length} 行，超过 ${MAX_LINES} 行上限`);
  }
  if (text.includes('\r\n')) problems.push(`${file}: 存在 CRLF 换行（应为 LF）`);
  if (DEBUGGER_RE.test(text)) problems.push(`${file}: 存在 debugger 语句`);
  const isServerSide = file.startsWith('server/') || file.startsWith('api/') || file === 'edge-worker.js';
  if (isServerSide && !CONSOLE_ALLOWED.has(file) && /console\.log\(/.test(text)) {
    problems.push(`${file}: 服务端代码禁止 console.log（请用 server/log.js 的 logEvent）`);
  }
}

try {
  for (const root of ROOTS) {
    try {
      if (statSync(root).isDirectory()) walk(root);
    } catch {
      /* 目录不存在则跳过 */
    }
  }
  for (const file of ROOT_FILES) {
    try {
      statSync(file);
      check(file);
    } catch {
      /* 文件不存在则跳过 */
    }
  }
} catch (err) {
  console.error(`✗ 风格检查无法完成：${err.message}`);
  process.exit(1);
}

if (problems.length) {
  console.error('✗ 风格门禁失败：');
  problems.forEach((p) => console.error('  - ' + p));
  process.exit(1);
}
console.log('✓ 风格门禁通过（≤200 行 / 无 debugger / 服务端无 console.log / LF）');
