// tools/check-coverage.mjs — 单元测试覆盖率门禁（production-readiness §2.2 / §2.3）
// 采集所有 tools/lib/*.test.mjs 加载到的源码覆盖率（加载视图口径：未 import 的文件不计入，
// 但仍由 `node tools/validate-skills.mjs` / `npm run build` 等门禁覆盖其行为）。
// 低于门槛即非 0 退出；CI 下把结果写入 GITHUB_STEP_SUMMARY。
import { execFileSync } from 'node:child_process';
import { appendFileSync, readdirSync } from 'node:fs';

/** 当前基线（v1.21.23 实测 all files：line 84.75 / branch 80.67 / funcs 86.49），门槛取略低以免噪声误伤 */
const THRESHOLDS = { line: 80, branch: 75, funcs: 80 };
/** scripts/ 目录单独门槛（§2.2）：这些脚本多数是 CLI 主体，无法全量覆盖，取 60% 防止整体被稀释 */
const SCRIPTS_MIN_LINE = 60;
/** 至少要有这么多个 scripts 源文件出现在报告里，否则说明测试根本没 import 它们（数字会失真为 0 或空） */
const SCRIPTS_MIN_FILES = 3;

const testFiles = readdirSync('tools/lib')
  .filter((f) => f.endsWith('.test.mjs'))
  .map((f) => `tools/lib/${f}`);

let report = '';
try {
  report = execFileSync(process.execPath, ['--experimental-test-coverage', '--test', ...testFiles], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
} catch (err) {
  // 测试失败时 stdout/stderr 仍带报告，先照常解析后再以失败退出
  report = `${err.stdout || ''}${err.stderr || ''}`;
  console.error('✗ 单元测试执行失败，覆盖率门禁不通过');
  console.error(report.split('\n').slice(-30).join('\n'));
  process.exit(1);
}

const overall = report.match(/^#\s+all files\s+\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)/m);
if (!overall) {
  console.error('✗ 未能解析覆盖率汇总行（--experimental-test-coverage 输出格式可能已变）');
  process.exit(1);
}
const [linePct, branchPct, funcsPct] = overall.slice(1).map(Number);

// 分目录解析：报告按目录分组，组头行只有文件名（百分列全空），组内文件行缩进 + 文件名
const sections = {};
let currentSection = '';
for (const line of report.split('\n')) {
  const head = line.match(/^#\s+([A-Za-z0-9_./-]+)\s+\|\s+\|\s+\|\s+\|/);
  if (head) {
    currentSection = head[1];
    continue;
  }
  const row = line.match(/^#\s+([A-Za-z0-9_./-]+\.m?js)\s+\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)/);
  if (row && currentSection) {
    (sections[currentSection] ||= []).push({ file: row[1], line: Number(row[2]) });
  }
}
const scriptFiles = (sections.scripts || []).filter((f) => !f.file.includes('.test.'));
const scriptsAvg = scriptFiles.length
  ? scriptFiles.reduce((sum, f) => sum + f.line, 0) / scriptFiles.length
  : 0;

const rows = [
  ['行覆盖率', linePct, THRESHOLDS.line],
  ['分支覆盖率', branchPct, THRESHOLDS.branch],
  ['函数覆盖率', funcsPct, THRESHOLDS.funcs],
  [`scripts/ 行覆盖率均值（${scriptFiles.length} 个文件）`, scriptsAvg, SCRIPTS_MIN_LINE],
];
if (scriptFiles.length < SCRIPTS_MIN_FILES) {
  console.error(
    `✗ 覆盖率报告里只出现 ${scriptFiles.length} 个 scripts/ 源文件（需 ≥${SCRIPTS_MIN_FILES}）：` +
      '说明测试没有 import 这些脚本，scripts/ 门槛形同虚设',
  );
  process.exit(1);
}

// 覆盖率最低的 5 个源文件，便于下一次补测试时定位（测试文件本身不列）
const perFile = [...report.matchAll(/^#\s+([\w./-]+\.js)\s+\|\s*([\d.]+)\s*\|/gm)]
  .map((m) => ({ file: m[1], line: Number(m[2]) }))
  .filter((f) => !f.file.includes('.test.'))
  .sort((a, b) => a.line - b.line)
  .slice(0, 5);

const summary = [
  '### 覆盖率门禁',
  '',
  '| 指标 | 实测 | 门槛 | 结果 |',
  '|---|---|---|---|',
  ...rows.map(([name, value, min]) => `| ${name} | ${Number(value).toFixed(2)}% | ≥${min}% | ${value >= min ? '✅' : '❌'} |`),
  '',
  'scripts/ 明细：' +
    (scriptFiles.length
      ? scriptFiles.map((f) => `\`${f.file}\` ${f.line.toFixed(2)}%`).join('、')
      : '（报告里没有 scripts/ 文件，测试未 import）'),
  '',
  '覆盖率最低的源文件：' + perFile.map((f) => `\`${f.file}\` ${f.line.toFixed(2)}%`).join('、'),
].join('\n');

console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n');

const failed = rows.filter(([, value, min]) => value < min);
if (failed.length) {
  console.error('✗ 覆盖率低于门槛：' + failed.map(([name, value, min]) => `${name} ${Number(value).toFixed(2)}% < ${min}%`).join('；'));
  process.exit(1);
}
console.log('✓ 覆盖率门禁通过');
