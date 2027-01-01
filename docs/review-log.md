# 治理季度复审记录（Quarterly Governance Review Log）

> 路径：`docs/review-log.md` · 版本：1.21.43
> 用途：登记每季度的规范复审结论，承载 [`docs/production-readiness.md`](production-readiness.md) §8.3 / §10 的「复审日期与结论」。复审只记录判定与动作，具体差距仍在 production-readiness 维护。

---

## 1. 复审范围与方法

| 维度 | 检查内容 | 判定方法 |
|---|---|---|
| 规范—实态一致性 | production-readiness §1–§8 每条状态是否与代码实态一致，禁止把「待落地」写成「已落地」 | 逐条对照代码与 CI；有疑问时以代码实测为准 |
| 密钥与权限 | Actions secrets / Vercel 项目环境变量清单、Dependabot alerts、secret push protection、分支保护、Environments 审批 | 仓库 Settings 与平台控制台核对，记录「已开启 / 未开启」 |
| 依赖与安全公告 | `npm audit --audit-level=high` 结果、Dependabot 开放 PR 是否积压 | CI 记录 + Dependabot 面板 |
| 数据与文档数字 | `npm run check:numbers` 通过；CHANGELOG 与 `package.json` 版本一致 | 本地/CI 命令输出 |
| 回滚可用性 | [`docs/runbook-rollback.md`](runbook-rollback.md) §8 演练是否完成，`vercel promote` 入口可用 | 演练记录或 Actions 运行链接 |
| 运行时健康 | 生产首页与 `/api/*` 7 项健康检查是否持续通过；5xx/429 比率是否异常 | 部署记录 + 平台日志 |

## 2. 复审记录

### 2027-01-01（首次，覆盖 v1.21.21–v1.21.28）

- **结论**：工程侧可本地落地的 P1/P2 条目已清零；剩余条目全部依赖平台配置、生产侧采集或外部凭据。
- **已核实为一致**：production-readiness §1.1/1.2/1.4、§2.1/2.2/2.3/2.4、§3.1/3.3/3.4、§4.2、§5.1/5.4、§6.1/6.3/6.5、§7.1–7.4、§8.1/8.2 与代码实态一致（对应 `npm run check:style`、`npm run check:numbers`、`npm run test:coverage`、`npm run check:budget`、`docs/runbook-rollback.md`、`.github/CODEOWNERS`、`tools/check-version.mjs` 的类型校验）。
- **仍待外部条件**：
  - §1.3 / §3.2 / §6.4：分支保护与 Code Owners 强制审查、Dependabot alerts 与 secret push protection、Environments 审批人 —— 需仓库 Settings 操作。
  - §4.1 / §4.3 / §5.2 / §5.3：生产 RUM 与 CWV 门禁、生产 p95 与错误率采集、错误聚合服务、外部告警通道 —— 需生产侧接入或第三方服务密钥。
  - §8.3：本文件即记录载体，已落地；后续按季度追加小节。
  - `docs/tasks.md` #1（桌面/客户端技能真实素材）、#2（Vercel 三密钥 + `skills.ewuse.com` 解析 + 首部署复测）—— 需外部输入。
- **动作**：无代码回退；下一季度复审不晚于 **2027-04-01**，重点复核生产侧指标是否已接入，以及 secrets/权限清单是否有轮换。

## 3. 复审记录格式（追加小节用）

```
### YYYY-MM-DD（覆盖 vX.Y.Z–vX.Y.Z）

- 结论：
- 已核实为一致：
- 仍待外部条件：
- 动作：（是否回退、是否 bump、是否调整阈值）
- 下次复审时间：
```
