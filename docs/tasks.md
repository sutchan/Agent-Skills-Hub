# 任务清单（未完成任务） — Agent Skills Hub

> 路径：`docs/tasks.md` · 版本：1.21.17
> 最后更新：**2026-12-30（UTC+8）**（v1.21.17）。
> 本文件仅保存**未完成**任务；已完成任务全部归档于 `docs/tasks-done.md`（迭代一至四十三）。
> 版本单一来源 `package.json.version`（当前 **v1.21.17**）。
> 界面语言优先级：简体中文 > 繁体中文 > 英语（见 `docs/spec.md` §5 / `src/index.html` 内联 i18n）。

---

## 未完成任务

| # | 任务 | 优先级 | 状态 | 备注 |
|---|---|---|---|---|
| 1 | 补录「桌面与客户端」领域技能 | P3 | ⛔ 阻塞（缺真实素材） | 2026-12-28 复核：`skills/` 61 个技能目录与 `data/skills-data.json`（61 条技能 / 60 可见；内联分类键 12 个、可见分类 11 个）均无桌面/客户端相关 SKILL.md；按数据真实性红线**不编造**。需用户提供 ≥1 份真实技能素材（SKILL.md + frontmatter 六字段）后补录，并同步 data / 内联数据 / SEO 资产 |
| 2 | 修复生产 `/api/*` 可达性并确定唯一生产平台（原 #2 / #5 合并） | P0 | ⬜ 待开始（平台侧） | 复核日期 **2026-12-30**（历史 2026-11-24 复核：`https://skills.ewuse.com/` 200、`/llms.txt` 200、`/data/skills-data.json` 200，但 `/api/votes`、`/api/favorites` 的 GET/OPTIONS 均 **404**）。生产 API 契约由 `api/`（Vercel Serverless Functions）+ `server/blob-store.js`（Vercel Blob）实现；`edge-worker.js` 与 `edgeone.config.json` 为历史 EdgeOne 回退方案，未纳入当前 CI 部署。CI 当前仅将静态 `out/` 部署到 EdgeOne Pages，线上 `/api/*` 可达性需平台侧确认。**唯一生产平台待决策**；落地动作：① 决策 Vercel（切域名与 Blob token）或 EdgeOne（部署 `edge-worker.js` + 绑定 `ASH_KV`）；② **CI 健康检查纳入 `/api/votes`、`/api/favorites`**；③ 部署后复测 200/400/429/503 |
| 3 | 技能数据级繁体化 | P3 | ⛔ 阻塞（需授权安装工具） | 2026-12-28 复核：Bun 已验证可用（CI YAML 解析实测），可执行 `bun add -d opencc-js` 后自动转换；但安装新依赖 + 改写 61 条真实数据 + 同步 UI/SEO 属重大改动，需用户**明确授权**后推进。UI 已有 `tw \|\| zh` 回退，数据层缺 `tw*` 字段 |

---

## 状态说明

- ⬜ 待开始：可立即推进，无外部依赖。
- ⛔ 阻塞：已复核，缺外部条件（真实素材 / 平台访问 / 转换工具授权）；**不得为「完成」而编造数据或结果**。
- ✅ 已完成：移入 `docs/tasks-done.md` 对应迭代归档。

## 口径说明

- `data/skills-data.json` 为展示数据**唯一权威源**；`data/skills-metrics.json` 的 `size` / `files` / `popularity` 由 `npm run sync:metrics` **按磁盘实算**生成，CI 以 `npm run check:metrics` 校验一致性。
- `public/data/skills-data.json` 为静态发布副本，由 `npm run sync:data` 从权威源单向复制，**勿手工维护**。
- 线上可达性复核命令：`curl --ssl-no-revoke`（Windows Schannel 证书吊销检查离线时，可绕过假性不可达；仅用于只读探测，不写生产数据）。
