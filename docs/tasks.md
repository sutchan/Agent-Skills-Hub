# 任务清单（未完成任务） — Agent Skills Hub

> 路径：`docs/tasks.md` · 版本：1.21.61
> 最后更新：**2027-01-02（UTC+8）**（v1.21.61）。
> 本文件仅保存**未完成**任务；已完成任务全部归档于 `docs/tasks-done.md`（迭代一至八十五）。
> 版本单一来源 `package.json.version`（当前 **v1.21.61**）。
> 界面语言优先级：简体中文 > 繁体中文 > 英语（见 `docs/spec.md` §5 / `src/index.html` 内联 i18n）。

---

## 未完成任务

| # | 任务 | 优先级 | 状态 | 备注 |
|---|---|---|---|---|
| 1 | 补录「桌面与客户端」领域技能 | P3 | ⛔ 阻塞（缺达标真实素材） | 2026-12-28 复核：`skills/` 61 个技能目录与 `data/skills-data.json` 均无桌面/客户端相关 SKILL.md；按数据真实性红线**不编造**。**2027-01-01 再复核**：公开可检索到的桌面类技能（如 qaskills `desktop-app-testing`，MIT）正文为模板化占位内容（「Example desktop pattern」代码块为空、`name` 为显示名而非 kebab-case），未达本仓库收录质量线，故不收录；需用户提供 ≥1 份达标的真实技能素材（SKILL.md + frontmatter 六字段）后补录，并同步 data / 内联数据 / SEO 资产；v1.21.39 已把达标线与补录序列写成清单 [`docs/skill-intake.md`](skill-intake.md)（含已排除来源，避免重复评估） |
| 2 | 修复生产 `/api/*` 可达性并确定唯一生产平台（原 #2 / #5 合并） | P0 | ⛔ 阻塞（平台侧配置 + 域名解析） | **平台决策已定（v1.21.19）：Vercel 为唯一生产平台**。CI 部署已由 EdgeOne Pages 改为 `vercel pull` → `vercel build` → `vercel deploy --prebuilt`（静态站点与 `api/*` 函数同项目同源），健康检查纳入 `/api/votes`、`/api/favorites`（OPTIONS 204 / GET 200）；EdgeOne 三份配置降级为回退。**2027-01-01 复核**：`skills.ewuse.com` 已**无 A 记录**（apex `ewuse.com` 解析正常，NS 仍为 DNSPod），线上站点与 `/api/*` 当前均不可达。**剩余动作（用户/平台侧）**：① Vercel 建项目并配置 `VERCEL_TOKEN` / `VERCEL_ORG_ID` / `VERCEL_PROJECT_ID` 与项目环境变量 `BLOB_READ_WRITE_TOKEN`、`GA_MEASUREMENT_ID`；可选配 secret `ALERT_WEBHOOK_URL`（v1.21.33：失败告警推送 Slack / 飞书 / 企业微信 / 通用 JSON 机器人，未配置则跳过）与仓库变量 `PRODUCTION_URL`（v1.21.35：每日健康检查的目标站点，未配置则跳过检查）；② 为 `skills.ewuse.com` 重新添加解析指向 Vercel；③ 首次部署后复测 200/400/429/503：`node tools/check-production.mjs --base https://<部署地址>`（v1.21.38，含解析 + 7 项 HTTP + `POST` 非法名 400 语义） |
| 3 | 技能数据级繁体化 | P3 | ✅ 已完成（v1.21.20） | `scripts/sync-tw.mjs` 以 `opencc-js` 的 `s2twp` 从简中派生 `tw` / `twDescription`（61 条全覆盖），`npm run sync:tw` 写入、`npm run check:tw` 进 CI 校验；`src/index.html` 繁体态读取真实繁体字段（卡片标题/描述、详情、相关技能名），检索与加权纳入繁体字段；spec §3.1/§3/§5 同步，单测 58 项含繁体字段用例 |

---

## 状态说明

- ⬜ 待开始：可立即推进，无外部依赖。
- ⛔ 阻塞：已复核，缺外部条件（真实素材 / 平台访问 / 转换工具授权）；**不得为「完成」而编造数据或结果**。
- ✅ 已完成：移入 `docs/tasks-done.md` 对应迭代归档。

## 口径说明

- `data/skills-data.json` 为展示数据**唯一权威源**；`data/skills-metrics.json` 的 `size` / `files` / `popularity` 由 `npm run sync:metrics` **按磁盘实算**生成，CI 以 `npm run check:metrics` 校验一致性。
- `public/data/skills-data.json` 为静态发布副本，由 `npm run sync:data` 从权威源单向复制，**勿手工维护**。
- 线上可达性复核命令：`curl --ssl-no-revoke`（Windows Schannel 证书吊销检查离线时，可绕过假性不可达；仅用于只读探测，不写生产数据）。
