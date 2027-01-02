# 生产就绪工程规范与完善清单

> 路径：`docs/production-readiness.md` · 版本：1.21.63
> 定位：面向生产环境的**工程规范目标 + 现状差距 + 改进清单**。本文描述「应当达到的标准」，不覆盖 `docs/spec.md` 的「当前能力真相」语义；凡标为「待落地」的条款，须在真实实现并验证后才可改为「已落地」。
> 权威源：能力契约 [spec.md](spec.md)；仓库约定 [project.md](project.md)；AI 协作 [AGENTS.md](AGENTS.md)；贡献流程 [.github/CONTRIBUTING.md](../.github/CONTRIBUTING.md)；安全政策 [.github/SECURITY.md](../.github/SECURITY.md)。

---

## 0. 标记口径

| 标记 | 含义 |
|---|---|
| ✅ 已落地 | 仓库已有实现或门禁，可通过命令/配置验证 |
| ⚠️ 部分落地 | 有约定或工具，但缺量化门槛、强制执行或文档化 |
| ❌ 缺失 | 无明确规范、无门禁、无验证手段 |
| P0 / P1 / P2 | 上线前必须 / 一个迭代内 / 持续优化 |

---

## 1. 代码质量标准与审查流程

### 现状

- ✅ 自有源码单文件 ≤200 行；`src/index.html` 作为自包含单页应用豁免（spec §7 红线 10）；`skills/` 为上游内容不纳入拆分。
- ✅ 语义化 DOM id（kebab-case）、LF 换行、kebab-case 目录名、`tsc --noEmit` 类型检查、提交前门禁清单（AGENTS「质量门禁」）。
- ✅ `tsconfig.json` 自 v1.21.26 起 `strict: true`，`include` 覆盖 `src/**/*.ts`、`e2e/**/*.ts` 与 `playwright.config.ts`（此前仅含 `src/**/*.ts`，仓库无 TS 源文件，`tsc --noEmit` 实际近乎空跑）。
- ✅ 风格门禁（v1.21.26）：`tools/check-style.mjs`（`npm run check:style`）机器判定「自有源码 ≤200 行、无 `debugger`、`server/`+`api/`+`edge-worker.js` 禁止 `console.log`、LF 换行」；不引入 ESLint/Prettier 的取舍与理由见 §1.1。
- ✅ `.github/CODEOWNERS` 声明审查人（全仓 + 生产配置/接口/数据/CI 分路径），PR 模板固化了完整审查清单（§1.3 / §1.4）。
- ❌ 强制审批人数、分支保护与生产变更批准规则仍属仓库 Settings 平台配置。
- ✅ JS 侧类型检查（v1.21.50 起步，v1.21.53 收口）：`tsconfig.jscheck.json` + `npm run check:js` 对 `server/**`、`api/**`、`tools/**`、`scripts/**` 与全部 `*.test.mjs` 启用 `checkJs`（`strictNullChecks` 开、`noImplicitAny` 关），当前 0 错误；`types/bun-globals.d.ts` 补 Bun 运行时最小声明。测试文件与产品代码同一套门禁：断言里的 `err`（`unknown`）用 `errOf` 收窄、鸭子类型假对象在桩边界 `/** @type {any} */`。已知盲区：`noImplicitAny` 关闭时「访问未声明属性」不报错，仅类型不匹配/空值/联合不可判别会拦。
- ✅ 入库完整性门禁（v1.21.52）：`npm run check:tracked` 用 `git ls-files` 对账「源码 import 的目标是否已入库」。事故来源：`scripts/_main.mjs` 被 `.gitignore` 的 `_*.mjs` 静默忽略，本地全绿、CI 全新 checkout 直接缺文件。v1.21.54 补两处盲区：源码根（`server/ api/ tools/ scripts/ src/ types/`）下被忽略的文件直接失败；扫描源含「未跟踪但未被忽略」的新文件，故新增模块忘记 `git add` 也会被拦。

### 目标规范与改进建议

