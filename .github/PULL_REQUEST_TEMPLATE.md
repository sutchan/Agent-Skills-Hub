## 变更总结

<!-- 简要说明本次 PR 做了什么、为什么（动机）。 -->

## 变更类型

<!-- 在对应项勾选（提交信息需与 type 一致）。 -->

- [ ] feat: 新功能
- [ ] fix: 修复 bug
- [ ] docs: 文档更新
- [ ] style: 代码风格 / 格式
- [ ] refactor: 代码重构（无行为变化）
- [ ] test: 测试相关
- [ ] chore: 构建 / 依赖 / 配置
- [ ] perf: 性能优化
- [ ] ci: CI/CD 配置
- [ ] revert: 回滚

## 提交信息

<!-- 请提供一个符合 Conventional Commits 的提交信息示例：
     `<type>: <描述>`，如 `docs: 新增 .github Community Health Files`
     若涉及版本变更，请在正文/页脚标注新版本号。 -->

```
<type>: <描述>
```

## 一致性检查清单

- [ ] 门禁全跑：`npm run lint`（tsc，含 e2e）、`npm test`、`npm run test:coverage`、`npm run check:style`、`npm run check:docs`、`node tools/check-inline-js.mjs`
- [ ] 构建与体积：`npm run build` 通过，且 `npm run check:budget`（首页 gzip ≤200KB、外链脚本 async/defer）通过
- [ ] 技能数据改动已手工更新 `data/skills-data.json`（非构建产物）并运行 `npm run sync:data`；繁体字段经 `npm run sync:tw` 派生（`npm run check:tw` 通过，禁止手改 `tw` / `twDescription`）
- [ ] SEO/GEO 资产已运行 `npm run sync:seo` 同步（幂等）；`SEO-JSONLD:BEGIN/END` 生成区未被手工编辑
- [ ] 涉及技能改动时，`SKILL.md` 前置元数据完整（name/description/zh_displayName/en_description/category/en_category）
- [ ] `en_description` 变更时已同步更新 `description` 中文译文
- [ ] 数据型数字（技能数、分类数、容量）为脚本实算值，未手工填写
- [ ] README 中英文、CHANGELOG、package.json 版本号三者一致（含版本 bump）；CHANGELOG 最新小节首个三级标题带类型（`### feat:` 等）
- [ ] 全量版本展示位一致：docs/AGENTS.md·project.md·spec.md·tasks.md·tasks-done.md·README.md·blob-storage.md·production-readiness.md·runbook-rollback.md 头版本、prototype/DESIGN.md·COMPONENTS.md·states.html·template.html·wireframes.html 头版本、.github/CODE_OF_CONDUCT.md·CONTRIBUTING.md·SECURITY.md·SUPPORT.md 头版本（索引见 `docs/README.md`）
- [ ] 涉及 UI 文案时 i18n 字典 zh/tw/en 三语键位齐全（简体中文 > 繁体中文 > 英语，`npm test` 的 i18n-parity 通过）
- [ ] DOM id 为 kebab-case 且无重复；改动 id 时 `src/index.html`、`prototype/*.html`、`e2e/` 同步
- [ ] 自有源码单文件 ≤200 行（`src/index.html` 与 `edge-worker.js` 按 spec §7 红线 10 豁免）
- [ ] 无 `console.log` / `debugger` 残留（`server/` 与 `api/` 须用 `server/log.js` 的 `logEvent`；脚本与 `server/log.js` 除外）
- [ ] 涉及接口、限流、存储、构建、部署、日志改动时，已按 `docs/project.md` §3.1 变更触发矩阵同步对应文档
- [ ] 新文件头已标注路径与版本号

## 审查与合并

- [ ] 已由至少 1 名非作者审查通过（审批人与分支保护在仓库 Settings → Branches 启用后强制）
- [ ] 生产配置、数据管线、依赖变更已由 `.github/CODEOWNERS` 指定审查人（`/api/`、`/server/`、`/data/`、`/.github/`）
- [ ] 破坏性变更在 CHANGELOG 小节内显式写 `BREAKING CHANGE:` 并说明迁移方式

## 测试说明

<!-- 描述如何验证本次变更（构建、本地预览、手工用例等）。 -->

## 相关 Issue / PR

<!-- 引用相关 issue 或 PR，如 `Closes #123`。 -->
