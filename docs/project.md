# 仓库约定（Project Conventions）

> 路径：`docs/project.md` · 版本：1.21.53
> 本文件定义目录结构、变更工作流与术语表。全量文档索引与交叉引用见 [docs/README.md](README.md)；能力契约（frontmatter/数据/红线）的唯一权威源是 [spec.md](spec.md)；AI 协作流程见 [AGENTS.md](AGENTS.md)。

---

## 1. 项目概览

Agent Skills Hub 是面向开发、设计、测试、DevOps、Agent 工程及各行业领域的 AI 技能集合仓库。以 `skills/<name>/SKILL.md` 为核心单元组织，并提供一层可运行的 Web 应用做可视化浏览。当前应用形态为：**自包含静态单页 `src/index.html`**（原生 JS、内联 `window.SKILLS_DATA`）+ **模块化 Express 本地服务 `server/`**（薄装配 `server.js`：静态托管 + 投票/收藏 API + KV 存储）+ **Vercel Serverless Functions `api/`**（生产 API）。生产平台为 **Vercel**（v1.21.19 起唯一生产平台）：生产 API 契约由 `api/`（Vercel Serverless Functions）+ `server/blob-store.js`（Vercel Blob）实现，静态 `out/` 与函数同项目部署，`/api/*` 与站点天然同源；CI 以 `vercel pull` → `vercel build` → `vercel deploy --prebuilt` 部署，部署后健康检查覆盖 `/`、`/llms.txt`、`/data/skills-data.json` 及 `/api/votes`、`/api/favorites`（OPTIONS 204 / GET 200）。`edge-worker.js`、`edgeone.config.json`、`edgeone.json` 为 EdgeOne 回退方案，仅作预览与回退，不参与生产部署（见 `docs/tasks.md`）。`prototype/` 收敛为高保真**设计规范**事实来源，不再是运行产物。

---

## 2. 目录结构约定