| # | 建议 | 优先级 | 状态 |
|---|---|---|---|
| 1.1 | 制定并启用统一 lint/format 规则（ESLint + Prettier 或明确声明「仅 tsc + 人工审查」并给出理由），规则变更需版本 bump | P1 | ✅ 已落地（v1.21.26：取舍为**不引入 ESLint/Prettier**——自有源码仅约 30 个文件、构建链刻意零运行时依赖，引入两套工具链与其配置漂移的成本高于收益；改为 `npm run lint`（tsc strict）+ `npm run check:style`（无依赖机器规则）双门禁，其余风格由 PR 清单人工把关。规则变更需 bump 版本并同步本文件） |
| 1.2 | 分阶段推进 `strict: true`：先 `noImplicitAny` / `strictNullChecks`，遗留豁免逐文件登记，禁止新增 any | P2 | ✅ 已落地（v1.21.26：`strict: true` 一次到位并覆盖 `e2e/**/*.ts` 与 `playwright.config.ts`，`tsc --noEmit` 零错误；v1.21.50：`server/` 与 `api/` 已启用 `checkJs`（见 §1 现状），`tools/`、`scripts/` 仍靠单测与人工审查） |
| 1.3 | PR 至少 1 名非作者审查通过；生产配置、数据管线、依赖变更需 CODEOWNERS 指定审查人 | P1 | ⚠️ 部分落地（v1.21.26：新增 `.github/CODEOWNERS`（`/api/`、`/server/`、`/data/`、`/scripts/`、`/.github/`、`/skills/` 分路径指定）；**强制生效需在仓库 Settings → Branches 开启分支保护与 Code Owners 审查**；v1.21.37：该配置已落成 [`docs/repo-settings.md`](repo-settings.md) + `node tools/apply-repo-settings.mjs --apply`，一次执行即写入） |
| 1.4 | 在 PR 模板固化审查清单：数据型数字实算、三语键位、DOM id 语义化、≤200 行、无 `console.log`/`debugger`、版本号与 CHANGELOG 同步 | P1 | ✅ 已落地（v1.21.26：PR 模板重写为「门禁全跑 / 构建与体积 / 数据与派生 / 版本与展示位 / 前端与 a11y / 风格 / 文档同步 / 审查与合并」四段清单，逐项对应可执行命令） |

---

## 2. 测试策略（单元 / 集成 / 端到端）与覆盖率

### 现状

- ✅ 单元测试：`npm test` = `node --test tools/lib/*.test.mjs`，现有 18 个套件 / 104 个用例（skills-data / kv-store / api-contract / i18n-parity / data-sync / edge-worker / ratelimit / client-ip / log / log-stats / workflow-rules / scripts-data / file-store / file-api / env-parse / store-state / hash-parse / file-auth）。
- ✅ 契约校验：`validate-skills.mjs`、`validate:yaml`、`check:metrics`、`check-version`、`check-inline-js` 均在 CI `validate` job 执行。
- ✅ E2E：`npm run e2e` = Playwright，`smoke.spec.ts`（网格渲染、搜索过滤、详情弹窗）+ `interactions.spec.ts`（三语切换、投票累加/撤销、收藏切换、空结果与清除筛选、收藏夹空态、ESC 关闭与焦点返回、分页翻页、标签筛选复位，v1.21.28 起共 8 例），CI `e2e` job 执行并在失败时上传报告。
- ✅ 存储联调：`node scripts/verify-storage.mjs` 验证 votes/favorites API 与持久化。
- ✅ 覆盖率门禁（v1.21.23；v1.21.41–v1.21.43 扩充）：`npm run test:coverage` = `tools/check-coverage.mjs`，以 `node --experimental-test-coverage` 采集，门槛行 ≥80% / 分支 ≥75% / 函数 ≥80% / `scripts/` 行均值 ≥60%，结果与最低覆盖文件写入 `GITHUB_STEP_SUMMARY`（2027-01-02 基线：98.96% / 91.04% / 95.64%，`scripts/` 84.34% / 3 文件）。**reporter 前缀注意**：Node 的测试报告前缀随 reporter 变化——TAP 用 `# `，spec reporter 用 `ℹ `（被别的门禁以管道/文件方式拉起时会自动切换）。`tools/check-coverage.mjs` 曾只认 `# `，于是在 `npm run gate` 这类多层嵌套调用下把**已通过的覆盖率报告**判成「未能解析汇总行」的假失败；v1.21.63 起统一把 `ℹ ` 折成 `# ` 再解析，并把子进程输出改走临时文件而非管道（层数再多也不丢输出）。
**测量口径注意**：带 query 的动态 `import()`（如 `log.js?sink=1`）会被覆盖率报告按错误偏移归并，导致真实已覆盖的行被报成未覆盖——v1.21.55 已清除唯一一处此类用法，`log.js` 从 71.88% 回到 100%。
- ⚠️ 分层职责已在 `docs/project.md` §3.3 定义；「新增功能必须补测试」仍靠 PR 清单人工把关（无自动检查）；Blob SDK 调用路径自 v1.21.49 起可注入假 SDK 单测（`tools/lib/blob-path.test.mjs`），仅真实网络行为（CDN 缓存、token 轮换、限流）交生产复测。

### 目标规范与改进建议

