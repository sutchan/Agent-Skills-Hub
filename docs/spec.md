# Agent-Skills-Hub 能力基线（Spec）

> 路径：`docs/spec.md` · 版本：1.21.51
> 本文件固化**当前已落地能力**的基线规范，是 frontmatter 契约、数据契约与一致性红线的**唯一权威源**（变更起点与回退基准）。
> 全量文档索引与交叉引用见 [docs/README.md](README.md)；仓库约定见 [project.md](project.md)；AI 协作流程见 [AGENTS.md](AGENTS.md)；贡献指引见 [CONTRIBUTING.md](../.github/CONTRIBUTING.md)。
> ⚠️ 本 spec 反映**截至 v1.21.40 的真实状态**；早期「Next.js 14 / React 18 / build-skills-data / sync-* / src/lib / prototype.html」等描述已被后续迭代移除。

---

## 1. 范围与权威源

- **项目定位**：Agent 技能集合仓库。技能内容权威 = 磁盘 `skills/<name>/SKILL.md`；展示数据 = 提交态 `data/skills-data.json`（**手工维护，无从 `SKILL.md` 自动生成脚本**）。
- **应用形态**：自包含静态单页 `src/index.html`（原生 JS、内联 `window.SKILLS_DATA` + CSS）为站点本体，**无前端框架运行时**（v1.21.0 起移除 Next.js 存根与 react 依赖）；`server/`（Express，薄装配 `server.js`）提供本地静态托管与投票/收藏 API。
- **生产后端表述**：生产平台为 **Vercel**（v1.21.19 起唯一生产平台）：生产 API 契约由 `api/`（Vercel Serverless Functions）+ `server/blob-store.js`（Vercel Blob）实现，静态 `out/` 与函数同项目部署，`/api/*` 与站点天然同源；CI 以 `vercel pull` → `vercel build` → `vercel deploy --prebuilt` 部署，部署后健康检查覆盖 `/`、`/llms.txt`、`/data/skills-data.json` 及 `/api/votes`、`/api/favorites`（OPTIONS 204 / GET 200）。`edge-worker.js`、`edgeone.config.json`、`edgeone.json` 为 EdgeOne 回退方案，仅作预览与回退，不参与生产部署（见 `docs/tasks.md`）。
- **设计规范权威源**：`prototype/`（`DESIGN.md` / `COMPONENTS.md` 等）；设计令牌历史上源自 `prototype/src/styles/tokens.css`，现随产物**内联进 `src/index.html`**。
- **版本权威源**：根 `package.json` 的 `version`（当前 **1.21.40**）。README 中/英徽章、CHANGELOG 顶部、各文档头注释须与之一致。

---

## 2. Frontmatter 契约（必填六字段）

`SKILL.md` 以 YAML frontmatter 开头，前 6 个为**契约字段**（顺序固定）：