| 路径 | 用途 | 变更频率 |
|---|---|---|
| `skills/<name>/SKILL.md` | 单个技能定义（正文 + frontmatter；6 必备字段见 [spec.md §2](spec.md)），技能**内容权威** | ✅ 高频 |
| `skills/<name>/references/`、`scripts/`、`assets/`、`agents/` | 技能的参考资料 / 脚本 / 资源 | ✅ 中频 |
| `src/index.html` | **应用本体**：自包含静态单页（原生 JS、无框架），内联 CSS + `window.SKILLS_DATA`，`server.js` 的 `GET /` 即返回它 | ✅ 高频 |
| ~~`src/app/`~~ | **已移除**（v1.21.0）：Next.js 重定向存根（`page.tsx` 跳 `/index.html`）对最终页面无实质贡献，连同 `next.config.mjs` / `next-env.d.ts` 一并移除 | — |
| `scripts/build-static.mjs` + `vercel.json` + `edgeone.json` | 静态构建契约：清空并复制 `public/` 到 `out/`，`inject-ga.mjs` 随后写入 `out/index.html`；`vercel.json`（Vercel）与 `edgeone.json`（EdgeOne Pages，v1.21.1 新增，v1.21.19 起仅作回退）均声明 `buildCommand: "npm run build"` 与 `outputDirectory: "out"`——前者受项目设置优先级影响，后者覆盖控制台默认行为、防止平台按旧预设去找 `.next`。`edgeone.config.json` 另管边缘函数路由与 KV 绑定，二者职责不同 | ◻️ 低频 |
| `server/` | 本地服务模块化实现：`config.js`（路径/环境常量）、`env.js`（`.env.local` 加载）、`fs-util.js`（JSON 安全读 + 原子写）、`store.js`（技能名白名单；v1.16.25 移除内存 KV）、`blob-store.js`（**统一存储层**：Vercel Blob / 本地文件回退）、`kv-ops.js`（校验/计票共用逻辑）、`api-contract.js`（三端共享契约）、`ratelimit.js`（IP 限流持久化）、`api-ratelimit.js`（Serverless 轻量限流）、`api.js`（async `/api/votes`、`/api/favorites`）、`pages.js`（静态资源与 SPA 回退）、`security-headers.js`（安全响应头）、`file-api.js`（本地文件服务路由 `/api/upload`、`/api/files`）、`file-auth.js` / `file-validation.js` / `file-store.js`（文件服务鉴权、校验与 Vercel Blob / 本地文件存储）；根 `server.js` 为薄装配层 | ◻️ 低频 |
| `api/` | **Vercel Serverless Functions**（v1.16.25 起）：`votes.js` / `favorites.js` 提供生产 `/api/votes`、`/api/favorites`，复用 `server/blob-store.js` + `server/kv-ops.js` + `server/api-contract.js`；`upload.js`（`POST /api/upload`）与 `files.js`（`GET` / `DELETE /api/files`）提供通用文件服务，复用 `server/file-store.js` + `server/file-auth.js`。均为同源接口，仅 204 OPTIONS 预检，不授予跨站权限 | ◻️ 低频 |
| `server.js` | 本地服务入口（Express 薄装配，仅挂载 `server/` 各模块、维持中间件顺序） | ◻️ 低频 |
| `edge-worker.js` + `edgeone.config.json` | 历史生产方案（Edge KV `ASH_KV`，键 `vote:<name>`/`fav:<name>`）；v1.16.25 起生产 API 改由 Vercel Functions + Blob 提供，本文件保留作回退参考 | ◻️ 低频 |
| `prototype/` | 高保真**设计规范**事实来源：`DESIGN.md` / `COMPONENTS.md` / `wireframes.html` / `states.html` / `template.html`（DOM 结构契约，v1.16.19 起无占位符）等；**不参与构建、非运行产物** | ◻️ 低频 |
| `tools/` | 仓库级脚本：`check-version.mjs`（版本/CHANGELOG/tag 一致性）、`check-doc-links.mjs`（相对链接）、`check-coverage.mjs`（覆盖率门禁）、`check-budget.mjs`（资源预算）、`check-style.mjs`（行数/console/debugger/LF）、`perf-baseline.mjs`（性能与 API 基线）、`ensure-lf.mjs`（LF 归一）、`extract-release-notes.mjs`（抽取发行说明）、`validate-skills.mjs`（校验 `skills/*/SKILL.md` frontmatter，硬失败/软警告）、`check-skill-yaml.mjs`（Bun 真实 YAML 解析校验 frontmatter，`npm run validate:yaml`）；`tools/lib/` 为 Node 内置测试（`skills-data`、`kv-store`、`api-contract`、`i18n-parity`、`data-sync`、`log`、`client-ip`、`ratelimit`、`file-auth`、`hash-parse`、`edge-worker` 共 11 个套件） | ◻️ 低频 |
| `scripts/` | `tag-release.mjs`（按 `package.json` 版本幂等创建 `vX.Y.Z` 注解 tag）、`verify-storage.mjs`（votes/favorites API 端到端验证）、`sync-inline-data.mjs`（`npm run sync:data`：从 `data/skills-data.json` 重建 `src/index.html` 内联 `window.SKILLS_DATA`，并单向生成 `public/data/skills-data.json` 发布副本、`server/skill-names.json` 白名单与 `edge-worker.js` 内联白名单）、`build-static.mjs`（`npm run build` 步骤：复制 `public/` 生成纯静态产物 `out/`）、`inject-ga.mjs`（构建期以 `src/index.html` 为源生成 `out/index.html`，并注入 GA / 版本 / 构建号，占位符残留时硬失败）、`sync-seo-assets.mjs`（`npm run sync:seo`：幂等生成 SEO/GEO 资产并注入页面生成区）、`sync-metrics.mjs`（`npm run sync:metrics` 按磁盘实算 `size`/`files` 并收敛 `popularity` 口径；`npm run check:metrics` 只校验）、`clean-data-quotes.mjs`（`npm run clean:quotes`：清理描述首尾成对引号）、`render-og-image.mjs`（`npm run render:og`：SVG 栅格化为 PNG 分享图）、`verify-file-store.mjs`（文件 API 端到端验证）、`seo/`（`facts` / `render-assets` / `render-page` / `render-about` 生成模块） | ◻️ 低频 |
| `data/` | 提交态数据：`skills-data.json`（技能元数据，**唯一权威源**，手工维护；**61 条技能 / 60 可见**）、`skills-metrics.json`（派生指标，**脚本按磁盘实算生成、提交态入库，禁止手填**；由 `npm run sync:metrics` 写入，CI 以 `npm run check:metrics` 校验）；运行时状态 `kv-store.json` / `ratelimit.json` 已 gitignore（v1.16.18 起不再跟踪），由 `server/blob-store.js`（本地回退）/ `server/ratelimit.js` 首次写入自建；**生产真源为 Vercel Blob 对象 `kv-store.json`**（v1.16.25 起）；`skills-votes.json` 已删除 | ✅ 中频 |
| `public/` | 品牌资产（banner / favicon / og 图等）+ **SEO/GEO 抓取层**：`robots.txt` / `sitemap.xml` / `llms.txt` / `llms-full.txt`（均由 `sync-seo-assets.mjs` 生成）+ `data/skills-data.json`（权威数据的只读发布副本，保证静态部署产物中该 URL 可达）；随静态服务与 `out/` 对外提供 | ◻️ 低频 |
| `e2e/` | Playwright 端到端（`smoke.spec.ts` 渲染/搜索/详情，`interactions.spec.ts` 语言切换/投票/收藏），CI `e2e` job 真实运行 | ◻️ 低频 |
| ~~`live_page.html`~~ | **已移除**（v1.16.x）：曾为并行自包含快照，存在版本漂移风险，已从仓库删除；现仅 `src/index.html` 单一站点本体 | — |
| `docs/` | 项目文档：`README.md`（全量文档索引与交叉引用）、`project.md`（约定）、`spec.md`（能力基线/权威契约）、`AGENTS.md`（协作指引）、`tasks.md` / `tasks-done.md`（任务清单）、`blob-storage.md`（文件存储）、`production-readiness.md`（生产就绪目标） | ✅ 本目录 |
| `.github/` | Community Health Files（`CONTRIBUTING.md` 等）、Issue/PR 模板、CI 工作流（`ci.yml`，Bun + Vercel + `bun.lock`） | ◻️ 低频 |