| # | 建议 | 优先级 | 状态 |
|---|---|---|---|
| 2.1 | 定义测试金字塔：单元测纯函数与数据契约；集成测 API + 存储（本地文件与 Blob 双后端）；E2E 只测关键用户旅程 | P1 | ✅ 已落地（v1.21.26：[`docs/project.md`](project.md) §3.3 给出分层表——单元 / 集成 / 端到端 / 门禁类 / 性能各测什么、在哪个文件、何时补，并写明覆盖率口径与豁免） |
| 2.2 | 引入覆盖率（`node --experimental-test-coverage` 或 c8）并设门槛：`tools/lib/` 核心 ≥80%、`scripts/` ≥60%、E2E 覆盖搜索/筛选/详情/投票/收藏/语言切换全部关键路径 | P1 | ✅ 已落地（v1.21.23 建 `tools/check-coverage.mjs`（`npm run test:coverage`），门槛行 ≥80% / 分支 ≥75% / 函数 ≥80%；**v1.21.41 补齐 `scripts/` ≥60% 与文件数下限**：`scripts/clean-data-quotes.mjs`、`scripts/sync-tw.mjs` 抽出纯函数 + `scripts/_main.mjs` 的 `isMain` 守卫，新增 `tools/lib/scripts-data.test.mjs` 5 例，`scripts/` 首次进入覆盖率报告并按行均值（≥60%、≥3 个文件）单独设门槛，实跑 84.34% / 3 文件；E2E 11 例已覆盖首页渲染、搜索、标签筛选、空状态、分页、详情（ESC 焦点返回）、投票、收藏、语言 zh→tw→en 切换） |
| 2.3 | CI 增加覆盖率门禁与趋势输出（写入 `GITHUB_STEP_SUMMARY`），低于门槛即失败 | P1 | ✅ 已落地（v1.21.23：`validate` job 新增「覆盖率门禁」步骤调用 `bun run test:coverage`，三项指标与最低覆盖文件写入 Step Summary，低于门槛即失败） |
| 2.4 | 新增测试必须覆盖边界：空数据、隐藏技能、非法技能名、限流 429、Blob 不可用 503、token 缺失 | P2 | ✅ 已落地（v1.21.28：E2E 8 例覆盖空结果状态、收藏夹空态、分页翻页、标签筛选收窄/复位、ESC 焦点返回；隐藏技能/非法名称/429/503/缺 token 由 `tools/lib/*.test.mjs` 契约用例覆盖，CI 每次全跑） |

---

## 3. 安全与合规规范

### 现状

- ✅ `.github/SECURITY.md`：漏洞报告渠道、72 小时确认、CVSS 分级、披露流程、安全红线。
- ✅ 密钥不入库：GA ID 用 `vars`，`VERCEL_TOKEN` / `VERCEL_ORG_ID` / `VERCEL_PROJECT_ID`（部署）与 `BLOB_READ_WRITE_TOKEN`（存储）经 Actions secrets 注入、Vercel 项目环境变量承载运行时配置；`persist-credentials: false`；第三方 action 固定 SHA。
- ✅ 输入侧：技能名白名单（`server/store.js`）、IP 限流（本地 Express `server/ratelimit.js` 为 120 次/分；Vercel Serverless `server/api-ratelimit.js` 与 EdgeOne 边缘函数 `edge-worker.js` 默认 30 次/分，可用 `API_RATE_LIMIT` 覆盖）、同源 CORS（无跨站 `Allow-Origin`，OPTIONS 仅 204）、XSS 转义、`Disallow: /api/`。
- ✅ 限流响应统一（v1.21.30）：文件读取/列举/上传/删除均已通过 `requireFileApiAccess` 强制鉴权；`429` 响应体三端同源 `rateLimitedBody()`（`RATE_LIMITED` + 统一提示 + `Retry-After: 60`），存储侧限流改判 503 `STORE_UNAVAILABLE`，由 `tools/lib/api-contract.test.mjs` 源码断言锁定。三端阈值不同属有意差异（见 `docs/spec.md` §4 权限矩阵）。
- ✅ 依赖治理：CI 自 v1.21.4 起在 `validate` job 执行 `npm audit --audit-level=high`（高危阻断，见 §3.1）；v1.21.18 起 `.github/dependabot.yml` 覆盖 `bun`（读取 `bun.lock`）与 `github-actions` 两个生态、每周检查并以 minor/patch 分组提 PR；`SECURITY.md` 已同步该表述。✅ 权限矩阵已成文（v1.21.21，[`docs/spec.md`](spec.md) §4）；✅ 隐私与许可证合规表述已成文（v1.21.22 起 `docs/spec.md` §4「隐私与数据边界」：无账号/无表单、云端仅技能名计数聚合、GA4 仅匿名页面级、日志不写 PII、MIT 与 `skills/` 正文沿用上游许可）。

### 目标规范与改进建议