| 顺序 | 字段 | 语义 | 约束 |
|---|---|---|---|
| 1 | `name` | 技能名（kebab-case） | 与目录名一致，唯一键 |
| 2 | `description` | 中文完整描述 | 默认展示语言，用 `\|-\` 块标量，禁双引号单行包裹 |
| 3 | `en_description` | 英文原文描述 | 处理技能时保留，与 `description` 中英共存 |
| 4 | `zh_displayName` | 中文一句话摘要 | 卡片标题 |
| 5 | `category` | 中文分类键 | **14 大稳定领域**之一（见 §2.1） |
| 6 | `en_category` | 英文分类名 | 与 `category` 对应（如 `品牌与设计`→`Brand & Design`） |

**字段顺序规范**：`name`→`description`→`en_description`→`zh_displayName`→`category`→`en_category`，其后为可选身份/来源/能力字段，最后为 `metadata` 嵌套块。未知字段追加在 `metadata` 之前。

**可选字段**（平台/工具元数据，不参与展示）：`version` / `compatibility` / `license` / `author` / `homepage` / `displayName` / `emoji` / `slug` / `keywords` / `argument-hint` / `effort` / `user-invocable` / `allowed-tools` / `disable-model-invocation` / `hooks` / `model` / `risk_level` / `acceptLicenseTerms` / `hidden` / `origin` / `last_modified` / `metadata`。

**禁止字段**：不得出现 `description_zh` / `description_en` 等冲突键；中文译文统一写 `description`，英文原文写 `en_description`。

**校验现状（三层）**：
- `tools/validate-skills.mjs`：**校验源 `skills/*/SKILL.md` frontmatter**。硬失败（exit 1）= 缺 `name`/`description`、`name≠目录名`、`category` 非法；软警告（exit 0）= 缺 `en_description`/`zh_displayName`/`category`/`en_category`。CI `validate` job 调用。
- `tools/check-skill-yaml.mjs`（Bun，`npm run validate:yaml`）：**以真实 YAML 解析器解析 frontmatter**并校验六字段齐备、`name`==目录名、`category` 属于 §2.1、`en_category` 与 `category` 匹配、文件为 LF。用于兜住宽松行解析发现不了的破坏（孤立缩进块、双引号标量过度转义、plain scalar 顶格续行等）——这类破坏会让标准 YAML 解析器（skills 平台 / IDE 插件）直接加载失败。CI `validate` job 调用。
- `tools/lib/skills-data.test.mjs`：**校验 `data/skills-data.json`**（字段完整性 / `name` 唯一 / `githubDir` 一致 / `total` == 可见数）。二者互补，SKILL.md 与 data 均有自动校验覆盖。

### 2.1 14 大领域（稳定分类键）

分类键契约固化于 [CONTRIBUTING.md](../.github/CONTRIBUTING.md)；运行数据固化于 `src/index.html` 内联数据（`categories` / `categoryEn`，由 `npm run sync:data` 从 `skills[].category` 派生注入）。**权威数据口径：61 条技能 / 60 可见；内联分类键 12 个、可见分类 11 个（「自动化与集成」仅含隐藏技能 `agent-browser`）**；「文档与内容」「桌面与客户端」暂无技能。历史上由 `tools/lib/taxonomy.mjs` 维护，该文件**已移除**。未知分类会被归为末位「其他」类（**属违规，须为零**）。

| 中文键 | 英文 |
|---|---|
| 品牌与设计 | Brand & Design |
| 文档与内容 | Docs & Content |
| 数据分析与可视化 | Data Analysis & Visualization |
| 前端开发 | Frontend Dev |
| 后端与平台 | Backend & Platform |
| 移动端开发 | Mobile Dev |
| WordPress 与 CMS | WordPress & CMS |
| 工程实践与质量 | Engineering Practice & Quality |
| 文件与格式处理 | File & Format Handling |
| 自动化与集成 | Automation & Integration |
| AI 与智能体 | AI & Agents |
| 音视频与多媒体 | Media & Multimedia |
| 桌面与客户端 | Desktop & Client |
| 安全 | Security |

---

## 3. 数据契约（提交态）

> ⚠️ `data/*.json` **不是构建产物**，而是**提交进 git、手工维护**的数据源。`npm run build` **不触碰 `data/`**（见 §4）。

由 `skills/*/SKILL.md` 解析生成的历史流程（`build-skills-data.mjs`）**已移除**，当前**无脚本**从 `SKILL.md` 反向生成 `data/skills-data.json`（属已确认的设计取舍：数据由外部 skills-manager 基于 §2 六字段 frontmatter 生成并手工提交）。当前两份核心数据：

- `data/skills-data.json`：稳定技能元数据（顶层仅 `total` / `skills[]`；`categories` / `categoryEn` 为内联数据派生键，**不落盘**），**权威源**。
- `data/skills-metrics.json`：派生指标，以 `name` 为 key 的 map；`size`（技能目录字节总和）/ `files`（文件数）/ `popularity`（其它技能描述提及次数）**一律按磁盘实算**生成，禁止手填——`npm run sync:metrics` 写入、`npm run check:metrics` 校验（CI 亦执行）。v1.21.0 已纠正 75 条历史快照失真（如 `canvas-design` 曾记 404 字节 / 1 文件，实为 5,553,917 字节 / 83 文件）。

三者关系：`data/skills-data.json` 为唯一权威源；`npm run sync:data` 单向派生 ①`src/index.html` 内联 `window.SKILLS_DATA`（前端唯一读取源，不 `fetch` data json）、②`public/data/skills-data.json` 静态发布副本（保证 `/data/skills-data.json` 在 `out/` 中可达）、③`server/skill-names.json` 与 `edge-worker.js` 内联白名单；历史并行快照 `live_page.html` **已从仓库移除**（见 §8.3）。一致性由 `tools/lib/data-sync.test.mjs` 断言。

**繁体字段派生（v1.21.20）**：`tw` / `twDescription` 不手工维护，由 `npm run sync:tw`（`scripts/sync-tw.mjs`，OpenCC `s2twp` 简体→繁体·台湾正体）从 `zh` / `description` 幂等派生；`npm run check:tw` 在 CI 校验派生结果与简中源一致，手工改动简中而未重跑即失败。

### 3.1 技能条目（SkillEntry）

```ts
type SkillEntry = {
  name: string;            // 目录名（kebab-case），唯一键
  category: string;        // 中文分类名（稳定键）
  enCategory: string;      // 英文分类名（en_category）
  zh: string;              // 中文一句话摘要（zh_displayName，简体）
  tw: string;              // 繁体一句话摘要（v1.21.20 派生：OpenCC s2twp，`npm run sync:tw`）
  description: string;     // 中文完整描述（默认展示语言，简体）
  twDescription: string;   // 繁体完整描述（v1.21.20 派生，`npm run check:tw` 校验一致性）
  enDescription: string;   // 英文原文描述（en_description）
  allowedTools: string[];  // allowed-tools（无则 []）
  hidden: boolean;         // 是否隐藏（hidden:true）
  source?: string;         // 可选，上游 owner/repo（溯源）
  homepage?: string;       // 可选，来源网址
  installCommand: string;  // 恒定派生：npx skills add sutchan/Agent-Skills-Hub/skills/<name>
  githubDir: string;       // 恒定派生：skills/<name>
  tags?: string[];         // 功能标签（卡片第二组筛选）
};
```

### 3.2 派生指标（SkillMetrics）

`data/skills-metrics.json` 顶层结构为 `{ skills: Record<string, SkillMetrics> }`（以技能 `name` 为 key 的 map 位于 `skills` 字段下，由 `scripts/sync-metrics.mjs` 按磁盘实算生成）：

```ts
type SkillsMetricsData = {
  skills: Record<string, SkillMetrics>;
};

