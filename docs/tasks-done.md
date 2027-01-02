# 任务清单（已完成归档）— Agent Skills Hub

> 路径：`docs/tasks-done.md` · 版本：1.21.63
> 本文件归档已完成的迭代任务。进行中 / 待处理的任务见 `docs/tasks.md`。
> 归档时间：2027-01-02（截至 v1.21.63，迭代一至八十七）。

---

## 迭代一：修复 CI 验证失败（已完成）

**问题来源**：commit `998370c` (chore: 批量更新技能配置与文档) 覆盖了 111 个 SKILL.md 文件的 frontmatter，删除了 4 个必填字段（`en_description` / `zh_displayName` / `category` / `en_category`），且将中文 `description` 替换为英文原文。导致 CI 校验失败。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 运行 `node tools/validate-skills.mjs` 确认错误范围 | P0 | ✅ 已完成 | 初检 125 个技能有 471+ 错误 |
| 2 | 编写 git 历史恢复脚本 `tools/_fix-from-history.mjs` | P0 | ✅ 已完成 | 从 `998370c~1` 提取完整 frontmatter，合并到当前版本 |
| 3 | 从 git 历史恢复 113 个技能的 frontmatter 字段 | P0 | ✅ 已完成 | 113/125 技能被修复；12 个跳过（历史版本也不完整或文件不存在） |
| 4 | 编写手动补全脚本 `tools/_fix-remaining.mjs` 处理 26 个遗留技能 | P0 | ✅ 已完成 | 预置映射表补全所有缺失字段；24/26 修复，2 个目录不存在 |
| 5 | 修复 `ai-image-generation` 契约字段顺序问题 | P1 | ✅ 已完成 | description ↔ en_description 位置交换 |
| 6 | 运行验证脚本确认 `validate-skills.mjs` 通过 | P0 | ✅ 已完成 | 当时 169 个技能全部规范；**2026-10-04 现状 170 个**（见迭代三） |
| 7 | 重建 `data/skills-data.json` + `data/skills-metrics.json` + `prototype/prototype.html` | P0 | ✅ 已完成 | npm run build（Next.js 因 Windows EPERM 失败，属环境限制） |
| 8 | 运行单元测试 `node --test tools/lib/*.test.mjs` | P1 | ✅ 已完成 | 13/13 pass ✅ |
| 9 | 清理临时脚本 `tools/_fix-from-history.mjs` / `tools/_fix-remaining.mjs` | P2 | ✅ 已完成 | 修复完成后已删除 |
| 10 | 提交变更（convention: `fix: restore 125 skills frontmatter fields broken by 998370c`）| P0 | ✅ 已完成 | 修复链已提交（HEAD `631ba62`）；暂存区 130 files 已落库 |

---

## 迭代二：文档与记忆重组（v1.14.58，已完成）

**目的**：统一四份规范文档结构与术语、确立 `docs/spec.md` 为 frontmatter/数据/红线的唯一权威源、优化项目记忆文档；删除重复/过时/矛盾内容。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | bump 版本 1.14.57 → 1.14.58（package.json / README 中英文徽章 / CHANGELOG） | P1 | ✅ 已完成 | 纯文档重组，patch 升级 |
| 2 | 重写 `docs/spec.md` 为权威契约源 | P0 | ✅ 已完成 | 去 `v1.20.x` 矛盾注记；补 12 条一致性红线；frontmatter 六字段表 + 14 类映射 + SkillEntry/SkillMetrics/SkillsData 类型 |
| 3 | 重写 `docs/project.md`（仅仓库约定 + 术语表） | P1 | ✅ 已完成 | 删除与 spec 重复的数据结构/交互/分享段，改为引用 |
| 4 | 重写 `docs/AGENTS.md`（AI 协作指引） | P1 | ✅ 已完成 | 去 OpenSpec 标题；修角色契约矛盾 |
| 5 | 重写 `.github/CONTRIBUTING.md`（贡献指南） | P1 | ✅ 已完成 | 修正工作分支 `dev`→`main`；与 spec 去重 |
| 6 | 优化 `.codebuddy/memory/MEMORY.md` | P1 | ✅ 已完成 | 主题归类；标注时效/可信度 |
| 7 | 清理 2 条失效全局记忆（55 技能/5 类、204 vs 200） | P2 | ✅ 已完成 | 与当前 169/14 矛盾，已删除 |
| 8 | 追加 daily 记录（2026-10-01.md） | P2 | ✅ 已完成 | 记录重组决策与结论 |

> 文档分工：spec.md=权威契约；project.md=仓库约定；AGENTS.md=AI 协作；CONTRIBUTING.md=贡献操作。四文档互为引用、冲突以 spec.md 为准；仓库不使用 OpenSpec CLI，变更经本 tasks.md 跟踪。

---

## 迭代三：修复重复导入技能 + 构建验证（2026-10-04，已完成）

**触发**：2026-10-04 复跑 `validate-skills` 发现新的 P0 契约违规——新增的 `skills/ai-image-generation-2/` 是重复导入且 frontmatter 不合规，会触发 ci.yml `validate-skills` 硬门禁阻断。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 复验 `validate-skills.mjs`，定位契约违规 | P0 | ✅ 已完成 | `ai-image-generation-2/SKILL.md` 共 5 个问题：缺 4 字段且 `name` 与目录名不一致 |
| 2 | 判定该技能为重复导入 | P0 | ✅ 已完成 | 两目录均仅含 `SKILL.md`，正文完全一致，仅 frontmatter 不同 |
| 3 | 删除重复技能目录 `skills/ai-image-generation-2/` | P0 | ✅ 已完成 | 按仓库去重约定删除 |
| 4 | 复验契约通过 | P0 | ✅ 已完成 | `✅ skills 校验通过：170 个技能 frontmatter 规范` |
| 5 | 运行完整 `npm run build` 验证 | P3 | ✅ 已完成 | `✓ Compiled successfully`；类型检查通过；`Generating static pages (173/173)` |
| 6 | 重建数据 / 原型产物 | P1 | ✅ 已完成 | `Wrote 170 skills across 14 categories`；`skills-metrics.json` 更新 |
| 7 | 版本 bump 1.14.61 → **1.14.73** | P1 | ✅ 已完成 | 全量扫描 CHANGELOG 后确认 1.14.x 已推进至 1.14.72，故取 1.14.73 |
| 8 | 同步本次进度到 tasks.md | P2 | ✅ 已完成 | 时间戳 2026-10-04 |

---

## 迭代四：frontmatter 契约字段批量回填 + 版本同步至 v1.14.74（2026-10-07，已完成）

**触发**：技能 frontmatter 普遍缺 `en_description` / `zh_displayName` / `category` / `en_category` 等契约必填字段（上游导入遗留），且版本号需统一至 1.14.74。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 以 git 历史中文权威源 `71e5f23^` 为基准，批量回填 170 个 `skills/*/SKILL.md` 五字段 | P0 | ✅ 已完成 | 外部 skills-manager 自动提交 `ab00264`；`validate-skills` → 170 技能全规范 |
| 2 | 重建 `data/skills-data.json`（170 / 14 类）、`data/skills-metrics.json` 与 `prototype/prototype.html` | P0 | ✅ 已完成 | `ab00264` |
| 3 | 同步 `app/globals.css` 与 token css | P1 | ✅ 已完成 | `ab00264` |
| 4 | 文档版本同步至 v1.14.74（package.json / README 徽章 / CHANGELOG / 各文档头注释） | P1 | ✅ 已完成 | 全局 1.14.74 已由外部统一 |
| 5 | 重建原型 `prototype.html` 注入版本 1.14.74 | P2 | ✅ 已完成 | 对齐全局版本 |
| 6 | 核对 README 中/英分类计数表与 `data` 实算分布一致 | P2 | ✅ 已完成 | 修正「自动化与集成」误写 6→5 |
| 7 | 更新本 tasks.md 记录迭代四 | P2 | ✅ 已完成 | 时间戳 2026-10-07 |

> 注：本次「更新原型及相关文档」由用户于 2026-10-07 发起；批量回填 / 数据重建 / 文档版本同步的主体由外部 skills-manager 自动提交（`ab00264`），本迭代收口原型版本注入与文档计数核对。

---

## 迭代五：点赞与收藏边缘存储集成规划（Tencent Cloud EdgeOne / EO Makers，已完成）

**目的**：为点赞与收藏功能规划基于腾讯云 EdgeOne / EO Makers 平台的边缘存储架构（Edge KV + Edge Functions）。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 在 `docs/project.md` 规划 EdgeOne / EO Makers 边缘存储架构 | P1 | ✅ 已完成 | 确立点赞全局 KV 计数与收藏双模（localStorage + Edge KV） |
| 2 | 在 `docs/tasks.md` 登记点赞与收藏边缘存储开发与实施任务 | P1 | ✅ 已完成 | 本任务 |
| 3 | 编写 EdgeOne 边缘函数接口（`/api/votes`、`/api/favorites`）与 Edge KV 模拟存储逻辑 | P2 | ✅ 已完成 | 已在 `server.js` 实现，通过 `data/kv-store.json` 模拟 Edge KV |
| 4 | 扩展前端客户端收藏与点赞逻辑，双向同步对接 EO Makers 边缘云端存储 | P2 | ✅ 已完成 | 已实现 localStorage 缓存 + 异步云端 API 双向同步 |
| 5 | 为技能卡片添加键盘快捷键（按 'f' 键）快速收藏当前选中的技能 | P2 | ✅ 已完成 | 支持双语 Toast 提示与分析埋点 |

---

## 迭代六（已完成项）：架构解耦、交互性能与健壮性完善

**目的**：针对诊断出的四大维度问题制定落地工程方案。以下为已完成的子任务；#4–#8 待处理项见 `docs/tasks.md`。

| # | 任务 | 优先级 | 状态 | 备注与实施路径 |
|---|------|--------|------|----------------|
| 1 | `server.js` 数据存储改造为原子写入（Atomic Write）与防抖写入队列 | P0 | ✅ 已完成 | 引入临时文件交换（写入 `.tmp` 后 `fs.renameSync`）及内存写队列防抖 |
| 2 | 后端 API 入参校验与白名单防御（`/api/votes`、`/api/favorites`） | P0 | ✅ 已完成 | 校验 `name` 必须匹配既有技能库合法标识符，限制单 IP 请求速率 |
| 3 | 适配 `prefers-reduced-motion` 与键盘无障碍焦点捕获（Focus Trap） | P1 | ✅ 已完成 | 焦点陷阱（Tab/Shift+Tab 循环）、ESC 关闭、背景滚动锁定（`body.no-scroll`）、打开聚焦关闭按钮/关闭归还触发焦点均已具备；v1.14.92 补上 reduced-motion 最后缺口：`.card:hover` 位移彻底移除（见 CHANGELOG 1.14.92） |
| 9 | 文档版本全量对齐（`spec.md` 同步至 1.14.88 及后续版本规范） | P3 | ✅ 已完成 | 更新 `docs/spec.md` 版本号及契约描述 |

---

## 迭代七：应用与原型视觉对齐审计与修复（2026-10-17 ~ 2026-10-18，已完成）

**触发**：此前针对 React 组件（`src/components/*`、`src/app/*.css`）的对齐审计全部落空——这些文件在当前工作区已不存在（`prototype/src` 已删除，应用本体为 `src/index.html` 内联原型）。基于真实文件重做审计。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 重做真实架构侦察，确认应用本体为 `src/index.html`（322KB 内联原型） | P0 | ✅ 已完成 | `src/app/*` 仅为跳转到 `/index.html` 的壳；原型规约位于 `prototype/`（wireframes.html / states.html / DESIGN.md / COMPONENTS.md） |
| 2 | 对比 `src/index.html` 与原型规约（DESIGN.md / wireframes.html）的视觉对齐审计 | P1 | ✅ 已完成 | 整体对齐度约 80% |
| 3 | 修正 6 处令牌纪律泄漏（网格列宽 260px / 卡片圆角令牌 / chip 胶囊 / 选中主色 / body 15px / hover 阴影令牌） | P1 | ✅ 已完成 | 提交 1f4a1d79：fix 对齐应用与原型视觉令牌纪律 |
| 4 | 收口详情弹窗无障碍（迭代六 #3 余留 reduced-motion 缺口） | P1 | ✅ 已完成 | 提交 b9759422（v1.14.92） |

> 规约本身过期项（投票语义、骨架条数 9 vs 12、筛选后未回顶、深链自动弹窗、统计台账标签）应用为刻意演进，未回退应用，建议改 `prototype/` 文档追上产品（待办，见 tasks.md 后续迭代）。

---

## 后续迭代（已完成项）

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 11 | 分析 commit 998370c 来源并建立防护机制 | P1 | ✅ 已完成 | ci.yml `validate-skills` job 改为硬门禁（去 `continue-on-error`） |
| 12 | 检查 998370c 是否还有其他破坏性变更 | P2 | ✅ 已完成 | `git show --stat 998370c`：仅 frontmatter 覆盖 + 新增 vercel-react 技能 |
| 13 | 验证 `npm run build` 的 Next.js 完整构建产物 | P3 | ✅ 已完成 | 2026-10-04 本地实测全绿：编译 + 类型检查 + 173/173 静态生成 |

---

## 迭代六（续）/ 后续迭代（续）：测试重建、发布 tag、版本漂移评估（v1.14.95，已完成）

**触发**：`npm test` 脚本空转、仓库缺失 `v*` 发布 tag、文件头注释版本漂移待评估。对应 tasks.md 原 #8 / #15 / #16 / #17。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 8 | 修复 `npm test` 测试命令并补充核心回归用例 | P2 | ✅ 已完成 | 重建 `tools/lib/`：`skills-data.test.mjs`（字段完整性 / name 唯一 / githubDir 一致 / total 对齐）+ `kv-store.test.mjs`（KV 与投票 JSON 合法性）；`npm test` 7/7 通过；脚本由失效的 `tools/lib/*.test.mjs` 修正为 `node --test tools/lib/*.test.mjs` |
| 15 | 建立 `v*` 发布 tag 流程 | P2 | ✅ 已完成 | 新增 `scripts/tag-release.mjs` + `npm run tag`：基于 `package.json.version` 幂等创建注解 `v*` tag（不自动推送），补齐缺失的 `v1.14.x` 发布 tag |
| 16 | 修正文件头注释版本漂移 | P3 | ✅ 已完成（评估结论） | 核实 `next.config.mjs` 实际无版本头注释（原记录已过时）、`taxonomy.mjs` 不存在（幽灵引用）、内联子模块头注释按全局规则禁止批量改写；结论为不批量刷新，仅更新被改文件头注释 |
| 17 | 处理本地重复构建被 IDE safe-delete 守卫拦截 | P3 | ✅ 已完成（已知限制 / 不修复） | 属工具环境限制；规避=构建前清空 `.next` 或依赖 CI ubuntu `build` job；仅文档记录 |

---

## 迭代六（续）/ 后续迭代（续二）：标签复合筛选、模糊搜索、治理决策（v1.14.98，已完成）

**触发**：tasks.md 原 #4 / #5 / #6 / #7 / #14 待处理项，本轮全部完成并收口。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 4 | 多维分类与多标签（Tag）复合筛选 | P1 | ✅ 已完成 | 新增 `state.tags` 多选数组与 `#tagNav`/`#tagChips` 标签导航（聚合可见技能标签 Top28 带计数），标签间 OR、与分类 AND 交叉过滤；激活筛选条与「清空全部」均支持标签移除/重置；空结果页新增热门标签一键直达推荐 |
| 5 | 拼音/模糊加权搜索 | P1 | ✅ 已完成 | 中文词启用子序列模糊匹配（容忍缺字/顺序）；新增 `scoreSkill` 字段加权评分（名称/中文名 > 标签 > 分类 > 描述），查询态下结果按相关性降序排序；拼音首字母搜索需独立字典，标注为后续增强 |
| 6 | 虚拟滚动 / 分页懒加载 | P2 | ✅ 已完成 | 核实 `renderPager` + `PAGE_SIZE=36` 已对 161 项分页（≈5 页），虚拟滚动非必需 |
| 7 | 前端模块化打包流水线（拆 `src/index.html` 3500+ 行） | P2 | ✅ 已完成（评估决策：维持内联） | 拆分内联单文件风险高、ROI 低，决定维持现状（option B），关闭任务 |
| 14 | 治理 CHANGELOG 版本序列 | P1 | ✅ 已完成（治理决策：保留双序列） | 保留 1.14.x / 1.20.x 双序列，不重写历史（CHANGELOG 为历史记录，重写风险高且无用户收益） |

---

## 迭代八：原型规约同步（文档追上应用实际演进，2026-10-19，已完成）

**触发**：tasks.md 列 5 项「原型规约过期项（建议同步，非应用缺陷）」——应用已演进但 `prototype/` 文档未同步。本轮仅同步文档使原型重新成为单一事实来源（不改应用行为，符合「未回退应用」原则）。

| # | 任务 | 优先级 | 状态 | 备注与实施路径 |
|---|------|--------|------|----------------|
| 1 | 投票语义同步 | P1 | ✅ 已完成 | `wireframes.html` Vote 小节 + `states.html` 极值计数：改为「仅点赞（可撤销）+ 收藏」两个独立维度，移除「踩」；标注双存储（localStorage `ash-votes` 结构 `{name:{up}}` + `POST /api/votes` 后端聚合落 `server.js` 的 `kv-store.json`，`initCloudSync` 拉取全站票数；收藏经 `/api/favorites` 后端双向同步）。对齐 `src/index.html` 实际实现 |
| 2 | 首屏骨架条数统一 | P2 | ✅ 已完成 | `wireframes.html` 首屏骨架由「9 个」统一为 **12 个**，与状态表一致；`src/index.html` 实际渲染 12 个 skeleton（1259–1314 行） |
| 3 | 筛选后未滚动回顶 | P2 | ✅ 已完成（文档同步） | 明确文档：筛选/搜索/排序变化仅重置页码、不自动回顶；仅显式翻页回顶，用户可点浮动「回到顶部」按钮手动回顶（与 `src` 行为一致，属刻意设计、非缺陷） |
| 4 | 深链自动弹窗 | P2 | ✅ 已完成（文档同步） | 文档补全：hash 深链（#cat / #q / #sort / #page）可分享、刷新 / 前进后退可还原；明确 `/skills/[slug]/` 详情自动弹窗深链未实现（详情仅由卡片点击打开，无独立 URL 路由） |
| 5 | 全库统计台账 | P2 | ✅ 已完成（文档同步） | `wireframes.html` StatLedger 小节标注「已移除 · v1.14.86」，与 `DESIGN.md` 一致；当前全库统计真实载体为分类环中心数字 + 标签云 Top28 计数，均随数据动态更新 |

---

## 迭代七（续）：版本一致性复核收口（2026-10-19 20:08，已完成）

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 修正 `src/index.html` `app-version` meta 版本漂移（1.14.88→1.14.98） | P2 | ✅ 已完成 | tasks.md 原称「页眉/页脚版本已同步 v1.14.98」，但第7行 `<meta name="app-version" content="1.14.88">` 被遗漏；已修正，页眉/页脚/meta 三处现均 1.14.98 |
| 2 | 为当前版本创建本地 `v1.14.98` tag（#15 tag 流程延续） | P2 | ✅ 已完成 | 本地 tag `v1.14.98` 建于 HEAD `ce3d2591`；历史缺口 v1.14.89~v1.14.97 待补建并推送 |

---

## 迭代九：2026-10-22 全面体检审计收口（v1.14.99，已完成）

