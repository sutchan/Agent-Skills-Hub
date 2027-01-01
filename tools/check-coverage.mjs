// tools/check-coverage.mjs — 单元测试覆盖率门禁（production-readiness §2.2 / §2.3）
// 采集所有 tools/lib/*.test.mjs 加载到的源码覆盖率（加载视图口径：未 import 的文件不计入，
// 但仍由 `node tools/validate-skills.mjs` / `npm run build` 等门禁覆盖其行为）。
// 低于门槛即非 0 退出；CI 下把结果写入 GITHUB_STEP_SUMMARY。
import { execFileSync } from 'node:child_process';
import { appendFileSync, readdirSync } from 'node:fs';

/** 当前基线（v1.21.23 实测 all files：line 84.75 / branch 80.67 / funcs 86.49），门槛取略低以免噪声误伤 */
const THRESHOLDS = { line: 80, branch: 75, funcs: 80 };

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

const rows = [
  ['行覆盖率', linePct, THRESHOLDS.line],
  ['分支覆盖率', branchPct, THRESHOLDS.branch],
  ['函数覆盖率', funcsPct, THRESHOLDS.funcs],
];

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
  ...rows.map(([name, value, min]) => `| ${name} | ${value.toFixed(2)}% | ≥${min}% | ${value >= min ? '✅' : '❌'} |`),
  '',
  '覆盖率最低的源文件：' + perFile.map((f) => `\`${f.file}\` ${f.line.toFixed(2)}%`).join('、'),
].join('\n');

console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n');

const failed = rows.filter(([, value, min]) => value < min);
if (failed.length) {
  console.error('✗ 覆盖率低于门槛：' + failed.map(([name, value, min]) => `${name} ${value.toFixed(2)}% < ${min}%`).join('；'));
  process.exit(1);
}
console.log('✓ 覆盖率门禁通过');