type SkillMetrics = {
  name: string;            // 技能名（kebab-case）
  popularity: number;      // 被其他技能 description / enDescription 提及次数
  size: number;            // 目录总字节数
  files: number;           // 文件数（递归）
  stars?: number;          // GitHub 星标（定期抓取）
  firstSeen?: string;      // 首次收录日期
  skillVersion?: string;   // 技能版本
};
```

### 3.3 顶层结构（SkillsData，即内联 `window.SKILLS_DATA`）

> 注：`categories` / `categoryEn` 仅存在于**内联数据**（由 `npm run sync:data` 派生注入）；`data/skills-data.json` 文件本身只有 `total` + `skills` 两个顶层键。

```ts
type SkillsData = {
  total: number;                     // 过滤 hidden 后的可见技能数（动态统计，非硬编码）
  categories: string[];              // 去重中文分类名（由 skills[].category 推导，不存 count）
  categoryEn: Record<string,string>; // 中文→英文映射（英文态 chip/展示）
  skills: SkillEntry[];
};
```

### 3.4 一致性规则

- `category` 必须是 **14 大稳定中文分类键**之一；权威数据口径为 **61 条技能 / 60 可见；内联分类键 12 个、可见分类 11 个（「自动化与集成」仅含隐藏技能 `agent-browser`）**；`en_category` 为对应英文名；未知分类归「其他」类（须为零）。
- **中英共存**：每技能同时提供中文 `description` 与英文 `en_description`。
- **改技能展示的同步流程**：① 手工编辑 `data/skills-data.json`（+ 需要时 `skills-metrics.json`）；② 运行 `npm run sync:data` **自动**重建 `src/index.html` 内联 `window.SKILLS_DATA`。
- **`skills-votes.json` 已删除**（v1.16.18 结构清理）：历史上为空 `{}` 且无写入方，已从仓库移除；投票/收藏真源为本地 `data/kv-store.json`（运行时生成、已停止 git 跟踪）/ 生产 Vercel Blob（`kv-store.json` 对象，v1.16.25 起）。`src/index.html` 中 `a.download = "skills-votes.json"` 仅为导出文件名，与已删文件无关。
- **数据型数字**：README/应用内技能总数与领域表计数须以 `data/skills-data.json` 实算，**禁止手填**。

---

## 4. 构建与部署

- **本地**：`npm run dev` / `npm run start` = `node server.js`（Express，默认 `http://localhost:3000`），`GET /` 返回 `src/index.html`，并提供 `/api/votes`、`/api/favorites`。
- **构建**：`npm run build` = `npm run sync:data`（内联数据 + SEO/GEO 资产 + `server/skill-names.json`）→ `node scripts/build-static.mjs`（清空并复制 `public/` 到 `out/`）→ `node scripts/inject-ga.mjs`（写出 `out/index.html`）。**v1.21.0 起移除 Next.js**：站点为纯静态产物，无框架运行时、无 `.next` 中间目录，构建链跨平台一致（无 Unix 专用语法），源文件缺失时硬失败。`inject-ga.mjs` 一次性替换 `__GA_MEASUREMENT_ID__`（环境变量，缺省回退 `G-WQDDVB14PF`）、`__APP_VERSION__`、`__BUILD_ID__`。真实可部署物 = `src/index.html` + `public/` + `data/` + `skills/` + `out/`。
- **Vercel 静态发布 + Serverless API（v1.21.0 契约）**：`vercel.json` 固定 `framework: null`（纯静态发布，禁用框架检测）/ `buildCommand: "npm run build"` / `outputDirectory: "out"`。构建链为 `sync:data → build-static → inject-ga`。**项目设置优先级高于仓库配置**：Vercel 控制台需把 Framework Preset 设为 Other / Static，Output Directory 设为 `out` 或清空；`GA_MEASUREMENT_ID` 由环境变量注入，缺省回退。Vercel 发布静态产物 `out/`，并自动识别仓库根 `api/` 目录为 Serverless Functions：`api/votes.js`、`api/favorites.js` 提供 `/api/*` 投票收藏，存储走 Vercel Blob（`BLOB_READ_WRITE_TOKEN`）。
- **EdgeOne Pages 静态发布（v1.21.1 契约，v1.21.19 起降级为回退方案）**：仓库根 `edgeone.json` 声明 `buildCommand: "npm run build"` 与 `outputDirectory: "out"`（顶层字段，**覆盖控制台默认行为**），避免平台沿用旧框架预设在构建后去 `lstat .next` 而报 `ENOENT` / CLI exit 18（v1.21.1 实际故障）。纯静态站点**无需 `framework` 字段**（官方 `edgeone.json` 文档未收录该键）；`nodeVersion` 也不固定，使用平台预装版本。注意与 `edgeone.config.json` 区分：后者只配置边缘函数的路由（`*/api/*` → `edge-worker.js`）与 KV 绑定（`ASH_KV`），不参与静态产物收集。
- **SEO / GEO**：`public/` 为抓取层唯一发布入口，含 `robots.txt`（允许公开内容、`Disallow: /api/`、`Sitemap` 指令）、`sitemap.xml`（首页 + 独立关于页；hash 深链复用同一首页 HTML，列入即重复内容）、`llms.txt`（生成式引擎摘要，含关于页入口）、`llms-full.txt`（全部可见技能可读清单）、`about.html`（独立关于页，见下）、`data/skills-data.json`（权威数据的只读发布副本，保证 `/data/skills-data.json` 在 `out/` 中可达）。`src/index.html` 仅 `SEO-JSONLD:BEGIN/END` 之间为生成区：首页 head 的 `WebSite`/`CollectionPage`/`SoftwareApplication` 三类 JSON-LD；**首页不再展示任何关于区块**（无 `SEO-DIRECTORY` 生成区、无 `#site-directory`）。全部关于引导、7 条 FAQ 与数据入口由独立关于页 `public/about.html` 承载，由 `scripts/seo/render-about.mjs` 生成、自包含静态 HTML，承载 `AboutPage`/`FAQPage` JSON-LD（正文复用 `render-page.mjs` 的 `renderAboutBody()`，数字同样实算）；页面不展示技能索引；结构化数据与可见正文同页。本地 `GET /about` 301 到 `/about.html`（`server/pages.js`），静态部署由 `public/` → `out/` 直接发布。生成逻辑在 `scripts/seo/{facts,render-assets,render-page,render-about}.mjs` 与 `scripts/sync-seo-assets.mjs`，数量/分类/描述**一律从 `data/skills-data.json` 实算**，写入幂等；`npm run sync:seo` 手动触发，`sync:data` 与 `build` 自动触发。首页 head 为单一 `<h1>`、各页 canonical 指向自身绝对 URL；三语共用一 URL，不添加 `hreflang` 自引用，语言由 `og:locale` + `documentElement.lang` 表达。
- **生产 API（v1.16.25 起 Vercel Blob）**：`api/votes.js` / `api/favorites.js`（Vercel Serverless Functions）实现投票/收藏，存储为 Vercel Blob 私有对象 `kv-store.json`（`{ votes: {<name>:{up}}, favorites: {<name>:true} }`）；`server/blob-store.js` 封装读写（生产 `VERCEL=1` 走 Blob，本地无 token 回退 `data/kv-store.json`），`server/kv-ops.js` 提供两端共用校验/计票。契约与前端 `/api/*` 保持一致。历史 `edge-worker.js` + EdgeOne Edge KV（`ASH_KV`，键 `vote:<name>`/`fav:<name>`）为旧生产方案，保留文件作回退参考但**不再是默认生产路径**；`vercel.json` 下 `/api/*` 由 Vercel Functions 提供。
- **三后端接口契约（v1.21.0 单一来源）**：投票/收藏存在三个后端实现（本地 Express `server/api.js`、Vercel Functions `api/*.js`、EdgeOne 边缘函数 `edge-worker.js`）。共享判定在 Express/Vercel 侧由 `server/api-contract.js` 提供（限流 → 存储可用性 → 白名单可用性 → JSON 解析 → 名称校验）；白名单不可用一律 **fail-closed 返回 503**（`STORE_UNAVAILABLE`），名称非法 400（`Invalid or missing skill name` / `Skill name not found in whitelist`），非法 JSON 400，限流 429（`RATE_LIMITED`）。`server/kv-ops.js` 的错误文案取自该模块常量；边缘函数无法 import，靠源码断言保证文案一致。**v1.21.30 起 429 响应体三端统一**：错误码与提示文案全部取自 `rateLimitedBody()`（`RATE_LIMITED` + 「请求过于频繁，请稍后再试」），Express 中间件与 `/api/upload` 同时写 `Retry-After: 60`；存储侧（Vercel Blob）自身限流不再占用 429，改判 **503 `STORE_UNAVAILABLE`**，使 429 只表示「客户端被限流」。三端限流**阈值**仍按部署形态不同（见下表），属有意差异。
- **权限矩阵（三端读写范围与降级，v1.21.21 起成文）**：

  | 维度 | 本地 Express（`server/`） | Vercel Functions（`api/`） | EdgeOne 边缘函数（回退） |
  |---|---|---|---|
  | 存储 | `data/kv-store.json`（`writeJsonAtomic` 原子写） | Vercel Blob 私有对象 `kv-store.json` | Edge KV `ASH_KV`（`vote:<name>` / `fav:<name>`） |
  | 写权限来源 | 本地进程文件系统 | `BLOB_READ_WRITE_TOKEN`（平台环境变量） | 平台 KV 命名空间绑定 |
  | 限流阈值 | 120 次/分/IP（`server/ratelimit.js`） | 30 次/分/IP（`API_RATE_LIMIT` 可覆盖，`server/api-ratelimit.js`） | 30 次/分/IP（`API_RATE_LIMIT`） |
  | 客户端 IP 判定 | 直连 socket；仅平台签名可验时取头（`server/client-ip.js`） | 平台注入头，`trust proxy` 关闭 | 平台注入头 |
  | 存储不可用 | 落盘失败记 warn，内存态继续服务 | 503 `STORE_UNAVAILABLE`（fail-closed，绝不退化为无校验写） | 503（fail-closed） |
  | 白名单 | `server/skill-names.json` → 数据文件回退 → 空即停写 | 同左（随 Function 打包） | 内联 `SKILL_NAMES_INLINE` |
  | 日志 | `server/log.js` 结构化单行 JSON | 同左（`api/*.js` 复用同一模块） | 平台 console 文本（未统一，历史回退） |