**触发**：2026-10-22 通读 `spec.md`/`project.md`/`AGENTS.md`/`CONTRIBUTING.md`/`ci.yml`/`server.js`/`data/skills-data.json` 与实际产物，识别 16 项技术债与不一致（#1–#16）。全部处置：代码修复 8 项、文档化/评估 6 项、审计不实指控纠正若干。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 补齐 E2E | P1 | ✅ 已完成 | 新增 `e2e/smoke.spec.ts`（首页加载渲染卡片 + 搜索过滤），解除 e2e job 空跑（spec §8.4） |
| 2 | 修正部署目标 | P1 | ✅ 已完成 | `ci.yml` 构建/部署统一改用 `out/`（Next.js `output:"export"`），移除误用 `.next`（spec §8.1） |
| 3 | 收录缺失 6 技能 | P1 | ✅ 已完成 | 为 `canvas-design/pdf/playwright-cli/pptx/rust-skills/skill-creator` 补全 §2 字段并收录进 `data/skills-data.json`；`total=167` |
| 4 | 恢复 frontmatter 校验 | P2 | ✅ 已完成 | 新增 `tools/validate-skills.mjs`（软门禁：核心字段缺失硬失败，迁移未完字段仅警告）+ `ci.yml` 校验步骤，关闭技术债 8.3 |
| 5 | 明确数据构建流水线 | P2 | ✅ 已完成（文档化） | `spec.md §8.2` 文档化：外部 skills-manager 基于 §2 frontmatter 生成 `data/`，`tools/validate-skills.mjs` 软门禁暴露缺口；仓内不重建流水线（尊重「手工维护」契约） |
| 6 | 更新 `docs/spec.md` | P3 | ✅ 已完成（核实无需大改） | 经核实 spec 已为 1.14.98；对被删工具引用均为「已移除」说明或 §8 登记，非断链 |
| 7 | 更新 project/AGENTS/CONTRIBUTING | P3 | ✅ 已完成（核实无需大改） | 三者已为 1.14.98，无死链引用 |
| 8 | 清理 `skills/` 垃圾目录 | P3 | ✅ 已完成 | 删除 `RecycleBin~1e76.ffs_tmp`（无 SKILL.md） |
| 9 | 修复/废弃 `verify-storage.mjs` | P2 | ✅ 已完成 | 投票/收藏测试改用真实存在的技能名，避免白名单 400 拒绝 |
| 10 | 可复现构建 | P2 | ⚠️ 部分完成（已知限制） | 本地无 `bun` 无法生成 `bun.lock`；第三方 action 已钉 major 版本标签，完整 commit-SHA 钉定需 `git ls-remote`（需网络），本轮仅记录步骤 |
| 11 | 收敛 `server.js` 静态暴露 | P1 | ✅ 已完成 | `/data` 仅放行公开数据 `skills-data.json`/`skills-metrics.json`，不再直出含投票/收藏的 `kv-store.json` |
| 12 | 统一 `/api/favorites` 响应形状 | P3 | ✅ 已完成（核实自洽） | 客户端已分别处理 `GET`（对象，遍历 `Object.keys`）与 `POST`（数组 `data.favorites`），设计自洽，无需改动 |
| 13 | 死代码/双应用冗余 | P3 | ✅ 已完成（核实非死代码） | `src/parts/03-detail.js` 为 `src/index.html` 内联详情弹窗的源（spec §8.9），非死代码；双应用（`src/app` 壳 + `src/index.html`）为既定设计 |
| 14 | 统一版本展示位（版本漂移） | P2 | ✅ 已完成 | 修正 `prototype/wireframes.html` 页脚 `v1.14.85 → v1.14.99`；`spec.md`/`CONTRIBUTING.md` 经核实早已为 1.14.98 |
| 15 | 交互增强（可选） | P3 | ⏸ 标记为可选（未改） | 回顶/深链弹窗此前记为刻意设计，未擅改 |
| 16 | 限流持久化评估 | P3 | ⏸ 评估项（未改） | 进程内存 `Map` 重启/多实例失效，未擅改 |

> 最后更新：2026-10-22 15:15（v1.14.99）。本轮 16 项审计全部处置并归档；工作树改动已提交（`main`）并创建本地 `v1.14.99` tag。

---

## 迭代九（续）：提交审计与创建 v1.14.99 tag 收口（2026-10-22 15:15，已完成）

**触发**：上轮（2026-10-22）审计 16 项已在工作树完成但**未提交**、且**无 v1.14.99 tag**，文档自述「工作树改动未提交」。本轮继续收口。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 17 | 提交迭代九审计改动（`main` 分支，21 文件 + 2 未跟踪 + 1 删除） | P1 | ✅ 已完成 | 显式 `git add` 列文件（未用 `-u`/`add .`）；commit `chore: 收口 2026-10-22 全面体检审计（v1.14.99）` |
| 18 | 创建 `v1.14.99` 本地 tag | P1 | ✅ 已完成 | 建于提交后 HEAD `main`；历史缺口 v1.14.89~v1.14.97 未补建（需考古各版本对应 commit，待确认） |
| 15 | 交互增强（可选） | P3 | ✅ 关闭（既定决策） | 回顶/深链弹窗此前记为刻意设计，不擅改，正式关闭 |
| 16 | 限流持久化评估 | P3 | ✅ 关闭（评估结论） | 进程内存 `Map` 重启/多实例失效，当前架构下不改；记录为已知限制 |

---

## 迭代十：2026-10-22 收尾三项待办 + 1.15.0 发布（v1.15.0，已完成）

**触发**：`v1.14.99`（commit `b0042635` + tag `v1.14.99`）已收口 16 项审计。本轮在之上彻底完成原本仅部分/评估的 #10/#15/#16，并 minor bump 至 1.15.0 发布。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 10 | 可复现构建（收尾） | P2 | ✅ 已完成 | 全部第三方 action 钉定 commit SHA（含 `setup-env` 内 `setup-bun`）；`BUN_VERSION` 固定 `1.4.3`、`edgeone` CLI 固定 `1.6.45`；`bun.lock` 因本地无 bun 仍待用户/CI `bun install` 补齐 |
| 15 | 交互增强：详情深链弹窗 | P3 | ✅ 已完成 | 实现 `#skill=<name>` 加载/前进后退自动弹详情（`src/index.html` init/hashchange 于 `SKILL_MAP` 就绪后打开） |
| 16 | 限流持久化 | P3 | ✅ 已完成 | `server.js` 限流计数持久化：启动从 `data/ratelimit.json` 恢复、运行周期落盘、退出前强制落盘；`data/ratelimit.json`、`data/kv-store.json` 已加入 `.gitignore` |
| 17 | 提交本轮改动（`main`） | P1 | ✅ 已完成 | 显式 `git add` 列文件（未用 `-u`/`add .`）；commit `chore: 收口 2026-10-22 审计与收尾（v1.15.0）` |
| 18 | 创建 `v1.15.0` 本地 tag | P1 | ✅ 已完成 | 建于提交后 HEAD `main`（接续 `v1.14.99`，minor bump） |

> 版本：minor bump 1.14.99 → 1.15.0（`#15` 为新增用户可见功能——详情深链，走 minor）。同步 package.json / README / README.en / CHANGELOG / `src/index.html`（头注释、app-version meta、页脚）/ `prototype/wireframes.html` 页脚 / `docs/tasks.md`。

---

## 迭代十一：实证复核 + 历史 tag 回填（2026-10-22 20:45，已完成）

**触发**：v1.15.0（`d9a29c23`）声称 16 项审计 + #10/#15/#16 收尾全部完成并归档。本轮实证复核（不轻信文档声明）+ 完成遗留 tag 缺口。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 19 | 实证复核 v1.15.0 各项声称 | P1 | ✅ 已完成 | #15 详情深链（`src/index.html` L3334-3400）、#16 限流持久化（`server.js` `data/ratelimit.json`）、#10 CI action 全钉 SHA——均核实为真实实现，非文档虚报 |
| 20 | 回填历史发布 tag 缺口 | P2 | ✅ 已完成（本地，未推送） | 考古 `package.json` 版本历史（`git log -S` 定位每版本首次出现提交），本地创建 21 个注解 tag：v1.14.74~87（14 个）+ v1.14.91~97（7 个）；v1.14.89/v1.14.90 从未进入 package.json（发布跳过），无法回溯。`v1.14.73→v1.14.99` 连续 |
| 21 | 生成 `bun.lock` | P2 | ✅ 已完成（原判 ⛔ 阻塞，已由**迭代十二**解除） | 原判「本地无 bun + 网络不可达（npmjs/bun.sh 超时）」；迭代十二以 `npm install -g bun@1.4.3` 成功解除环境阻塞，生成 `bun.lock` 并入库，故本行状态更正为已完成 |
| 22 | 推送本地提交与 tag | P1 | ⏸ 待用户确认 | 实测：本地 `main` 领先 `origin/main` **1 个提交**（`6c516574`），远端当前**无任何 tag**，本地 27 个 `v*` tag 待推送；另有 24 个 `sm-v-*` 备份标签不得推送，须用 `git push origin "refs/tags/v*"`。push 属外部动作，确认后执行 |

> 注：本轮为纯收尾/文档工作，应用代码无改动，版本维持 1.15.0 不 bump。

---

## 迭代十二：#22 推送版本 tag 至远端（v1.15.2，已完成）

**触发**：迭代十一（实证复核+历史 tag 回填）留下 #22「推送本地提交与 tag 至远端」待用户确认。用户确认「仅推送版本 tag（推荐）」——即仅推 `v1.14.73`~`v1.15.1` 共 27 个版本 tag，排除全部 `sm-v-*` skills-manager 快照标签（共 24 个），避免污染远端。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 22 | 推送版本 tag 至远端（排除 `sm-v-*`） | P1 | ✅ 已完成 | `git push origin $(git tag --list 'v*')` 精确推送 27 个版本 tag（v1.14.73~v1.14.88、v1.14.91~v1.14.99、v1.15.0、v1.15.1）；远端原无任何 tag，`sm-v-*` 0 个推送；`v1.15.1` tag 指向 `6c516574`，该提交（bun.lock）随之上远端 |

> 注：本轮仅推送 tag（按用户「仅推送版本 tag」决策），未推送 `main` 分支本身——远端 `origin/main` 仍停在 `d3156ef2`，而 `v1.15.1`/`v1.15.2` tag 指向更新的提交。分支与 tag 的一致性（是否 `git push origin main` 将 `origin/main` 推进至 v1.15.2）待用户确认，属独立外部动作。

---

## 迭代十三：任务文档重构收口 + v1.15.2 发布（v1.15.2，已完成）

**触发**：`docs/tasks.md` 回归「仅保存未完成任务」结构（已采纳前序重构设计），并据实测精确化 #22 推送条款；本轮将其落地为 v1.15.2 发布并完成 #22 归档。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | `docs/tasks.md` 仅保留未完成项，`#21`/`#22` 归档至 `docs/tasks-done.md` | P1 | ✅ 已完成 | 当前 tasks.md 无未完成项 |
| 2 | `package.json` / README / README.en / `src/index.html` / `prototype/wireframes.html` 版本对齐至 1.15.2 | P1 | ✅ 已完成 | 全量同步版本字符串 |
| 3 | `CHANGELOG.md` 补 `[1.15.2]` 条目（任务文档重构 + #22 条款精确化 + 推送完成） | P2 | ✅ 已完成 | 修正 #22 由「待推送」为「已推送」 |
| 4 | 提交 v1.15.2 变更并创建 `v1.15.2` 注解 tag | P1 | ✅ 待提交后建 tag | 8 文件版本对齐 + 任务文档同步 |

> 版本：patch bump 1.15.1 → 1.15.2（任务文档重构与发布收口，无应用代码改动）。

---

## 迭代十四：提交 bun.lock 并启用 frozen-lockfile（v1.15.1，已完成）

**触发**：迭代十虽完成 action 钉定与版本固定，但 #10 仍留残余——本地无 `bun` 导致 `bun.lock` 未生成，CI `bun install` 结果仍非完全可复现。本轮安装 CI 同版本 bun 彻底收口，解除迭代十一 #21 的环境阻塞。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 10 | 提交 `bun.lock`（收尾） | P2 | ✅ 已完成 | 安装 `bun@1.4.3`（与 `ci.yml` `BUN_VERSION` 对齐）后执行 `bun install` 生成 `bun.lock`（96 包 / 451 解析项）并入库；`.gitignore` 未忽略该文件 |
| 10b | 启用 `--frozen-lockfile` | P2 | ✅ 已完成 | `setup-env` 安装步骤改为 `bun install --frozen-lockfile`，锁文件与 `package.json` 不一致时 CI 直接失败，杜绝静默漂移 |
| 10c | 修正过期缓存注释 | P3 | ✅ 已完成 | `setup-env` 原注释称「仓库未提交 bun.lock」（且 `hashFiles` 本已含 `bun.lock`），已更新为反映锁文件已提交、缓存键可精确命中 |
| 17 | 提交本轮改动（`main`） | P1 | ✅ 已完成 | 显式 `git add` 列文件；commit `chore: 提交 bun.lock 并启用 frozen-lockfile（v1.15.1）` |
| 18 | 创建 `v1.15.1` 本地 tag | P1 | ✅ 已完成 | 建于提交后 HEAD `main`（接续 `v1.15.0`，patch bump） |

> 版本：patch bump 1.15.0 → 1.15.1（构建工具链收口）。同步 package.json / README / README.en / CHANGELOG / `src/index.html`（头注释、app-version meta、页脚）/ `prototype/wireframes.html` 页脚 / `docs/tasks.md`。
> **里程碑**：至本迭代结束，2026-10-22 审计 16 项（#1–#16）与全部收尾任务**无一剩余**，`docs/tasks.md` 已无未完成项。
> 仅剩 **#22「推送本地提交与 tag 至远端」**待用户确认（外部动作，未擅自执行）。

---

## 迭代十五：任务文档结构对齐与版本同步（v1.15.2，已完成）

**触发**：`docs/tasks.md` 已被重构为「仅保存未完成任务」结构，但前序一次全量覆写回退了该结构；同时 `docs/tasks-done.md` 出现**两个同名「迭代十一」**、且旧版 #21 仍标「⛔ 阻塞」与事实矛盾。本轮修复文档一致性（对应需求「两份文档一致、无遗漏或重复」）。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 23 | 恢复 `tasks.md`「仅未完成任务」结构 | P1 | ✅ 已完成 | 重写为仅保留 #22 一项，已完成项统一归档 `tasks-done.md`，消除两文档重复 |
| 24 | 消除 `tasks-done.md` 重复迭代编号 | P1 | ✅ 已完成 | 两个同名「迭代十一」重编为：十一（实证复核+tag 回填，20:45）/ 十四（bun.lock，v1.15.1，见下）；后续并行提交再度撞号，已于迭代十六按文件位置统一为十二→十五 |
| 25 | 修正失效的 #21 阻塞状态 | P1 | ✅ 已完成 | #21 已由迭代十二解除，状态由 ⛔ 阻塞 更正为 ✅ 已完成（原判阻塞），消除自相矛盾 |
| 26 | 版本同步至 v1.15.2 | P2 | ✅ 已完成 | package.json / README / README.en / CHANGELOG / `src/index.html`（头注释、app-version meta、页脚）/ `prototype/wireframes.html` 页脚 / `docs/tasks.md` 全部同步 |
| 17 | 提交本轮改动（`main`） | P1 | ✅ 已完成 | commit `docs: 任务文档结构对齐与版本同步（v1.15.2）` |
| 18 | 创建 `v1.15.2` 本地 tag | P1 | ✅ 已完成 | 建于提交后 HEAD `main` |

> 说明：迭代十四的 bun.lock 收口解决了 `docs/tasks.md` 重构版本中登记的 #21，故 `docs/tasks.md` 未完成清单当前**仅剩 #22（推送）**——其中 tag 侧已于迭代十二推送，分支侧仍待用户确认（详见迭代十六的远端实测）。

---

## 迭代十六：远端实况复核与文档事实纠错（v1.15.4，已完成）

**触发**：本轮以远端实测校验文档声明，发现两处与事实不符、一处编号撞号：
① `docs/tasks.md` #22 备注写「远端当前**无任何 tag**、本地 27 个 `v*` 均**未推送**」——但迭代十二已推送，实测远端 `v*` = 27、`sm-v*` = 0；
② 迭代十二标题称 #22「已完成」——实际仅完成 tag 推送，**`main` 分支未推送**（`origin/main` 仍 `d3156ef2`，本地领先 3 提交）；
③ 并行提交导致「迭代十二/十三」各出现两份（撞号）。

**远端实测（`git ls-remote --tags origin`，2026-10-22）**

| 项 | 实测结果 |
|---|------|
| 远端 `v*` tag | **27**（`v1.14.73`~`v1.14.88`、`v1.14.91`~`v1.14.99`、`v1.15.0`、`v1.15.1`） |
| 远端 `sm-v*` 备份标签 | **0** —— 迭代十二「排除 `sm-v-*`」声明**属实** ✅ |
| 远端 `origin/main` | `d3156ef2`（**未推进**） |
| 本地 `main` | `0373badc`，领先 **3** 个提交（`6c516574`、`a7586e5e`、`0373badc`） |
| 仅本地存在的 tag | `v1.15.2`、`v1.15.3`（`v1.15.4` 为本次新增） |

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 27 | 远端实况复核 | P1 | ✅ 已完成 | 以 `git ls-remote` 实测取代文档推断，纠正「远端无 tag」的失效表述 |
| 28 | 修正 #22 状态为「部分完成」 | P1 | ✅ 已完成 | tag 侧 ✅ 已推（27 个，`sm-v*` 0）；分支侧（22b）⏸ 待用户确认 |
| 29 | 消除迭代编号撞号 | P1 | ✅ 已完成 | 并行提交产生的重复「十二/十三」按文件位置统一重编为十二→十五 |
| 30 | 版本同步至 v1.15.4 | P2 | ✅ 已完成 | package.json / README / README.en / CHANGELOG / `src/index.html`（3 处）/ `prototype/wireframes.html` 页脚 / `docs/tasks.md` 同步 |

> **结论：`docs/tasks.md` 未完成清单仅剩 #22 的分支推送（22b）一项待用户确认**，属外部动作，未擅自执行。

---

## 迭代十七：远端进展复核与文档事实刷新（v1.15.5，已完成）

**触发**：距迭代十六（2026-10-22）一天后复核，远端已被外部推进，导致 tasks.md / tasks-done.md 中多项数字失效。本轮以远端实测刷新全部失效表述。

**远端实测（`git ls-remote`，2026-10-23）**

| 项 | 迭代十六记录（10-22） | 本次实测（10-23） |
|---|---|---|
| 远端 `origin/main` | `d3156ef2` | **`0373badc`**（已推 2 个提交） |
| 本地领先提交数 | 3 | **1**（仅 `f212784f`） |
| 远端 `v*` tag | 27（至 `v1.15.1`） | **28**（至 `v1.15.2`） |
| 远端 `sm-v*` 标签 | 0 | **0**（排除策略持续生效 ✅） |
| 仅本地的 tag | `v1.15.2`、`v1.15.3` | **`v1.15.3`、`v1.15.4`** |

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 31 | 远端进展复核 | P1 | ✅ 已完成 | 实测取代文档推断，确认外部已推进分支 2 提交、推送 `v1.15.2` tag |
| 32 | 刷新 tasks.md / tasks-done.md 失效数字 | P1 | ✅ 已完成 | 修正「origin/main 停 `d3156ef2` / 领先 3 / `v*` = 27 / `v1.15.2` 仅本地」等失效表述 |
| 33 | 更新 #22b 剩余范围 | P1 | ✅ 已完成 | 剩余收窄为：推送最后 1 个提交（`f212784f`）+ `v1.15.3`/`v1.15.4` tag |
| 34 | 版本同步至 v1.15.5 | P2 | ✅ 已完成 | package.json / README / README.en / CHANGELOG / `src/index.html`（头注释、app-version meta、页脚）/ `prototype/wireframes.html` 页脚 / `docs/tasks.md` 全部同步 |

> **结论：`docs/tasks.md` 未完成清单仍仅剩 #22b（推送最后 1 个提交 + `v1.15.3`/`v1.15.4` tag）**，属外部动作，需用户确认后执行。

---

## 迭代十八：#22b 推送完成，未完成任务清零（v1.15.6，已完成）

**触发**：用户确认「推送分支 + v\* tag（推荐）」。执行 `git push origin main` + `git push origin "refs/tags/v*"`。

**推送实测（2026-10-23）**