| # | 建议 | 优先级 | 状态 |
|---|---|---|---|
| 3.1 | CI 增加依赖漏洞审计（`npm audit --audit-level=high` 或 OSV Scanner），高危阻断合并；配套 `package-lock.json` 或可复现的 lockfile | P0 | ✅ 已落地（v1.21.4：validate job 临时生成 `package-lock.json` 并审计，高危阻断；仓库仍只提交 `bun.lock`，构建侧由 frozen lockfile 保证可复现；**v1.21.36**：`npm run check:workflows` 强制所有 `uses:` 按 40 位 SHA 固定、禁 `pull_request_target`、要求顶层 `permissions` 与 job 级 `timeout-minutes`、校验 `needs` 引用，仓库 workflow 结构纳入门禁） |
| 3.2 | 启用 Dependabot（npm + GitHub Actions）与 secret push protection；每季度人工复核权限与密钥轮换 | P1 | ⚠️ 部分落地（v1.21.18：新增 `.github/dependabot.yml`，覆盖 `bun` 与 `github-actions` 周更；Dependabot alerts、secret push protection 与季度权限/密钥复核属平台设置与运维流程，需在仓库 Settings 开启） |
| 3.3 | 新增「权限矩阵」：本地服务 / Vercel Functions / EdgeOne 边缘函数各自的读写范围、限流阈值、失败降级行为 | P1 | ✅ 已落地（v1.21.21：矩阵写入 [`docs/spec.md`](spec.md) §4「权限矩阵」条目，覆盖存储、写权限来源、限流阈值、IP 判定、存储不可用降级、白名单与日志七维） |
| 3.4 | 明确隐私与合规：GA4 数据用途告知、无 PII 写入日志/Blob、技能正文许可证与上游来源标注、MIT 全仓许可 | P2 | ✅ 已落地（v1.21.22：[`docs/spec.md`](spec.md) §4「隐私与数据边界」成文——GA4 仅匿名化页面级统计、日志与 Blob 无 PII、技能正文沿用上游许可证并随 `SKILL.md` 标注、全仓 MIT） |

---

## 4. 性能与可用性指标

### 现状

- ✅ 资源预算门禁（v1.21.25）：`npm run check:budget` 在 CI `build` job 校验 `out/index.html` gzip ≤200KB、外链脚本必须 `async`/`defer`、无外链阻塞样式；当前首页 gzip **87.4KB**，外链脚本仅 GA（`async`）。
- ✅ 性能基线已实测（v1.21.25，`npm run perf:baseline`：本地 Chromium、390×844 移动视口、4G 近似 FCP/LCP/CLS + 串行 20 次 API）：**FCP 0.76s / LCP 0.98s / CLS 0.007**，`/api/votes` **p50 16ms / p95 20ms**（均为本地基线，非生产值）。
- ⚠️ 生产环境指标仍空缺：无 Lighthouse CI 门禁、无生产 RUM/错误率采集，可用性目标未设季度复核责任人。

### 目标规范与改进建议（阈值为建议基线，须以首次实测校准）

| # | 指标 / 建议 | 优先级 | 状态 |
|---|---|---|---|
| 4.1 | Core Web Vitals：FCP ≤1.5s、LCP ≤2.5s、CLS ≤0.1（移动端 4G 模拟，Lighthouse CI 或 Playwright 采集） | P1 | ✅ 已落地（v1.21.25：`tools/perf-baseline.mjs` 以 Playwright 采 FCP/LCP/CLS；**v1.21.32：CI 门禁**——`npm run check:perf`（`--gate`）在 `e2e` job 执行，FCP/LCP/CLS/API p95 任一超阈值即失败，阈值可用 `PERF_MAX_*` 调整，结果写 Step Summary；生产侧 RUM 属平台观测，不由本仓库自建） |
| 4.2 | 资源预算：`src/index.html`（gzip）≤200KB、首屏 JS 解析 ≤300ms、无阻塞第三方脚本 | P2 | ✅ 已落地（v1.21.25：`tools/check-budget.mjs`（`npm run check:budget`）在 CI `build` job 校验 gzip ≤200KB、外链脚本须 async/defer、无外链阻塞样式） |
| 4.3 | API：健康请求 p95 ≤300ms、错误率 <1%、限流 429 为预期行为不计入错误率 | P1 | ⚠️ 部分落地（v1.21.25：本地基线 `/api/votes` p95 20ms；结构化日志已能统计 5xx/429 比率（§5.1），**生产 p95 与错误率的持续采集仍待部署后接入**） |
| 4.4 | 可用性目标：静态站点 99.9%；每季度人工复核生产首页与 `/api/*` 可达性 | P2 | ✅ 已落地（v1.21.21：部署后 7 项健康检查与回滚 runbook 覆盖可用性事件；v1.21.29：季度复核**记录模板**随 [`docs/review-log.md`](review-log.md) 落地——责任人为「值班 + 上线决策人」，每季度在 §2 追加一条，覆盖生产首页与 `/api/*` 可达性复核） |

---

## 5. 日志、监控与告警机制

### 现状