- **结构化日志（v1.21.21 落地，§5.1）**：`server/log.js` 统一出口——单行 JSON `{time,level,event,requestId,...}`，`requestLogger()` 注入 `req.requestId` 并回写 `X-Request-Id`，仅记录 `/api` 前缀或 ≥400 的响应（避免静态资源刷屏）；**日志落盘与聚合（v1.21.34）**：设置 `LOG_FILE` 时同一行追加写入 NDJSON；`npm run report:logs -- <文件>` 输出 5xx 比率/429 次数/p50/p95/热门事件与路径，`report:logs:gate` 按错误率 <1%、p95 ≤300ms 判定（429 不计入错误率分母），落盘失败只提示一次不影响请求；`safeFields()` 对 `token|cookie|authorization|password|secret|api_key` 类键一律写 `[redacted]`，字符串超 300 字符截断，不写堆栈与用户 PII；`errorFields()` 只取 `errorName`/`errorMessage`。本地 Express 与 Vercel Functions 共用，边缘函数（回退）不接入。日志消费者为平台日志（Vercel Runtime Logs），聚合/告警见 `docs/production-readiness.md` §5。
- **隐私与数据边界（v1.21.22 成文）**：站点无账号体系、无表单收集、不写 Cookie 级标识——投票/收藏的本地态存 `localStorage`（`ash-votes` / `ash-favorites`），云端仅存「技能名 → 计数/布尔」聚合值（Blob `kv-store.json` / Edge KV），**不含 IP、UA、用户 ID 等 PII**；GA4 仅在构建期注入 `GA_MEASUREMENT_ID` 后做页面级匿名统计（用途：访问量与页面行为，不含个人身份），可用浏览器 Do Not Track / 广告拦截器阻断；`server/log.js` 强制 `token|cookie|authorization|password|secret|api_key` 脱敏、值截断，不写请求体与堆栈。许可：全仓代码与文档 **MIT**（见 `LICENSE`）；`skills/` 内技能正文沿用各自上游来源的许可证与出处标注，收录时以 `SKILL.md` 正文/`references/` 标注为准，不擅自改写许可条款。
- **技能名白名单（三端一致）**：白名单来源优先级 `server/skill-names.json`（构建期生成，随 Serverless Function 打包）→ `data/skills-data.json`（本地回退）→ 空（写接口停用）。边缘函数内联同一名单（`edge-worker.js` 的 `SKILL_NAMES_INLINE`，由 `scripts/sync-inline-data.mjs` 生成），**白名单为空即拒绝写入**，不再退化为「仅格式校验」。
- **CI/CD**（`.github/workflows/ci.yml`，**Bun + `bun.lock`** `--frozen-lockfile`）：串行流水线 `validate`（`tsc --noEmit` + `bun run test`（node --test tools/lib：data JSON + 三后端契约 + i18n 键位 + 数据链路）+ `tools/validate-skills.mjs` + `tools/check-skill-yaml.mjs` + `bun run check:metrics`（技能指标与磁盘实算一致）+ `npm run check:docs`（版本一致性 + 相对文档链接）+ `tools/check-inline-js.mjs`）→ `build`（生成 `out/`、校验产物（版本注入 + 占位符残留）、上传构件）→ `e2e`（Playwright，`webServer` = `node server.js`，跑 `e2e/` 套件；随后 `npm run check:perf` 性能门禁——FCP ≤1.5s / LCP ≤2.5s / CLS ≤0.1 / API p95 ≤300ms，超阈值即失败）→ `deploy`（`vercel pull` → `vercel build` → `vercel deploy --prebuilt` 到 Vercel，绑定 GitHub Environment `production`/`preview`，随后健康检查 `/`、`/llms.txt`、`/data/skills-data.json`、`/api/votes`、`/api/favorites`；v1.21.31 起部署前用 REST 记录线上基线，健康检查失败会自动 `vercel promote` 回上一个生产部署并复检，仍判 job 失败故不发版）→ `rollback`（仅 `workflow_dispatch` 且 `action=rollback` 时执行：`vercel promote` 指定历史部署回到生产，见 [`runbook-rollback.md`](runbook-rollback.md)）→ `notify`（`if: failure()`：Step Summary + PR/Commit 留言，配置 `ALERT_WEBHOOK_URL` 时额外推送 Slack / 飞书 / 企业微信 / 通用 JSON 机器人）→ `release`（`refs/tags/v*` 或 main 分支触发，抽 CHANGELOG 发行说明，附 `data/*.json`）。
- **每日健康检查（v1.21.35）**：`.github/workflows/healthcheck.yml` 每日 01:00 UTC（北京 09:00）由 `schedule` 触发，也可 `workflow_dispatch` 手动指定 `target`；目标取 `vars.PRODUCTION_URL`，探测首页 / `llms.txt` / `data/skills-data.json`（GET 200）与 `/api/votes`、`/api/favorites`（OPTIONS 204、GET 200），失败推 `ALERT_WEBHOOK_URL` 并判 job 失败；未配变量则跳过。\n- **发版（v1.16.18 起自动，规范：所有工作流全绿后自动发布 Releases）**：bump `package.json` version → 更新 `CHANGELOG.md` → push main；`validate`/`build`/`e2e`/`deploy` 全部通过后，`release` job 幂等检查 `v{version}` Release——不存在则经 GitHub API 自动创建注解 tag（基于本次 HEAD，与部署同一提交）并发布；已存在则跳过（版本未 bump 的普通 push 不重复发版）。手动补发路径：`npm run tag` + 推送 `v*` tag。