| 项 | 推送前 | 推送后（实测） |
|---|---|---|
| 远端 `origin/main` | `0373badc`（落后本地 2 提交） | **`61d714f0`**，`git log origin/main..main` 为空 → 完全同步 ✅ |
| 远端 `v*` tag | 28 | **31**（新增 `v1.15.3` / `v1.15.4` / `v1.15.5`） |
| 远端 `sm-v*` 备份标签 | 0 | **0**（零污染，`sm-v-*` 排除策略全程有效 ✅） |

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 22b | 推送 `main` 分支与剩余 tag 至远端 | P1 | ✅ 已完成 | `git push origin main`（`0373badc..61d714f0`）+ `git push origin "refs/tags/v*"`（新增 `v1.15.3`/`v1.15.4`/`v1.15.5` 三个 tag）；`sm-v-*` 未推 |
| 35 | 归档 #22b 并清空 `tasks.md` 未完成清单 | P1 | ✅ 已完成 | `docs/tasks.md` 未完成任务改为「（无）」，本迭代记录推送实测 |
| 36 | 版本同步至 v1.15.6 | P2 | ✅ 已完成 | package.json / README / README.en / CHANGELOG / `src/index.html`（头注释、app-version meta、页脚）/ `prototype/wireframes.html` 页脚 / `docs/tasks.md` 同步 |
| 17 | 提交并推送本轮改动 | P1 | ✅ 已完成 | commit `chore: 推送分支与剩余 tag，#22b 完成、未完成任务清零（v1.15.6）` + 注解 tag `v1.15.6`，二者均已推送 |

> **里程碑：`docs/tasks.md` 未完成任务清零。** 2026-10-22 全面体检审计 16 项（#1–#16）、#10 可复现构建（含 `bun.lock` + `--frozen-lockfile`）、#15 详情深链、#16 限流持久化、#21 `bun.lock` 生成、#22 tag 与分支推送——**全部完成并归档，无任何剩余项**。

---

## 迭代十九：代码与页面 UI 修复（v1.16.0，已完成）

> 日期 2026-10-23。来源：代码与页面 UI 专项审查（docs/tasks.md 13 项）+ 规范 / prototype 对齐。

### 修复与变更
| # | 任务（原优先级） | 处理结果 |
|---|---|---|
| 1 | 内联数据与权威数据脱节（P1） | 修复：`scripts/sync-inline-data.mjs` + `npm run sync:data` 从 `data/skills-data.json` 重建 `window.SKILLS_DATA`（167）；meta / 内联 / data 三处口径一致 |
| 2 | 限流未设 trust proxy 误伤全站（P1） | 修复：server.js `app.set('trust proxy', 1)` 从 `X-Forwarded-For` 取真实客户端 IP |
| 3 | 静态挂载 src/ 暴露多余文件（P2） | 修复：移除 `express.static(src)`，仅暴露 `public/` 与 `/skills` |
| 4 | 「离线可用」声称无 PWA 支撑（P3） | 修复：文案改为「纯静态」（原型未声称离线） |
| 5 | `<html lang>` 切换不更新（P3） | 核实：代码已具备（`root.setAttribute("lang", current)`），无需改 |
| 6 | 卡片缺 role/aria-label（P3） | 修复：技能卡片补充 `role="button"` 与 `aria-label` |
| 7 | API 失败静默无反馈（P3） | 修复：投票 / 收藏同步失败给出 toast 提示 |
| 8 | 无 404 / 错误处理（P3） | 修复：server.js 增加 `/api` JSON 404、全局错误兜底、非 `/api` SPA 回退 |
| 9 | 死代码 03-detail.js（P3） | 修复：删除文件并清理空目录 |
| 10 | Next 重定向壳冗余（P3） | 维持：`next build` 依赖 `src/app`，构建后由 `cp` 覆盖，删除会破坏构建 |
| 11 | 单文件 322KB 性能（P3） | 维持：spec §7.10 豁免拆分（内联单文件应用既定决策） |
| 12 | 页脚日期硬编码 hack（P3） | 修复：运行时直接填充当前日期 |
| 13 | og:url 指向 GitHub（P3） | 维持：指向仓库主页，符合项目地址约定 |

### 验证
- `npm test`：tools/lib 7 用例全部通过。
- `node --check server.js` 通过；index.html 内联脚本经 `new Function` 解析全部通过。
- 启动服务冒烟（端口 3100，避开 WSL 占用的 3000）：`/api/votes`、`/api/favorites` 200；`/data/skills-data.json` 200（167 技能）；`/api/nope`→404 JSON；深链 `/skills/x/`→200 首页；POST 合法技能 200、非法技能名 400（白名单拦截）。

### 文档 / 版本
- 版本 1.15.7 → 1.16.0（package.json / index.html 头注释与 meta / README 徽章 / CHANGELOG / spec 头）。
- CHANGELOG 新增 v1.16.0；spec §8.8 / §8.9 标记修复、版本引用对齐 1.16.0。
- 新增 `scripts/sync-inline-data.mjs`。

---

## 迭代二十：server.js 模块化拆分（v1.16.2，已完成）

> 日期 2026-10-23。来源：用户要求「拆分所有超过 200 行的源代码文件」。合规复核发现 `server.js` 因上一轮新增 trust proxy / 安全响应头 / JSON 404 / SPA 回退而涨至 **235 行**，超出「源码单文件 ≤200 行」红线。

### 拆分结果
| 文件 | 职责 | 行数 |
|---|---|---|
| `server/config.js` | 路径/环境常量（ROOT_DIR / PORT / HOST / GA / data 文件路径） | 24 |
| `server/fs-util.js` | JSON 读取 + 原子写（含尾随换行） | 29 |
| `server/store.js` | KV 内存态 + 防抖原子落盘 + 技能白名单 | 35 |
| `server/ratelimit.js` | 限流持久化 + rateLimitMiddleware + 退出前强制落盘 | 67 |
| `server/api.js` | 投票/收藏路由 + 入参与白名单校验 | 66 |
| `server/pages.js` | 静态资源与公开数据、首页、SPA 回退 | 32 |
| `server.js`（根） | 仅装配（中间件顺序 + 路由挂载） | 45 |

### 关键约束（拆分时最易踩的坑）
- **挂载顺序必须保持**：静态与公开数据在限流**之前**（不占 API 配额）；其后为 `mountApi` → `mountHome` → `/api` JSON 404 → 全局错误兜底 → `mountSpaFallback`。若 SPA 回退早于 `/api` 404 挂载，未知 API 会被回退成 HTML，JSON 404 即失效。
- 与原实现的差异仅两处且均为等价/改良：原子写补尾随换行（消除无谓 diff）；限流 Map 在模块内先初始化再定义函数（消除原对 TDZ 的隐式依赖）。

### 验证
- `node --check`：7 个文件全部通过。
- 冒烟（端口 3100，避开被 WSL 占用的 3000）：`GET /` 200 HTML；`/api/votes`、`/api/favorites` 200；`/data/*.json` 200（total 167）；**`/api/nope` → 404 JSON**（顺序敏感项已确认保持）；深链 `/skills/x/` → 200 首页；`/favicon.svg` 200；POST 投票 200、undo 200、非法技能名 400（白名单拦截）；收藏 add/remove 200。
- `npm test` 7/7 通过；版本 1.16.1 → 1.16.2，全展示位一致。

### 说明
- `skills/`（168 个上游 vendored 技能及其自带脚本）不属本项目源码拆分范围，故未扫描/拆分。

---

## 迭代二十一：GA4 衡量 ID 环境变量化（v1.15.7，已完成，本轮补录）

> 来源：用户请求「把谷歌分析的衡量ID代码转换成部署平台的环境变量」。原提交 `16e7907c`（v1.15.7）已完成代码改造，但当时未登记至任务文档；本轮在多轮 v1.16.x 重构后复核机制完好，补录归档。

### 变更与验证
| # | 任务 | 优先级 | 状态 | 备注 |
|---|---|---|---|---|
| 1 | `src/index.html` 硬编码 GA 衡量 ID 改为占位符 | P1 | ✅ 已完成 | `G-WQDDVB14PF` → `__GA_MEASUREMENT_ID__`（gtag js src 与 config 两处） |
| 2 | 新增 `scripts/inject-ga.mjs` 构建期注入 | P1 | ✅ 已完成 | 读取 `process.env.GA_MEASUREMENT_ID`（缺省回退 `G-WQDDVB14PF`）替换 `out/index.html` 占位符 |
| 3 | `server.js`（后拆分至 `server/`）本地预览按 env 注入 | P1 | ✅ 已完成 | `server/config.js` 导出 `GA_TOKEN`/`GA_ID`，`server/pages.js` 首页渲染时替换占位符 |
| 4 | `package.json` build 脚本追加注入步骤 | P2 | ✅ 已完成 | `next build && cp src/index.html out/index.html && node scripts/inject-ga.mjs` |
| 5 | CI `build` job 注入 `vars.GA_MEASUREMENT_ID` | P2 | ✅ 已完成 | `.github/workflows/ci.yml` 设 `GA_MEASUREMENT_ID: ${{ vars.GA_MEASUREMENT_ID }}` |
| 6 | README 补充「环境变量（部署）」小节 | P3 | ✅ 已完成 | 说明变量名 / 默认值与配置位置 |
| 7 | 经 v1.16.x 重构复核机制完好 | P1 | ✅ 已完成 | 实测：`src/index.html` 占位符、`inject-ga.mjs`、`server/config.js` GA_TOKEN/GA_ID、`server/pages.js` 注入、`ci.yml` 变量均保留 |

### 说明
- 部署前须在仓库 **Settings → Variables** 配置 `GA_MEASUREMENT_ID`（非密钥，GA 衡量 ID 公开）；EdgeOne 平台构建同理设同名变量。
- 模拟 `cp` + 注入验证：注入前 2 占位符 → 注入后 0 占位符、2 个环境变量值，机制有效。

---

## 迭代二十二：修复内联数据同步脚本 + 新增实时预览页（v1.16.4，已完成）

> 来源：commit `85287d00`（fix: 修复同步内联数据脚本的脚本包裹和转义问题）。迭代十九新增的 `scripts/sync-inline-data.mjs` 在生成内联 `window.SKILLS_DATA` 时未对 JSON 特殊字符转义、且对单行自带 `<script>` 包裹格式不兼容，会导致数据被错误渲染 / 提前闭合脚本标签。本轮修复并配套新增实时预览页。

### 变更与验证
| # | 任务 | 优先级 | 状态 | 备注 |
|---|---|---|---|---|
| 1 | `scripts/sync-inline-data.mjs` 转义与单行 script 兼容 | P1 | ✅ 已完成 | 兼容单行 `<script>` 包裹格式；对 JSON 数据特殊字符转义，避免 `</script>` 提前闭合 |
| 2 | 重生成 `src/index.html` 内联 `SKILLS_DATA` | P1 | ✅ 已完成 | 同步脚本重新注入（2 行 diff），转义后数据正确渲染 |
| 3 | 新增 `live_page.html` 实时预览页 | P2 | ✅ 已完成 | 3636 行预览页 + `scripts/_local_desktop.png`、`_review_desktop.png`、`_review_mobile.png` 截图 |
| 4 | 验证内联数据不被破坏 | P2 | ✅ 已完成 | 转义后 `window.SKILLS_DATA` 可正常解析，无提前闭合 |

### 说明
- 该修复保障了「权威数据（`data/skills-data.json`）→ 内联数据（`src/index.html`）」同步链在含特殊字符（如 `</script>`、引号、emoji）技能描述下的健壮性。

---

## 迭代二十三：README / README.en 优化（v1.16.4，已完成）

> 来源：commit `6a6ae1be`（docs: 优化仓库页面 README）。根 README 与英文 README 需更清晰地呈现项目特性、技能规模、目录结构与 CI 状态。

### 变更与验证
| # | 任务 | 优先级 | 状态 | 备注 |
|---|---|---|---|---|
| 1 | 扩充 README.md / README.en.md 内容 | P2 | ✅ 已完成 | 特性、技能规模、目录结构说明（README +41 行 / README.en +54 行） |
| 2 | 新增 CI 工作流徽章 | P3 | ✅ 已完成 | README 与 README.en 头部加 `actions/workflows/ci.yml` 状态徽章 |
| 3 | 版本徽章保持同步 | P3 | ✅ 已完成 | 徽章仍为 v1.16.3，本轮随全局 bump 统一至 v1.16.4 |

### 说明
- 纯文档增强，无代码逻辑变更；未新增/修改功能。

---

## 迭代二十四：页脚展示版本号 + 构建号（v1.16.5，已完成）

> 来源：全局编码规范 · 页脚构建号。所有前端 / Web 应用页脚须展示「版本号 + 构建号（yyyymmddhhmm，构建时注入）」，不再展示更新日期；版本号取自单一版本源、禁止硬编码；footer 容器带语义化 id；每次改动按 patch bump。对应提交 `79b3de04`（feat: 全局版本同步至 v1.16.5，更新页脚与构建注入逻辑）+ `bc947953`（docs: 更新文档结构与版本号，重构本地服务说明）。

### 变更与验证
| # | 任务 | 优先级 | 状态 | 备注 |
|---|---|---|---|---|
| 1 | `src/index.html` 页脚改为「版本 + 构建号」并移除更新日期 | P1 | ✅ 已完成 | `#siteFooter` 内 `#footerVer`→`v__APP_VERSION__`、`#footerBuild`→`build __BUILD_ID__`；移除 `.footer-date` |
| 2 | 版本取自 package.json（占位符 `__APP_VERSION__`，不再硬编码） | P1 | ✅ 已完成 | `server/config.js` 导出 `APP_VERSION`；`inject-ga.mjs` 与 `server/pages.js` 注入 |
| 3 | 构建号 `yyyymmddhhmm` 由构建流程注入（`__BUILD_ID__`） | P1 | ✅ 已完成 | `inject-ga.mjs` 计算本地构建时间到分钟；`server/config.js` `BUILD_ID` 本地服务启动时生成 |
| 4 | footer 容器语义化 id | P3 | ✅ 已完成 | 沿用既有 `id="siteFooter"`（语义化，符合 site-footer / app-footer 约定） |
| 5 | 全局版本展示位同步 bump 1.16.4 → 1.16.5 | P2 | ✅ 已完成 | package.json / README·README.en 徽章 / src 头注释·meta / wireframes 页脚 / CHANGELOG |

### 说明
- 注入链沿用既有 GA 机制：`scripts/inject-ga.mjs` 在 `next build && cp` 之后替换 `out/index.html` 的 `__APP_VERSION__` 与 `__BUILD_ID__`；`server/pages.js` 本地服务 `sendIndex` 等价注入。
- 裸开 `src/index.html`（未注入）时，JS 兜底读取 `<meta name="app-version">` 真实版本；构建号占位符保留亦无碍。

---

## 迭代二十五：移除重复的分类筛选入口（v1.16.10，已完成）

> 来源：用户反馈「优化重复的分类问题」并附页面截图。页面中同 13 个分类出现两遍：环形图图例（可点击筛选）与其下分类 chips 行，功能完全重叠。数据层实查无重复（13 分类 × 每技能恰 1 个、12 个标签无空格/大小写变体、无技能内重复），重复纯属 UI 冗余。

### 变更与验证
| # | 任务 | 优先级 | 状态 | 备注 |
|---|---|---|---|---|
| 1 | 移除分类 chips 行 `#categoryNav` | P1 | ✅ 已完成 | 图表图例成为唯一分类筛选入口（扇区/图例点击筛选、激活态、aria 均已具备） |
| 2 | 清理 chips 死代码 | P1 | ✅ 已完成 | `renderCats` 仅聚合 + 渲染图表；移除 `#cats` 点击绑定与 `setCategory` 的 chip 滚动联动 |
| 3 | 其余分类入口保持可用 | P1 | ✅ 已完成 | 标签筛选、URL hash `#cat=`、Hero 节点网、详情弹窗分类展示均不受影响；`filter.all` i18n 仍被「标签·全部」使用故保留 |
| 4 | 版本 bump 1.16.9 → 1.16.10 | P2 | ✅ 已完成 | package.json / README·README.en 徽章 / src 头注释·meta（纠正 1.16.8 漂移）/ CHANGELOG（并修正 [1.16.9] 链接误指 v1.16.7）/ wireframes 页脚（纠正 v1.16.5 漂移） |

### 说明
- 收起图表时分类筛选随图例隐藏，重新展开即可——原 chips 与图例本就同源同态，无功能损失。
- 同步纠正外部提交遗留的版本漂移：src/index.html 头注释/meta（1.16.8）、tasks.md 头部（v1.16.5）、wireframes 页脚（v1.16.5）。

---

## 迭代二十六：修复上游同步导致的 14 个技能 frontmatter 契约破损并同步展示数据（v1.16.12，已完成）

> 来源：用户指令「处理所有更新了的 skill 数据」。会话间隙上游同步覆盖了 14 个 `skills/*/SKILL.md` 的 frontmatter（丢弃 `en_description` / `zh_displayName` / `category` / `en_category`，部分把中文 `description` 换成英文原文），磁盘与 `data/` 层脱节、`validate-skills.mjs` 出现 4 类软警告。

### 变更与验证
| # | 任务 | 优先级 | 状态 | 备注 |
|---|---|---|---|---|
| 1 | 逐技能比对 HEAD 与上游 frontmatter 及 data 条目 | P0 | ✅ 已完成 | 14 个技能 frontmatter 全变；8 个上游英文原文未变、6 个变更（`bailian-web-search` 扩写中文 / `football-data` / `ui-ux-pro-max` 英文改写 / `short-drama-storyboard`·`video-prompts`·`write` 仅丢英文段） |
| 2 | 按 spec §2 重建六字段 frontmatter | P0 | ✅ 已完成 | 顺序固定 `name`→`description`→`en_description`→`zh_displayName`→`category`→`en_category`；中文描述取提交态译文、英文取上游最新版；上游 `license` / `version` / `user-invocable` / `allowed-tools` / `hooks` / `metadata` 原文保留且 `metadata` 居末 |
| 3 | 统一描述书写格式与换行符 | P1 | ✅ 已完成 | 描述改用 `|-` 块标量（避免双引号单行转义风险）；14 个文件规范为 LF，符合 `.gitattributes` 的 `skills/** text eol=lf` |
| 4 | 同步 `data/skills-data.json` | P0 | ✅ 已完成 | 14 个技能的 `description` / `enDescription` 与磁盘契约字段对齐；`total` 由可见技能数实算（167） |
| 5 | 刷新 `data/skills-metrics.json` | P1 | ✅ 已完成 | 仅刷新 14 个更新技能的 `size` / `files`（磁盘实算），`popularity` 沿用原值；其余技能指标与「桌面与客户端」空分类登记为后续任务（tasks.md #1–#3） |
| 6 | 重建内联数据 | P1 | ✅ 已完成 | `npm run sync:data` → total=167 / skills=168 / 13 个活跃分类，data 与内联口径一致 |
| 7 | 版本 bump 1.16.11 → 1.16.12 | P2 | ✅ 已完成 | package.json / README·README.en 徽章 / src 头注释·meta / DESIGN.md 头版本 / wireframes 页脚 / CHANGELOG；并纠正 spec.md·project.md 头版本（1.16.10）与 tasks.md 头部（v1.16.10）漂移 |
| 8 | 门禁校验 | P0 | ✅ 已完成 | `validate-skills.mjs` 168 技能零软警告 · `npm test` 7/7 · `check-inline-js.mjs` 4/4 · `check-version.mjs` 通过；`tsc --noEmit` 因本机无 `node_modules` 未执行（待 CI） |

### 说明
- 上游同步只负责技能正文与资源，`skills/<name>/SKILL.md` 的 §2 六字段属本仓库契约，故恢复契约字段而不回退上游正文改动。
- `bailian-web-search` 上游为纯中文技能（无英文原文），沿用仓库既有惯例（`browser-automation` / `cloudbase` 同）以中文原文填充 `en_description`，data 层 `enDescription` 同步为上游扩展后的完整中文（563 字符）。
- `short-drama-write` 采用上游修正后的中文措辞（「保留作者原文并规范化」），英文段沿用提交态原文（上游未提供英文）。
- 恢复过程使用一次性临时脚本（已删除），未向仓库引入 `SKILL.md`→data 生成脚本，保持 spec §8.2 的既定设计取舍。