- ✅ 构建/部署可观测：CI `GITHUB_STEP_SUMMARY`、`deploy.log` tee、失败时上传 Playwright 报告、PR 回写预览链接。
- ❌ 运行时无错误聚合、无指标看板、无告警渠道；部署失败无人主动通知、日志无聚合查询。
- ✅ 结构化日志已落地（v1.21.21，§5.1）：`server/log.js` 单行 JSON（`time`/`level`/`event`/`requestId`/`durationMs`），请求级 `requestId` 回写 `X-Request-Id`，敏感键脱敏、值截断，API 500 走 `api.*.unexpected` 事件；排障信息不再被吞成统一响应。

### 目标规范与改进建议

| # | 建议 | 优先级 | 状态 |
|---|---|---|---|
| 5.1 | 统一结构化日志（单行 JSON：time/level/event/requestId/duration），禁止记录 token、Cookie、用户 PII | P1 | ✅ 已落地（v1.21.21：`server/log.js` 统一出口，`requestLogger()` 注入 `requestId`/`X-Request-Id` 且仅记 `/api` 与 ≥400 响应；敏感键写 `[redacted]`、值截断 300 字符；`api/*.js`、`server/fs-util.js`、`server/ratelimit.js`、`server.js` 已全部接入，`tools/lib/log.test.mjs` 覆盖脱敏/截断/单行契约） |
| 5.2 | 生产错误上报与聚合（如 Sentry 或平台日志服务），保留至少 30 天；API 错误须带可关联 requestId | P1 | ⚠️ 部分落地（v1.21.34：**聚合侧已落地**——`LOG_FILE` 可把结构化日志落成 NDJSON，`npm run report:logs -- <文件>` 输出 5xx 比率/429 次数/p50/p95/热门事件与路径/失败采样 requestId，`report:logs:gate` 以错误率 <1%、p95 ≤300ms 判定；**30 天保留与集中存储**仍依赖平台日志服务/Sentry，属外部条件） |
| 5.3 | 告警：构建/部署失败、API 5xx 突增、429 激增、Blob 写入失败、每日健康检查失败 → 发送 Slack/飞书/邮件 | P0 | ⚠️ 部分落地（v1.21.4：构建/部署失败写 Step Summary + PR/Commit 留言；**v1.21.33：外部告警通道**——`notify` job 增 webhook 步骤，配置 `ALERT_WEBHOOK_URL` secret 即向 Slack / 飞书 / 企业微信 / 通用 JSON 机器人推送版本、分支、构建号与运行链接，未配置则跳过；**v1.21.35：每日健康检查**——`.github/workflows/healthcheck.yml` 每天 09:00（UTC+8）按 `vars.PRODUCTION_URL` 探测 7 个关键路径，失败即推送同一 webhook 并留 Step Summary，未配置变量则跳过；运行时 5xx/429/Blob 写入的**阈值检测**需生产侧日志接入，见 §5.2） |
| 5.4 | CI 增加失败通知 job（`if: failure()`），并在 summary 输出部署 URL/版本/构建号 | P1 | ✅ 已落地（v1.21.4：新增 `notify` job 并在 Step Summary 输出事件/分支/运行链接 + PR/Commit 留言，fork PR 自动跳过；v1.21.22：`deploy` 与 `notify` 的 Step Summary 补版本号与 7 位构建号；**v1.21.46：失败上下文补部署地址**——`notify` 三个出口（Step Summary / 外部 webhook 文本 / PR 或 Commit 留言）统一带 `needs.deploy.outputs.url`，无部署时显示「未产生新部署或部署前已失败」） |

---

## 6. 部署与回滚流程

### 现状

- ✅ CI 串行流水线（校验→构建→E2E→部署→发布）、构建一次多处复用、Bun frozen lockfile、CLI 版本固定、Release 幂等。
- ✅ 部署平台已收敛为 Vercel（v1.21.19）：CI 以 `vercel pull` → `vercel build` → `vercel deploy --prebuilt` 部署静态站点 + `api/*` 函数；EdgeOne 配置（`edge-worker.js` / `edgeone.config.json` / `edgeone.json`）明确降级为回退方案，不再参与 CI。
- ✅ 自动回滚（v1.21.31）：健康检查失败即 `vercel promote` 上一个生产部署并复检；人工 `workflow_dispatch` 回滚入口与 runbook 仍保留。⚠️ 无环境审批配置；生产 token 缺失时 deploy 已硬失败。

### 目标规范与改进建议