---

## 5. 应用（`src/index.html`）交互（已落地）

自包含静态单页（原生 JS、无框架运行时）。完整视觉/组件规范以 `prototype/DESIGN.md` / `prototype/COMPONENTS.md` 为准，交互要点：

- **搜索**：前端关键词匹配 `name` / `zh` / `tw` / `description` / `twDescription`（v1.21.20 起繁体字段一并入检索串，繁体关键词可直接命中），支持中文子序列模糊匹配与 `scoreSkill` 加权（名称/中文名 > 标签 > 分类 > 描述），查询态按相关性降序。
- **分类筛选**：分类 chip **单选**（同一时刻至多一个分类；点「全部」或再次点击当前项即复位为空）。
- **标签筛选**：功能标签 chip **多选**（OR），与分类以 AND 交叉过滤；空结果页提供热门标签一键直达。
- **分页**：`PAGE_SIZE=36` 数字翻页（覆盖全部技能）。
- **视图**：`grid` / `list` 仅改布局，不影响过滤。
- **详情弹窗**：语义化 `id` + `aria-modal` + `aria-labelledby`，展示中英描述、分类、allowedTools、安装命令/复制、相关技能；含焦点陷阱、ESC 关闭、背景滚动锁定、`prefers-reduced-motion` 适配。
- **投票 / 收藏**：`localStorage`（`ash-votes` / `ash-favorites`）+ `initCloudSync()` 与 `/api/votes`、`/api/favorites` 云同步；赞为累加制 + 独立撤销，无「踩」。
- **语义化 id**：主要容器/弹窗均加 kebab-case 语义化 `id` 与 ARIA 属性（便于调试/无障碍/e2e 定位）。**v1.16.19 全量迁移**：应用与原型中历史的 92 个 camelCase id（如 `searchInput` / `siteFooter`）统一为 kebab-case（`search-input` / `site-footer`），动态前缀（`tag-chip-*` / `cat-slice-*` / `cat-legend-*`）同步；CSS 选择器、`$("#…")`、`getElementById()`、ARIA 关联、e2e 选择器与三份原型 HTML 一次性对齐。详情标题 `id="detail-title"` 只声明一次，消除互斥模板中的重复 id；历史 `data-alias` 双 id 语义已移除。
- **三语界面（v1.16.17）**：语言优先级 = 简体中文 `zh`（默认）> 繁体中文 `tw` > 英语 `en`；`SUPPORTED` / 回退链（tw、en 缺词回退 zh）/ 顶栏三语循环 / 设置面板三选项 / `loadEnum(LS_LANG, …)` 枚举校验均已落地。`html lang` 映射为 `zh` / `zh-Hant` / `en`；静态文案用 `.zh`/`.tw`/`.en` + `data-i18n` 三节点互斥显隐，图标提示另配 `data-tip-tw`。**数据级繁体化（v1.21.20 已落地）**：`data/skills-data.json` 的每条技能含 `tw` / `twDescription`（由 `npm run sync:tw` 派生），卡片标题/描述、详情标题/描述与相关技能名在 `tw` 态优先取繁体字段，缺省回退简中。