> **关于旧工具链**：`build-skills-data.mjs`、`build.mjs`、`sync-tokens.mjs`、`sync-css.mjs`、`build-votes.mjs`、`import-from-github.mjs`、`tools/lib/taxonomy.mjs`、`src/lib/skills.ts`、`src/components/`、`src/app/globals.css` 等**已移除**，仅在历史 CHANGELOG / 旧文档中出现。**注意：`validate-skills.mjs` 已在 v1.16.x 恢复**，现位于 `tools/` 并校验 `skills/*/SKILL.md` 源 frontmatter，不再属于「已移除」清单。

---

## 3. 变更工作流（docs/tasks.md）

变更统一通过 [docs/tasks.md](tasks.md) 任务清单跟踪，直接提交到 `main`：

1. **登记任务**：在 `tasks.md` 新增任务条目（标题 / 优先级 / 状态 / 备注），描述变更范围。
2. **实施**：按仓库规范改动。
   - 改技能展示数据：先编辑 `data/skills-data.json`（**手工维护，无 `SKILL.md`→data 自动生成脚本**）；保存后运行 `npm run sync:data` 自动重建 `src/index.html` 内联 `window.SKILLS_DATA`、发布副本与白名单（单向：data → 内联）。`data/skills-metrics.json` 的 `size` / `files` / `popularity` **不手填**，由 `npm run sync:metrics` 按磁盘实算生成。
   - 改前端交互：编辑 `src/index.html`（原生 JS，注意其为单文件内联结构，豁免 >200 行拆分）。
