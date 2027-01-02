# 文档索引与交叉引用（Docs Index）

> 路径：`docs/README.md` · 版本：1.21.63
> 本文件是全量文档的唯一索引，定义「权威层 → 约定与操作层 → 派生与展示层」的引用关系，避免多处重复定义导致口径漂移。能力契约以 [`docs/spec.md`](spec.md) 为准，版本单一来源为 [`package.json`](../package.json)，展示数据单一来源为 [`data/skills-data.json`](../data/skills-data.json)。

---

## 1. 权威层（事实只在此定义）

| 文档 | 权威上位 | 消费方 | 同步 / 校验命令 |
|---|---|---|---|
| [`docs/spec.md`](spec.md) | 代码实态（`server/`、`api/`、`edge-worker.js`、`scripts/`） | 全部文档、AI 协作、CI 契约 | `node tools/check-version.mjs`（§1 版本头）；`npm test` |
| [`data/skills-data.json`](../data/skills-data.json) | 磁盘 `skills/<name>/SKILL.md`（内容权威；展示数据手工维护） | `src/index.html` 内联数据、`public/data/skills-data.json`、白名单、SEO/GEO 资产、README 数字 | `npm run sync:data`；`npm test`（`tools/lib/data-sync.test.mjs`）；`npm run check:metrics` |
| [`package.json`](../package.json) | 发布决策 | 版本徽章、CHANGELOG、文档头、构建注入、Release tag | `node tools/check-version.mjs` |
| [`prototype/DESIGN.md`](../prototype/DESIGN.md) | 视觉 / 交互设计决策 | `src/index.html` 内联 CSS/JS、原型 HTML | `node tools/check-version.mjs`；`node tools/check-inline-js.mjs` |
| [`prototype/COMPONENTS.md`](../prototype/COMPONENTS.md) | [`prototype/DESIGN.md`](../prototype/DESIGN.md) | 组件实现与评审 | `node tools/check-version.mjs` |
| [`tools/check-version.mjs`](../tools/check-version.mjs) | [`package.json`](../package.json) | CI `validate` job（`npm run check:docs`） | `npm run check:docs` |
| [`tools/check-doc-links.mjs`](../tools/check-doc-links.mjs) | 仓库内相对链接 | CI `validate` job（`npm run check:docs`）、提交前检查 | `npm run check:docs` |
| [`tools/check-coverage.mjs`](../tools/check-coverage.mjs) | `node --test` 覆盖率输出（`--experimental-test-coverage`） | CI `validate` job（`npm run test:coverage`） | `npm run test:coverage` |
| [`tools/check-budget.mjs`](../tools/check-budget.mjs) | `out/index.html` 构建产物 | CI `build` job（`npm run check:budget`） | `npm run check:budget` |
| [`tools/check-production.mjs`](../tools/check-production.mjs) | 生产域名 / 部署地址 / `out/` 产物 | 生产复测：DNS + 7 项 HTTP + 写接口 400 语义；`--local` 离线自检产物齐备与版本一致（CI build 后跑），`--expect-version` 校验线上版本无漂移 | `npm run check:production -- --base https://host --expect-version 1.21.45` |
| [`tools/check-workflows.mjs`](../tools/check-workflows.mjs) | `.github/workflows/*.yml` | Workflow 结构门禁（SHA 固定 / 无 `pull_request_target` / permissions / timeout / needs） | `npm run check:workflows` |
| [`tools/bump-version.mjs`](../tools/bump-version.mjs) | `package.json` 版本、文档版本头、README 徽章、页面版本标记 | 发版时一次性对齐所有版本位（CHANGELOG 历史小节不动） | `node tools/bump-version.mjs 1.21.41 1.21.42` |
| [`tools/report-logs.mjs`](../tools/report-logs.mjs) | 结构化日志 NDJSON（`LOG_FILE`） | 日志聚合报告 + 错误率/p95 门禁（§4.3 / §5.2） | `npm run report:logs -- <文件>` / `npm run report:logs:gate -- <文件>` |
| [`tools/alert-logs.mjs`](../tools/alert-logs.mjs) | 结构化日志 NDJSON（平台导出） | 日志阈值告警：5xx 比率/次数、429 激增、p95 越界 → 推 `ALERT_WEBHOOK_URL`（Slack / 飞书 / 企业微信 / 通用 JSON），附失败 requestId 采样（§5.3） | `ALERT_WEBHOOK_URL=... npm run alert:logs -- <文件>` |
| [`tools/perf-baseline.mjs`](../tools/perf-baseline.mjs) | 本地服务 + Chromium | 性能基线采集 + **CI 性能门禁**（CWV / API p95，§4.1 / §4.3） | `npm run perf:baseline`（人工）/ `npm run check:perf`（门禁） |
| [`tools/check-style.mjs`](../tools/check-style.mjs) | [`docs/spec.md`](spec.md) §7 红线 10、[`docs/project.md`](project.md) §3.1 | CI `validate` job（`npm run check:style`）、PR 审查 | `npm run check:style` |
| [`tsconfig.jscheck.json`](../tsconfig.jscheck.json) + `tsc` | [`docs/production-readiness.md`](production-readiness.md) §1 | JS 侧类型检查（`server/**`、`api/**`、`tools/**`、`scripts/**` 与全部 `*.test.mjs` 的 `checkJs`，0 错误） | `npm run check:js` |
| [`tools/check-tracked.mjs`](../tools/check-tracked.mjs) | [`docs/production-readiness.md`](production-readiness.md) §1 | 入库完整性：源码根下被 `.gitignore` 命中的文件、以及「指向未入库文件」的本地 `import` 一律失败（含未跟踪新文件作为扫描源） | `npm run check:tracked` |
| [`tools/check-numbers.mjs`](../tools/check-numbers.mjs) | [`data/skills-data.json`](../data/skills-data.json) 实算 | README 中英、[`docs/README.md`](README.md)、[`docs/AGENTS.md`](AGENTS.md)、[`docs/spec.md`](spec.md)、[`docs/project.md`](project.md) 的数据型数字 | `npm run check:numbers` |
| [`tools/ci-status.mjs`](../tools/ci-status.mjs) | GitHub Actions REST（只读） | 云端 CI 回看：最新 run 结论 + 异常作业/步骤（本地门禁全绿 ≠ 云端绿，此前只能靠网页肉眼看） | `npm run ci:status` / `npm run ci:status -- --strict`（非 success 退出 1） |
| [`tools/gate.mjs`](../tools/gate.mjs) | [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) 的 validate + build + e2e | 本地全量门禁聚合：一条命令按 CI 顺序跑完 18 步并逐条对账（含此前人工易漏的 validate-skills / check-skill-yaml / check:metrics / check-inline-js） | `npm run gate` / `npm run gate -- --fast`（跳过 e2e）/ `npm run gate -- --with-audit`（含联网审计） |

