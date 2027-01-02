# 生产回滚 Runbook（Rollback Runbook）

> 路径：`docs/runbook-rollback.md` · 版本：1.21.58
> 适用平台：**Vercel 唯一生产平台**（v1.21.19 起；EdgeOne 配置仅作回退，不参与 CI）。能力契约以 [`docs/spec.md`](spec.md) §4 为准，治理目标见 [`docs/production-readiness.md`](production-readiness.md) §6.3 / §6.4。

---

## 1. 什么时候需要回滚

满足任一条件即触发，并**先止损再排障**：

| 触发条件 | 典型证据 |
|---|---|
| 部署后健康检查失败 | `deploy` job 的 7 项断言有 1 项连续 10 次非预期状态码 |
| 生产 5xx 突增 / 页面白屏 | Vercel Runtime Logs 里 `http.request` 事件 `status>=500` 增多；`X-Request-Id` 可串联 |
| 数据写坏（投票/收藏） | Blob `kv-store.json` 结构异常、计数异常放大 |
| 版本内容错误（文案/链接/数据） | 已发布的 `data/skills-data.json` 与 `skills/` 源不一致 |

## 2. 三条回滚路径（按代价从低到高）

1. **部署回滚（首选，分钟级）**：把上一次成功部署重新提升为生产，不动代码——见 §3。
2. **代码回滚**：`git revert <bad-commit>` 后 bump 补丁版本（§7 版本纪律：任何改动都要 bump，禁止只改文件不改版本），走完整 CI 重新部署。
3. **配置回滚**：Vercel 项目环境变量（`GA_MEASUREMENT_ID`、`BLOB_READ_WRITE_TOKEN`）改回旧值后 **Redeploy**；此类改动不会自动触发重新部署。

数据侧损伤（Blob 对象被覆盖/损坏）不能用 promote 修复，须按 §5 处理。

## 2.1 自动回滚（v1.21.31 起，先于人工介入）
`deploy` job 在部署前用 Vercel REST 记录「当前线上」部署为解决基线（`baseline` 步，输出 `previous`）。若本次部署后的 7 项健康检查失败，会自动执行：

1. `vercel promote https://<previous>` 把上一个 READY 的生产部署提回线上；
2. 对旧版本做 5 项轻量复检（`/`、`/llms.txt`、`/data/skills-data.json`、`/api/votes`、`/api/favorites` 均须 200）；
3. 结果写 Step Summary（触发原因、回滚目标、promote 与复检是否通过）。

自动回滚后 job 仍判为**失败**（`deployed` 不置 true），`release` 与 `notify` 行为不变，因此**不会发版**。出现以下情况时自动回滚不生效，须转入 §3 人工调度：首个生产部署（无基线）、`promote` 调用报错、复检仍不合格、故障成因为数据/配置侧（见 §5）。

## 3. 执行部署回滚（GitHub Actions 手动调度）

1. 打开仓库 **Actions → CI/CD → Run workflow**，分支选 `main`：
   - `action` = `rollback`
   - `rollback_target` = 目标部署 URL（例：`https://agent-skills-hub-abc123.vercel.app`）或部署 ID
   - `environment` 字段对 rollback 无效，保持默认即可
2. 该调度只跑 `validate`（基础门禁）→ `rollback` job：`vercel promote <target>`；`deploy` / `release` 因 `deployed` 输出为空自动跳过，**不会发版**。
3. `rollback` job 末尾执行与部署同口径的 7 项健康检查（`/`、`/llms.txt`、`/data/skills-data.json` GET 200；`/api/votes`、`/api/favorites` 的 OPTIONS 204 与 GET 200），全绿才算恢复。
4. 若 `vercel promote` 返回失败：确认目标部署属同一 Vercel 项目（`VERCEL_PROJECT_ID`）、且未被删除；误填他人项目 URL 会失败而非污染生产。

目标部署从哪找：Vercel 控制台 **Deployments** 列表按时间倒序，取故障版本之前最近一次 `deployed=true` 的成功部署（对应 CI 运行记录里的 `deploy` job 输出 `url`）。

## 4. 制品保留策略（回滚素材从哪来）

| 制品 | 保留 | 用途 |
|---|---|---|
| GitHub Actions `out/` 构建产物 | 7 天（`retention-days: 7`） | 复核故障版本静态产物内容 |
| Vercel 历史部署 | 平台侧保留，可随时 promote | §3 部署回滚的目标 |
| GitHub Release 附件 `data/*.json` | 永久（按 tag） | 数据版本追溯与比对 |
| `deploy.log` / Step Summary | 随运行记录（默认 90 天） | 部署与健康检查证据 |

## 5. 数据侧处置

- **只读排查**：下载当前 Blob 对象 `kv-store.json` 备份后再动手，禁止直接覆盖。
- **计数异常**：确认是刷量（配合 `http.request` 日志按 IP/时间聚合）还是写坏；刷量走限流阈值复核，写坏才用备份回填。
- **回填**：备份回填后必须重跑 §3 的 7 项健康检查，并观察 10 分钟 5xx 与 429 比率。

## 6. 环境审批（GitHub Environments）

- `deploy` job 绑定 `environment`：`pull_request` 或 `workflow_dispatch(environment=preview)` → `preview`（自动，无审批）；其余 → `production`。
- `rollback` job 固定绑定 `production`。
- 仓库 Settings → Environments 为 `production` 配 **Required reviewers** 与 **Wait timer** 后，生产部署与回滚都需人工批准；未配置时 GitHub 自动创建空环境，不阻断流水线（当前状态，见 production-readiness §6.4）。

## 7. 回滚记录模板（贴在 Incident 或 Release 说明）

```
- 时间（UTC+8）：
- 触发证据：（健康检查哪项 / 日志事件 / 用户反馈）
- 回滚方式：（vercel promote / git revert+重新部署 / 环境变量回滚）
- 目标部署或提交：
- 恢复判定：7 项健康检查通过时间
- 根因与后续动作：（是否需新增 CI 断言、补测试、调限流）
- 发起人 / 审批人：
```

## 7.1 日志阈值告警（`npm run alert:logs`）

平台日志保留 30 天后导出为 NDJSON，用本仓库工具判定并推送，避免人工盯盘：

```bash
# 只判定（越阈值退出码 1，适合挂到任何调度器）
npm run alert:logs -- export.ndjson

# 越阈值时推送到 ALERT_WEBHOOK_URL（Slack / 飞书 / 企业微信 / 通用 JSON 自动识别）
ALERT_WEBHOOK_URL=https://... npm run alert:logs -- export.ndjson
```

| 阈值（可用环境变量覆盖） | 默认值 | 变量 |
|---|---|---|
| 5xx 比率 | 1% | `LOG_MAX_ERROR_RATE` |
| 5xx 次数 | 5 | `LOG_MAX_SERVER_ERRORS` |
| 429 次数 | 50 | `LOG_MAX_RATE_LIMITED` |
| p95 | 300ms | `LOG_MAX_P95_MS` |

收到告警先按输出里的采样 `requestId` 回查同一条链路，再判断是回滚（§2）还是修补；429 属预期行为，激增先查客户端重试风暴或额度。

## 8. 演练要求

每次生产发布窗口之前或季度治理复核时，至少演练一次：在 `preview` 环境用 `action=rollback` 验证 job 可跑通（目标填任一 preview 部署），确认审批链、健康检查与记录流程可用；演练结论回写 [`docs/production-readiness.md`](production-readiness.md) §6.3。