---

## 迭代二十七：修复非法 YAML frontmatter、收录 wordpress-pro 并新增 YAML 校验门禁（v1.16.13，已完成）

> 来源：用户指令「更新所有skill」。对磁盘全部 169 个技能做真实 YAML 解析 + §2 六字段 + data 层三项全量审计，发现 7 个技能的 frontmatter **是非法 YAML**（标准解析器加载即失败）、1 个新技能未收录、8 个技能 data 层与磁盘脱节——此前 `validate-skills.mjs` 的宽松行解析无法发现此类损坏。

### 变更与验证
| # | 任务 | 优先级 | 状态 | 备注 |
|---|---|---|---|---|
| 1 | 全量审计 169 个技能 | P0 | ✅ 已完成 | 真实 YAML 解析 + 六字段齐备 + `name`==目录名 + 分类合法性 + data 逐字比对；发现 7 非法 YAML / 1 未收录 / 8 处脱节 |
| 2 | 修复 7 个非法 YAML frontmatter | P0 | ✅ 已完成 | `rust-skills`（英文描述截断成孤立块）· `logo-designer`·`hyperframes`·`google-agents-cli-adk-code`（重复孤立块）· `clerk-nextjs-patterns`（行尾截断）· `browser-automation`（顶格多行 plain scalar + 字面 `\n`）· `code-review`（双引号标量 `\\"` 过度转义） |
| 3 | 收录新技能 `wordpress-pro` | P0 | ✅ 已完成 | 补齐 §2 六字段（中文描述 + 英文原文 + 分类 `WordPress 与 CMS`），收录进 `data/skills-data.json`（标签 `wordpress`/`web-frontend`/`security`）与 `data/skills-metrics.json`（6 文件 / 144983 字节） |
| 4 | 同步 data 层与磁盘 | P0 | ✅ 已完成 | `rust-skills` 51→398 · `clerk-nextjs-patterns` 68→75 · `browser-automation` 59→274 / 277→274 · `code-review` 421→417 · `agent-browser` 941→925；`total` 实算 168（总技能 169，1 隐藏） |
| 5 | 重建内联数据 | P1 | ✅ 已完成 | `npm run sync:data` → total=168 / skills=169 / 13 个活跃分类 |
| 6 | 新增 `tools/check-skill-yaml.mjs` 门禁 | P0 | ✅ 已完成 | `npm run validate:yaml`：Bun.YAML 真实解析 + 六字段 + 分类映射 + LF 检查；已接入 CI `validate` job，堵住「静默损坏」复发 |
| 7 | 文档同步 | P2 | ✅ 已完成 | `docs/spec.md` §2 校验现状两层→三层 · `docs/project.md` 工具清单补新脚本 · README/README.en 徽章与规模数字（168→169 / 167→168） |
| 8 | 版本 bump 1.16.12 → 1.16.13 | P2 | ✅ 已完成 | package.json / README 双语徽章 / src 头注释·meta / DESIGN.md 头版本 / wireframes 页脚 / CHANGELOG |
| 9 | 门禁校验 | P0 | ✅ 已完成 | `validate-skills.mjs` 169 技能零软警告 · `check-skill-yaml.mjs` 169/169 · `npm test` 7/7 · `check-inline-js.mjs` 4/4 · `check-version.mjs` 通过；`tsc --noEmit` 因本机无 `node_modules` 未执行（待 CI） |

### 说明
- 损坏根因是上游同步 / 历史手工编辑产生的**孤立缩进块**（块标量内容与其键分离）与**转义过度**；宽松行解析只看「键是否存在」，故长期未被发现——本轮以真实 YAML 解析器兜底并接入 CI。
- `browser-automation` 与 `bailian-web-search` 同属纯中文上游技能，沿用仓库惯例以中文原文填充 `en_description`；其 `en_description` 中原先的字面量 `\n` 改为真实换行，data 层同步。
- `data/skills-data.json` 仍为手工维护（spec §8.2 既定取舍），本轮未引入 `SKILL.md`→data 生成脚本；逐字一致性复核与残留引号清理登记为后续任务（tasks.md #4–#5）。

---

## 迭代二十八：页脚链接化与构建号格式统一（v1.16.14，已完成）

> 来源：用户指令「记住并更新项目规范：页脚区增加/修改版本号和 build 编号」「优化页脚区的设计」「继续改进」。全局规范同时写入项目记忆（页脚唯一版本展示位 + 10 位 `yymmddhhmm` 构建号）。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|---|---|---|---|
| 1 | 页脚识别区链接化 | P2 | ✅ 已完成 | 仓库名 → GitHub 仓库、MIT 协议 → LICENSE、版本号 → `/releases/tag/vX.Y.Z` |
| 2 | 构建号按钮化 | P2 | ✅ 已完成 | 悬浮显示可读构建时间、点击复制完整版本信息并 toast 反馈 |
| 3 | 构建号格式统一 10 位 | P1 | ✅ 已完成 | `scripts/inject-ga.mjs` 与 `server/config.js` 由 `yyyymmddhhmm` 改为 `yymmddhhmm`（2 位数年份） |
| 4 | 移动端堆叠与 a11y | P2 | ✅ 已完成 | 品牌 → 动作 → 构建元数据各占整行；CTA 区改 `<nav aria-label>` |
| 5 | 版本 bump 1.16.13 → 1.16.14 | P2 | ✅ 已完成 | package.json / README 双语徽章 / src 头注释·meta / CHANGELOG |

---

## 迭代二十九：UI 布局与元素对齐修正（v1.16.15，已完成）

> 来源：用户提交页面截图「发现现有应用 UI 存在问题，改进 UI 布局设计，对齐元素等」。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|---|---|---|---|
| 1 | Hero 两栏等高与插图裁切 | P2 | ✅ 已完成 | `align-items: stretch`；`preserveAspectRatio` 改 `xMidYMin meet` + 底部渐隐遮罩 |
| 2 | 工具栏控件等高对齐 | P2 | ✅ 已完成 | 搜索框固定 38px、圆角统一 10px、结果计数右对齐栅格边界 |
| 3 | 占比图图例裁切修复 | P1 | ✅ 已完成 | 移除 `max-height:180px` 内部滚动，改 `grid-auto-rows:1fr` 等高行 |
| 4 | 卡片内部对齐 | P2 | ✅ 已完成 | 描述固定 2 行、收藏按钮与头像同轴、投票按钮 40→34px |
| 5 | 版本 bump 1.16.14 → 1.16.15 | P2 | ✅ 已完成 | package.json / README 双语徽章 / src 头注释·meta / CHANGELOG |

---

## 迭代三十：页脚三段式版权页布局（v1.16.16，已完成）

> 来源：用户指令「优化页脚区布局设计，给出改进建议」「实施改进」「提交推送」；提交 `c0eba092` 已推送 `origin/main`。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|---|---|---|---|
| 1 | 左栏 colophon 三行 | P2 | ✅ 已完成 | 品牌 + 协议 + `© 年份 · vX.Y.Z · build yymmddhhmm`，年份动态生成 |
| 2 | 辅助导航补齐入口 | P2 | ✅ 已完成 | 关于 / 更新日志 / 提交 Issue，中英字典同步新增 3 键 |
| 3 | 交互与可访问性 | P2 | ✅ 已完成 | Star 上浮阴影、统一 `:focus-visible` 焦点环、`#footerBuild` 运行时 aria-label 含构建号 |
| 4 | 响应式与间距 | P2 | ✅ 已完成 | 新增 900px 断点；≤640px 居中堆叠；桌面内边距 32/36px |
| 5 | 版本 bump 1.16.15 → 1.16.16 | P2 | ✅ 已完成 | package.json / README 双语徽章 / src 头注释·meta / CHANGELOG |

---

## 迭代三十一：国际化三语升级 + 全量文档同步（v1.16.17，已完成）

> 来源：用户指令「完善国际化的所有字符串」「更新全局项目规范：默认简体中文，第二繁体中文，第三英语」「继续推进剩余任务。更新项目里的所有文档」。全局语言优先级规范已写入项目记忆。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|---|---|---|---|
| 1 | 三语 i18n 核心 | P1 | ✅ 已完成 | `SUPPORTED=[zh,tw,en]`、回退链、`html lang=zh-Hant`、三语循环、`loadEnum` 校验 |
| 2 | 字典全量补齐 | P1 | ✅ 已完成 | 新增繁体 99 键（zh/tw/en 键位 99/99/99 校验通过）；补 en 缺失 5 键；去重 `filter.all` |
| 3 | 静态文案与 CSS 三语 | P1 | ✅ 已完成 | `.zh`/`.tw`/`.en` 三节点互斥显隐、`data-tip-tw`、卡片/详情繁体态回退规则 |
| 4 | 设置面板与 a11y | P2 | ✅ 已完成 | 语言三选项、`aria-labelledby` 补 tw、Hero 三标题 aria-hidden 三态 |
| 5 | 全量文档同步 | P2 | ✅ 已完成 | README 双语 · docs 五份（tasks/tasks-done/spec/project/AGENTS）· prototype 三份规范 + wireframes 页脚 · .github 两份协作文档 · CHANGELOG 补 4 个 release 锚点 |
| 6 | 版本 bump 1.16.16 → 1.16.17 | P2 | ✅ 已完成 | package.json / README 双语徽章 / src 头注释·meta / CHANGELOG / 全量文档头版本 |

### 说明
- 技能数据层（`data/skills-data.json`）仅有简体中文名与英文原文，**暂无繁体技能数据**；繁体界面下卡片/详情标题回退「简体名 + 英文副标题」，数据级繁体化（构建期转换）登记为后续可选任务。
- `docs/tasks.md` 的 5 项 P3 数据工程任务（补录「桌面与客户端」技能、全量重算 `size/files`、收敛 `popularity` 口径、清理描述残留引号、复核 data 与磁盘逐字一致性）仍为**未完成**，属数据层独立迭代，本轮文档线未改动数据。

---

## 迭代三十二：CI 全绿自动发布 Releases（v1.16.18，已完成）

> 来源：用户指令「更新项目规范：在 Github Actions 所有工作流全绿以后，自动发布 Releases」。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|---|---|---|---|
| 1 | `ci.yml` release job 改造 | P1 | ✅ 已完成 | 触发扩展为 `refs/tags/v*` **或** `refs/heads/main`；main 全绿后经 GitHub API 自动创建 `v{version}` 注解 tag（`target_commitish` = 本次 HEAD，与部署同提交）并发布 |
| 2 | 幂等闸门 | P0 | ✅ 已完成 | 发布前 `getReleaseByTag` 查询，已存在即整体跳过——版本未 bump 的普通 push 不重复发版，标签重跑不覆盖 |
| 3 | 安全边界 | P2 | ✅ 已完成 | 建 tag 走 action-gh-release（API），保持 `persist-credentials: false` 不回退 git 凭据；`tag_name` 由 `package.json` 解析而非 `ref_name`（main 触发时 ref 无 tag 名） |
| 4 | 规范文档同步 | P2 | ✅ 已完成 | `docs/AGENTS.md`（发版 + 质量门禁）· `docs/spec.md` §4 · `.github/CONTRIBUTING.md`（`npm run tag` 降级为手动补发路径 + 发布章节） |
| 5 | 版本 bump 1.16.17 → 1.16.18 | P2 | ✅ 已完成 | package.json / src 头注释·meta / README 双语徽章 / docs 四份头版本 / prototype 三份 + wireframes 页脚 / CHANGELOG |

### 说明
- 「所有工作流全绿」当前由单一流水线 `ci.yml` 的 `needs` 链保证（validate → build → e2e → deploy → release）；release 位于链尾，即等价于全绿后发布。若未来新增独立 workflow，需改用 `workflow_run` 聚合或多工作流 `needs`，届时同步本节。
- 部署 job 在未配置 `EDGEONE_API_TOKEN` 时为跳过（成功态），不阻断自动发布。

---

## 迭代三十三：全量文档一致性审查修正（并入 v1.16.18，已完成）

> 来源：用户指令「全面审查并更新项目中所有文档……输出一份变更清单」。审查基准：代码库实态（13 分类 / 169 技能（1 隐藏）/ total 168 / API 契约 / v1.16.18 CI）。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|---|---|---|---|
| 1 | 矛盾统一：「data 构建产物」说法 | P0 | ✅ 已完成 | SUPPORT.md FAQ、PR 模板与 spec §3/§8.2 矛盾，统一为「手工维护 + sync:data」 |
| 2 | 分类口径统一（14 vs 13） | P1 | ✅ 已完成 | README 双语简介/规模表、CONTRIBUTING、spec、project.md 统一「契约 14 类、活跃 13 类」 |
| 3 | 失效引用清理 | P1 | ✅ 已完成 | README 断链、AGENTS `openspec-implementation`、`live_page.html`、`.gitignore` 幽灵规则 |
| 4 | 架构描述纠偏 | P1 | ✅ 已完成 | spec §2.1/§3.3 内联派生注入；DESIGN/COMPONENTS 过时路径全部改为内联实现 + `scripts/` |
| 5 | 数字修正 | P2 | ✅ 已完成 | `src/index.html` meta/og/twitter 167→168、头注释路径标签 |
| 6 | CHANGELOG 锚点 | P2 | ✅ 已完成 | 补 5 个缺失锚点 + 旧双轨体系重复定义去重（12 个） |
| 7 | 术语与引用统一 | P2 | ✅ 已完成 | 「双语」残留→三语、README 章节名引用、两层→三层校验、build→sync:data |

### 遗留待人工确认（不擅改）
1. README「已对接 GitHub Pages」——仓库无 GH Pages 工作流/配置，已改为仅 EdgeOne Pages，如确有站外 GH Pages 请回改；
2. CHANGELOG 旧双轨版本体系（1.20.x 与 2026-08 的 1.16.x）与现行 1.16.x **tag 名冲突**（同名 tag 对应两个历史小节），属历史治理决策，本轮仅去重锚点定义、保留全部历史记录；
3. `prototype/DESIGN.md` 中 v1.19/v1.20 历史版本注记（§4.5/§6/§8）——已对关键段落加「历史注/已移除」标注，其余存档原文保留，是否深度重写待定；**v1.16.19 已整理 §6 三条互相矛盾的长注为当前实现契约摘要**，其余历史段落仍存档。
4. spec §8.5「edge-worker.js 随部署保证」维持原「待确认」状态。

---

## 迭代三十四：全量代码审查、规范对齐与单文件豁免复核（v1.16.19，已完成）

> 来源：用户指令「审查项目代码，识别并修复代码 bug、语法错误、安全漏洞和性能问题；对齐规范文档和原型；语义化 ID；拆分 >200 行源码；测试功能完整性与鲁棒性；更新文档与项目记忆；版本 bump；提交并推送」。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|---|---|---|---|
| 1 | 安全修复 | P0 | ✅ 已完成 | 清除 `agent-skills-hub.code-workspace` 明文 IDE accessToken（脱敏后重新纳入版本控制，历史提交中的 token 需使用者轮换）；详情弹窗外链加 `safeExternalUrl()` http/https 协议白名单 |
| 2 | 健壮性修复 | P1 | ✅ 已完成 | `edge-worker.js` 回源失败 502 兜底 + KV list 两种形态兼容；`server/store.js` 退出前强制落盘；`fallbackCopy` 按真实结果反馈 + `finally` 清理；`shareRepo` / `verify-storage` 补 Promise 拒绝兜底 |
| 3 | 性能优化 | P2 | ✅ 已完成 | GET /api/votes 串行 N+1 → `Promise.all`；`server/pages.js` 首页注入结果按 `mtimeMs + size` 缓存 |
| 4 | 构建链跨平台修复 | P1 | ✅ 已完成 | `npm run build` 去掉 Unix 专用 `NODE_ENV=production` / `cp`；`inject-ga.mjs` 从 `src/index.html` 生成 `out/index.html`，占位符残留硬失败（旧版静默跳过会部署空白页） |
| 5 | 语义化 ID 规范化 | P1 | ✅ 已完成 | 92 个 camelCase id → kebab-case，同步 CSS/JS/ARIA/e2e/三份原型；`detail-title` 单一声明消除重复；移除 `data-alias` 双 id 语义；新增 `DESIGN.md §4.7` ID 契约 |
| 6 | 原型与规范对齐 | P1 | ✅ 已完成 | `prototype/template.html` 重写为 DOM 结构契约（清除废弃占位符）；`wireframes.html` 页脚三段式 + build 号；`states.html` id kebab 化；三份 favicon 悬空引用修正；DESIGN/COMPONENTS/spec 矛盾条款纠正 |
| 7 | 拆分复核 | P1 | ✅ 已完成 | 自有源码 27 个 JS/MJS 全部 ≤200 行（最大 `verify-storage.mjs` 186 行）；`src/index.html` 按 spec §7 红线 10 作为自包含单文件应用豁免；`skills/` 为上游技能包；设计稿 HTML 不拆 |
| 8 | 测试与门禁 | P0 | ✅ 已完成 | 单测 6/6、check-version / check-inline-js / validate:yaml / tsc、27 文件语法、id/版本/资源门禁；`verify-storage` 21 项、`e2e` 2/2（本机 Edge 通道）、浏览器核心流程 13 项 0 异常、`npm run build` 产物注入校验 |
| 9 | 文档与版本同步 | P1 | ✅ 已完成 | CHANGELOG 1.16.19、README 双语功能/验证说明、spec/project/DESIGN/COMPONENTS、tasks 头版本、项目记忆（`project_v1_16_19_audit.md`）；版本 1.16.18 → 1.16.19 |

### 说明
- `docs/tasks.md` 的 5 项 P3 数据工程任务仍为**未完成**，本轮未触碰 `data/skills-data.json` 与 `data/skills-metrics.json`。
- `next build` 自动改写的 `tsconfig.json` / `next-env.d.ts` 已还原，不纳入提交（后者引用 `.next/types/*`，CI 仅跑 tsc 时会失败）。
- `out/` / `test-results/` / `playwright-report/` 已加入 `.gitignore`，构建与测试产物不入库。

---

## 迭代三十五：全量文档同步至 v1.16.21（2026-11-19）

| # | 任务 | 优先级 | 状态 | 备注 |
|---|---|---|---|---|
| 1 | SEO/GEO 能力落地 | P1 | ✅ 已完成 | v1.16.20：页面 SEO meta 完善、单一 h1、JSON-LD 四类实体、静态可抓取技能目录与 FAQ、`llms.txt` / `llms-full.txt` / `robots.txt` / `sitemap.xml`、public/data 数据副本；生成脚本幂等并挂入 `sync:data` / `build` |
| 2 | 全量版本展示位同步 | P1 | ✅ 已完成 | 按 PR 模板清单将 README 双语、docs 四文档、prototype 六文件、.github 四文档的头版本/徽章统一至 v1.16.21；历史注记与 CHANGELOG 旧小节保持原样 |
| 3 | 协作文档补 SEO/GEO 维护流程 | P2 | ✅ 已完成 | AGENTS 数据纪律/质量门禁、CONTRIBUTING 部署配置、PR 模板清单补充 `npm run sync:seo` 与生成区勿手改约定；IMPROVEMENT-SPEC 历史基线加当前版本指针 |
| 4 | 生成物与门禁复核 | P1 | ✅ 已完成 | 重跑 `sync:seo`（sitemap / JSON-LD 的 `dateModified` 随版本日期）、check-version / check-inline-js / tsc / 单测 / 版本与数字一致性校验全通过 |
| 5 | Vercel 输出目录修复 | P1 | ✅ 已完成 | 新增 `vercel.json`（framework / buildCommand / outputDirectory=out），修复 `STATIC_BUILD_NO_OUT_DIR`；全量文档与版本同步至 1.16.22 |

---

## 迭代三十六：六维诊断全面整改（v1.21.0，2026-11-23）