## 2. 约定与操作层（引用权威层，不重复定义）

| 文档 | 权威上位 | 消费方 | 同步 / 校验命令 |
|---|---|---|---|
| [`docs/project.md`](project.md) | [`docs/spec.md`](spec.md) | 贡献者、AI 协作、目录与工作流约定 | `node tools/check-version.mjs` |
| [`docs/AGENTS.md`](AGENTS.md) | [`docs/spec.md`](spec.md)、[`docs/project.md`](project.md) | AI 编码助手、提交前门禁 | `node tools/check-version.mjs` |
| [`docs/README.md`](README.md)（本文件） | [`docs/spec.md`](spec.md)、[`package.json`](../package.json) | 文档维护者、评审者 | `node tools/check-version.mjs`；`node tools/check-doc-links.mjs` |
| [`docs/tasks.md`](tasks.md) | 代码实态与 [`docs/spec.md`](spec.md) | 迭代执行、发版决策 | `node tools/check-version.mjs` |
| [`docs/tasks-done.md`](tasks-done.md) | [`docs/tasks.md`](tasks.md)（只读归档） | 历史追溯 | `node tools/check-version.mjs` |
| [`docs/blob-storage.md`](blob-storage.md) | `server/file-store.js`、`server/file-validation.js`、`api/upload.js`、`api/files.js` | 文件存储配置与 API 调用方 | `node scripts/verify-file-store.mjs`；`node tools/check-version.mjs` |
| [`docs/production-readiness.md`](production-readiness.md) | [`docs/spec.md`](spec.md)（现状差距按目标管理） | 工程治理与上线决策 | `node tools/check-version.mjs` |
| [`docs/runbook-rollback.md`](runbook-rollback.md) | [`docs/spec.md`](spec.md) §4、[`docs/production-readiness.md`](production-readiness.md) §6.3 | 值班与发布负责人、`.github/workflows/ci.yml` 的 `rollback` job | `node tools/check-version.mjs`；`bun -e` YAML 解析 |
| [`docs/launch-readiness.md`](launch-readiness.md) | [`docs/production-readiness.md`](production-readiness.md) §9–§10、[`docs/tasks.md`](tasks.md) #1/#2 | 上线决策人、仓库 admin、项目 owner | 上线前按 §5 序列执行；季度复审引用 §2 表 |
| [`docs/skill-intake.md`](skill-intake.md) | [`docs/tasks.md`](tasks.md) #1、`docs/spec.md` §2 | 素材提交人、收录复核 | `node tools/validate-skills.mjs` 等补录序列 |
| [`docs/repo-settings.md`](repo-settings.md) | [`docs/production-readiness.md`](production-readiness.md) §1.3 / §3.2 / §6.4、[`tools/apply-repo-settings.mjs`](../tools/apply-repo-settings.mjs) | 仓库管理员、上线决策人 | `node tools/apply-repo-settings.mjs --repo <owner/repo>`（dry-run） |
| [`docs/review-log.md`](review-log.md) | [`docs/production-readiness.md`](production-readiness.md) §8.3 / §10 | 治理复审执行人、上线决策 | `node tools/check-version.mjs` |
| [`docs/README.md`](README.md) §5 术语表 | [`docs/spec.md`](spec.md)、[`docs/project.md`](project.md) §5 | 全仓文档 | `node tools/check-version.mjs` |
| [`.github/CONTRIBUTING.md`](../.github/CONTRIBUTING.md) | [`docs/spec.md`](spec.md)、[`docs/project.md`](project.md) | 贡献者、PR 评审 | `node tools/check-version.mjs` |
| [`.github/SECURITY.md`](../.github/SECURITY.md) | 仓库安全红线 | 漏洞报告者、维护者 | `node tools/check-version.mjs` |
| [`.github/SUPPORT.md`](../.github/SUPPORT.md) | [`README.md`](../README.md)、[`.github/CONTRIBUTING.md`](../.github/CONTRIBUTING.md) | 使用者 | `node tools/check-version.mjs` |
| [`.github/CODE_OF_CONDUCT.md`](../.github/CODE_OF_CONDUCT.md) | Contributor Covenant 2.1 | 社区成员 | `node tools/check-version.mjs` |
| [`.github/PULL_REQUEST_TEMPLATE.md`](../.github/PULL_REQUEST_TEMPLATE.md) | [`docs/spec.md`](spec.md) §7、[`.github/CONTRIBUTING.md`](../.github/CONTRIBUTING.md) | PR 作者与评审者 | `node tools/check-version.mjs` |
| [`.github/CODEOWNERS`](../.github/CODEOWNERS) | 仓库维护者分工 | 指定审查人（强制生效需仓库 Settings 开启分支保护） | 平台侧（Settings → Branches） |
| [`.github/ISSUE_TEMPLATE/bug_report.yml`](../.github/ISSUE_TEMPLATE/bug_report.yml) | [`package.json`](../package.json)、`src/index.html` | Bug 报告者 | `node tools/check-doc-links.mjs` |
| [`.github/ISSUE_TEMPLATE/feature_request.yml`](../.github/ISSUE_TEMPLATE/feature_request.yml) | [`docs/tasks.md`](tasks.md) | 功能建议者 | `node tools/check-doc-links.mjs` |
| [`.github/ISSUE_TEMPLATE/config.yml`](../.github/ISSUE_TEMPLATE/config.yml) | 社区支持渠道 | GitHub Issue 入口 | `node tools/check-doc-links.mjs` |
| [`prototype/IMPROVEMENT-SPEC.md`](../prototype/IMPROVEMENT-SPEC.md) | 历史存档（v1.15.0–v1.17.2 已落地清单） | 历史追溯 | 只读存档，不随版本 bump |
| [`prototype/states.html`](../prototype/states.html) | [`prototype/DESIGN.md`](../prototype/DESIGN.md) | 状态设计参考 | `node tools/check-version.mjs` |
| [`prototype/wireframes.html`](../prototype/wireframes.html) | [`prototype/DESIGN.md`](../prototype/DESIGN.md) | 组件线框参考 | `node tools/check-version.mjs` |
| [`prototype/template.html`](../prototype/template.html) | `src/index.html` DOM id 契约 | DOM/ARIA 对齐评审 | `node tools/check-version.mjs` |
| [`.env.example`](../.env.example) | `server/config.js`、`server/file-validation.js`、`server/file-auth.js`、`server/api-ratelimit.js` | 本地与部署配置 | CI 部署变量核对 |