---

## 6. 分享功能（已落地）

技能详情点击「分享」复制**分析链接**（技能详情页 URL `skills/<name>/`）：

1. 剪贴板 = 链接 + 一条**随机**宣传文案（简中/繁中/英各 3 条，按当前语言随机取 1 条），二者以空行分隔，纯文本。
2. 文案统一定义于 `src/index.html` 内联 i18n 的 `share.promos`（zh/tw/en），不重复定义。
3. 链接构造：优先 `location.origin + 根 path + skills/<name>/`，离线回退相对路径。
4. 复制容错：`navigator.clipboard.writeText` → 降级 `execCommand('copy')` → 明确失败提示。
5. 反馈：轻量 toast（`role="status"` / `aria-live="polite"`，3 秒消失、可键盘关闭）；分享按钮带 `aria-label`。

---

## 7. 一致性红线（本仓库强制约束）

> 红线为**硬约束**，违反即导致数据/展示失真或破坏契约。

1. **技能内容权威**：技能正文/资源唯一真相在 `skills/<name>/`；展示数据 `data/*.json` 须手工维护（无 `SKILL.md` 自动生成脚本），但内联 `window.SKILLS_DATA` 可由 `npm run sync:data` 自动重建（见 §3.4）。
2. **无嵌套副本**：技能仅落 `skills/<name>/`，禁止 `skills/<x>/skills/<name>/` 之类嵌套。
3. **数据有效性**：展示须与磁盘一致；删除技能同步清理 `data/skills-data.json` 与 `src/index.html` 内联数据。
4. **展示页规范**：UI 须对齐 `prototype/DESIGN.md`（配色令牌、响应式、可访问性、品牌形象）。
5. **换行符**：`skills/**` 强制 LF（CRLF 红线，详见 CONTRIBUTING「文件换行符规范」）。
6. **版本 bump**：任何文件修改升最小版本号；仅被改文件的头注释版本号更新，**禁止全仓库批量刷写头注释**。
7. **数据型数字**：README/应用内技能总数与领域表计数须以 `data/skills-data.json` 实算，**禁止手填**。
8. **语义化 id**：应用主要容器加 kebab-case 语义化 `id`（见 §5）。
9. **提交信息**：遵循 `<type>: <描述>`（Conventional Commits，详见 CONTRIBUTING「提交规范」）。
10. **单文件应用例外**：源码 >200 行拆分规则**仅适用于可拆分代码**；`src/index.html` 为有意维持的内联单文件应用，豁免拆分，但新增逻辑须模块化、加语义化 id 与注释；`edge-worker.js` 因边缘函数必须单文件部署（无法 import），同样豁免行数上限，但仅作回退、不再演进功能。`tools/check-style.mjs` 对两处豁免做显式登记。
11. **三语词条齐全**：`translations.zh` / `translations.tw` / `translations.en` 键位必须一一对应；静态文案三类节点与 `data-tip-tw` 同步补齐；禁止以「回退 zh」作为繁体/英文态的交付结果（详见 §5）。