**触发**：以「技能分析」视角对应用做六维系统诊断（功能完整性 / 性能稳定性 / 体验交互 / 代码质量 / 安全风险 / 可扩展性），随后按结论全面整改。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 数据链路单一源治理 | P0 | ✅ 已完成 | `scripts/sync-inline-data.mjs` 增加「静态发布副本」与「边缘白名单」单向生成；新增 `tools/lib/data-sync.test.mjs`（6 项断言）校验权威源 → 内联 / public 副本 / Serverless 白名单全链路一致 |
| 2 | 三后端契约统一 | P0 | ✅ 已完成 | 新增 `server/api-contract.js` 作为共享契约单一来源（限流 → 存储 → 白名单 → JSON → 名称判定顺序与文案）；本地 Express / Vercel Functions / EdgeOne 边缘函数统一接入；`tools/lib/api-contract.test.mjs`（12 项）含边缘函数源码断言 |
| 3 | 边缘函数白名单 fail-closed | P0 | ✅ 已完成 | `edge-worker.js` 由「仅格式校验」改为内联 169 个精确技能名 + 白名单为空即拒绝（503），与 server 端语义对齐；文件由 219 行压缩至 196 行 |
| 4 | 修复「复制安装命令」按钮失效 | P0 | ✅ 已完成 | `#copy-cmd-btn` 从未绑定点击监听（打开详情反而立即复制一次）；详情弹窗改为 `#dialog` 一次性事件委托（关闭 / 复制名 / 复制命令 / 导出反馈 / 相关技能），消除监听器随打开次数累积 |
| 5 | 前端渲染性能优化 | P1 | ✅ 已完成 | `.card` 增加 `content-visibility: auto` + `contain-intrinsic-size: auto 220px`，离屏卡片跳过布局绘制；搜索防抖（120ms）与分页（36/页）沿用既有实现 |
| 6 | 语言常量去重与 i18n 门禁 | P1 | ✅ 已完成 | 删除死常量 `SUPPORTED_LANGS` 与第二份语言数组，统一取 `I18N.supported` / `I18N.fallback`；新增 `tools/lib/i18n-parity.test.mjs`（6 项）校验三语键位、语言优先级、BCP-47 映射与繁体分类覆盖 |
| 7 | 技能指标实算与口径收敛 | P1 | ✅ 已完成 | 新增 `scripts/sync-metrics.mjs`：按磁盘实算 `size` / `files`，`popularity` 口径定义为「其它技能描述提及次数」；169 个技能 75 条历史快照被纠正（如 `canvas-design` 404B/1 文件 → 5,553,917B/83 文件） |
| 8 | 数据层残留引号清理 | P2 | ✅ 已完成 | 新增 `scripts/clean-data-quotes.mjs`（幂等），清理 13 处 `enDescription` 首尾成对引号；SKILL.md ↔ data 一致性核对差异 0 条 |
| 9 | CI 门禁补强 | P1 | ✅ 已完成 | 新增「技能指标与磁盘实算一致」（`npm run check:metrics`）与「构建产物校验」（版本注入 + 占位符残留检查）两步；`npm test` 自动纳入 3 个新测试文件 |
| 10 | 版本号选用避坑 | P1 | ✅ 已完成 | 历史 CHANGELOG 已存在 1.17.x 与 1.20.68，本次 bump 取 **v1.21.0**（高于历史最高），避免 tag 冲突导致 CI 自动发版幂等跳过 |
| 11 | 临时产物清理 | P2 | ✅ 已完成 | 清除 `scripts/_tmp_docA.mjs` 等会话级临时脚本；`.gitignore` 补 `.tmp/` |
---

## 迭代三十七：EdgeOne Pages 构建产物目录修复（v1.21.1，2026-11-23）

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 修复 EdgeOne 构建后 lstat .next 失败 | P0 | ✅ 已完成 | 平台日志：`npm run build` 成功生成 `out/index.html`（11 文件），但收集产物阶段报 `ENOENT lstat .next`（exit 18）；新增根 `edgeone.json` 声明 `buildCommand: "npm run build"` + `outputDirectory: "out"`（顶层字段覆盖控制台默认行为） |
| 2 | 配置职责澄清与文档同步 | P1 | ✅ 已完成 | `edgeone.json`（构建配置）≠ `edgeone.config.json`（边缘函数路由 / KV 绑定）；官方文档确认纯静态站点无需 `framework` 字段；同步 `docs/spec.md` §4、`docs/project.md` 目录表、README 双语 EdgeOne 段、CHANGELOG 1.21.1 小节 |
| 3 | 版本同步 | P1 | ✅ 已完成 | v1.21.0 → v1.21.1（package.json / src 头注释·meta / 双语 README 徽章 / docs 头版本 / DOM 契约 / CHANGELOG） |

---

## 迭代三十八：任务清单复核与状态治理（v1.21.2，2026-11-23 22:51 UTC+8）

> 来源：用户指令「查看 `docs/tasks.md` 任务进度，把已完成任务移入 `docs/tasks-done.md`；更新未完成任务优先级与状态并记录时间戳；随后推进并完成所有剩余任务；完成后同步任务文档」。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 核对 tasks.md 已完成项与归档范围 | P1 | ✅ 已完成 | 当前 tasks.md 无已完成项可迁移；tasks-done.md 已归档至迭代三十七；修正 tasks.md 头部「迭代一至三十六」为「迭代一至三十七」 |
| 2 | 逐项复核 4 个未完成任务的可推进性 | P1 | ✅ 已完成 | #1 `skills/` 169 目录 / 13 分类实算无桌面与客户端素材；#2 需 EdgeOne 控制台账号/token；#3 本机 `curl` 生产因 `CRYPT_E_REVOCATION_OFFLINE` 失败；#4 本机无 Python/opencc 与 opencc-js，UI 已有 `tw \|\| zh` 回退但数据缺 `tw*` 字段。四项均登记为⛔阻塞 |
| 3 | 更新优先级与状态、记录时间戳 | P1 | ✅ 已完成 | #3 P3→P2、#2 P3→P4；新增「状态说明」区分待开始/阻塞/已完成；时间戳 2026-11-23 22:51 UTC+8 |
| 4 | 同步版本至 v1.21.2 与全局展示位 | P1 | ✅ 已完成 | package.json / src 头注释·meta / 双语 README 徽章 / docs 头版本 / CHANGELOG |

> **未完成项**：4 个阻塞任务均需外部条件解除（真实技能素材、EdgeOne 控制台访问、可联网验证环境、繁体转换工具/译文）。本次**未编造数据或验证结果**，阻塞项保留在 `docs/tasks.md`。

---

## 迭代三十九：线上 API 可达性复核与缺陷登记（v1.21.5，2026-11-24 11:34:27 UTC+8）

> 来源：用户指令「查看 `docs/tasks.md` 任务进度，把已完成任务移入 `docs/tasks-done.md`；更新未完成任务优先级与状态并记录时间戳；随后推进并完成所有剩余任务；完成后同步任务文档」。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 线上 API 可达性与写接口联调复核（原 tasks.md #3） | P2 | ✅ 已完成 | 用 `curl --ssl-no-revoke` 绕过 Windows Schannel 证书吊销检查离线问题，实测 `skills.ewuse.com`：首页 / `/llms.txt` / `/data/skills-data.json` 均 200（`Server: edgeone makers`），`/api/votes`、`/api/favorites` 的 GET/OPTIONS 全部 **404** → 复核完成，发现生产 API 不可达缺陷。仅做只读探测，未执行写操作、未污染生产数据 |
| 2 | 缺陷登记与优先级调整 | P0 | ✅ 已完成 | 新增 tasks.md #5「修复生产 `/api/*` 404」P0；#2「EdgeOne 边缘函数重新部署」P4→P0（修复前置）；#4 备注补充 Bun 可用、需授权安装 opencc-js；#1 维持阻塞 |
| 3 | 版本同步与时间戳 | P1 | ✅ 已完成 | v1.21.4 → v1.21.5；时间戳 2026-11-24 11:34:27 UTC+8 |

> **剩余未完成项**：#1 缺真实技能素材；#2/#5 需平台侧操作（EdgeOne 控制台或切换 Vercel，即 CI/CD 评审中 P0-2「平台统一」）；#4 需授权安装 opencc-js。四项均保留在 `docs/tasks.md`，未编造完成结果。

---

## 迭代四十：skills 同步后的文档与口径对齐（v1.21.8，2026-12-28 23:58 UTC+8）

> 来源：用户指令「更新项目里的文档」。审查基准：`package.json` v1.21.8 与磁盘/数据层实算（60 技能 / 59 可见 / 12 活跃分类 / 1 隐藏 `agent-browser`）。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 版本展示位统一至 v1.21.8 | P1 | ✅ 已完成 | `README.md` / `README.en.md` 徽章、`docs/AGENTS.md` / `docs/project.md` / `docs/spec.md` / `prototype/DESIGN.md` / `prototype/COMPONENTS.md` 版本头、`src/index.html` 头注释与 `app-version` meta；`node tools/check-version.mjs` 校验通过 |
| 2 | 规模数字与分类口径对齐 | P1 | ✅ 已完成 | 双语 README 169→60 / 168→59 / 13→12（「文档与内容」「桌面与客户端」暂无技能）；`docs/spec.md` §2.1、`.github/CONTRIBUTING.md`、`docs/tasks.md` 同步修正 |
| 3 | 修复失效引用与陈旧描述 | P2 | ✅ 已完成 | 移除已不存在的 `skills/skill-creator/` 链接（README 双语、`docs/AGENTS.md`、`.github/CONTRIBUTING.md`），许可证示例改为 `skills/pdf/LICENSE.txt`；README 双语「`output: export`」改为实际 `scripts/build-static.mjs` → `out/` |
| 4 | 未完成任务复核与时间戳 | P1 | ✅ 已完成 | 复核 #1/#4 阻塞项并按当前 60 技能 / 59 条数据更新备注；时间戳 2026-12-28 23:58 UTC+8 |
| 5 | 技能契约与数据链路收尾 | P0 | ✅ 已完成 | 60 个 `SKILL.md` 补齐 §2 六字段并统一 LF，`validate-skills` / `check-skill-yaml` 全通过；修复 `prototype-2` 名称不一致与 `vercel-react-native-skills` 描述解析；清理 `.hyperframes.staged-*` 暂存目录；`data/skills-data.json` 收敛 169→60 并收录 2 个新技能，`sync:metrics` / `sync:data` / `CATEGORY_TW` 与 36 项单测全绿 |

> **剩余未完成项**：`docs/tasks.md` 4 项（#1 桌面与客户端素材、#2/#5 EdgeOne 部署与生产 API 404、#4 繁体化授权），均需外部条件，未编造结果。

---

## 迭代四十一：未翻译技能中文化并收录（v1.21.9，2026-12-29 08:49 UTC+8）

> 来源：用户指令「继续处理未翻译的技能」。盘点 61 个 `SKILL.md`：仅 `vercel-react-best-practices` 缺中文 `description` / `zh_displayName` / 分类，其余 7 个疑似项均为含英文专有名词的中文描述。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 翻译并补齐 §2 六字段契约 | P0 | ✅ 已完成 | `vercel-react-best-practices` 补中文完整描述与中文名「Vercel React 性能优化」，归属「前端开发 / Frontend Dev」，保留原英文 `en_description`；`validate-skills` 61/61、`check-skill-yaml` 61/61 通过 |
| 2 | 同步展示数据与派生链路 | P0 | ✅ 已完成 | `data/skills-data.json` 新增条目（61 条 / 60 可见 / 1 隐藏）；`sync:metrics` 0 差异、`sync:data` 重建内联数据、发布副本、白名单（61 个）与 SEO/GEO 资产 |
| 3 | 版本与文档同步 | P1 | ✅ 已完成 | 版本展示位统一至 v1.21.9，双语 README 规模数字同步 61/60，CHANGELOG 新增 1.21.9；`check-version` / `check-inline-js` / 36 项单测全绿 |

> **剩余未完成项**：`docs/tasks.md` 4 项均需外部条件（真实素材 / EdgeOne 平台操作 / 繁体化授权），未编造结果。

---

## 迭代四十二：首页卡片网格固定每行三列（v1.21.10，2026-12-29 18:49 UTC+8）

> 来源：用户指令「优化应用页面列表显示为每行三个卡片」。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 卡片网格固定每行 3 列 | P1 | ✅ 已完成 | `src/index.html` 的 `.grid` 改为 `repeat(3, minmax(0, 1fr))`；`≤1024px` 保持 2 列、`≤640px` 保持 1 列、列表视图（`.grid.list`）单列不变 |
| 2 | 版本与文档同步 | P2 | ✅ 已完成 | 版本展示位统一至 v1.21.10；同步 `prototype/DESIGN.md` §5 与 `prototype/COMPONENTS.md` 网格说明；CHANGELOG 新增 1.21.10 |

> **剩余未完成项**：`docs/tasks.md` 4 项均需外部条件（真实素材 / EdgeOne 平台操作 / 繁体化授权），未编造结果。
---

## 迭代四十三：应用页脚区两层布局优化（v1.21.12，2026-12-30 UTC+8）

> 来源：用户指令「优化应用页脚区布局设计」（附图为旧三段式页脚）。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 页脚重构为两层布局 | P1 | ✅ 已完成 | 主行品牌锚点（缩小版顶栏 logo + 衬线名称 + MIT 协议）+ 右侧导航/动作簇（细竖线分组）；底栏细分隔线下置版权、版本徽章与 build；375/659/1440px 亮暗主题实查无横向溢出 |
| 2 | 交互与可访问性打磨 | P2 | ✅ 已完成 | Star 稳定 hover 无位移、Share 触控高度 ≥36px、保留焦点环 / 三语 i18n / `prefers-reduced-motion` |
| 3 | 契约与版本同步 | P2 | ✅ 已完成 | 同步 `prototype/DESIGN.md` §4.6 与 `prototype/template.html` DOM 契约；版本展示位统一至 v1.21.12，CHANGELOG 新增 1.21.12 |

> **剩余未完成项**：`docs/tasks.md` 4 项均需外部条件（真实素材 / EdgeOne 平台操作 / 繁体化授权），未编造结果。

---

## 迭代四十四：生产平台收敛至 Vercel（v1.21.19，2027-01-01 UTC+8）

> 来源：用户指令「继续推进项目的剩余任务」，并在方案确认中选定「收敛到 Vercel」（对应 `docs/tasks.md` #2）。复核同时发现 `skills.ewuse.com` 已无 A 记录（apex `ewuse.com` 解析正常）。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 平台决策与 CI 部署切换 | P0 | ✅ 已完成 | `deploy` job 由 `npx edgeone pages deploy ./out` 改为 `vercel pull` → `vercel build` → `vercel deploy --prebuilt`，静态站点与 `api/*` Serverless Functions 同项目、同源；密钥改为 `VERCEL_TOKEN` / `VERCEL_ORG_ID` / `VERCEL_PROJECT_ID`（缺省仍硬失败，PR 预览降级告警）；PR 预览评论标记改为 `vercel-preview` |
| 2 | 健康检查覆盖 `/api/*` | P0 | ✅ 已完成 | 3 项扩为 7 项：`/`、`/llms.txt`、`/data/skills-data.json`，以及 `/api/votes`、`/api/favorites` 的 OPTIONS 204 与 GET 200；10 次重试，任一失败即阻断发版 |
| 3 | EdgeOne 降级为回退并同步文档 | P1 | ✅ 已完成 | `docs/spec.md`、`docs/project.md`、`docs/README.md`、`README.md`、`README.en.md`、`.github/CONTRIBUTING.md`、`prototype/DESIGN.md`、`docs/AGENTS.md` 统一为「Vercel 唯一生产平台 + EdgeOne 仅回退并标注数据边界」；`docs/production-readiness.md` 6.5 标为已落地、6.2 更新为 7 项检查、§3 密钥条目改写 |
| 4 | 任务台账与版本 | P2 | ✅ 已完成 | `docs/tasks.md` #2 改为「平台侧待配置」并记录 2027-01-01 复核（域名无 A 记录）；CHANGELOG 新增 1.21.19；版本展示位统一至 v1.21.19；构建构件留存期 1 天 → 7 天 |

> **剩余未完成项**：`docs/tasks.md` #2 平台侧配置（Vercel 项目 + 三个密钥 + `BLOB_READ_WRITE_TOKEN` / `GA_MEASUREMENT_ID` + `skills.ewuse.com` 解析 + 首部署复测）；#1 缺真实桌面/客户端技能素材；#3 需授权安装 `opencc-js`。v1.21.14–v1.21.18 的变更记录见 `CHANGELOG.md`，未在本文件补写编年。

---

## 迭代四十五：技能数据级繁体化（v1.21.20，2027-01-01 UTC+8）

> 来源：用户指令「以后自动继续，不用问我」——据此解除 `docs/tasks.md` #3「需授权安装工具」的阻塞前提，按既有复核结论推进。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 派生脚本与工具授权 | P1 | ✅ 已完成 | 新增 `scripts/sync-tw.mjs`（`npm run sync:tw` / `check:tw`），`bun add -d opencc-js@1.4.2`（`bun.lock` 同步）；以 `s2twp` 简体→繁体·台湾正体派生 `tw` / `twDescription`，固定字段序、幂等 |
| 2 | 数据与内联链路 | P0 | ✅ 已完成 | 61 条技能全部补齐繁体字段；`npm run sync:data` 单向同步内联 `window.SKILLS_DATA`、`public/data/skills-data.json` 副本与白名单；`check:metrics` 0 差异 |
| 3 | 前端繁体态读取真实数据 | P1 | ✅ 已完成 | `src/index.html`：卡片标题/描述、详情标题/描述、相关技能名在 `tw` 态取 `tw` / `twDescription`（缺省回退简中）；检索串与 `scoreSkill` 纳入繁体字段 |
| 4 | 门禁、文档与版本 | P2 | ✅ 已完成 | CI `validate` 增 `check:tw`；`skills-data.test.mjs` 增繁体字段用例（58 项全绿）；`docs/spec.md` §3.1/§3/§5 同步；CHANGELOG 1.21.20；版本展示位统一至 v1.21.20 |

> **剩余未完成项**：`docs/tasks.md` #1（缺真实桌面/客户端技能素材，不编造）、#2（平台侧配置 Vercel 三密钥 + 域名解析 + 首部署复测）。

---

## 迭代四十六：结构化日志、权限矩阵、Environments 与回滚 runbook（v1.21.21，2027-01-01 UTC+8）

> 来源：用户指令「继续推进项目剩余任务」（`docs/production-readiness.md` 未落地的 P1 项：#5.1、#3.3、#6.4、#6.3）。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 结构化日志（§5.1） | P1 | ✅ 已完成 | 新增 `server/log.js`（单行 JSON + `requestId` + 敏感键脱敏 + 300 字符截断）；`server.js`、`api/votes.js`、`api/favorites.js`、`server/fs-util.js`、`server/ratelimit.js` 全量接线；`tools/lib/log.test.mjs` 6 例（58 → 64 项全绿） |
| 2 | 权限矩阵（§3.3） | P1 | ✅ 已完成 | `docs/spec.md` §4 新增三端矩阵（存储 / 写权限来源 / 限流阈值 / IP 判定 / 失败降级 / 白名单 / 日志）；同步新增结构化日志条目 |
| 3 | 回滚 runbook 与入口（§6.3） | P1 | ✅ 已完成 | 新增 `docs/runbook-rollback.md`；`workflow_dispatch` 增 `action` / `rollback_target`，新增 `rollback` job（`vercel promote` + 同口径 7 项健康检查），`deploy` 在回滚调度时跳过 |
| 4 | GitHub Environments（§6.4） | P1 | ⚠️ 部分落地 | `deploy` 绑定 `environment`（preview/production 由事件与输入决定），`rollback` 固定 `production`；审批人、等待窗口与部署分支限制需在仓库 Settings 配置，属平台侧操作 |
| 5 | 门禁与文档 | P2 | ✅ 已完成 | `node tools/check-version.mjs`、`npm run check:docs`、`npm test`、`npm run lint`、`npm run build` 全绿；CHANGELOG 1.21.21；`docs/README.md` 索引与配置清单补 runbook 行；版本展示位统一至 v1.21.21 |