## 3. 派生与展示层（脚本生成或同步，勿手填数字）

| 文档 / 产物 | 权威上位 | 消费方 | 同步 / 校验命令 |
|---|---|---|---|
| [`README.md`](../README.md) | [`docs/spec.md`](spec.md)、[`data/skills-data.json`](../data/skills-data.json)、[`package.json`](../package.json) | 使用者、贡献者 | `npm run sync:data`；`node tools/check-version.mjs` |
| [`README.en.md`](../README.en.md) | [`README.md`](../README.md)（双语对齐） | 英文读者 | `node tools/check-version.mjs` |
| [`CHANGELOG.md`](../CHANGELOG.md) | [`package.json`](../package.json)、git 提交 | Release 发行说明、版本追溯 | `node tools/check-version.mjs`；`node tools/extract-release-notes.mjs` |
| [`public/robots.txt`](../public/robots.txt) | [`data/skills-data.json`](../data/skills-data.json) | 搜索引擎 | `npm run sync:seo` |
| [`public/sitemap.xml`](../public/sitemap.xml) | [`data/skills-data.json`](../data/skills-data.json)、[`CHANGELOG.md`](../CHANGELOG.md) | 搜索引擎 | `npm run sync:seo` |
| [`public/llms.txt`](../public/llms.txt)、[`public/llms-full.txt`](../public/llms-full.txt) | [`data/skills-data.json`](../data/skills-data.json) | 生成式引擎 | `npm run sync:seo` |
| [`public/about.html`](../public/about.html) | [`data/skills-data.json`](../data/skills-data.json) | 搜索引擎、用户 | `npm run sync:seo` |
| [`public/data/skills-data.json`](../public/data/skills-data.json) | [`data/skills-data.json`](../data/skills-data.json)（只读发布副本） | 机器读取、`out/` 静态产物 | `npm run sync:data`；`npm test` |
| [`src/index.html`](../src/index.html) 内联 `window.SKILLS_DATA` 与 `SEO-JSONLD:BEGIN/END` | [`data/skills-data.json`](../data/skills-data.json) | 浏览器（自包含单页，豁免 >200 行拆分） | `npm run sync:data`；`node tools/check-inline-js.mjs`；`npm test` |
| [`data/skills-metrics.json`](../data/skills-metrics.json) | 磁盘 `skills/<name>/` 实算 | 指标展示与评审 | `npm run sync:metrics`；`npm run check:metrics` |