| # | 建议 | 优先级 | 状态 |
|---|---|---|---|
| 6.1 | 生产 token 缺失或部署失败时流水线硬失败；release 依赖部署成功的显式输出，杜绝「未部署却发版」 | P0 | ✅ 已落地（v1.21.4：deploy job 输出 `deployed`，缺密钥时 push/tag 硬失败、PR 预览降级告警；release 闸门附带 `needs.deploy.outputs.deployed == 'true'`） |
| 6.2 | 部署后 `curl -fsS` 校验首页与关键资源（`/llms.txt`、`/data/skills-data.json`、`/api/*` OPTIONS），失败即回滚 | P0 | ✅ 已落地（v1.21.19：7 项检查含 `/api/votes`、`/api/favorites` 的 OPTIONS 204 与 GET 200，10 次重试，失败即阻断发版；v1.21.21：人工回滚入口（`workflow_dispatch` → `action=rollback`）；v1.21.31：自动回滚——`deploy` job 用 REST 记录「当前线上」部署为基线，健康检查失败且基线存在时自动 `vercel promote` 回旧版；**v1.21.45：版本漂移检测**——`check:production --expect-version <版本>` 比对线上 HTML 的 `app-version` 与仓库版本，`--local` 在 CI build 后离线校验 `out/` 齐备与版本一致，`check:artifacts` 步骤已进 `build` job） |
| 6.3 | 定义回滚 runbook：保留最近 N 次成功 `out/` 制品 ≥7 天，平台侧用别名/快照切换；`workflow_dispatch` 提供 `rollback` 入口 | P1 | ✅ 已落地（v1.21.21：新增 [`docs/runbook-rollback.md`](runbook-rollback.md)；`workflow_dispatch` 增 `action=rollback` + `rollback_target`，新增 `rollback` job 执行 `vercel promote` 并跑同口径 7 项健康检查；`out/` 制品保留 7 天、Release 附件永久留存） |
| 6.4 | 使用 GitHub Environments：production 需审批与等待窗口，preview 自动；部署 job 绑定 `environment:` | P1 | ⚠️ 部分落地（v1.21.21：`deploy` job 绑定 `environment`（PR/dispatch preview → `preview`，其余 → `production`），`rollback` job 固定 `production`；**审批人、等待窗口、部署分支限制属仓库 Settings 平台配置**，需人工开启，未配置时行为与之前一致；v1.21.37：Environments 的创建与 `main` 分支限制、可选审批人已可由 `node tools/apply-repo-settings.mjs --apply [--reviewer <login>]` 写入，见 [`docs/repo-settings.md`](repo-settings.md)） |
| 6.5 | 统一生产平台（Vercel 或 EdgeOne），另一平台仅作预览/回退并文档化数据边界 | P0 | ✅ 已落地（v1.21.19：Vercel 为唯一生产平台，CI 切换为 Vercel 部署；EdgeOne 三份配置降级为回退并在 spec/project/README/CONTRIBUTING 标注数据边界） |

---

## 7. 版本管理与变更记录

### 现状

- ✅ `package.json.version` 单一来源；`tools/check-version.mjs` 校验 CHANGELOG 与 7 处展示位（README×2、spec、project、AGENTS、DESIGN、COMPONENTS）。
- ✅ 任何修改 bump 最小版本；仅改被改文件头注释；CHANGELOG 用 Keep a Changelog + SemVer；CI 全绿后自动建 `vX.Y.Z` tag 与 Release（幂等）；任务单源 `docs/tasks.md`，完成归档 `tasks-done.md`。

### 目标规范与改进建议

| # | 建议 | 优先级 | 状态 |
|---|---|---|---|
| 7.1 | CHANGELOG 每条须标注类型（feat/fix/docs/chore...）与影响范围；破坏性变更显式 `BREAKING CHANGE` | P2 | ✅ 已落地（v1.21.23：[`docs/project.md`](project.md) §3.2 定义类型标注规则，`tools/check-version.mjs` 校验最新小节首个三级标题须为 `### <type>: …`，缺失即失败） |
| 7.2 | 新增 hotfix 流程：从最新 tag 建 `hotfix/*` 分支、仅 cherry-pick 修复、发 patch 版本并记录 | P2 | ✅ 已落地（v1.21.23：[`docs/project.md`](project.md) §3.2 定义 hotfix 分支、cherry-pick 范围、patch bump 与发版路径） |
| 7.3 | 版本回退规则：回滚后须 bump 新 patch 版本并在 CHANGELOG 说明，禁止「版本倒退」 | P2 | ✅ 已落地（v1.21.23：[`docs/project.md`](project.md) §3.2：线上回滚不改版本（`vercel promote`），修复须 bump 新 patch 并在 CHANGELOG 说明回退了什么，禁止改小版本/移动 tag） |
| 7.4 | `docs/tasks.md` 的版本头纳入 `check-version.mjs` 校验清单（当前未纳入） | P2 | ✅ 已落地（`tools/check-version.mjs` 的 `docChecks` 已覆盖 `docs/tasks.md` 与 `docs/tasks-done.md` 版本头） |

---

## 8. 文档完整性要求

### 现状