> **剩余未完成项**：`docs/tasks.md` #1（缺真实桌面/客户端技能素材，不编造）、#2（平台侧配置 Vercel 三密钥 + 域名解析 + 首部署复测）。

---

## 迭代四十七：变更触发矩阵、隐私边界与 CI 输出补全（v1.21.22，2027-01-01 UTC+8）

> 来源：用户指令「继续推进项目剩余任务」——`docs/production-readiness.md` 中可本地落地的剩余 P1/P2 项（#8.1、#3.4、#5.4）。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 变更触发矩阵（§8.1） | P1 | ✅ 已完成 | `docs/project.md` §3.1 按九类改动列明「必须同步的文档/产物 + 必须执行的校验」 |
| 2 | 隐私与数据边界（§3.4） | P2 | ✅ 已完成 | `docs/spec.md` §4 新增条目：无账号/无表单、云端仅聚合计数、GA4 匿名页面级、日志不写 PII、MIT + 技能正文沿用上游许可 |
| 3 | CI 输出补全（§5.4） | P1 | ✅ 已完成 | `deploy` / `notify` Step Summary 增版本号与 7 位构建号（配合既有部署 URL 输出） |
| 4 | 门禁 | P2 | ✅ 已完成 | `check-version`、`check:docs`（22 文档 / 197 链接）、`npm test` 64 项、`npm run lint`、`npm run build`（注入 v1.21.22）全绿 |

> **剩余未完成项**：`docs/tasks.md` #1（缺真实桌面/客户端技能素材）、#2（Vercel 项目与域名等平台侧配置）；production-readiness 中需外部平台或人工介入的 2.2/2.3（覆盖率门槛待定基线）、5.2/5.3（错误聚合与外部告警通道）、6.4（仓库 Settings 审批配置）、7.x（hotfix/回退版本规则）。

---

## 迭代四十八：覆盖率门禁与 hotfix/回退版本规则（v1.21.23，2027-01-01 UTC+8）

> 来源：用户指令「继续推进项目剩余任务」——production-readiness #2.2、#2.3、#7.1–#7.3。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 覆盖率门禁（§2.2 / §2.3） | P1 | ✅ 已完成 | 新增 `tools/check-coverage.mjs`（`npm run test:coverage`），门槛行 ≥80% / 分支 ≥75% / 函数 ≥80%，基线 84.75% / 80.67% / 86.49%；CI `validate` 新增步骤并写 Step Summary |
| 2 | CHANGELOG 类型校验（§7.1） | P2 | ✅ 已完成 | `tools/check-version.mjs` 校验最新小节首个三级标题须为 `### <type>: …` |
| 3 | hotfix 与回退规则（§7.2 / §7.3） | P2 | ✅ 已完成 | `docs/project.md` §3.2：hotfix 分支 + cherry-pick + patch bump；回滚不改版本号、修复须 bump 新 patch、禁止版本倒退与移动 tag |
| 4 | 门禁 | P2 | ✅ 已完成 | `check-version`、`check:docs`（22 文档 / 202 链接）、`npm test` 64 项、`test:coverage`、`npm run lint`、`npm run build`、CI YAML 解析全绿 |

> **剩余未完成项**：`docs/tasks.md` #1（缺真实桌面/客户端技能素材）、#2（Vercel 项目与域名平台侧配置）；production-readiness 剩余需外部依赖项：2.1/2.4（测试分层与 E2E 关键路径）、5.2/5.3（错误聚合与外部告警通道）、6.4（仓库 Settings 审批）、4.x（性能指标基线）。

---

## 迭代四十九：E2E 关键路径补全与收藏点击修复（v1.21.24，2027-01-01 UTC+8）

> 来源：用户指令「继续推进项目剩余任务」——production-readiness #2.1 / #2.2 / #2.4 中可本地落地的部分。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | E2E 关键路径（§2.2 / §2.4） | P1 | ✅ 已完成 | 新增 `e2e/interactions.spec.ts`：三语切换、投票累加/撤销、收藏切换；断言不依赖云端初始态，`--repeat-each=2` 12 例全绿 |
| 2 | 交互缺陷修复 | P1 | ✅ 已完成 | `#grid` click 委托增豁免 `.fav-btn`，点卡片收藏不再误开详情弹窗 |
| 3 | 文档 | P2 | ✅ 已完成 | `docs/project.md` e2e 行、`docs/production-readiness.md` §2 现状与 2.1 / 2.4 状态（⚠️ 部分落地并写明剩余项） |
| 4 | 门禁 | P2 | ✅ 已完成 | `check-version`、`check:docs`、`check-inline-js`、`npm test` 64 项、`test:coverage`、`npm run lint`、`npm run build`、`npm run e2e` 全绿 |

> **剩余未完成项**：`docs/tasks.md` #1（缺真实桌面/客户端技能素材）、#2（Vercel 项目与域名平台侧配置）；2.1 分层职责清单、4.x 性能指标基线、5.2/5.3 错误聚合与外部告警、6.4 仓库 Settings 审批配置需外部条件或专项投入。

---

## 迭代五十：资源预算门禁与性能基线（v1.21.25，2027-01-01 UTC+8）

> 来源：用户指令「继续完善项目」——production-readiness §4.1–§4.4（此前因「无量化指标」长期待落地）。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 资源预算门禁（§4.2） | P2 | ✅ 已完成 | 新增 `tools/check-budget.mjs`（`npm run check:budget`），CI `build` job 校验 gzip ≤200KB / 外链脚本 async / 无外链阻塞样式；实测 87.4KB |
| 2 | 性能基线（§4.1 / §4.3） | P1 | ✅ 已完成 | 新增 `tools/perf-baseline.mjs`（`npm run perf:baseline`）：Chromium 移动视口 + 4G 近似采 FCP/LCP/CLS（0.76s / 0.98s / 0.007），20 次 API 采样得 p50 16ms / p95 20ms |
| 3 | 文档与矩阵 | P2 | ✅ 已完成 | production-readiness §4 现状 + 4.1–4.4 状态 + §9 汇总；project.md §3.1 增首屏体积行；README 索引补两工具 |
| 4 | 门禁 | P2 | ✅ 已完成 | `check-version`、`check:docs`、`check-budget`、`npm test`、`test:coverage`、`lint`、`build`、CI YAML 解析全绿 |

> **剩余未完成项**：production-readiness 中需生产侧或外部服务才能推进的条目——4.1（CI CWV 门禁 / 生产 RUM）、4.3（生产 p95 与错误率采集）、4.4（季度复核责任人）、5.2/5.3（错误聚合与告警通道）、6.4（仓库 Settings 审批）；`docs/tasks.md` #1、#2 仍为外部阻塞。

---

## 迭代五十一：tsc strict、风格门禁与审查机制（v1.21.26，2027-01-01 UTC+8）

> 来源：用户指令「继续完善项目」——production-readiness §1.1–§1.4 与 §2.1（代码质量与审查、测试分层）。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 类型检查生效（§1.2） | P2 | ✅ 已完成 | `tsconfig.json` → `strict: true`，`include` 补 `e2e/**/*.ts` + `playwright.config.ts`；此前近乎空跑，现零错误 |
| 2 | 风格门禁（§1.1 / §1.4） | P1 | ✅ 已完成 | 新增 `tools/check-style.mjs`（≤200 行 / 无 debugger / 服务端禁 console.log / LF），CI 增步骤；明确不引入 ESLint/Prettier 的取舍理由 |
| 3 | 审查机制（§1.3） | P1 | ⚠️ 部分落地 | `.github/CODEOWNERS` 分路径指定 + PR 模板重写为可执行清单；强制审批需仓库 Settings 开启分支保护 |
| 4 | 测试分层（§2.1） | P1 | ✅ 已完成 | `docs/project.md` §3.3 分层表（单元/集成/E2E/门禁/性能），含覆盖率口径与豁免登记 |
| 5 | 规范同步 | P2 | ✅ 已完成 | spec §7 红线 10 补 `edge-worker.js` 单文件豁免；README 索引补 4 项；门禁全绿（64 项单测、check:style、check:docs 209 链接、build、budget） |

> **剩余未完成项**：仓库 Settings 侧配置（分支保护、Code Owners 强制审查、Environments 审批、Dependabot alerts/secret push protection）；生产侧指标与告警通道（4.1/4.3 生产采集、5.2/5.3）；`docs/tasks.md` #1、#2 外部阻塞。

---

## 迭代五十二：数字实算门禁与 E2E 边界补全（v1.21.27，2027-01-01 UTC+8）

> 来源：用户指令「自动继续」——production-readiness §8.2 与 §2.4 中仍可本地落地的部分。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 数字实算门禁（§8.2） | P1 | ✅ 已完成 | 新增 `tools/check-numbers.mjs`（10 类表述 × 6 份文档 = 36 处断言）与 data 实算比对，CI `validate` 增步骤 |
| 2 | E2E 边界（§2.4） | P2 | ⚠️ 部分落地 | `interactions.spec.ts` 增至 6 例：空结果状态与一键清除、收藏夹筛选空态、详情 ESC 关闭与焦点返回；分页/标签筛选边界仍待补 |
| 3 | 门禁清单成文 | P2 | ✅ 已完成 | `docs/AGENTS.md` 质量门禁改为「契约与数据 / 代码 / 产物 / 交互 / 版本」五层可执行清单 |
| 4 | 门禁 | P2 | ✅ 已完成 | `check:version`、`check:numbers`、`check:docs`（216 链接）、`check:style`、`lint`、`test` 64 项、`build`、`check:budget`、`e2e` 全绿 |

> **剩余未完成项**：E2E 分页与标签筛选边界；production-readiness 其余项均依赖平台配置（分支保护、Environments、Dependabot alerts/secret push protection）、生产侧采集（4.1/4.3、5.2/5.3）或外部凭据（Vercel 三密钥与域名、技能素材）。

---

## 迭代五十三：E2E 补齐分页与标签筛选（v1.21.28，2027-01-01 UTC+8）

> 来源：用户指令「自动继续」——收尾 production-readiness §2.4（新增测试须覆盖边界）。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 分页边界 | P2 | ✅ 已完成 | 断言第 2 页首卡与第 1 页不同、`aria-current="page"` 正确 |
| 2 | 标签筛选边界 | P2 | ✅ 已完成 | 首标签点击后结果收窄且 chip 活化，再点一次恢复全量 |
| 3 | 文档 | P2 | ✅ 已完成 | production-readiness 2.4 ✅、§2 现状 E2E 清单更新为 8 例；CHANGELOG 1.21.28 |
| 4 | 门禁 | P2 | ✅ 已完成 | `check:version`、`check:numbers`、`check:docs`、`check:style`、`lint`、`test` 64 项、`test:coverage`、`build`、`check:budget`、`e2e` 9 例全绿 |

> **剩余未完成项**：production-readiness 余项均需外部条件——平台配置（1.3 分支保护、3.2 Dependabot alerts/secret push protection、6.4 Environments 审批）、生产侧采集（4.1 生产 RUM、4.3 生产 p95/错误率、5.2 错误聚合、5.3 告警通道）、8.3 季度复审记录载体；`docs/tasks.md` #1、#2 仍为外部阻塞。

---

## 迭代五十四：治理季度复审记录载体（v1.21.29，2027-01-01 UTC+8）

> 来源：用户指令「自动继续」——收尾 production-readiness §8.3（季度复审缺记录载体）。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 复审记录载体 | P2 | ✅ 已完成 | 新增 `docs/review-log.md`：范围与判定方法 6 维 + 首次记录（覆盖 v1.21.21–v1.21.28，注明已一致项与仍需外部条件项，下次复审不晚于 2027-04-01）+ 追加格式 |
| 2 | 版本头纳入门禁 | P2 | ✅ 已完成 | `tools/check-version.mjs` 的 `docChecks` 增 `docs/review-log.md` |
| 3 | 文档同步 | P2 | ✅ 已完成 | README 索引、production-readiness 8.3 ✅ 与 §9 汇总 |
| 4 | 门禁 | P2 | ✅ 已完成 | `check:version`、`check:docs`（23 文档 / 221 链接）通过 |

> **剩余未完成项**：全部需外部条件——仓库 Settings（1.3 分支保护、3.2 Dependabot alerts/secret push protection、6.4 Environments 审批）、生产侧采集与服务（4.1、4.3、5.2、5.3）、`docs/tasks.md` #1 与 #2（素材、Vercel 三密钥与域名）。

---

## 迭代五十五：429 限流响应三端统一（v1.21.30，2027-01-01 UTC+8）

> 来源：用户指令「自动继续」——收尾 production-readiness §3.4 现状中「限流响应文案尚待统一」。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 429 单一来源 | P1 | ✅ 已完成 | `server/api-contract.js` 增 `RATE_LIMITED_MESSAGE` / `RATE_LIMITED_RETRY_AFTER` / `rateLimitedBody()` |
| 2 | Express 与上传入口接入 | P1 | ✅ 已完成 | `server/ratelimit.js` 去掉自造英文文案并写 `Retry-After: 60`；`api/upload.js` 改用共享响应体 |
| 3 | 存储侧限流改判 | P1 | ✅ 已完成 | `server/file-store.js` 的 Blob `RateLimited` 由 429 改为 503 `STORE_UNAVAILABLE`，429 只表示客户端被限流 |
| 4 | 测试 | P1 | ✅ 已完成 | `api-contract.test.mjs` +2 例源码断言、`client-ip.test.mjs` 补 `Retry-After` 断言；单测 66 项、E2E 11 例全绿 |
| 5 | 文档 | P2 | ✅ 已完成 | `docs/spec.md` §4、`docs/production-readiness.md` §3.4 现状标 ✅；CHANGELOG 1.21.30 |

> **剩余未完成项**：均为外部条件阻塞——仓库 Settings（1.3、3.2、6.4）、生产侧采集与告警（4.1、4.3、5.2、5.3）、`docs/tasks.md` #1 与 #2。

---

## 迭代五十六：健康检查失败自动回滚（v1.21.31，2027-01-01 UTC+8）

> 来源：用户指令「自动继续」——收尾 production-readiness §6.2 中「自动回滚仍待落地」。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 回滚基线 | P0 | ✅ 已完成 | `deploy` job 增 `baseline` 步：部署前用 Vercel REST 取当前 READY 生产部署，输出 `previous` |
| 2 | 自动回滚 | P0 | ✅ 已完成 | 新增 `autoback` 步：健康检查失败即 `vercel promote` 回旧版本 + 5 项轻量复检 + Step Summary；job 仍判失败故不发版 |
| 3 | 文档 | P1 | ✅ 已完成 | runbook §2.1 自动回滚（生效边界/何时转人工）、spec §4 CI 链路、production-readiness §6.2 与 §9 ✅；CHANGELOG 1.21.31 |
| 4 | 门禁 | P1 | ✅ 已完成 | `check:version`、`check:numbers`、`check:docs`、`check:style`、`lint`、YAML 解析、`test` 66 项、`build`、`check:budget` 全绿 |

> **剩余未完成项**：仍需外部条件——仓库 Settings（1.3、3.2、6.4）、生产侧采集与告警（4.1、4.3、5.2、5.3）、`docs/tasks.md` #1 与 #2。

---

## 迭代五十七：CWV 与 API p95 性能门禁进 CI（v1.21.32，2027-01-01 UTC+8）

> 来源：用户指令「自动继续」——收尾 production-readiness §4.1 中「CI 门禁仍待落地」。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 门禁模式 | P1 | ✅ 已完成 | `tools/perf-baseline.mjs` 增 `--gate` / `PERF_GATE=1`：FCP ≤1.5s、LCP ≤2.5s、CLS ≤0.1、p95 ≤300ms，超阈值非零退出并写 Step Summary |
| 2 | 接入 CI | P1 | ✅ 已完成 | `npm run check:perf` + `e2e` job 在 E2E 后执行（复用已装 Chromium）；阈值可由 `PERF_MAX_*` 覆盖 |
| 3 | 文档 | P2 | ✅ 已完成 | production-readiness §4.1 / §4.4 / §8 / §9、spec §4、AGENTS 门禁清单、README 工具索引；CHANGELOG 1.21.32 |
| 4 | 门禁 | P1 | ✅ 已完成 | 版本/数字/链接/风格/lint/单测 66 项/build/budget/check:perf 全绿（实测 FCP 0.66s、LCP 0.96s、CLS 0.007、p95 20ms） |

> **剩余未完成项**：仍需外部条件——仓库 Settings（1.3、3.2、6.4）、生产侧 p95/错误率持续采集与告警（4.3、5.2、5.3）、`docs/tasks.md` #1 与 #2。

---

## 迭代五十八：失败告警外部通道（v1.21.33，2027-01-01 UTC+8）

> 来源：用户指令「自动继续」——收尾 production-readiness §5.3 中「外部告警通道仍待落地」。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | webhook 步骤 | P0 | ✅ 已完成 | `notify` job 增推送步：读 `ALERT_WEBHOOK_URL`，按 host 构造 Slack / 飞书（`msg_type=text`）/ 企业微信（`msgtype=text`）/ 通用 JSON 负载 |
| 2 | 未配置降级 | P0 | ✅ 已完成 | 无 secret 时跳过并输出说明；推送非 200/204 只 `::warning::`，不掩盖原始失败 |
| 3 | 合规表述收尾 | P1 | ✅ 已完成 | production-readiness §3.4 隐私与许可证表述标 ✅（引用 spec §4「隐私与数据边界」）；§5.3 与 §9 汇总同步 |
| 4 | 文档 | P2 | ✅ 已完成 | spec §4 链路补 `notify`、tasks #2 增可选 secret、CHANGELOG 1.21.33 |
| 5 | 门禁 | P1 | ✅ 已完成 | 版本/数字/链接/风格/YAML/单测 66 项/build/budget 全绿 |

> **剩余未完成项**：仍需外部条件——仓库 Settings（1.3 分支保护、3.2 Dependabot alerts/secret push protection、6.4 Environments 审批）、生产侧日志接入与阈值告警（4.3、5.2）、`docs/tasks.md` #1 与 #2。

---

## 迭代五十九：结构化日志落盘与聚合门禁（v1.21.34，2027-01-01 UTC+8）

> 来源：用户指令「继续」——推进 production-readiness §5.2（错误上报与聚合）中可本地落地的部分。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 日志落盘 | P1 | ✅ 已完成 | `server/log.js` 增 `LOG_FILE`：同一行追加 NDJSON，落盘失败只提示一次、不影响请求 |
| 2 | 聚合口径 | P1 | ✅ 已完成 | `tools/lib/log-stats.mjs` 纯函数：5xx 比率（分母排除 429）、429 次数、p50/p95、热门事件/路径、失败 requestId 采样 |
| 3 | 报告与门禁 | P1 | ✅ 已完成 | `tools/report-logs.mjs`：Markdown 报告 + `--gate`（错误率 <1%、p95 ≤300ms，阈值 `LOG_MAX_*`，写 Step Summary） |
| 4 | 测试 | P1 | ✅ 已完成 | `log-stats.test.mjs` 5 例 + `log.test.mjs` 落盘用例；单测 66 → 72，覆盖率门禁通过 |
| 5 | 文档 | P2 | ✅ 已完成 | spec §4 日志段、production-readiness §5.2 ⚠️（聚合侧落地）、README 工具索引、AGENTS 门禁清单、CHANGELOG 1.21.34 |

> **剩余未完成项**：30 天集中存储与生产 5xx/429 阈值告警仍需平台日志服务接入；仓库 Settings（1.3、3.2、6.4）、生产部署（tasks #2）、技能素材（tasks #1）属外部条件。

---

## 迭代六十：每日健康检查工作流（v1.21.35，2027-01-01 UTC+8）

