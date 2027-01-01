# 贡献指南

感谢你愿意为 **Agent Skills Hub** 贡献！本指南帮助你在不破坏数据管线与规范的前提下，新增或更新技能、修复文档、提交变更。

> 路径：`.github/CONTRIBUTING.md` · 版本：1.21.36
> 项目地址：https://github.com/sutchan/Agent-Skills-Hub
> 能力契约（frontmatter/数据/红线）的唯一权威源是 [docs/spec.md](../docs/spec.md)；仓库约定见 [docs/project.md](../docs/project.md)；文档索引见 [docs/README.md](../docs/README.md)。

## 目录

- [仓库速览](#仓库速览)
- [环境准备](#环境准备)
- [新增或更新技能](#新增或更新技能)
- [SKILL.md 前置元数据要求](#skillmd-前置元数据要求)
- [文件换行符规范（强制）](#文件换行符规范强制)
- [数据与构建](#数据与构建)
- [文档与版本一致性](#文档与版本一致性)
- [部署配置](#部署配置)
- [提交规范](#提交规范)
- [发起 Pull Request](#发起-pull-request)
- [行为准则](#行为准则)

## 仓库速览

- 每个技能是 `skills/<name>/SKILL.md` 的独立目录，可含 `scripts/`、`references/`、`assets/`、`agents/` 等资源。
- **站点本体**是自包含静态单页 `src/index.html`（原生 JS、内联全部技能数据 `window.SKILLS_DATA`）；`server/`（Express，薄装配 `server.js`）提供本地静态托管与 `/api/votes`、`/api/favorites`、`/api/upload`、`/api/files`。生产平台为 **Vercel**（v1.21.19 起唯一生产平台）：生产 API 契约由 `api/`（Vercel Serverless Functions）+ `server/blob-store.js`（Vercel Blob）实现，静态 `out/` 与函数同项目部署，`/api/*` 与站点天然同源；CI 以 `vercel pull` → `vercel build` → `vercel deploy --prebuilt` 部署，部署后健康检查覆盖 `/`、`/llms.txt`、`/data/skills-data.json` 及 `/api/votes`、`/api/favorites`（OPTIONS 204 / GET 200）。`edge-worker.js`、`edgeone.config.json`、`edgeone.json` 为 EdgeOne 回退方案，仅作预览与回退，不参与生产部署（见 `docs/tasks.md`）。
- **展示数据** `data/skills-data.json` / `data/skills-metrics.json` 为**提交态、手工维护**（**无 `SKILL.md`→data 自动生成脚本**）；`npm run sync:data` 可单向将其重建进 `src/index.html` 内联数据。详见 [数据与构建](#数据与构建)。
- `prototype/` 为高保真**设计规范**事实来源（`DESIGN.md` 等），非运行产物。

## 环境准备

```bash
git clone https://github.com/sutchan/Agent-Skills-Hub.git
cd Agent-Skills-Hub
bun install          # 或 npm install；CI 使用 Bun，仓库已提交 bun.lock（--frozen-lockfile）
npm run dev          # 启动 server.js，默认 http://localhost:3000
```

> 要求 Node.js `>=22.11 <25`（见根 `package.json` `engines`；CI 使用 Node 22）。`engines` 声明可用版本区间，避免过旧 Node 导致构建失败，也避免跨入未验证的新大版本。

## 新增或更新技能

### 新增技能

1. 按本文件与 [spec.md §2](../docs/spec.md) 的六字段规范创建与评估新技能。
2. 在 `skills/<name>/` 下创建目录，命名使用小写中划线（`kebab-case`），目录名须与 frontmatter `name` 字段一致，例如 `python-testing/`。
3. 编写 `SKILL.md`（正文 + 前置元数据，见下节）。**文件必须使用 Unix 换行符（LF，`\n`），禁止使用 Windows CRLF（`\r\n`）**。
4. 可选：补充 `scripts/`、`references/`、`assets/`、`agents/` 等资源。
5. **同步展示数据**：手工编辑 `data/skills-data.json`（+ 需要时 `data/skills-metrics.json`），再运行 `npm run sync:data` 自动重建 `src/index.html` 内联 `window.SKILLS_DATA`（单向：data → 内联）。

### 更新已有技能

- 修改 `SKILL.md` 正文或前置元数据后，同样**手工编辑 `data/*.json` + 运行 `npm run sync:data`** 同步内联数据。
- 若改动 `en_description`（英文原文），必须同步更新 `description`（中文译文），保持中英一致。
- 删除技能须同步清理 `data/skills-data.json` 与 `src/index.html` 内联数据（并跑 `sync:data` 重建）。

## SKILL.md 前置元数据要求

`SKILL.md` 必须以 YAML frontmatter 开头。**前 6 个为契约字段（顺序固定）**；完整约束与可选字段清单以 [docs/spec.md §2](../docs/spec.md) 为权威源。

```yaml
---
name: <kebab-case 技能名，与目录名一致>
description: <中文完整描述，默认展示语言>
en_description: <英文原文描述，处理技能时保留>
zh_displayName: <中文一句话简介>
category: <14 大稳定领域之一，中文稳定键（61 条技能 / 60 可见；内联分类键 12 个、可见分类 11 个，「自动化与集成」仅含隐藏技能 agent-browser，「文档与内容」「桌面与客户端」暂无技能）>
en_category: <对应英文分类名，英文态展示>
# 以下为可选字段（平台/工具元数据），原样保留即可：
# version / compatibility / license / author / homepage
# metadata:        # 平台专用嵌套块（如 metadata.openclaw.category）
# user-invocable / allowed-tools / hooks / risk_level / model
# displayName / emoji / slug / keywords / argument-hint / effort / origin / last_modified / acceptLicenseTerms / disable-model-invocation / hidden
---
```

**分类键（14 大领域；61 条技能 / 60 可见；内联分类键 12 个、可见分类 11 个，「自动化与集成」仅含隐藏技能 `agent-browser`，「文档与内容」「桌面与客户端」暂无技能）**：`品牌与设计` / `文档与内容` / `数据分析与可视化` / `前端开发` / `后端与平台` / `移动端开发` / `WordPress 与 CMS` / `工程实践与质量` / `文件与格式处理` / `自动化与集成` / `AI 与智能体` / `音视频与多媒体` / `桌面与客户端` / `安全`（英文映射与「其他」违规类说明见 [spec.md §2.1](../docs/spec.md)）。

**关键约束**：
- `zh_displayName` 是一句话摘要，`description` 是完整中文描述；`en_description` 为英文原文描述（默认展示中文，英文态展示英文）。
- 不得出现 `description_zh` / `description_en` 等冲突键。
- **三层自动校验**：① `tools/validate-skills.mjs` 校验 `skills/*/SKILL.md` 源 frontmatter（硬失败=缺 name/description、name≠目录名、category 非法；软警告=缺 en_description/zh_displayName/category/en_category）；② `tools/check-skill-yaml.mjs`（Bun 真实 YAML 解析，六字段齐备 / category 合法 / LF）兜住宽松解析破坏；③ `tools/lib/skills-data.test.mjs` 校验 `data/skills-data.json` 字段完整性 / `name` 唯一 / `githubDir` 一致 / `total` 对齐。提交前三者均须通过。

## 文件换行符规范（强制）

所有技能文件（`skills/<name>/` 下的全部文本资源）**统一使用 Unix 换行符（LF，`\n`）**，禁止使用 Windows CRLF（`\r\n`）。

- 仓库历史文件多为 CRLF，新增与更新时须主动转换为 LF；可用 `node tools/ensure-lf.mjs` 归一。
- Git 端到端一致性：建议在 `.gitattributes` 中声明 `*.md text eol=lf`、`*.py text eol=lf` 等。
- **红线**：CRLF 文件在做正则整块替换类批处理时易静默失效，一律改用「按行 `split(/\r?\n/)` 改写再 `join('\n')`」或 CRLF 安全的编辑工具。

## 数据与构建

```bash
npm run build    # = npm run sync:data && node scripts/build-static.mjs && node scripts/inject-ga.mjs
npm run sync:data # = node scripts/sync-inline-data.mjs && node scripts/sync-seo-assets.mjs（data/*.json → src/index.html 内联 window.SKILLS_DATA + 发布副本 + 白名单 + SEO 资产）
npm run sync:metrics # = node scripts/sync-metrics.mjs（按磁盘实算 size/files，收敛 popularity 口径）
npm run check:metrics # = node scripts/sync-metrics.mjs --check（校验指标与磁盘一致，CI 亦执行）
npm run clean:quotes # = node scripts/clean-data-quotes.mjs（清理描述首尾成对引号，幂等）
npm test         # = node --test tools/lib/*.test.mjs（data JSON + 三后端契约 + i18n 键位 + 数据链路 回归）
npm run lint     # = tsc --noEmit
npm run e2e      # = playwright test（e2e/smoke.spec.ts）
npm run tag      # = node scripts/tag-release.mjs（手动创建 vX.Y.Z 注解 tag；自动发版见下方「发布」）
```

- **`data/skills-data.json` 为提交态、手工维护**（无 `SKILL.md`→data 生成脚本）；改技能展示须**手工编辑该文件 + 运行 `npm run sync:data`** 重建 `src/index.html` 内联数据（单向同步）。`data/skills-metrics.json` 的 `size` / `files` / `popularity` 由 `npm run sync:metrics` 按磁盘实算生成，**不要手填**。
- 站点为纯静态产物（`scripts/build-static.mjs` 生成 `out/`，`inject-ga.mjs` 以 `src/index.html` 为源写出 `out/index.html`），真实可部署物 = `src/index.html` + `public/` + `data/` + `skills/` + `out/`。`inject-ga.mjs` 将 `__GA_MEASUREMENT_ID__` 占位符替换为环境变量 `GA_MEASUREMENT_ID`（缺省回退 `G-WQDDVB14PF`），同时注入 `__APP_VERSION__` 与 `__BUILD_ID__`。
- **校验**：提交前运行 `node tools/validate-skills.mjs` + `node --test tools/lib/*.test.mjs`；CI `validate` job 亦会执行。
- 设计规范改 `prototype/DESIGN.md` 等源；改展示效果须同步 `src/index.html` 内联产物并跑 `sync:data`。

## 文档与版本一致性

- **版本单一来源**：根 `package.json` 的 `version`。README 中/英徽章、CHANGELOG 顶部、以及被改文件头注释须与之一致。
- 任何修改后均需 **bump 一次最小版本号**（修复/文档/配置 = patch；新功能 = minor；破坏性变更 = major）。
- 只有实际改动的文件才更新其文件头注释版本号，禁止全仓库批量刷写头注释。
- CHANGELOG 遵循 [Keep a Changelog](https://keepachangelog.com/) + SemVer；版本小节与 release tag 锚点以 Release 自动生成为准，不要求最新小节手工维护锚点。
- 详细红线见 [docs/spec.md §7](../docs/spec.md)。
- 生产级工程规范目标（代码审查、测试覆盖率、安全审计、性能、监控告警、部署回滚等）见 [`docs/production-readiness.md`](../docs/production-readiness.md)；其中标为「待落地」的条款尚未生效，不得当作现状。

### 文档同步清单（防版本/数字脱节）

**版本展示位**（均须等于根 `package.json` 的 `version`）：
- README.md / README.en.md 版本徽章（`img.shields.io/badge/version-vX.Y.Z`）
- CHANGELOG.md 顶部最新小节标题（release tag 锚点以 Release 自动生成为准，不要求最新小节手工锚点）
- docs/AGENTS.md、docs/project.md、docs/spec.md、docs/tasks.md 头注释 `· 版本：x.y.z` / `vX.Y.Z`
- prototype/DESIGN.md、prototype/COMPONENTS.md 头注释，prototype/IMPROVEMENT-SPEC.md 版本基线
- prototype/wireframes.html 页脚 `#footerVer`、src/index.html 头注释与 `meta[name=app-version]`
- .github/CONTRIBUTING.md 头注释

**国际化词条**（新增/修改 UI 文案时）：
- `src/index.html` 内联 `translations` 的 `zh` / `tw` / `en` 三份字典键位必须一一对应（简体中文 > 繁体中文 > 英语）
- 静态双语文案节点需同时具备 `.zh` / `.tw` / `.en` 三类并带 `data-i18n`；图标提示需有 `data-tip-tw`
- 繁体词条采用台湾用语习惯；缺失词条由 `I18N.t()` 回退 zh，但不得作为交付态

**数据型数字**（须以脚本实算，禁止手填）：
- README/应用内「技能总数」与领域表计数（以 `data/skills-data.json` 实算）
- 领域表总和必须等于公开技能总数

**手动校验命令**：
```bash
node -e "const d=require('./data/skills-data.json');const m={};for(const s of d.skills){if(!s.hidden)m[s.category]=(m[s.category]||0)+1}console.log('公开',d.total,'全部',d.skills.length);console.log(m)"
```

## 部署配置

- **Vercel（部署，v1.21.19 起唯一生产平台）**：CI（`.github/workflows/ci.yml`，Bun + `bun.lock` `--frozen-lockfile`）串行执行 校验 → 构建（导出 `out/`）→ e2e → 部署（`vercel pull` → `vercel build` → `vercel deploy --prebuilt`，静态站点与 `api/*` 函数同项目）→ 发布；需 Secrets `VERCEL_TOKEN`、`VERCEL_ORG_ID`、`VERCEL_PROJECT_ID`（PR 预览缺省跳过部署并告警；push / tag 硬失败阻断发版）。部署后健康检查覆盖 `/`、`/llms.txt`、`/data/skills-data.json`、`/api/votes`、`/api/favorites`。EdgeOne 配置（`edge-worker.js` / `edgeone.config.json` / `edgeone.json`）仅保留作回退，不参与 CI 部署。
- **生产 API 契约**：生产平台为 **Vercel**（v1.21.19 起唯一生产平台）：生产 API 契约由 `api/`（Vercel Serverless Functions）+ `server/blob-store.js`（Vercel Blob）实现，静态 `out/` 与函数同项目部署，`/api/*` 与站点天然同源；CI 以 `vercel pull` → `vercel build` → `vercel deploy --prebuilt` 部署，部署后健康检查覆盖 `/`、`/llms.txt`、`/data/skills-data.json` 及 `/api/votes`、`/api/favorites`（OPTIONS 204 / GET 200）。`edge-worker.js`、`edgeone.config.json`、`edgeone.json` 为 EdgeOne 回退方案，仅作预览与回退，不参与生产部署（见 `docs/tasks.md`）。
- **发布（v1.16.18 起自动）**：push 到 main 且校验 / 构建 / E2E / 部署全部通过后，`release` job 幂等检查 `v{package.json version}` 的 Release——不存在则自动创建注解 tag（GitHub API，基于本次 HEAD）并发布（抽 CHANGELOG 小节作发行说明，附 `data/skills-data.json` / `data/skills-metrics.json`）；已存在则跳过，版本未 bump 的普通 push 不会重复发版。手动补发：推送 `v*` tag 同样触发。
- **SEO/GEO 抓取层**：`public/robots.txt` / `sitemap.xml` / `llms.txt` / `llms-full.txt` / `data/skills-data.json` 由 `npm run sync:seo` 幂等生成，随 `out/` 一起部署；`npm run build` 与 `npm run sync:data` 会自动串联。改技能数据后须确认生成物已同步（`SEO-*:BEGIN/END` 生成区勿手改），契约见 `docs/spec.md` §4。
- **本地预览**：`npm run dev`（`server.js`，默认 `:3000`）。
- **Vercel（可选部署）**：`vercel.json` 声明 `outputDirectory: "out"` 与 `buildCommand: "npm run build"`；项目设置里的 Output Directory 优先级高于仓库配置，若曾手动设为 `.next` 需改为 `out` 或清空。Vercel 发布静态产物 `out/`，并自动识别根 `api/` 为 Serverless Functions（`/api/votes`、`/api/favorites`、`/api/upload`、`/api/files`），存储走 `server/blob-store.js`（Vercel Blob）。
- **GA4**：构建/运行期读取环境变量 `GA_MEASUREMENT_ID`（本地回退 `G-WQDDVB14PF`）；GitHub Actions 在仓库 **Settings → Variables** 配置该变量，`inject-ga.mjs` 写入 `out/index.html`。

## 提交规范

提交信息使用 Conventional Commits：

```
<type>: <描述>

[可选正文]
```

- `type`：`feat` / `fix` / `docs` / `style` / `refactor` / `test` / `chore` / `perf` / `ci` / `revert`
- 描述 ≤ 50 字符、首字母小写、以动词开头、无句号结尾
- 涉及版本变更时，在正文或页脚标注新版本号

示例：

```
docs: 同步文档版本与一致性规范
```

## 发起 Pull Request

1. 从 `main` 拉出 `feature/*` 或 `fix/*` 分支进行改动（本仓库工作分支为 `main`）。
2. 完成后本地验收：`node tools/validate-skills.mjs`、`node --test tools/lib/*.test.mjs`、`tsc --noEmit`、`node tools/check-version.mjs`。
3. 提交前检查清单：
   - [ ] `SKILL.md` frontmatter 字段完整（name/description/en_description/zh_displayName/category/en_category）
   - [ ] 文件换行符为 Unix(LF)，非 Windows CRLF
   - [ ] 展示数据已同步：手工编辑 `data/*.json` + 运行 `npm run sync:data` 重建内联
   - [ ] `node --test tools/lib/*.test.mjs` 与 `node tools/validate-skills.mjs` 通过
   - [ ] README 中/英、CHANGELOG、package.json 版本号一致
   - [ ] 无 `console.log` / `debugger` 残留（脚本除外）
4. 使用仓库的 [Pull Request 模板](./PULL_REQUEST_TEMPLATE.md) 提交 PR 到 `main`。
5. 描述中说明：变更总结、动机、测试/构建验证方式。

## 行为准则

参与本项目即表示你同意遵守 [行为准则](./CODE_OF_CONDUCT.md)。请保持尊重、友善与建设性。