---

## 8. 已知技术债与不一致（诚实记录）

> 以下为当前真实存在、待后续迭代处理的问题；历史已修复项附于末尾备查。**改动相关区域前须先知悉**。

- **8.1 ~~Next 壳冗余~~（v1.21.0 已解决）**：`src/app/` 重定向存根、`next.config.mjs`、`next-env.d.ts` 与 `next`/`react`/`react-dom` 依赖已移除；站点直接由 `scripts/build-static.mjs` 生成 `out/`，无框架运行时与 `.next` 中间目录。
- **8.2 无 `SKILL.md`→`data` 生成器**：`data/skills-data.json` 由外部 skills-manager 基于 §2 六字段 frontmatter 生成并手工提交仓库；仓库内不保留反向生成脚本，**属已确认设计取舍**（非 bug）。新增/修改技能须先满足 §2 契约（`validate-skills.mjs` 软门禁提示缺失字段），再经 skills-manager 落 `data/`。注意与 §3 的 `skills-metrics.json` 区分：后者**有**脚本（`npm run sync:metrics`）按磁盘实算生成，不依赖 skills-manager。
- **8.3 `live_page.html`（已失效）**：该并行快照文件已从仓库移除，本条仅存档；`npm run sync:data` 现只更新 `src/index.html`（唯一站点本体）、`public/data/skills-data.json`（发布副本）与两处白名单清单，若未来恢复快照文件需重新评估同步策略。
- **8.4 过期引用残留（v1.16.18 部分清理）**：`src/index.html` 头注释与 og 注释、`.gitignore` 幽灵规则已清理；历史 CHANGELOG 中旧双轨版本号（1.20.x / 2026-08 的 1.16.x 与现行体系重名）仅存档不动。
- **8.5 边缘产物部署保证**：`edge-worker.js` / `edgeone.config.json` 在仓库根，构建脚本不把它们纳入 `out/`（EdgeOne 侧按平台约定单独部署）；其随 EdgeOne 部署的保证未在流水线中明确，待确认。v1.21.0 起该文件改为内联技能名白名单 + fail-closed（当前 v1.21.18 为 61 个技能名，由 `npm run sync:data` 派生），**若启用需在控制台粘贴最新文件**（生产主路径为 Vercel Functions + Blob，边缘方案仅作回退参考）。
- **8.6 投票/收藏未引入内存缓存（有意取舍）**：`server/blob-store.js` 每次写请求走「读-改-写」全量覆盖，理论上可加内存缓存降低 Blob 读放大；但 Vercel Blob 无原子自增，缓存会让并发写互相覆盖、造成计数丢失（数据正确性优先于读性能），故**保持无缓存**。当前写入量级（展示型投票/收藏）下该取舍可接受；若未来写入量显著上升，需改用支持原子自增的存储而非加缓存。

