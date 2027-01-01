// tools/report-logs.mjs — 结构化日志聚合报告 + 可选门禁（production-readiness §4.3 / §5.2）
// 用法：
//   npm run report:logs -- <NDJSON 文件>      # 只出报告
//   npm run report:logs:gate -- <文件>        # 超阈值非零退出（错误率 ≥1% 或 p95 >300ms）
// 阈值可用 LOG_MAX_ERROR_RATE / LOG_MAX_P95_MS 覆盖；结果同时写 GITHUB_STEP_SUMMARY。
import { readFileSync, appendFileSync } from 'node:fs';
import { parseLines, summarize } from './lib/log-stats.mjs';

const GATE = process.argv.includes('--gate');
const fileArg = process.argv.slice(2).find((arg) => !arg.startsWith('--')) || process.env.LOG_FILE || '';

if (!fileArg) {
  console.error('用法：node tools/report-logs.mjs <NDJSON 日志文件> [--gate]');
  process.exit(2);
}

const MAX_ERROR_RATE = Number(process.env.LOG_MAX_ERROR_RATE || 0.01);
const MAX_P95 = Number(process.env.LOG_MAX_P95_MS || 300);

let text = '';
try {
  text = readFileSync(fileArg, 'utf8');
} catch (err) {
  console.error(`无法读取日志文件 ${fileArg}：${err.message}`);
  process.exit(2);
}

const records = parseLines(text);
const stats = summarize(records);
const pct = (v) => `${(v * 100).toFixed(2)}%`;

const lines = [
  '### 结构化日志聚合',
  '',
  `日志文件：\`${fileArg}\`　记录数：${stats.total}　HTTP 请求：${stats.requests}`,
  '',
  '| 指标 | 实测 | 阈值 | 结论 |',
  '|---|---|---|---|',
  `| 5xx 比率（排除 429） | ${pct(stats.errorRate)} | <${pct(MAX_ERROR_RATE)} | ${stats.errorRate < MAX_ERROR_RATE ? '✅' : '❌'} |`,
  `| 请求耗时 p95 | ${stats.latencyP95}ms | ≤${MAX_P95}ms | ${stats.latencyP95 <= MAX_P95 ? '✅' : '❌'} |`,
  `| 耗时 p50 | ${stats.latencyP50}ms | — | — |`,
  `| 429 次数（预期行为） | ${stats.rateLimited} | — | — |`,
  '',
  `状态分布：${Object.entries(stats.statusCounts).map(([k, v]) => `${k}=${v}`).join('　') || '（无）'}`,
  `级别分布：${Object.entries(stats.byLevel).map(([k, v]) => `${k}=${v}`).join('　') || '（无）'}`,
  `热门事件：${stats.topEvents.map(([k, v]) => `${k}×${v}`).join('　') || '（无）'}`,
  `热门路径：${stats.topPaths.map(([k, v]) => `${k}×${v}`).join('　') || '（无）'}`,
];

console.log(lines.join('\n'));

const failed = [];
if (stats.errorRate >= MAX_ERROR_RATE) failed.push(`5xx 比率 ${pct(stats.errorRate)} ≥ ${pct(MAX_ERROR_RATE)}`);
if (stats.latencyP95 > MAX_P95) failed.push(`p95 ${stats.latencyP95}ms > ${MAX_P95}ms`);
if (GATE && failed.length) {
  for (const item of failed) console.error(`::error::日志门禁未通过：${item}`);
  if (stats.sampleRequestIds.length) console.error(`失败采样 requestId：${stats.sampleRequestIds.join(', ')}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
  process.exitCode = 1;
} else {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
  if (GATE) console.log('\n✓ 日志门禁通过');
}
