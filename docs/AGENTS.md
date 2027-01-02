# AI 协作指引（AGENTS）

> 路径：`docs/AGENTS.md` · 版本：1.21.58
> 本文件供 AI 编码助手（如 CodeBuddy / Claude）在处理本仓库变更时遵循。全量文档索引见 [docs/README.md](README.md)，能力契约见 [spec.md](spec.md)，仓库约定见 [project.md](project.md)，贡献操作见 [CONTRIBUTING.md](../.github/CONTRIBUTING.md)。

---

## 快速开始

> 本仓库**不使用 OpenSpec CLI**；变更通过 [docs/tasks.md](tasks.md) 任务清单跟踪，直接提交到 `main`。

变更流程：
1. 在 [docs/tasks.md](tasks.md) 新增任务条目（标题 / 优先级 / 状态 / 备注），描述变更范围。
2. 按仓库规范实施：先读 [spec.md](spec.md) 了解能力契约与一致性红线，再读 [project.md](project.md) 了解目录约定与变更工作流。
3. 本地验收：`node tools/validate-skills.mjs`（SKILL.md frontmatter）、`node --test tools/lib/*.test.mjs`（data JSON + 三后端契约 + i18n 键位 + 数据链路 回归）、`npm run check:metrics`（技能指标与磁盘实算一致）、`npm run check:tw`（繁体字段与简中派生一致）、`tsc --noEmit`、`node tools/check-version.mjs`、`node tools/check-doc-links.mjs`（仓库内相对 Markdown 链接）、`npm run sync:seo`（SEO/GEO 资产幂等同步）；`npm run dev` 起 `server.js` 预览；`npm run e2e`（Playwright 冒烟）；改投票/收藏可跑 `node scripts/verify-storage.mjs`。
4. 完成后将任务状态更新为「已完成」并归档至 `docs/tasks-done.md`，更新 `CHANGELOG.md`（新增版本小节）。

---

## 角色契约

- **变更前**：先读 `spec.md` 了解当前能力基线（frontmatter 契约、数据契约、一致性红线），再读 `project.md` 了解目录约定与变更工作流。
- **任务登记**：变更统一在 `docs/tasks.md` 登记任务条目；本仓库**不生成 proposal.md / design.md 独立产物文件**，设计要点直接写在对应变更文件或 tasks.md 备注栏。
- **数据纪律**：`data/skills-data.json` 是**提交态、手工维护**的展示数据（**无 `SKILL.md`→data 自动生成脚本**）；改技能展示须先编辑该文件，再运行 `npm run sync:data` **自动**重建 `src/index.html` 内联 `window.SKILLS_DATA`（单向），并同步生成 `public/data/skills-data.json` 发布副本与 `server/skill-names.json` / `edge-worker.js` 白名单。`data/skills-metrics.json` 的 `size` / `files` / `popularity` **禁止手填**，由 `npm run sync:metrics` 按磁盘实算生成（`popularity` 口径 = 其它技能描述提及次数），CI 以 `npm run check:metrics` 校验。技能**正文/资源**权威仍是磁盘 `skills/<name>/SKILL.md`（详见 [spec.md §3](spec.md) / §8）。**繁体字段**（`tw` / `twDescription`）不手填，改完简中 `zh` / `description` 后运行 `npm run sync:tw`（OpenCC `s2twp` 派生），CI 以 `npm run check:tw` 校验。
- **应用形态与生产后端**：站点本体是自包含静态单页 `src/index.html`（原生 JS、内联数据），**无前端框架运行时**（v1.21.0 起移除 Next.js / react 依赖）；`server/`（Express，薄装配 `server.js`）提供本地托管与投票/收藏 API。生产平台为 **Vercel**（v1.21.19 起唯一生产平台）：生产 API 契约由 `api/`（Vercel Serverless Functions）+ `server/blob-store.js`（Vercel Blob）实现，静态 `out/` 与函数同项目部署，`/api/*` 与站点天然同源；CI 以 `vercel pull` → `vercel build` → `vercel deploy --prebuilt` 部署，部署后健康检查覆盖 `/`、`/llms.txt`、`/data/skills-data.json` 及 `/api/votes`、`/api/favorites`（OPTIONS 204 / GET 200）。`edge-worker.js`、`edgeone.config.json`、`edgeone.json` 为 EdgeOne 回退方案，仅作预览与回退，不参与生产部署（见 `docs/tasks.md`）。
- **无嵌套副本**：新技能只能落在 `skills/<name>/`，不得创建 `skills/<x>/skills/<name>/` 之类嵌套。
- **数据型数字**：README/应用内技能总数与领域表计数须以 `data/skills-data.json` 实算，禁止手填；当前口径为 **61 条技能 / 60 可见；内联分类键 12 个、可见分类 11 个（「自动化与集成」仅含隐藏技能 `agent-browser`）**。
- **SEO/GEO 资产**：`public/{robots.txt,sitemap.xml,llms.txt,llms-full.txt,about.html,data/skills-data.json}` 与 `src/index.html` 的 `SEO-JSONLD:BEGIN/END` 生成区均由 `npm run sync:seo` 从权威数据实算生成，**勿手工编辑生成区**；**首页不再展示任何关于区块**，关于引导与完整 FAQ 全部在独立关于页 `public/about.html`，技能索引完整清单见 `/llms-full.txt`，`npm run sync:data` 会自动串联同步，契约见 `docs/spec.md` §4。
- **单文件应用例外**：`src/index.html` 为有意维持的内联单文件，豁免「>200 行拆分」规则；新增逻辑须模块化、加语义化 id 与注释。
- **三语国际化**：界面语言优先级固定为简体中文 `zh`（默认）> 繁体中文 `tw` > 英语 `en`；新增/修改 UI 文案须同步 `translations` 三份字典（键位一一对应）、静态 `.zh`/`.tw`/`.en` 节点、`data-tip-tw` 与 `html lang`（繁体为 `zh-Hant`）；繁体词条用台湾用语习惯，禁止以回退 zh 作为交付态。