- ✅ 文档索引与引用关系明确（project §6），spec/project/AGENTS/CONTRIBUTING/SECURITY/tasks/tasks-done/blob-storage 各有职责；版本同步清单与数据型数字实算规则已成文。
- ✅ 数据型数字已机器校验（v1.21.27）：`npm run check:numbers` 扫描 README 中英、`docs/README.md`、`docs/AGENTS.md`、`docs/spec.md`、`docs/project.md`，把「N 条技能 / N 可见 / 内联分类键 N 个 / N records / N visible」等 10 类表述与 `data/skills-data.json` 实算比对（当前 36 处断言），不一致即失败——「历史数字当现状」风险由 CI 兜住。
- ✅ 文档更新责任人与季度复审记录（v1.21.29）：责任人为「改动作者 + 值班/上线决策人」，季度复审按 §10 周期在 [`docs/review-log.md`](review-log.md) 追加记录。

### 目标规范与改进建议

| # | 建议 | 优先级 | 状态 |
|---|---|---|---|
| 8.1 | 建立「变更触发矩阵」：改数据/接口/构建/部署/语言包时，必须同步的文档与校验命令逐项列明 | P1 | ✅ 已落地（v1.21.22：[`docs/project.md`](project.md) §3.1「变更触发矩阵」按九类改动列明必须同步的文档/产物与必须执行的校验） |
| 8.2 | 所有数据型数字改为「以脚本实算为准」的表述或生成式写入；无法生成时标注「截至 vX.Y.Z」 | P1 | ✅ 已落地（v1.21.27：`tools/check-numbers.mjs`（`npm run check:numbers`）在 CI `validate` 校验 10 类数字表述与 data 实算一致，覆盖中英 README、文档索引、AGENTS、spec 与 project） |
| 8.3 | 每季度复审一次规范文档，复审日期与结论记入 CHANGELOG；文档与代码冲突时以代码实测为准并当日修正 | P2 | ✅ 已落地（v1.21.29：新增 [`docs/review-log.md`](review-log.md) 作为复审记录载体——复审范围与判定方法、首次记录（2027-01-01，覆盖 v1.21.21–v1.21.28）、追加格式；下次复审不晚于 2027-04-01） |
| 8.4 | 本文件随版本 bump 同步；「待落地」项须由真实提交与门禁验证后才可改为「已落地」 | P1 | 已落地 |

---

## 9. 结构化完善清单（汇总）

| 维度 | 现状不足 | 优先级 | 具体改进建议 |
|---|---|---|---|
| 代码质量与审查 | tsc strict + 风格门禁 + CODEOWNERS + PR 清单齐备；强制审批待平台开启 | P1 | 1.1–1.4：lint 取舍（✅）、strict（✅）、CODEOWNERS（⚠️）、PR 清单（✅） |
| 测试与覆盖率 | 覆盖率门禁含 `tools/lib/` 与 `scripts/` 双门槛，E2E 关键路径 11 例齐备 | P1 | 2.1–2.4：金字塔（✅）、覆盖率门禁含 `scripts/` ≥60%（✅ v1.21.41）、E2E 关键路径（✅）、边界用例（✅） |
| 安全与合规 | CI 漏洞审计 + Dependabot + 权限矩阵 + 隐私与许可说明均已成文 | P0/P1 | 3.1–3.4：audit 门禁（✅）、Dependabot（⚠️ 平台告警开关待开）、权限矩阵（✅）、隐私与许可（✅） |
| 性能与可用性 | 资源预算门禁 + CI 性能门禁（CWV 与 API p95）；生产侧持续采集交由平台观测 | P1/P2 | 4.1–4.4：CWV（✅）、资源预算（✅）、API p95（⚠️ 本地门禁 + CI 采集）、可用性目标（✅ 记录模板落地） |
| 日志监控告警 | 结构化日志与失败通知已具备；无错误聚合/告警通道 | P0/P1 | 5.1–5.4：结构化日志（✅）、失败通知（✅）、错误上报、告警 |
| 部署与回滚 | 部署健康检查、自动回滚与回滚 runbook 均已具备；环境审批待平台开启 | P0 | 6.1–6.5：硬失败、健康校验与自动回滚（✅）、回滚 runbook（✅）、环境审批、统一平台 |
| 版本与变更 | 版本纪律、类型标注、hotfix 与回退规则齐备 | P2 | 7.1–7.4：变更类型（✅）、hotfix（✅）、回退版本规则（✅）、版本头校验（✅） |
| 文档完整性 | 有变更触发矩阵与数字实算门禁；季度复审缺记录载体 | P1/P2 | 8.1–8.4：触发矩阵（✅）、数字实算（✅）、季度复审、状态可信 |

### P0 落地记录（v1.21.4，2026-11-24）