> 来源：用户指令「继续」——收尾 production-readiness §5.3 中「每日健康检查失败 → 告警」。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 定时探测 | P0 | ✅ 已完成 | 新增 `.github/workflows/healthcheck.yml`：每日 01:00 UTC（北京 09:00）跑 7 项同口径检查，每项 3 次重试 |
| 2 | 目标与降级 | P0 | ✅ 已完成 | 目标取仓库变量 `PRODUCTION_URL`，支持 `workflow_dispatch` 指定 `target`；两者皆空则跳过并输出 notice |
| 3 | 失败告警 | P0 | ✅ 已完成 | 失败推 `ALERT_WEBHOOK_URL`（Slack / 飞书 / 企业微信 / 通用 JSON），未配置则只留 Step Summary |
| 4 | 文档 | P2 | ✅ 已完成 | spec §4 增「每日健康检查」、production-readiness §5.3 同步、tasks #2 增 `PRODUCTION_URL`；CHANGELOG 1.21.35 |
| 5 | 门禁 | P1 | ✅ 已完成 | 版本/数字/链接/风格/lint/单测 72 项/build/budget/两个 workflow YAML 解析全绿 |

> **剩余未完成项**：均需外部条件——仓库 Settings（1.3、3.2、6.4）、`PRODUCTION_URL`/`ALERT_WEBHOOK_URL` 与 Vercel 密钥（tasks #2）、技能素材（tasks #1）、30 天日志集中存储（§5.2）。

---

## 迭代六十一：Workflow 结构门禁（v1.21.36，2027-01-01 UTC+8）

> 来源：用户指令「继续」——把 GitHub Actions 供应链与结构约束固化为门禁（§3.1 / §6.1）。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 规则实现 | P1 | ✅ 已完成 | `tools/lib/workflow-rules.mjs` 纯函数：`uses` 须 40 位 SHA 固定、禁 `pull_request_target`（仅事件键位判定）、须顶层 `permissions`、job 须 `timeout-minutes`、`needs` 须存在 |
| 2 | 只解析 jobs 段 | P1 | ✅ 已完成 | 首版把 `on:` 下的 `push` / `schedule` 误判为 job，改为仅解析 `jobs:` 之后的段落 |
| 3 | CLI 与 CI | P1 | ✅ 已完成 | `npm run check:workflows` + `validate` job 步骤，结果写 Step Summary |
| 4 | 测试 | P1 | ✅ 已完成 | `workflow-rules.test.mjs` 4 例含反例（未固定 SHA、`pull_request_target`、缺 permissions、缺 timeout、坏 needs）；单测 72 → 76 |
| 5 | 文档与门禁 | P1 | ✅ 已完成 | production-readiness §3.1 补门禁说明、README 工具索引、AGENTS 门禁清单；CHANGELOG 1.21.36；全量门禁与 E2E 11 例通过 |

> **剩余未完成项**：仍需外部条件——仓库 Settings（1.3、3.2、6.4）、`PRODUCTION_URL` / `ALERT_WEBHOOK_URL` / Vercel 密钥（tasks #2）、技能素材（tasks #1）。

---

## 迭代六十二：平台侧设置落成可执行脚本（v1.21.37，2027-01-01 UTC+8）

> 来源：用户指令「继续所有剩余的任务」——把只能在平台侧做的项从「人工点击」变成「一条命令 + 一份 runbook」。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 设置脚本 | P1 | ✅ 已完成 | `tools/apply-repo-settings.mjs`（`npm run setup:repo`）：dry-run 默认；`--apply` + `GITHUB_TOKEN` 写入分支保护 / Dependabot / secret push protection / Environments |
| 2 | 分支保护细节 | P1 | ✅ 已完成 | 必需检查 `validate`/`build`/`e2e` strict、1 名非作者审查、Code Owners 强制、管理员受限、禁 force push/删除、需解决会话 |
| 3 | Environments | P1 | ✅ 已完成 | `preview` 自动、`production` 限制 `main`；`--reviewer <login|id>` 加审批人 |
| 4 | runbook | P1 | ✅ 已完成 | `docs/repo-settings.md`：命令路径 + 手工等价点击 + 只读核对 + 边界（组织策略 / 套餐 422、403） |
| 5 | 门禁 | P1 | ✅ 已完成 | 版本/数字/链接（24 文档 233 链接）/风格/workflow/单测 76 项全绿；`check-version` 纳入本 runbook 版本头 |

> **剩余未完成项**：只剩需要凭据/平台访问的动作——`--apply` 需要仓库 admin token；Vercel 三密钥与项目环境变量；`skills.ewuse.com` 解析；`PRODUCTION_URL` / `ALERT_WEBHOOK_URL`；技能素材（tasks #1）。

---

## 迭代六十三：生产复测脚本（v1.21.38，2027-01-01 UTC+8）

> 来源：用户指令「继续所有剩余的任务」——把 tasks #2 第 ③ 步「首次部署后复测」固化成一条命令。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | DNS 前置判定 | P0 | ✅ 已完成 | `resolve4` / `resolveCname`（4s 超时），无记录直接判失败并提示先配解析，避免拿空解析去跑 HTTP 得出误导结论 |
| 2 | HTTP 复测 | P0 | ✅ 已完成 | 与部署后健康检查同口径 7 项（首页 / `llms.txt` / 数据资产 GET 200；两个读接口 OPTIONS 204 与 GET 200） |
| 3 | 写接口语义 | P1 | ✅ 已完成 | `POST /api/votes` 传非法名称断言 400，验证线上确实走到契约校验而非 404/500 |
| 4 | 实跑结论 | P0 | ✅ 已完成 | `skills.ewuse.com` 当前 NXDOMAIN，脚本按预期失败并输出下一步动作（tasks #2 的 DNS 动作） |
| 5 | 门禁 | P1 | ✅ 已完成 | 版本/数字/链接（24 文档 234 链接）/风格/workflow/单测 76 项/build/budget 全绿 |

> **剩余未完成项**：全部需要凭据或平台访问——`setup:repo --apply` 需 admin token；Vercel 三密钥与项目环境变量；`skills.ewuse.com` 解析；`PRODUCTION_URL` / `ALERT_WEBHOOK_URL`；技能素材（tasks #1）。

---

## 迭代六十四：技能收录清单（v1.21.39，2027-01-01 UTC+8）

> 来源：用户指令「继续所有剩余的任务」——tasks #1 的唯一阻塞是缺达标素材，本迭代把判定与补录动作固化。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 达标线 | P3 | ✅ 已完成 | `docs/skill-intake.md`：真实性 / kebab-case / 六字段 frontmatter / 正文非占位 / 明确许可 / 体积上限 6 条，逐条给判据 |
| 2 | 交付与模板 | P3 | ✅ 已完成 | `skills/<name>/` 落点 + `SKILL.md` 头部模板（含 `when_to_use` 等六字段与正文分节） |
| 3 | 补录序列 | P3 | ✅ 已完成 | validate → sync:data/tw/metrics/seo → check:numbers/tw/metrics/inline-js → test/e2e → build/budget → check:version/docs → 归档 |
| 4 | 已排除来源 | P3 | ✅ 已完成 | qaskills `desktop-app-testing`（模板占位、非 kebab-case）记录在案，避免重复评估 |
| 5 | 门禁 | P2 | ✅ 已完成 | 版本/数字/链接（25 文档 237 链接）/风格/workflow/单测 76 项/build/budget 全绿 |

> **剩余未完成项**：`tasks.md` #1 需用户提供真实素材（本版不改变 ⛔ 状态）；#2 与 production-readiness 平台项需 admin token、Vercel 三密钥、DNS 解析与告警变量。

---

## 迭代六十五：上线准入清单（v1.21.40，2027-01-01 UTC+8）

> 来源：用户指令「继续推进所有剩余的任务」（产品经理视角）——剩余项已无代码可做，本轮交付「放行判定 + 逐条验收」，把阻塞从描述变成闸门。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 放行结论 | P0 | ✅ 已完成 | `docs/launch-readiness.md`：当前**不可上线**；阻断 3 / 可带条件 2 / 后置 1 |
| 2 | 阻断项 B1–B3 | P0 | ✅ 已完成 | 每项写清：为什么阻断、谁做、一条命令或点击路径、验收判据（API 返回码 / CI 输出 / workflow 触发） |
| 3 | 有条件项 C1–C2 | P1 | ✅ 已完成 | 域名可先不切（先用 Vercel 默认域 + `check:production` 全绿）；生产观测首周用 `report:logs:gate` 兜底，7 天内跑满 3 次并写入 review-log |
| 4 | 上线前后动线 | P0 | ✅ 已完成 | 上线前 11 步验收序列；上线后 24h：每日检查 → 自动回滚判断 → 429 归因 → 季度复审 |
| 5 | 决策建议 | P1 | ✅ 已完成 | 先 B1 再 push，避免「红色 CI + 无保护 main」；建议顺序 B1 → push → B2 → B3 → C1 → C2 |
| 6 | 门禁盲区 | P1 | ✅ 已完成 | 新版工具未 `git add` 而 `check:tracked` 仍报绿 → 抽出 `tools/lib/tracked-check.mjs`（纯函数）+ 5 例，扫描集合补入未跟踪源码与「源码根下被忽略文件」 |
| 7 | 门禁 | P1 | ✅ 已完成 | 版本/数字/链接（26 文档 248 链接）/风格/workflow/单测 76 项/build/budget 全绿 |

> **剩余未完成项**：均为凭据/平台侧动作，已按 B1–B3、C1–C2 归并到 `docs/launch-readiness.md`，不再以零散条目存在。
---

## 迭代六十六：`scripts/` 可测试化与脚本覆盖率门禁（v1.21.41，2027-01-01 UTC+8）

> 来源：`production-readiness.md` §2.2 唯一残留项「`scripts/` ≥60% 待续」——此前 `scripts/` 从不被测试 import，覆盖率报告里连行都不出现，门槛无从谈起。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 抽纯函数 | P1 | ✅ 已完成 | `clean-data-quotes.mjs` → `stripEdgeQuotes` / `cleanSkills`；`sync-tw.mjs` → `FIELD_ORDER` / `shapeSkill` / `deriveTwData(data, convert)`（转换器注入） |
| 2 | 入口守卫 | P1 | ✅ 已完成 | 新增 `scripts/_main.mjs` 的 `isMain(import.meta.url)`，非法入参 / 无 `argv[1]` 返回 false，import 不再触发读写磁盘 |
| 3 | 脚本测试 | P1 | ✅ 已完成 | `tools/lib/scripts-data.test.mjs` 5 例（引号剥离、字段白名单 + 幂等、字段序重排、繁体派生回退、isMain），单测 76 → 81 全绿 |
| 4 | 覆盖率门禁 | P1 | ✅ 已完成 | `check-coverage.mjs` 增分目录解析：`scripts/` 行均值 ≥60%，且 <3 个文件进入报告即判失败（防「门槛形同虚设」） |
| 5 | 实测 | P1 | ✅ 已完成 | `scripts/` 均值 84.34%（`_main` 100 / `clean-data-quotes` 80 / `sync-tw` 73.03）；all files 85.68 / 81.95 / 87.34 |
| 6 | 文档同步 | P2 | ✅ 已完成 | production-readiness §2.2 ⚠️→✅、§9 汇总行、project.md 覆盖率口径、AGENTS 门禁清单、CHANGELOG |

> **剩余未完成项**：`scripts/` 内 CLI 主体（读盘 + 打印）按「测试加载视图」不计入分母，其正确性由 `npm run build` / `sync:tw` / `clean:quotes` 每次构建实跑保证；平台侧阻断项仍在 `docs/launch-readiness.md`（B1–B3 / C1–C2 / D1）。

---

## 迭代六十七：文件服务与 .env 解析单测补齐（v1.21.42，2027-01-01 UTC+8）

> 来源：覆盖率报告里 `file-store.js` 39.79%、`file-api.js` 40.00%、`env.js` 51.43% 长期占据「最低 5 档」前三——这三个是文件上传/读取的对外路径，却是测试最薄的地方。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 存储核心 | P1 | ✅ 已完成 | `file-store.test.mjs` 6 例：本地后端上传→列表→读取→删除全链、路径/体积/MIME/魔数校验、`errorResponse` 六类映射 |
| 2 | 路由契约 | P1 | ✅ 已完成 | `file-api.test.mjs` 7 例：原始流上传、2×上限 413、非法名 400、读取三头、404、列举 count、删除缺参/成功；最小 res 桩不启服务 |
| 3 | .env 解析 | P2 | ✅ 已完成 | `env.js` 抽 `parseEnvText` 纯函数；`env-parse.test.mjs` 4 例含别名展开与「同键先到先得」 |
| 4 | 真 bug 修复 | P1 | ✅ 已完成 | 本地回读缺 `size` → `GET /api/files` 无 `Content-Length`（仅 chunked）；补 `size: body.length` |
| 5 | 实测 | P1 | ✅ 已完成 | 单测 81→98 全绿；all files 行 89.08→91.64% / 分支 84.95% / 函数 91.67%；`file-store.js` 39.79→72.02% |
| 6 | 门禁 | P1 | ✅ 已完成 | lint / style / coverage / numbers / workflows / tw / docs / build / budget / E2E 11 例全绿 |

> **剩余未完成项**：`blob-store.js` 62.35%、`api-ratelimit.js` 67.35%、`log.js` 70.25% 仍在「最低 5 档」，下一轮补；Blob SDK 真实调用无凭据不可测，仍由集成/生产复测覆盖。

---

## 迭代六十八：状态存储 / 内存限流 / 请求日志补测（v1.21.43，2027-01-01 UTC+8）

> 来源：v1.21.42 收尾时「最低 5 档」仍有 `blob-store.js` 62.35% / `api-ratelimit.js` 67.35% / `log.js` 70.25%，三者决定「投票计数是否落对、限流是否被伪造头绕过、请求日志是否可查」。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 状态存储 | P1 | ✅ 已完成 | `store-state.test.mjs`：`saveKv`→`loadKv` 本地往返（备份并还原 `data/kv-store.json`）、`writableStoreIssue` 双分支 |
| 2 | 内存限流 | P1 | ✅ 已完成 | `allowRequest` 固定窗口计数 + 不同 IP 独立成桶；`clientIp` 本地回退 socket、平台环境采信 `x-real-ip`、忽略 `x-forwarded-for` |
| 3 | 请求日志 | P1 | ✅ 已完成 | `requestLogger` 只记 `/api` 或 ≥400、回写 `X-Request-Id`、≥500 记 error；`LOG_FILE` 不可写只告警一次 |
| 4 | 实现优化 | P2 | ✅ 已完成 | `server/log.js` 的落盘路径改调用时读取（`sinkPath()`），去掉「动态 import + query」的测试技巧 |
| 5 | 实测 | P1 | ✅ 已完成 | 单测 98→104 全绿；all files 行 92.48→93.45% / 分支 84.82% / 函数 93.48%；`blob-store.js` 62.35→77.65% |
| 6 | 门禁 | P1 | ✅ 已完成 | lint / style / coverage / numbers / workflows / tw / docs / build / budget / E2E 全绿 |

> **剩余未完成项**：`log.js` 71.65%、`file-store.js` 72.02% 仍有未覆盖分支（Blob SDK 路径无凭据不可测）；平台侧阻断项见 `docs/launch-readiness.md`。

---

## 迭代六十九：发布漂移检测与 CI 离线产物自检（v1.21.45，2027-01-01 UTC+8）

> 来源：`production-readiness.md` §6.2 与 §5.4 的共同盲区——「部署成功」不等于「线上是新版本」；此前只有 CI 里一段内联 node 脚本比对版本，线上侧完全无校验。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 纯逻辑抽离 | P1 | ✅ 已完成 | `tools/lib/release-probe.mjs`：版本/构建号提取、四种比对结论、产物齐备性检查 |
| 2 | 单测 | P1 | ✅ 已完成 | `release-probe.test.mjs` 5 例，用临时目录造产物，避免依赖 `out/`（CI test 早于 build） |
| 3 | 线上版本校验 | P1 | ✅ 已完成 | `check:production --expect-version <版本>` 比对线上 `app-version`，不一致即失败并说明是落后还是超前 |
| 4 | 离线自检 | P1 | ✅ 已完成 | `check:production --local` → `npm run check:artifacts`；CI `build` job 在 budget 之后执行 |
| 5 | 文档同步 | P2 | ✅ 已完成 | launch-readiness 验收序列、README 工具表、AGENTS 产物门禁、production-readiness §6.2 |
| 6 | 门禁 | P1 | ✅ 已完成 | 单测 104→109、lint / style / coverage / numbers / workflows / tw / docs / build / budget / E2E 全绿 |

> **剩余未完成项**：线上版本比对需真实部署 URL 才能实跑（当前 `skills.ewuse.com` 仍 NXDOMAIN）；平台侧阻断项见 `docs/launch-readiness.md`。

---

## 迭代七十：失败通知补齐部署地址（v1.21.46，2027-01-01 UTC+8）

> 来源：§5.4 遗留项「部署 URL/版本/构建号直接输出待补」——版本与构建号 v1.21.22 已补，URL 一直缺失，导致告警只能看出「失败在哪一步」，看不出「失败的那个部署是哪个地址」。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | Step Summary | P1 | ✅ 已完成 | 新增「部署地址」行，缺省时显式标注「未产生新部署或部署前已失败」 |
| 2 | 外部 webhook | P1 | ✅ 已完成 | 告警文本追加 `部署 <URL>` |
| 3 | PR/Commit 留言 | P1 | ✅ 已完成 | 正文新增部署地址一行 |
| 4 | 文档同步 | P2 | ✅ 已完成 | production-readiness §5.4 明细与汇总行由 ⚠️ 转 ✅ |
| 5 | 门禁 | P1 | ✅ 已完成 | validate:yaml 61 技能、check:workflows 2 workflow、单测 109、其余门禁全绿 |

> **剩余未完成项**：告警仅覆盖「流水线失败」，运行时 5xx/429 阈值仍待生产日志接入（需 Vercel 凭据）；平台侧阻断项见 `docs/launch-readiness.md`。

---

## 迭代七十一：状态页版本与迭代计数纳入门禁（v1.21.47，2027-01-01 UTC+8）

> 来源：`production-readiness.md` §8.4「状态可信」——版本头有门禁，但「当前 vX」「最后更新（vX）」「迭代一至 N」三处纯文本长期各自漂移，tasks.md 甚至落后 6 个版本。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 新增断言 | P1 | ✅ 已完成 | check-version 增四条：tasks「当前 vX」「最后更新（vX）」，tasks-done「截至 vX」，两文件「迭代一至 N」一致 |
| 2 | bump 规则 | P2 | ✅ 已完成 | bump-version 增两条替换，发版不再需要手工改这两处 |
| 3 | 修复滞后 | P1 | ✅ 已完成 | tasks.md v1.21.40→v1.21.46 / 迭代四十五→七十；tasks-done v1.21.43→v1.21.46 / 六十八→七十 |
| 4 | 反例验证 | P1 | ✅ 已完成 | 故意把最后更新版本改回旧值 → 门禁报错；恢复后通过 |
| 5 | 门禁 | P1 | ✅ 已完成 | check:docs / 单测 109 / style / workflows / numbers / tw / build / budget / artifacts 全绿 |

> **剩余未完成项**：迭代计数的中文数字与 `## 迭代<中文>` 标题条数尚未做「条目数 == 计数」的交叉校验（当前仅两文件互校）；平台侧阻断项见 `docs/launch-readiness.md`。

---

## 迭代七十二：迭代计数与正文交叉校验（v1.21.48，2027-01-01 UTC+8）

> 来源：v1.21.47 遗留项——计数只在两份文档间互校，若某轮只加了 `## 迭代七十二` 标题却忘改头部计数，门禁仍会放行。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 中文数字互转 | P1 | ✅ 已完成 | `tools/lib/cn-numeral.mjs`：`cnToNumber` / `numberToCn`（1–999），支持「十一 / 二十一 / 一百零五」 |
| 2 | 单测 | P1 | ✅ 已完成 | 4 例，含 1–200 全量往返一致性 |
| 3 | 交叉校验 | P1 | ✅ 已完成 | `check-version` 比对「正文最高迭代编号」与「头部计数」，只比最高值（历史有重复编号） |
| 4 | 反例验证 | P1 | ✅ 已完成 | 计数回退到「七十」→ 报「头部 70 / 正文最高 71」；恢复后通过 |
| 5 | 门禁 | P1 | ✅ 已完成 | 单测 109→113、check:docs / style / workflows / numbers / tw / build / budget / artifacts 全绿 |

