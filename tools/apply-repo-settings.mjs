// tools/apply-repo-settings.mjs — 把 production-readiness 的平台侧配置（§1.3 / §3.2 / §6.4）落成可执行步骤
//
// 默认 **dry-run**：只打印将要发送的请求与负载，不触网。
// 加 `--apply` 且设置 `GITHUB_TOKEN`（需 repo + admin 权限）时才真正调用 GitHub REST API。
// 仓库默认取 `GITHUB_REPOSITORY`（owner/repo），可用 `--repo owner/repo` 覆盖。
//
// 用法：
//   node tools/apply-repo-settings.mjs                     # 预览
//   node tools/apply-repo-settings.mjs --repo o/r --apply  # 执行（需 GITHUB_TOKEN）
//   可选：--reviewer <login>  为 production 环境设置必需审批人
// 文档：docs/repo-settings.md
import { appendFileSync } from 'node:fs';

const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);
const valueOf = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : '';
};

const APPLY = has('--apply');
const REPO = valueOf('--repo') || process.env.GITHUB_REPOSITORY || '';
const REVIEWER = valueOf('--reviewer') || '';
const TOKEN = process.env.GITHUB_TOKEN || '';
const API = process.env.GITHUB_API_URL || 'https://api.github.com';
const BRANCH = 'main';

if (!REPO.includes('/')) {
  console.error('缺少仓库：请传 --repo owner/repo 或设置 GITHUB_REPOSITORY');
  process.exit(2);
}
if (APPLY && !TOKEN) {
  console.error('--apply 需要 GITHUB_TOKEN（repo + admin:repo 权限）');
  process.exit(2);
}

// 与 .github/workflows/ci.yml 的 job 一一对应：这些检查未通过则不允许合并
const REQUIRED_CHECKS = ['validate', 'build', 'e2e'];

const plan = [
  {
    id: 'branch-protection',
    title: `分支保护：${BRANCH}（§1.3）`,
    method: 'PUT',
    path: `/repos/${REPO}/branches/${BRANCH}/protection`,
    body: {
      required_status_checks: { strict: true, contexts: REQUIRED_CHECKS },
      enforce_admins: true,
      required_pull_request_reviews: {
        dismiss_stale_reviews: true,
        require_code_owner_reviews: true,
        required_approving_review_count: 1,
        require_last_push_approval: true,
      },
      restrictions: null,
      required_conversation_resolution: true,
      allow_force_pushes: false,
      allow_deletions: false,
    },
  },
  {
    id: 'dependabot-alerts',
    title: 'Dependabot 漏洞告警（§3.2）',
    method: 'PUT',
    path: `/repos/${REPO}/vulnerability-alerts`,
    headers: { Accept: 'application/vnd.github+json' },
  },
  {
    id: 'automated-security-fixes',
    title: 'Dependabot 自动安全更新（§3.2）',
    method: 'PUT',
    path: `/repos/${REPO}/automated-security-fixes`,
    headers: { Accept: 'application/vnd.github+json' },
  },
  {
    id: 'secret-scanning-push-protection',
    title: 'Secret scanning push protection（§3.2）',
    method: 'PATCH',
    path: `/repos/${REPO}`,
    body: { security_and_analysis: { secret_scanning: { status: 'enabled' }, secret_scanning_push_protection: { status: 'enabled' } } },
    note: '仅对支持该能力的仓库/套餐生效；失败时按 docs/repo-settings.md 手工开启',
  },
  {
    id: 'environment-preview',
    title: 'Environments：preview（自动，§6.4）',
    method: 'PUT',
    path: `/repos/${REPO}/environments/preview`,
    body: {},
  },
  {
    id: 'environment-production',
    title: 'Environments：production（审批 + 等待，§6.4）',
    method: 'PUT',
    path: `/repos/${REPO}/environments/production`,
    body: REVIEWER
      ? { reviewers: [{ type: 'User', id: Number.isFinite(Number(REVIEWER)) ? Number(REVIEWER) : REVIEWER }], deployment_branch_policy: { protected_branches: true, custom_branch_policies: false } }
      : { deployment_branch_policy: { protected_branches: true, custom_branch_policies: false } },
    note: REVIEWER ? '' : '未传 --reviewer：仅限制部署分支，审批人需补传（或手工在 Settings → Environments 添加）',
  },
];

const lines = ['### 仓库平台设置', '', '| 项 | 方法 | 路径 | 状态 |', '|---|---|---|---|'];

async function call(item) {
  const res = await fetch(API + item.path, {
    method: item.method,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      ...(item.headers || {}),
    },
    body: item.body ? JSON.stringify(item.body) : undefined,
  });
  if (res.status >= 200 && res.status < 300) return { ok: true, status: res.status };
  const text = await res.text();
  return { ok: false, status: res.status, text: text.slice(0, 300) };
}

console.log(`目标仓库：${REPO}　模式：${APPLY ? 'APPLY（真实写入）' : 'DRY-RUN（不触网）'}\n`);
for (const item of plan) {
  if (!APPLY) {
    console.log(`- ${item.title}`);
    console.log(`  ${item.method} ${item.path}`);
    if (item.body) console.log(`  body: ${JSON.stringify(item.body)}`);
    if (item.note) console.log(`  注意：${item.note}`);
    lines.push(`| ${item.title} | ${item.method} | \`${item.path}\` | 预览（未执行） |`);
    continue;
  }
  const result = await call(item);
  const mark = result.ok ? `✅ ${result.status}` : `❌ ${result.status} ${result.text || ''}`;
  console.log(`- ${item.title}: ${mark}`);
  if (item.note && !result.ok) console.log(`  提示：${item.note}`);
  lines.push(`| ${item.title} | ${item.method} | \`${item.path}\` | ${result.ok ? '✅' : '❌'} |`);
}

const report = lines.join('\n');
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report + '\n');
if (!APPLY) console.log('\n（预览完成；加 --apply 与 GITHUB_TOKEN 才会真正写入，详见 docs/repo-settings.md）');