| 条款 | 状态 | 实现 / 剩余工作 |
|---|---|---|
| 3.1 依赖漏洞审计 | ✅ 已落地 | `validate` job 临时生成 `package-lock.json` 并执行 `npm audit --audit-level=high`；高危阻断 |
| 5.4 失败通知 | ✅ 已落地 | `notify` job：Step Summary + 外部 webhook + PR/Commit 留言三出口均带版本、7 位构建号与部署地址（无部署时显式标注）；fork PR 因只读 token 自动跳过 |
| 6.1 部署硬失败与发版闸门 | ✅ 已落地 | `deploy` 输出 `deployed`；缺密钥时 push/tag 硬失败；`release` 附带 `deployed == 'true'` 条件 |
| 5.3 告警 | ⚠️ 部分落地 | 构建/部署失败已覆盖；外部通道（Slack/飞书/企业微信/通用 webhook）已具备，配 `ALERT_WEBHOOK_URL` 即生效；运行时阈值检测已本地落地（v1.21.54：`npm run alert:logs` 吃平台导出的 NDJSON，5xx 比率/次数、429、p95 越界即推 `ALERT_WEBHOOK_URL`），仍缺的是「自动定时拉日志」这一步——需平台日志查询 API 或定时导出 |
| 6.2 部署后健康检查 | ✅ 已落地 | 7 项检查各 10 次重试；失败即阻断发版并自动 promote 回上一个生产部署（5 项复检写 Summary），人工回滚入口保留；v1.21.45 增版本漂移检测（`--expect-version`）与 CI 离线产物自检（`check:artifacts`） |
| 6.5 统一生产平台 | ✅ 已落地 | v1.21.19 确定 Vercel 为唯一生产平台，CI 部署与健康检查随之切换；域名解析与 Vercel 项目/Blob 凭据配置属平台侧操作，待配置完成后复测 |

### 云端 CI 回看（v1.21.61，2027-01-02）

本地全量门禁全绿**不等于** GitHub Actions 绿：前者只证明本机可跑，后者才是合并/发版依据。此前每轮推送后靠网页肉眼确认，现改为可复现的只读命令：

- `npm run ci:status`（`tools/ci-status.mjs`，GitHub REST 只读）：打印最近 5 次 run 与**最新 run 的异常作业/步骤**；`--strict` 时非 success 退出 1、仍在跑退出 2（不把未完成当绿）。私有仓库或触发限流时设 `GITHUB_TOKEN`
- 判定口径：作业/步骤的 `skipped` 不计失败；作业整体 failure 与具体失败步骤都列出，避免只看到「部署失败」而不知哪一步
- 2027-01-02 实测（run 53276604510 / a319cdd8）：**校验（含 `check:js` / `check:tracked` / `check:style` / 覆盖率 / `check:numbers` / `check:workflows` / `check:tw` / `check:docs`）全部 success，生产构建 success，E2E 冒烟 success，失败告警 success**；唯一 failure 是 `deploy` 的「生产环境缺少部署密钥则硬失败」，即 6.1 的既定策略在缺 `VERCEL_TOKEN` 时按设计阻断，Release 因此 skipped

结论：云端 CI 自 v1.21.53 起新增的门禁步骤首次坐实为绿；持续红的原因是平台凭据未配（见 §9 P0 表 6.5 与 `docs/tasks.md` #2），不是代码缺陷。**不得**通过把硬失败改成 warning 来换绿灯——那会把「线上无法部署」伪装成「一切正常」。
### P1 落地记录（v1.21.21，2027-01-01）

| 条款 | 状态 | 实现 / 剩余工作 |
|---|---|---|
| 3.3 权限矩阵 | ✅ 已落地 | 三端矩阵写入 [`docs/spec.md`](spec.md) §4（存储 / 写权限来源 / 限流阈值 / IP 判定 / 失败降级 / 白名单 / 日志） |
| 5.1 结构化日志 | ✅ 已落地 | `server/log.js` + 五个接入点（`server.js`、`api/votes.js`、`api/favorites.js`、`server/fs-util.js`、`server/ratelimit.js`）；`tools/lib/log.test.mjs` 6 例守护脱敏/截断/单行契约；**错误聚合与告警仍属 5.2 / 5.3** |
| 6.3 回滚 runbook | ✅ 已落地 | [`docs/runbook-rollback.md`](runbook-rollback.md) + `rollback` job（`vercel promote` + 7 项健康检查）；制品保留：`out/` 7 天、Release 附件永久、Vercel 历史部署可 promote |
| 6.4 GitHub Environments | ⚠️ 部分落地 | `deploy` 绑定 `environment`（preview / production 按事件与输入决定），`rollback` 固定 `production`；**审批人、等待窗口、部署分支限制需在仓库 Settings → Environments 人工开启** |

---

## 10. 生效与复审

- 本文为**目标规范**：标为「待落地」的条款不构成对当前代码的合规声明；实施后须更新对应条目的状态并 bump 版本。
- P0 项应在下一个生产发版前完成；P1 项按迭代推进；P2 项纳入技术债清单定期复盘。\n- 上线放行判定与逐条验收动作统一见 [`docs/launch-readiness.md`](launch-readiness.md)（v1.21.40）：当前结论为「不可上线」，阻断项 3 条均只能在平台侧完成。
- 复审周期：每季度一次，复审结论写入 CHANGELOG；与代码实测冲突时以实测为准。