3. **验收**：`node tools/validate-skills.mjs`（SKILL.md frontmatter）、`npm run validate:yaml`（Bun 真 YAML 解析）、`node --test tools/lib/*.test.mjs`（data JSON + 三后端契约 + i18n 键位 + 数据链路 回归）、`npm run check:metrics`（指标与磁盘实算一致）、`tsc --noEmit`、`node tools/check-version.mjs`、`node tools/check-inline-js.mjs`；`npm run dev` 起 `server.js` 预览；`npm run e2e`（Playwright 冒烟）、必要时 `node scripts/verify-storage.mjs` 验证投票/收藏存储。
   - **改 id 时**：kebab-case 命名，同步 `src/index.html`（CSS/JS 选择器 + ARIA 关联）、三份 `prototype/*.html`、`e2e/smoke.spec.ts` 与 `DESIGN.md §4.7`；禁止重复 id 与 camelCase 别名。
   - **拆分约束**：自有源码（`server/`、`tools/`、`scripts/`、`e2e/`、`api/`、`edge-worker.js`）均须 ≤200 行；`src/index.html` 按 [spec.md §7 红线 10](spec.md) 作为自包含单文件应用豁免；`skills/` 为上游技能包，不纳入本项目源码拆分范围；文档（含 `prototype/*.html` 设计稿）保持完整不拆分。
4. **发版**：bump `package.json` version → 更新 `CHANGELOG.md` → push main 全绿自动发布为主（CI 校验 → 构建 → E2E → Vercel 部署 → 自动创建 `vX.Y.Z` tag 与 GitHub Release）；`npm run tag` + 推送 tag 仅作手动补发路径。
5. **归档**：完成后将 `tasks.md` 任务状态更新为「已完成」，移入 `docs/tasks-done.md`；无 `openspec archive` 步骤。

### 3.1 变更触发矩阵（改什么 → 必须同步什么 → 必须跑什么）

| 改动类型 | 必须同步的文档 / 产物 | 必须执行的校验 |
|---|---|---|
| 技能数据（`data/skills-data.json`） | `src/index.html` 内联数据、`public/data/skills-data.json`、`server/skill-names.json`、`edge-worker.js` 白名单（均经 `sync:data` 生成）；`README` 数字由脚本写入 | `npm run sync:data`、`npm run check:metrics`、`npm test` |
| 技能正文（`skills/*/SKILL.md`） | 无（正文即权威）；若有 `data` 元数据变化见上一行 | `node tools/validate-skills.mjs`、`npm run validate:yaml`、`npm run check:metrics` |
| 繁体字段（`tw` / `twDescription`） | 只能由简中派生，禁止手改 | `npm run sync:tw`、`npm run check:tw` |
| 前端交互 / 视觉（`src/index.html`） | `prototype/DESIGN.md`、`prototype/COMPONENTS.md`（设计与组件契约）；改 id 时另同步 `prototype/*.html` 与 `e2e/smoke.spec.ts` | `node tools/check-inline-js.mjs`、`npm run lint`、`npm run e2e` |
| 后端 API / 限流 / 存储（`server/`、`api/`、`edge-worker.js`） | [`docs/spec.md`](spec.md) §4（接口契约与权限矩阵）、[`docs/blob-storage.md`](blob-storage.md)（涉及文件服务时）、[`docs/production-readiness.md`](production-readiness.md) §3/§5 状态 | `npm test`（三后端契约）、`npm run lint`、必要时 `node scripts/verify-storage.mjs` |
| 日志与可观测性（`server/log.js`） | [`docs/spec.md`](spec.md) §4 结构化日志条目、production-readiness §5 状态 | `npm test`（`tools/lib/log.test.mjs`） |
| 构建与部署（`scripts/`、`vercel.json`、`.github/workflows/ci.yml`） | [`docs/spec.md`](spec.md) §4 CI/CD 链路、[`docs/runbook-rollback.md`](runbook-rollback.md)（回滚/环境变更时）、[`docs/README.md`](README.md) 配置清单 | `npm run build`、`bun -e` YAML 解析（工作流改动）、`npm run e2e` |
| 语言包（`src/index.html` i18n） | 三语键位一致（zh/tw/en 三节点互斥） | `npm test`（`i18n-parity`）、`npm run e2e` |
| 首屏体积 / 外部资源（`public/`、`src/index.html`） | production-readiness §4.2 预算基线 | `npm run build`、`npm run check:budget`；性能基线用 `npm run perf:baseline`（人工，§4.1/§4.3） |
| 任意文件改动（版本纪律） | `package.json` version + `CHANGELOG.md` + 全部版本展示位 | `node tools/check-version.mjs`、`npm run check:docs` |
| 文档数字（技能数 / 可见数 / 分类数） | 只允许与 `data/skills-data.json` 实算一致，禁止手填新数字 | `npm run check:numbers` |