### 配置清单（部署与工具链）

| 配置文件 | 职责 | 权威上位 / 消费方 | 校验命令 |
|---|---|---|---|
| [`vercel.json`](../vercel.json) | Vercel 静态构建：`framework: null`、`buildCommand`、`outputDirectory: out` | `npm run build` / Vercel | `npm run build` |
| [`edgeone.json`](../edgeone.json) | EdgeOne Pages 静态构建：`buildCommand`、`outputDirectory: out`（v1.21.19 起仅作回退） | `npm run build` / EdgeOne Pages | `npm run build` |
| [`edgeone.config.json`](../edgeone.config.json) | 历史 EdgeOne 边缘函数路由 `*/api/*` 与 KV 绑定 `ASH_KV`（回退方案，不参与生产部署） | [`edge-worker.js`](../edge-worker.js) | `node tools/lib/edge-worker.test.mjs` |
| [`metadata.json`](../metadata.json) | EdgeOne Makers 项目元数据 | 平台侧 | 平台侧核对 |
| [`tsconfig.json`](../tsconfig.json) | TypeScript 类型检查范围 | `npm run lint` | `npm run lint` |
| [`playwright.config.ts`](../playwright.config.ts) | E2E `webServer`（`node server.js` @ `E2E_PORT` 默认 3173） | `npm run e2e` | `npm run e2e` |
| [`bun.lock`](../bun.lock) | 依赖可复现锁文件 | `.github/actions/setup-env/action.yml` | `bun install --frozen-lockfile` |
| [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) | 校验 → 构建 → E2E → Vercel 部署（GitHub Environment `production`/`preview`，含 `/api/*` 健康检查）→ 手动 `rollback`（`vercel promote`）→ Release | 全仓，回滚流程见 [`runbook-rollback.md`](runbook-rollback.md) | CI 实跑 |
| [`.github/actions/setup-env/action.yml`](../.github/actions/setup-env/action.yml) | Bun / Node 版本与依赖缓存 | CI 各 job | CI 实跑 |
| [`.github/dependabot.yml`](../.github/dependabot.yml) | [`bun.lock`](../bun.lock)、`.github/workflows/ci.yml` | 依赖升级与安全公告 PR | 平台侧（Dependabot 运行时）；合并仍走 CI 全量门禁 |