---

## 与本仓库技能的关系

新增或评估技能按 [CONTRIBUTING.md](../.github/CONTRIBUTING.md) 与 [spec.md §2](spec.md) 的六字段契约执行。

---

## 质量门禁

- **生产级规范**：[docs/production-readiness.md](production-readiness.md) 定义八维度目标与完善清单；下列门禁是其中「代码质量与审查」的已落地部分。新增规范须同步该清单并标注状态，禁止把「待落地」写成「已落地」。
- 涉及展示效果的改动须对齐 `prototype/DESIGN.md`（配色令牌、响应式、可访问性）；改后确认 `src/index.html` 内联产物一致，并运行 `npm run sync:data` 同步内联数据。
- 提交前按层跑门禁（完整清单见 [docs/project.md](project.md) §3.1 变更触发矩阵）：
  - 契约与数据：`node tools/validate-skills.mjs`（SKILL.md frontmatter：硬失败=缺 name/description、name≠目录名、category 非法；软警告=缺 en_description/zh_displayName/category/en_category）+ `npm run validate:yaml` + `npm run check:metrics` + `npm run check:tw` + `npm run check:numbers`（文档数字须等于数据实算）
  - 代码：`npm run lint`（tsc strict，含 e2e）+ `npm run check:js`（checkJs：`server/`、`api/`、`tools/`、`scripts/` 的 JS 侧类型检查，须 0 错误）+ `npm run check:tracked`（本地 import 必须指向已入库文件，防 `.gitignore` 吞源码）+ `npm run check:style`（≤200 行 / 无 debugger / 服务端禁 console.log / LF）+ `npm test` + `npm run test:coverage`（门槛：行 ≥80% / 分支 ≥75% / 函数 ≥80%；`scripts/` 行均值 ≥60% 且需 ≥3 个文件进入报告）
  - 产物：`npm run build` + `npm run check:budget`、`npm run check:perf`（CWV + API p95）、`npm run check:workflows`（workflow 结构与供应链固定）、`npm run report:logs:gate -- <NDJSON>`（日志错误率/p95，需 `LOG_FILE`）（gzip ≤200KB、外链脚本 async）+ `node tools/check-inline-js.mjs` + `npm run check:docs`
  - 交互：`npm run e2e`；首屏或外部资源变化后重采 `npm run perf:baseline`
  - 版本：`node tools/check-version.mjs`（`package.json` == 最新 CHANGELOG 小节 == git tag（仅标签触发）），且最新小节首个三级标题须带类型。
- 提交信息遵循 `<type>: <描述>` 规范（Conventional Commits，详见 CONTRIBUTING「提交规范」）。
- 变更完成后更新 `CHANGELOG.md`（新增版本小节，含 release tag 锚点）。
- 任何修改都 bump 最小版本号，仅更新被改文件的头注释版本号（禁止全仓库批量刷写）。
- **发版（v1.16.18 起自动）**：bump 版本 + 更新 CHANGELOG → push main → CI 全绿后 `release` job 自动按 `package.json` 版本创建 `vX.Y.Z` 注解 tag 并发布 GitHub Release（幂等：该版本已发布则跳过，普通 push 不重复发版）；`npm run tag` + 推送 tag 保留为手动补发路径。