### 3.2 发版类型与回退规则（§7.1–§7.3）

- **变更类型必须在 CHANGELOG 显式标注**：每个版本小节的第一个三级标题写成 `### <type>: <摘要>`，`type` 取 `feat|fix|docs|chore|refactor|perf|test|ci|build|revert`（可带 scope，如 `### fix(api): …`）。`node tools/check-version.mjs` 会校验最新小节的类型标注，缺失即阻断（v1.21.23 起）。破坏性变更在小节内显式写 `BREAKING CHANGE:` 段落。
- **hotfix 流程**：从受影响的 `vX.Y.Z` tag 切 `hotfix/<slug>` 分支 → 只 cherry-pick 修复提交（不改无关文件、不做重构）→ bump 到 `X.Y.Z+1`（patch）并补 CHANGELOG → 合回 `main` → 走完整 CI 发版；禁止直接在 tag 上提交。
- **版本回退规则**：线上回滚**不改版本号**（[`runbook-rollback.md`](runbook-rollback.md) 用 `vercel promote` 回到旧部署）；随后的代码修复必须 **bump 新的 patch 版本** 并在 CHANGELOG 说明「回退了哪个版本的什么行为」，**禁止把 `package.json` 版本改小**——版本单调递增，历史 tag 不可移动或删除。

### 3.3 测试分层与职责（§2.1）

| 层 | 位置 / 命令 | 测什么 | 何时补 |
|---|---|---|---|
| 单元 | `tools/lib/*.test.mjs`（`npm test`） | 纯函数与数据契约：`data/skills-data.json` 结构、繁体派生一致性、三语键位、KV 计票、`log.js` 脱敏、哈希解析 | 改动 `server/` 纯逻辑或数据结构时，先补用例再改实现 |
| 集成 | 同上套件中的契约用例（`api-contract` / `edge-worker` / `kv-store` / `client-ip` / `ratelimit`） | 三后端（Express / Vercel Functions / EdgeOne）判定一致：限流 429、白名单 400、存储不可用 503 | 改动接口契约、限流阈值或存储层时 |
| 端到端 | `e2e/smoke.spec.ts` + `e2e/interactions.spec.ts`（`npm run e2e`） | 关键用户旅程：渲染、搜索、详情、三语切换、投票、收藏 | 新增/改动可见交互时；只测旅程，不测实现细节 |
| 门禁类 | `validate-skills` / `check:tw` / `check:metrics` / `check:docs` / `check:inline-js` / `check:style` / `check:js` / `check:tracked` / `check:coverage` / `check:budget` | 契约与预算的机器判定，不写业务断言 | 规则变化时同步调整工具与文档 |
| 性能 | `tools/perf-baseline.mjs`（`npm run perf:baseline`，人工） | FCP / LCP / CLS 与 `/api/*` p50/p95 | 首屏结构或外部资源变化后重采基线 |

覆盖率口径为「测试加载视图」：未被单测 import 的文件不计入分母（如 `server/file-store.js`），其行为由客户端门禁、构建与 E2E 覆盖。`scripts/` 自 v1.21.41 起抽出纯函数并被 `tools/lib/scripts-data.test.mjs` import，单独设行均值 ≥60% 且需 ≥3 个文件进入报告；门槛见 `tools/check-coverage.mjs`。

---

## 4. 任务条目准则

- 每个任务须可独立验证，标注涉及文件与优先级（P0/P1/P2）。
- 任务描述聚焦「做什么 & 为什么」，实现细节写在对应变更的文件里，不重复全文。
- 复杂跨文件变更可在 `tasks.md` 备注栏附设计要点；无需单独的 proposal/design 产物文件。

---

## 5. 术语表

> 术语定义以本表为准，跨文档统一使用以下中文术语（避免同物异名）。