**历史已修复（记录备查，勿再标为问题）**：
- **v1.21.0 六维诊断整改**：① 数据链路单一源（`public/data` 发布副本与白名单改由脚本生成，新增 `tools/lib/data-sync.test.mjs`）；② 三后端接口契约统一到 `server/api-contract.js`（含 fail-closed 503 与统一文案，新增 `tools/lib/api-contract.test.mjs`）；③ 边缘函数内联精确白名单并 fail-closed；④ 修复「复制安装命令」按钮从未绑定监听的缺陷，详情弹窗改为一次性事件委托；⑤ `.card` 增加 `content-visibility` 离屏渲染优化；⑥ 语言常量去重（统一 `I18N.supported`）+ 三语键位门禁（`tools/lib/i18n-parity.test.mjs`）；⑦ 技能指标按磁盘实算（`scripts/sync-metrics.mjs`，纠正 75 条失真快照）；⑧ 数据层 13 处描述残留引号清理；⑨ CI 增加 `check:metrics` 与构建产物校验。
- **v1.16.19 代码审查**：① 工作区配置中的明文 IDE accessToken 移除并脱敏后重新纳入版本控制；② `edge-worker.js` 回源失败补 502 兜底、GET /api/votes 改并行 KV 读取、兼容 KV list 两种返回形态；③ `server/store.js` 增加退出前强制落盘（防最后 100ms 投票/收藏丢失），`server/pages.js` 首页注入结果按 mtime 缓存；④ 详情外链加 http/https 协议白名单，复制降级路径按 `execCommand` 真实结果反馈；⑤ id 全量 kebab-case 化并消除重复 id；⑥ `prototype/template.html` 从残留占位符模板重写为 DOM 结构契约，三份原型的 favicon 引用与页脚结构对齐实现。
- 内联数据漂移（161→167）：v1.16.0 起 `npm run sync:data` 从 `data/skills-data.json` 重建内联 `window.SKILLS_DATA`，meta/内联 `total`/data 三处实算一致。
- 限流在生产反代下误伤全站：server 增加 `trust proxy` + `X-Forwarded-For` 取真实 IP。
- SPA 深链与未知 API 返回不当内容：`/api` JSON 404、全局错误兜底、非 `/api` SPA 回退（返回首页并注入 GA ID）。
- `server.js` 拆分：`server/` 模块化（v1.16.2），解决单文件 >200 行问题。
- `bun.lock` 提交（v1.16.1），CI `--frozen-lockfile` 可复现。
- `validate-skills.mjs` 恢复（v1.16.x），SKILL.md 源 frontmatter 重获自动校验。
- `e2e/` 补齐（`smoke.spec.ts`）并接入 CI `e2e` job，不再空跑。
- CI 部署目录由 `.next` 修正为 `out/`（纯静态导出产物）。

---

## 9. 演进方式

- 任何对已落地能力的修改，先在 [tasks.md](tasks.md) 登记任务（参考 [AGENTS.md](AGENTS.md)），完成后将任务状态更新为「已完成」并归档至 `docs/tasks-done.md`。
- 本 spec 仅在能力真正落地/移除时更新，保持「当前真相」语义；§8 技术债随修复进度收敛。

---

## 10. 外部技能生态参考（skills.sh）

本仓库并非封闭孤岛——业界存在开放的 **Agent Skills 生态系统 [skills.sh](https://www.skills.sh)**（由 Vercel 出品、技能开源在 GitHub），可作为**选品参考、能力对标与补充来源**。

- **生态概况**：开放的 Agent 技能目录，通过 CLI `npx skills add <owner/repo>` 一键安装增强代理的程序性知识。
- **程序化访问**：橱窗 API `https://skills.sh/api/v1/`（需 Vercel OIDC Token，600 请求/分钟）；**真实数据源是 GitHub 仓库**（`npx skills` CLI 不依赖 skills.sh API，公开仓库免 token 直连 GitHub）。
- **导入**：历史上由 `tools/import-from-github.mjs` 免 token 批量导入，该脚本**已移除**；当前新增/导入为**手工**流程（补 `zh_displayName`/`category`/`en_category`/`en_description` 并译 `description` 为中文）。
- **与本仓库的关系**：仅作选品/对标参考；本仓库自有 14 大稳定分类体系（见 §2.1），不照搬 skills.sh 的 Topics；凡源自生态上游的技能建议在 frontmatter 标注 `source: <owner/repo>` 便于溯源。
