# 技能收录清单（Skill Intake）

> 路径：`docs/skill-intake.md` · 版本：1.21.56
> 用途：`docs/tasks.md` #1 的唯一阻塞原因是「缺达标的真实桌面/客户端技能素材」。本文件把「什么算达标、怎么交、交完跑什么」写死，素材一到即可零讨论补录。

---

## 1. 达标线（不满足任一条即不收）

| 维度 | 要求 | 判据 |
|---|---|---|
| 真实性 | 真实可用的技能，不得编造、不得用模板占位内容 | 正文有具体可执行步骤；代码块非空且能说明用途 |
| 命名 | 目录与 `name` 字段均为 kebab-case（如 `desktop-app-testing`） | `^[a-z0-9]+(-[a-z0-9]+)*$` |
| Frontmatter | 六字段齐全且语义正确：`name`、`description`、`when_to_use`、`version`、`license`、`tags` | `node tools/validate-skills.mjs` |
| 正文 | 有明确适用范围、步骤、失败处理；无 TODO/占位符 | 人工复核 + 脚本占位符检查 |
| 许可 | `license` 明确（MIT / Apache-2.0 等），与来源一致 | 与上游仓库 LICENSE 对齐 |
| 体积 | `SKILL.md` ≤ 40KB，`skills/<name>/` 内文件数 ≤ 20 | `npm run check:metrics` |

## 2. 交付方式

在 `E:\Github\agent-skills-hub` 下放置：

```
skills/<name>/SKILL.md          # 必填
skills/<name>/(可选附属文件)     # 引用图、脚本、示例
```

`SKILL.md` 头部模板：

```markdown
---
name: desktop-app-testing
description: 用一句话说明「做什么 + 适用对象 + 产出」
when_to_use: 触发场景，例如「需要验证桌面客户端安装包在 Windows 上的启动与卸载流程」
version: 1.0.0
license: MIT
tags: [desktop, windows, qa]
---

# 标题

## 适用场景
## 前置条件
## 步骤（编号、可执行、含命令）
## 失败处理
## 产出示例
```

## 3. 交完后的补录序列（一条不落）

```bash
node tools/validate-skills.mjs        # frontmatter 六字段
npm run sync:data                     # 内联数据 + 发布副本 + 白名单
npm run sync:tw                       # 繁体字段派生
npm run sync:metrics                  # size/files/popularity 实算
npm run sync:seo                      # SEO/GEO 资产
npm run check:numbers                 # 文档数字须等于 data 实算
npm run check:tw && npm run check:metrics
node tools/check-inline-js.mjs
npm test && npm run e2e               # 单测 + 交互回归
npm run build && npm run check:budget
node tools/check-version.mjs && npm run check:docs
```

补录时还要同步：`data/skills-data.json`（新增记录）、README 与 README.en 的领域表计数（实算口径）、`docs/spec.md` §3 数据契约中的条数、`CHANGELOG.md` 新版本小节、`docs/tasks-done.md` 归档。

## 4. 已排除的来源（避免重复踩坑）

| 来源 | 排除原因 |
|---|---|
| qaskills `desktop-app-testing` | 正文为模板占位（「Example desktop pattern」代码块为空）、`name` 为显示名而非 kebab-case，未达达标线 |

## 5. 与任务清单的关系

`docs/tasks.md` #1 保持 ⛔ 直到有素材落地；本文件不改变状态，只把「达标判定」与「补录动作」从口头约定变成清单。