| 术语 | 含义 |
|---|---|
| 技能（Skill） | `skills/<name>/` 目录，含 `SKILL.md`（frontmatter + 说明），本仓库最小可分发单元 |
| 应用 / 展示应用 | `src/index.html`：自包含静态单页（原生 JS、内联 `window.SKILLS_DATA`），即站点本体 |
| 本地服务 | `server/`（config/env/fs-util/store/blob-store/kv-ops/api-contract/ratelimit/api-ratelimit/api/pages/security-headers/file-api/file-auth/file-validation/file-store）+ 薄装配 `server.js`（Express）：静态托管收窄为 `public/` 与 `/skills`，提供 `/api/votes`、`/api/favorites`、`/api/upload`、`/api/files`；无 token 时 KV 落 `data/kv-store.json`，限流持久化 `data/ratelimit.json`（120 次/分/IP） |
| 生产后端 | 唯一生产平台为 **Vercel**（v1.21.19 起）：`api/`（Vercel Serverless Functions：`votes.js` / `favorites.js` / `upload.js` / `files.js`）+ `server/blob-store.js`（Vercel Blob），静态 `out/` 与函数同项目部署；CI 以 `vercel build` + `vercel deploy --prebuilt` 发布，健康检查覆盖 `/api/votes`、`/api/favorites`（OPTIONS 204 / GET 200）。`edge-worker.js` / `edgeone.config.json` / `edgeone.json` 仅作回退，不参与生产部署 |
| 数据源（展示数据） | `data/skills-data.json`：提交态、**手工维护**的技能元数据（**61 条技能 / 60 可见**；**无 `SKILL.md`→data 自动生成脚本**）；`skills/*/SKILL.md` 是技能**内容**权威，二者间无自动桥接（`sync:data` 仅 data→内联单向） |
| 派生指标 | `data/skills-metrics.json`：顶层 `{ skills: Record<string, SkillMetrics> }`，**脚本按磁盘实算生成、提交态入库，禁止手填**（`npm run sync:metrics` 写入，`npm run check:metrics` 校验） |
| 投票/收藏真源 | 生产 Vercel Blob 私有对象 `kv-store.json`（v1.16.25 起，`{ votes, favorites }`）；本地无 token 时回退 `data/kv-store.json`（原子写） |
| 原型 | `prototype/`：高保真设计规范事实来源（`DESIGN.md` 等），非运行产物 |
| 14 大领域 | 稳定中文分类键契约（见 [spec.md §2.1](spec.md)），运行数据固化于 `src/index.html` 内联数据（sync:data 派生注入）：**内联分类键 12 个、可见分类 11 个（「自动化与集成」仅含隐藏技能 `agent-browser`）** |
| frontmatter 契约 | `name`/`description`(中)/`en_description`(英)/`zh_displayName`/`category`(14 类键，内联 12 键 / 可见 11 类)/`en_category` 六必备字段，顺序固定 |
| 界面语言优先级 | 简体中文 `zh`（默认）> 繁体中文 `tw`（`html lang="zh-Hant"`）> 英语 `en`；`src/index.html` 内联 `translations` 三份字典键位一一对应 |
| 技能数据语言 | 技能名称/描述仅有简体中文与英文原文两版（`description` / `enDescription`）；繁体界面下回退简体名 + 英文副标题，待数据级繁体化 |
| 数据型数字 | README/应用内技能总数与领域表计数，须以 `data/skills-data.json` 实算，禁止手填 |
| 红线 | 本仓库强制约束（见 [spec.md §7](spec.md)），违反即导致数据/展示失真或破坏契约 |

---

## 6. 文档索引与引用关系

- **README.md**（本目录）：全量文档索引、三层权威关系与交叉引用方案（见 [docs/README.md](README.md)）。
- **spec.md**（权威）：frontmatter 契约、数据契约、构建部署、一致性红线。
- **project.md**（本文件）：目录结构、变更工作流、任务准则、术语表。
- **AGENTS.md**：AI 助手协作流程与质量门禁。
- **production-readiness.md**：生产级工程规范目标、现状差距与完善清单（代码质量 / 测试覆盖率 / 安全合规 / 性能可用性 / 监控告警 / 部署回滚 / 版本 / 文档完整性）。
- **CONTRIBUTING.md**（`.github/`）：贡献者操作指南。
- 所有规范文档互为引用、不重复定义；冲突以 **spec.md** 为准。