---

## 4. 交叉引用与冲突裁决规则

1. **冲突裁决顺序**：代码实态 > [`docs/spec.md`](spec.md) > [`docs/project.md`](project.md) > 其它文档；历史 [`CHANGELOG.md`](../CHANGELOG.md) 旧小节与标注「历史存档」的文档不改写。
2. **禁止复制定义**：数值（技能数、分类数、容量上限）、版本、生产后端表述、接口契约只在上位文档定义一次；其余文档只引用或由脚本生成。
3. **文档变更门禁**：改动文档须 bump 最小版本，运行 `node tools/check-version.mjs`、`node tools/check-doc-links.mjs`、`npm test`。

## 5. 统一术语表

| 术语 | 统一口径 |
|---|---|
| 技能规模 | **61 条技能 / 60 可见**（唯一隐藏技能 `agent-browser`），权威源 [`data/skills-data.json`](../data/skills-data.json) |
| 分类规模 | 14 大稳定领域契约；**内联分类键 12 个、可见分类 11 个**（「自动化与集成」仅含隐藏技能 `agent-browser`） |
| 生产 API 主路径 | 唯一生产平台为 **Vercel**（v1.21.19 起）：`api/`（Vercel Serverless Functions）+ `server/blob-store.js`（Vercel Blob），静态 `out/` 与函数同项目部署；CI 以 `vercel build` + `vercel deploy --prebuilt` 发布，健康检查覆盖 `/api/votes`、`/api/favorites`（OPTIONS 204 / GET 200）。`edge-worker.js` / `edgeone.config.json` / `edgeone.json` 仅作回退（见 [`docs/tasks.md`](tasks.md)） |
| 版本单一来源 | [`package.json`](../package.json) 的 `version`；所有版本展示位与文档头与之一致，由 `node tools/check-version.mjs` 校验 |
| 界面语言优先级 | 简体中文 `zh`（默认）> 繁体中文 `tw`（`html lang="zh-Hant"`）> 英语 `en`；三语词条键位一一对应 |
| 单文件应用例外 | `src/index.html` 为自包含单页应用，按 [`docs/spec.md`](spec.md) §7 红线 10 豁免「>200 行拆分」 |
