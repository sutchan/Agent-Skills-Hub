# 上线准入清单（Go / No-Go）

> 路径：`docs/launch-readiness.md` · 版本：1.21.45
> 定位：把 [`docs/production-readiness.md`](production-readiness.md) 与 [`docs/tasks.md`](tasks.md) 里**仍未闭环**的条目，收敛成一张「谁做、做什么、做到什么算过、怎么验」的上线闸门表。
> 判定立场：**当前不可上线**。代码侧闸门已全绿，剩下 3 条只能在平台侧／凭据侧完成，缺任何一条都会让线上处于「无保护 + 不可观测」状态。

---

## 1. 结论

| 判定 | 含义 | 当前条数 |
|---|---|---|
| ⛔ 阻断上线 | 不做就等于把无保护/不可观测的站点暴露给真实用户 | 3 |
| ⚠️ 可带条件上线 | 有 7 天内的兜底手段，但必须登记为上线后第一优先 | 2 |
| ⬜ 后置 | 不影响本次上线质量，可排到下一个迭代 | 1 |

理由（推断，供否证）：本站是公开静态站 + 写接口（投票/收藏），真实流量下最痛的两件事是「被恶意/脚本刷写打穿」与「出问题没人知道」。前者依赖限流与写接口鉴权（代码侧已具备），后者依赖告警通道与观测（当前空缺）。因此凡属「可观测」的缺口，一律按阻断处理，不用「上线后再补」搪塞。

## 2. 阻断上线（3 条）

| # | 事项 | 为什么阻断 | 谁做 | 一条命令 / 点击路径 | 验收判据 |
|---|---|---|---|---|---|
| B1 | 仓库保护：分支保护 + Code Owners 强制审查、Dependabot alerts、secret push protection（§1.3 / §3.2） | 无保护时任何人（含误操作）可直接改 `main` 上线；密钥泄漏无拦截 | 仓库 admin | `GITHUB_TOKEN=<admin> npm run setup:repo -- --repo sutchan/Agent-Skills-Hub --apply`（手工等价路径见 [`repo-settings.md`](repo-settings.md) §2） | `GET /branches/main/protection` 返回必需检查 `validate`/`build`/`e2e` 且 `require_code_owner_reviews=true`；`GET /vulnerability-alerts` 返回 204 |
| B2 | Vercel 项目与凭据：`VERCEL_TOKEN` / `VERCEL_ORG_ID` / `VERCEL_PROJECT_ID` + 项目环境变量 `BLOB_READ_WRITE_TOKEN`、`GA_MEASUREMENT_ID`（tasks #2 ①） | 无凭据则 `deploy` 硬失败、无站点；无 Blob 则投票/收藏 503 | 项目 owner | Vercel 建项目 → Settings 配环境变量 → 仓库 Secrets 配三密钥 | CI `deploy` job 输出 `deployed=true`，Step Summary 出现部署链接与版本号 |
| B3 | 生产可观测：`ALERT_WEBHOOK_URL`（失败与每日健康检查告警）+ `PRODUCTION_URL`（每日探测目标）（§5.3 / §6.4） | 缺告警时故障只能靠用户投诉发现；缺目标则每日检查静默跳过 | 项目 owner | Secrets 加 `ALERT_WEBHOOK_URL`；Variables 加 `PRODUCTION_URL=https://<域名>` | 手工触发 `healthcheck` workflow 成功；故意造的失败能让 webhook 收到消息（可用 `workflow_dispatch` 指错目标验证一次） |

## 3. 可带条件上线（2 条）

| # | 事项 | 带条件的含义 | 上线后必须做的动作 | 兜底期限 |
|---|---|---|---|---|
| C1 | 域名解析：`skills.ewuse.com` 指到 Vercel（tasks #2 ②） | 可先用 Vercel 默认域名上线（`check:production --base https://xxx.vercel.app` 全绿即可），自定义域名随后切 | 加 A/CNAME → `npm run check:production -- --base https://skills.ewuse.com` 全绿 → 更新 `PRODUCTION_URL` | 7 天内 |
| C2 | 生产侧观测口径：p95 与错误率的**持续采集**、日志 30 天保留（§4.3 / §5.2） | 首周用 `report:logs:gate` + Vercel 平台日志替代集中存储；不承诺 30 天保留 | 每日导出一份 NDJSON 跑 `npm run report:logs:gate -- <文件>`；把结论追加到 [`review-log.md`](review-log.md) | 首周内跑满 3 次；之后决定是否接 Sentry |

## 4. 后置（1 条）

| # | 事项 | 后置理由 |
|---|---|---|
| D1 | 桌面/客户端技能补录（tasks #1） | 属内容扩充，不影响上线质量；达标线与补录序列已固化在 [`skill-intake.md`](skill-intake.md)，素材一到即可零讨论执行 |

## 5. 上线前验收序列（按序执行，任一步失败即停）

```bash
node tools/check-version.mjs && npm run check:docs
npm run check:numbers && npm run check:tw && npm run check:metrics
npm run lint && npm run check:style && npm run check:workflows
npm test && npm run test:coverage
npm run build && npm run check:budget && npm run check:artifacts && npm run check:perf
npm run e2e
npm run setup:repo -- --repo sutchan/Agent-Skills-Hub        # 先 dry-run 复核，再加 --apply
npm run check:production -- --base https://<部署地址> --expect-version $(node -p "require('./package.json').version")  # 期望全绿，且线上版本 == 仓库版本
gh workflow run healthcheck.yml -f target=https://<部署地址>   # 无 gh 时在 Actions 页手动触发
```

## 6. 上线后 24 小时动线

1. 每日 09:00 自动健康检查（`.github/workflows/healthcheck.yml`）；失败会推 `ALERT_WEBHOOK_URL`。
2. 任一 5xx 上升：按 [`runbook-rollback.md`](runbook-rollback.md) §2.1 判断是否已自动回滚，未回滚则走 §3 手动 `rollback` 调度。
3. 观察到 429 集中出现：先确认是否为脚本刷写（限流是预期行为），再决定是否收紧阈值（`server/ratelimit.js` 的 `MAX_REQUESTS`）。
4. 每季度：按 [`review-log.md`](review-log.md) §1 六维复审一次，结果写进 §2。

## 7. 需要决策的一件事（不阻断技术动作）

**是否把本地已完成的 21+ 个 commit 推送到 `origin/main`。** 建议：**在 B1 完成后推**。若先推后补保护，会有一段时间 `main` 处于无审查状态，且 CI 因缺 Vercel 密钥呈红色——红色 CI 叠加无保护是最差组合。顺序：B1 → push → B2 → B3 → C1 → C2。
