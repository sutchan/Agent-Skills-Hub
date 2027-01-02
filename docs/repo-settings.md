# 仓库平台设置（Settings as Code）

> 路径：`docs/repo-settings.md` · 版本：1.21.54
> 用途：把 [`docs/production-readiness.md`](production-readiness.md) §1.3（强制审查）、§3.2（Dependabot 与 secret push protection）、§6.4（Environments 审批）里**只能在 GitHub 平台侧操作**的项，落成一条可复跑的命令 + 一份可核对的清单。
> 脚本：[`tools/apply-repo-settings.mjs`](../tools/apply-repo-settings.mjs)（默认 dry-run，不触网）。

---

## 1. 一次性执行（有仓库 admin 权限时）

```bash
# 1) 先预览将要写入的内容（不触网）
node tools/apply-repo-settings.mjs --repo sutchan/Agent-Skills-Hub

# 2) 真正写入（需要 repo + admin 权限的 token）
GITHUB_TOKEN=<token> node tools/apply-repo-settings.mjs --repo sutchan/Agent-Skills-Hub --apply

# 3) 需要给 production 环境加审批人时（login 或 user id 皆可）
GITHUB_TOKEN=<token> node tools/apply-repo-settings.mjs --repo sutchan/Agent-Skills-Hub --apply --reviewer sutchan
```

脚本写入的项：

| 项 | 对应条款 | API |
|---|---|---|
| 分支保护 `main`：必需检查 `validate`/`build`/`e2e`（strict）、1 名非作者审查、**启用 Code Owners 强制审查**、管理员同样受限、禁 force push / 删分支、需解决会话 | §1.3 | `PUT /branches/main/protection` |
| Dependabot 漏洞告警 + 自动安全更新 | §3.2 | `PUT /vulnerability-alerts`、`PUT /automated-security-fixes` |
| Secret scanning 与 push protection | §3.2 | `PATCH /repos/{repo}` → `security_and_analysis` |
| Environments `preview`（自动）与 `production`（限制 `main`、可选审批人） | §6.4 | `PUT /environments/{name}` |

## 2. 手工路径（脚本受限时的等价操作）

1. **Settings → Branches → Add branch protection rule**（分支 `main`）：勾选 *Require a pull request before merging*（1 人）+ *Require review from Code Owners*、*Require status checks to pass*（`validate` / `build` / `e2e`，勾 *Require branches to be up to date*）、*Require conversation resolution*、*Do not allow bypassing*、关闭 force push 与删除。
2. **Settings → Code security**：开启 *Dependabot alerts*、*Dependabot security updates*、*Secret scanning* 与 *Push protection*。
3. **Settings → Environments**：`preview` 留空（自动部署）；`production` 添加 *Required reviewers*（值班 + 上线决策人）与 *Deployment branches: main*。
4. **Settings → Secrets and variables → Actions**：`VERCEL_TOKEN`、`VERCEL_ORG_ID`、`VERCEL_PROJECT_ID`、`ALERT_WEBHOOK_URL`（可选）；Variables：`PRODUCTION_URL`（每日健康检查目标）。

## 3. 核对方式（只读）

```bash
curl -sS -H "Authorization: Bearer $GITHUB_TOKEN" \
  https://api.github.com/repos/sutchan/Agent-Skills-Hub/branches/main/protection | head -40
curl -sS -H "Authorization: Bearer $GITHUB_TOKEN" \
  https://api.github.com/repos/sutchan/Agent-Skills-Hub/environments
curl -sS -H "Authorization: Bearer $GITHUB_TOKEN" \
  https://api.github.com/repos/sutchan/Agent-Skills-Hub/vulnerability-alerts -o /dev/null -w '%{http_code}\n'   # 204 = 已开启
```

季度复审时把上述结果写进 [`docs/review-log.md`](review-log.md) 的对应小节（§2 追加格式），不要只口头确认。

## 4. 已知边界

- 分支保护与 Environments 的审批人需要仓库 **admin** 权限；组织级策略可能覆盖仓库级设置，以组织策略为准。
- `secret_scanning_push_protection` 依赖仓库套餐，返回 422/403 时按 §2 手工开启，并在 review-log 记录原因。
- 脚本幂等：重复执行等价于再次 `PUT`，不会产生重复规则；失败项逐条打印状态码与响应片段。
