// tools/check-workflows.mjs — GitHub Actions 供应链与结构门禁（production-readiness §3.1 / §6.1）
// 规则（零依赖、纯结构断言，规则实现见 tools/lib/workflow-rules.mjs）：
//   1. 所有 `uses:` 必须按 40 位 SHA 固定（`./` 本地 action 除外）——防 tag 被移动的供应链攻击
//   2. 禁止 `pull_request_target`（fork 代码可获得写权限）
//   3. 每个 workflow 必须声明顶层 `permissions:`（最小权限）
//   4. 每个 job 必须有 `timeout-minutes`
//   5. `needs:` 引用的 job 必须存在
// 用法：node tools/check-workflows.mjs（失败非零退出，结果写 GITHUB_STEP_SUMMARY）
import { readdirSync, readFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkWorkflowSource } from './lib/workflow-rules.mjs';

const DIR = '.github/workflows';
const problems = [];
const rows = ['### Workflow 结构门禁', '', '| 文件 | 结论 | 问题 |', '|---|---|---|'];
const files = readdirSync(DIR).filter((f) => f.endsWith('.yml') || f.endsWith('.yaml')).sort();

for (const file of files) {
  const found = checkWorkflowSource(readFileSync(join(DIR, file), 'utf8'));
  for (const item of found) problems.push(`${file}: ${item}`);
  rows.push(`| \`${file}\` | ${found.length ? '❌' : '✅'} | ${found.join('；') || '—'} |`);
}

const report = problems.length
  ? ['### Workflow 结构门禁：未通过', '', ...rows.slice(3).map((r) => r), '', ...problems.map((p) => `- ${p}`)].join('\n')
  : rows.join('\n');

console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report + '\n');

if (problems.length) {
  for (const p of problems) console.error(`::error::${p}`);
  process.exitCode = 1;
} else {
  console.log(`\n✓ Workflow 结构门禁通过（${files.length} 个 workflow）`);
}