> **剩余未完成项**：历史重复编号（迭代六 x3、七 x2、九 x2）未清理，属既有归档不宜重写；平台侧阻断项见 `docs/launch-readiness.md`。

---

## 迭代七十三：假 SDK 注入覆盖 Blob 生产路径（v1.21.49，2027-01-01 UTC+8）

> 来源：覆盖率报告长期把 `file-store.js` / `blob-store.js` 顶在「最低 5 档」——未覆盖的全是 `@vercel/blob` 调用分支，而这条路径才是生产实际跑的。无凭据不能真连，但可以注入。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 依赖注入 | P1 | ✅ 已完成 | file-store 四个函数加可选 `sdk` 参数（默认 null 仍动态 import），生产调用零改动 |
| 2 | token 惰性读取 | P1 | ✅ 已完成 | blob-store 的 token 从模块常量改为调用时读环境变量，测试与热更新可切换 |
| 3 | 假 SDK 测试 | P1 | ✅ 已完成 | 6 例：上传传参、public 302、附件代读、private no-store、head/get 失败 404、delete ifMatch、kv 绕缓存读写 |
| 4 | 行为确认 | P2 | ✅ 已完成 | `?download=1` 对 public 也走服务端代读（非 302），按现状固化断言 |
| 5 | 实测 | P1 | ✅ 已完成 | 单测 113→119；行 93.45→96.04% / 分支 87.33% / 函数 94.64% |
| 6 | 门禁 | P1 | ✅ 已完成 | lint / style / coverage / numbers / workflows / tw / docs / build / budget / artifacts / E2E 全绿 |
| 7 | 真 bug 修复 | P1 | ✅ 已完成 | E2E 偶发失败定位为收藏连点响应乱序覆盖：`toggleFavorite` 加请求序号，只应用最后一次响应 |

> **剩余未完成项**：Blob 真实网络行为（CDN 缓存、token 轮换、限流）仍需生产复测；平台侧阻断项见 `docs/launch-readiness.md`。

---

## 迭代七十四：启用 JS 侧类型检查（checkJs）（v1.21.50，2027-01-01 UTC+8）

> 来源：`docs/production-readiness.md` §1 最后一条 ❌ ——「checkJs 未启用」。`tsconfig.json` 虽 `allowJs`，但 `include` 只有 TS 文件，服务端 JS 全程没有类型检查。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 独立配置 | P1 | ✅ 已完成 | 新增 `tsconfig.jscheck.json`：checkJs + strictNullChecks，关 noImplicitAny（JS 无注解）；只覆盖 `server/`、`api/` |
| 2 | 门禁接线 | P1 | ✅ 已完成 | `npm run check:js`；CI `validate` job 加一步；`docs/AGENTS.md` 代码门禁清单同步 |
| 3 | 缺陷修复 | P1 | ✅ 已完成 | 13 处真实问题：联合类型不可判别（`api/*.js` 的 `res.status`/`res.error` 分支此前无人检查）、`{}` 缺索引签名、`deleteFile` 参数无类型 |
| 4 | 行数红线 | P2 | ✅ 已完成 | `errorResponse` + `FILE_STORE_CONFIG` 迁入 `file-validation.js`（与 `FileStoreError` 同文件），`file-store.js` re-export，调用方零改动 |
| 5 | 测试污染 | P2 | ✅ 已完成 | `limit` 用例改按 `tests/list/` 前缀断言，消除与 `file-api.test.mjs` 并行写同名目录的偶发失败 |
| 6 | 门禁 | P1 | ✅ 已完成 | lint / check:js / style / coverage / numbers / workflows / tw / docs / build / budget / artifacts / E2E 全绿 |

> **剩余未完成项**：`tools/`、`scripts/` 尚未纳入 checkJs（隐式 any 与联合类型收窄成本高，按目录逐个推进）；平台侧阻断项见 `docs/launch-readiness.md`。

---

## 迭代七十五：checkJs 扩展到共享工具库（v1.21.51，2027-01-01 UTC+8）

> 来源：上一版只覆盖 `server/` + `api/`，`tools/lib/` 是被服务端脚本与多道门禁共同 import 的共享库，类型错误会以「门禁脚本自己崩了」的形式暴露，最该先纳管。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 扩大范围 | P1 | ✅ 已完成 | `include` 加 `tools/lib/**/*.mjs`；`exclude` 排除 `**/*.test.mjs`（假 SDK/桩对象鸭子类型多，先缓） |
| 2 | 缺陷修复 | P1 | ✅ 已完成 | `log-stats.mjs` 的 `byLevel` / `statusCounts` 补 `Record<string, number>` 索引签名 |
| 3 | 反例验证 | P1 | ✅ 已完成 | 造 `const n = 1; n.toUpperCase()` 被 TS2339 拦下，确认 glob 真纳入编译 |
| 4 | 盲区登记 | P2 | ✅ 已完成 | `noImplicitAny` 关闭 ⇒ `{}.notExist` 这类「访问未声明属性」不报错，已写入 readiness §1 现状 |
| 5 | 门禁 | P1 | ✅ 已完成 | lint / check:js / style / coverage / numbers / workflows / tw / docs / build / budget / artifacts / E2E 全绿 |

> **剩余未完成项**：`tools/` 顶层脚本、`tools/lib/*.test.mjs`、`scripts/` 仍未纳入 checkJs；平台侧阻断项见 `docs/launch-readiness.md`。

---

## 迭代七十六：修「源码未入库」事故 + 入库完整性门禁（v1.21.52，2027-01-01 UTC+8）

> 起点是一次反例验证：给 `scripts/_main.mjs` 造类型错误，`git checkout` 却回滚不了——文件根本没被跟踪。`_*.mjs` 规则把它吞了，本地全绿、CI 全新 checkout 必炸。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 事故定位 | P1 | ✅ 已完成 | `git check-ignore -v` 指向 `.gitignore:68 _*.mjs`；三处 import 受影响（clean-data-quotes / sync-tw / scripts-data.test） |
| 2 | 补例外入库 | P1 | ✅ 已完成 | `.gitignore` 加 `!scripts/_main.mjs`，文件补入索引 |
| 3 | 新门禁 | P1 | ✅ 已完成 | `tools/check-tracked.mjs`：`git ls-files` 对账每条相对 import 的目标；非 git 环境跳过；接入 CI validate + AGENTS + project §3.1 + README |
| 4 | 门禁自证 | P1 | ✅ 已完成 | 修复前跑 = 三处报错退出 1，修复后 = 0；证明非空转 |
| 5 | checkJs 收口 | P2 | ✅ 已完成 | 范围扩到 `tools/**`、`scripts/**`；`types/bun-globals.d.ts` 补 Bun；修 `check-coverage` toFixed、`perf-baseline` 的 `window.__perf` |
| 6 | 门禁 | P1 | ✅ 已完成 | lint / check:js / check:tracked / style / coverage / numbers / workflows / tw / docs / build / budget / artifacts / E2E 全绿 |

> **剩余未完成项**：`*.test.mjs` 仍未纳入 checkJs（鸭子类型假对象需逐个补形状）；平台侧阻断项见 `docs/launch-readiness.md`。

## 迭代七十七：单测纳入 checkJs（v1.21.53，2027-01-02 UTC+8）

> 上一版留下的「测试文件排除在外」是门禁缺口：产品代码被类型检查、测试代码不被检查，测试里的假对象一旦与真实契约偏离，门禁察觉不到。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 摸底 | P1 | ✅ 已完成 | 去排除后用临时 config 试跑：约 45 个错误集中在断言 `unknown` 与鸭子类型假对象 |
| 2 | 断言收窄 | P1 | ✅ 已完成 | `errOf` 助手统一处理 `assert.throws/rejects` 的 `unknown` |
| 3 | 契约形状 | P1 | ✅ 已完成 | `parseWriteBody` 失败体 `{ error }` 与 `checkWriteState` 的 `{ status, body }` 分开处理，并纠正一处读错字段的断言 |
| 4 | JSDoc 对齐实现 | P2 | ✅ 已完成 | `cnToNumber` / `parseEnvText` 入参改 `unknown`，`isMain` 改 `string \| URL`（实现本就支持） |
| 5 | 测试污染 | P1 | ✅ 已完成 | `limit` 用例改按 pid 独立目录，消除并行/残留导致的偶发失败 |
| 6 | 门禁 | P1 | ✅ 已完成 | lint / check:js / check:tracked / style / test / coverage / numbers / workflows / tw / docs / build / budget / artifacts / E2E 全绿 |

## 迭代七十八：日志阈值告警（v1.21.54，2027-01-02 UTC+8）

> §5.3 的缺口是「5xx / 429 突增无人知道」。生产日志拉不动（平台权限），能落地的是判定与推送这一段：导出 → 判阈值 → 走已有 webhook 通道。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 阈值判定 | P0 | ✅ 已完成 | `detect`：5xx 比率/次数、429、p95；等于阈值不告警，避免边界抖动 |
| 2 | 通道复用 | P0 | ✅ 已完成 | 按 host 识别 Slack / 飞书 / 企业微信 / 通用 JSON，复用 CI 的 `ALERT_WEBHOOK_URL` |
| 3 | 载荷脱敏 | P0 | ✅ 已完成 | 只推指标与失败 `requestId` 采样，不推日志原文（单测断言不含原始字段值） |
| 4 | CLI | P1 | ✅ 已完成 | `npm run alert:logs -- <文件>`：越阈值退出码 1，可挂任意调度器；`--no-notify` 只判定 |
| 5 | 文档 | P1 | ✅ 已完成 | README 工具表 + runbook §7.1 处置流程 + §5.3 状态；顺带修正 checkJs 范围的过期描述 |
| 6 | 门禁 | P1 | ✅ 已完成 | lint / check:js / check:tracked / style / test / coverage / numbers / workflows / tw / docs / build / budget / artifacts / E2E 全绿 |

## 迭代七十九：修覆盖率测量污染（v1.21.55，2027-01-02 UTC+8）

> 起点是「最低覆盖文件」名单长期挂着一个测试明明覆盖过的文件。先证明数据真相，再改代码——否则会去给已覆盖的分支补无用测试。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 取证 | P1 | ✅ 已完成 | `NODE_V8_COVERAGE` 自算 `server/log.js`：117 非空行全命中，与报告器的 71.88% 冲突 |
| 2 | 定位 | P1 | ✅ 已完成 | 唯一差异是有 query 的动态 `import()` 造成同文件两份模块记录，报告器归并时偏移错位 |
| 3 | 修复 | P1 | ✅ 已完成 | 删除该 trick（v1.21.43 起 `sinkPath()` 已惰性读取），改静态调用 + 临时文件清理 |
| 4 | 复测 | P1 | ✅ 已完成 | `log.js` 100%；全仓 97.16% / 88.75% / 95.82% |
| 5 | 文档 | P2 | ✅ 已完成 | §2 基线更新 + 测量口径陷阱记录 |
| 6 | 门禁 | P1 | ✅ 已完成 | lint / check:js / check:tracked / style / test / coverage / numbers / workflows / tw / docs / build / budget / artifacts / E2E 全绿 |

## 迭代八十：限流表补测（v1.21.56，2027-01-02 UTC+8）

> `ratelimit.js` 是 429 语义的判定源，却只有「表有界」两例：计数累加、周期清理、429 响应体、退出落盘全在覆盖盲区。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 计数与上限 | P0 | ✅ 已完成 | 同 IP 120 次放行 / 第 121 次拒绝 + `count` 断言 |
| 2 | 周期清理 | P1 | ✅ 已完成 | `mock.timers`（Date）推进窗口，验证 `checkRateLimit` 内回收 |
| 3 | 429 中间件 | P0 | ✅ 已完成 | `Retry-After` + `RATE_LIMITED` 体；未超限只 `next()` |
| 4 | 退出落盘 | P1 | ✅ 已完成 | 子进程发信号，断言码 0 与落盘内容；win32 skip（无 POSIX 信号） |
| 5 | 已知不可测登记 | P2 | ✅ 已完成 | 两处写盘失败 catch 无法本地注入，写进 CHANGELOG 说明 |
| 6 | 门禁 | P1 | ✅ 已完成 | lint / check:js / check:tracked / style / test / coverage / numbers / workflows / tw / docs / build / budget / artifacts / E2E 全绿 |

## 迭代八十一：边缘与 Serverless 限流补测（v1.21.57，2027-01-02 UTC+8）

> 两个「平时不跑、出事才跑」的实现长期低覆盖：EdgeOne 回退 worker（85.23%）与 Serverless 内存限流（89.80%）。回退路径没人测，等于没有回退。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 边缘写接口 | P0 | ✅ 已完成 | 非法 JSON / undo 删键 / 收藏三态 / 混合 list 形态 |
| 2 | 边缘异常 | P0 | ✅ 已完成 | KV 抛错 → 500，验证不产生未捕获 rejection |
| 3 | OPTIONS 语义 | P1 | ✅ 已完成 | 由 200 改 204（`new Response(null)` 默认码陷阱） |
| 4 | 边缘 IP 可信链 | P1 | ✅ 已完成 | 坏 IPv6 头回退、XFF 永不采信 |
| 5 | Serverless 限流 | P1 | ✅ 已完成 | 窗口边界 / 过期回收 / `clientIp` 两套信任语义 → 100% |
| 6 | 已知不可测登记 | P2 | ✅ 已完成 | 白名单为空分支本地不可构造 |
| 7 | 门禁 | P1 | ✅ 已完成 | lint / check:js / check:tracked / style / test / coverage / numbers / workflows / tw / docs / build / budget / artifacts / E2E 全绿 |

## 迭代八十二：`.env.local` 注入补测（v1.21.58，2027-01-02 UTC+8）

> 配置加载是最容易「在生产上悄悄错」的一段：文件在不在、键覆盖顺序、别名映射，三条约定此前零测试。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 路径可注入 | P1 | ✅ 已完成 | `DOTENV_PATH`（调用时读取），默认仓库根 `.env.local`；避免测试碰真实凭据文件 |
| 2 | 缺失键补齐 | P1 | ✅ 已完成 | 临时文件写入 → 注入成功 |
| 3 | 覆盖顺序 | P0 | ✅ 已完成 | 断言已有 env 不被文件覆盖（系统/CI 优先） |
| 4 | 别名展开 | P1 | ✅ 已完成 | `BLOB_SKILLS_READ_WRITE_TOKEN` → `BLOB_READ_WRITE_TOKEN` |
| 5 | 文档 | P2 | ✅ 已完成 | blob-storage 环境变量表补 `DOTENV_PATH` |
| 6 | 门禁 | P1 | ✅ 已完成 | lint / check:js / check:tracked / style / test / coverage / numbers / workflows / tw / docs / build / budget / artifacts / E2E 全绿 |

## 迭代八十三：JSON 落盘与 IP 归一补测（v1.21.59，2027-01-02 UTC+8）

> 两处都是「平时走不到、一出事就致命」的分支：数据文件被写坏后的回退，以及双栈 socket 的 IP 形态归一。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 损坏 JSON 回退 | P0 | ✅ 已完成 | 非法 JSON → warn + fallback，不抛错 |
| 2 | 原子写约定 | P1 | ✅ 已完成 | 建多级目录、单尾随换行、tmp 清理、indent=0 |
| 3 | IPv4-mapped 归一 | P1 | ✅ 已完成 | `::ffff:1.2.3.4` → `1.2.3.4`，大小写不敏感 |
| 4 | 覆盖率基线同步 | P2 | ✅ 已完成 | production-readiness 98.36% / 91.52% / 94.64% |
| 5 | 门禁 | P1 | ✅ 已完成 | lint / check:js / check:tracked / style / test / coverage / numbers / workflows / tw / docs / build / budget / artifacts / E2E 全绿 |

## 迭代八十四：限流退出落盘与写盘失败兜底（v1.21.60，2027-01-02 UTC+8）

> 退出落盘是「重启丢配额」的唯一保险，但它此前只在 CI 的 ubuntu 上跑过；写盘失败兜底更是从未执行。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 跨平台信号派发 | P0 | ✅ 已完成 | 子进程 `process.emit('SIGTERM'/'SIGINT')`，win32 skip 归零 |
| 2 | 定时器写盘失败 | P1 | ✅ 已完成 | 不可写路径注入，warn `ratelimit.save_failed`（stderr），进程存活 |
| 3 | flush 写盘失败 | P1 | ✅ 已完成 | `flushRatelimit()` 静默吞错，不得中断退出 |
| 4 | 覆盖率基线同步 | P2 | ✅ 已完成 | production-readiness 98.87% / 91.75% / 95.33% |
| 5 | 门禁 | P1 | ✅ 已完成 | lint / check:js / check:tracked / style / test / coverage / numbers / workflows / tw / docs / build / budget / artifacts / E2E 全绿 |

## 迭代八十五：云端 CI 回看命令（v1.21.61，2027-01-02 UTC+8）

> 「本地全绿」只证明本机能跑；真正决定合并与发版的是云端结论，而它此前全靠肉眼。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 只读回看 | P0 | ✅ 已完成 | GitHub REST `/actions/runs` + `/jobs`，不触发、不重跑、不改设置 |
| 2 | 失败定位 | P1 | ✅ 已完成 | 列出作业整体 failure 与具体失败步骤；`skipped` 不算失败 |
| 3 | 严格退出码 | P1 | ✅ 已完成 | success=0 / failure=1 / **仍在跑=2**，杜绝「未完成当绿」 |
| 4 | 云端实测 | P0 | ✅ 已完成 | run 53276604510：校验/构建/E2E/告警 success，仅 deploy 缺密钥硬失败（既定策略） |
| 5 | 文档 | P2 | ✅ 已完成 | production-readiness 新增「云端 CI 回看」小节；docs/README 工具表加行 |
| 6 | 门禁 | P1 | ✅ 已完成 | lint / check:js / check:tracked / style / test / coverage / numbers / workflows / tw / docs / build / budget / artifacts / E2E 全绿 |

## 迭代八十六：ci-status 取数编排可测（v1.21.62，2027-01-02 UTC+8）

> 判定逻辑可测、编排逻辑不可测，是个半成品：分支一旦写错（比如仍在跑也去拉 jobs），测试抓不到。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 取数下沉 | P0 | ✅ 已完成 | `collectStatus({ repo, getJson, perPage })`，网络注入 |
| 2 | 请求头收口 | P1 | ✅ 已完成 | `authHeaders(env)`，无 token 不带 Authorization |
| 3 | 请求次数约束 | P1 | ✅ 已完成 | success / 仍在跑均不拉 `/jobs` |
| 4 | CLI 瘦身 | P2 | ✅ 已完成 | 只留取数与打印，实测输出不变 |
| 5 | 门禁 | P1 | ✅ 已完成 | lint / check:js / check:tracked / style / test / coverage / numbers / workflows / tw / docs / build / budget / artifacts / E2E 全绿 |

## 迭代八十七：本地全量门禁聚合（v1.21.63，2027-01-02 UTC+8）

> 「本地全绿」如果和「云端全绿」不是同一组步骤，那它只是一句安慰。

| # | 任务 | 优先级 | 状态 | 备注 |
|---|------|--------|------|------|
| 1 | 门禁表 | P0 | ✅ 已完成 | 18 步按 ci.yml 顺序，含此前人工漏掉的 4 步 |
| 2 | 失败即停 | P1 | ✅ 已完成 | 只打印失败步骤输出末尾 25 行，避免刷屏 |
| 3 | 跳过显式化 | P1 | ✅ 已完成 | audit / 无 bun YAML / `--fast` e2e 都标注，不静默当绿 |
| 4 | 覆盖率假失败 | P0 | ✅ 已完成 | `ℹ ` ↔ `# ` 前缀归一 + 输出走临时文件 + 64MB maxBuffer |
| 5 | Windows bun shim | P1 | ✅ 已完成 | win32 走 shell，否则 `bun.ps1` 永远 ENOENT |
| 6 | 文档 | P2 | ✅ 已完成 | docs/README 工具表加行；production-readiness 增 reporter 前缀口径注意 |
| 7 | 门禁 | P1 | ✅ 已完成 | `npm run gate` 18 步全绿（e2e 含性能门禁） |
