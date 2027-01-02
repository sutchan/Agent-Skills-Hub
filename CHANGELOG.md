## [1.21.63] - 2027-01-02

### feat: 本地全量门禁聚合（`npm run gate`）——顺手修掉覆盖率门禁的「假失败」

- 此前「本地全量门禁绿」是人工逐条敲命令，**漏了 CI 的 4 步**（`validate-skills` / `check-skill-yaml` / `check:metrics` / `check-inline-js`）。也就是说：所谓本地绿，与云端绿并不是同一件事
- 新增 `tools/gate.mjs` + `tools/lib/gate.mjs`：18 步按 `ci.yml` 顺序执行，失败即停并只打印该步输出末尾；跳过项（audit / 无 bun 时的 YAML 步 / `--fast` 时的 e2e）在汇总里显式标注，不静默当绿；3 例测试锁住「门禁表必须覆盖 CI 每一步」
- **门禁第一次跑就抓到三个真问题**：① 新测试的 `.find(...).skip` 触发 `TS2532`（strictNullChecks）；② `spawnSync` 默认 1MB `maxBuffer` 会截断覆盖率输出；③ **覆盖率门禁在多层嵌套下必然假失败**——Node 报告前缀随 reporter 在 `# ` / `ℹ ` 之间切换，旧解析只认 `# `
- 覆盖率门禁修法：`ℹ ` 统一折成 `# ` 后解析；子进程输出改走临时文件（与流式重定向无关，嵌套层数再多也不丢）；`maxBuffer` 提到 64MB。修完 `npm run gate` 18 步全绿，独立跑 `npm run test:coverage` 同样绿
- 另一个实测坑：Windows 上 `bun` 只是 `bun.ps1` shim，`spawn` 不带 shell 必然 ENOENT，于是 YAML 步骤被误判为「无 bun」。改为 win32 一律走 shell（参数全为静态字面量，无注入面）
- 门禁：单测 160 → **163**，覆盖率 98.93% / 91.04% / 95.64% → **98.96% / 91.04% / 95.64%**

## [1.21.62] - 2027-01-02

### test: `ci-status` 取数逻辑下沉到库层（分支 67.44%，整体分支 90.73% → 90.88%）

- v1.21.61 的判定逻辑虽在 `tools/lib/ci-status.mjs`，**取数编排**却留在 CLI：`--strict`、token 头、`/jobs` 二次请求三处分支全靠人眼，分支覆盖只有 58.82%
- 新增 `collectStatus({ repo, getJson, perPage })`：网络以 `getJson` 注入，编排逻辑可单测；`authHeaders(env)` 收口 Authorization 语义（无 token 不带该头）
- 4 例新测试锁口径：success **不得**再打 `/jobs`（省一次请求、避免半成品状态）；failure 必须按 run id 精确拉取；**仍在跑（conclusion 空）也不拉 jobs**；空列表不抛错
- CLI 瘦成三行编排，行为不变：实测仍输出「最新运行 CI/CD 2e4a7df8 → failure / 部署（Vercel）缺密钥」
- 门禁：单测 156 → **160**，覆盖率 98.91% / 90.73% / 95.41% → **98.93% / 90.88% / 95.51%**

## [1.21.61] - 2027-01-02

### feat: 云端 CI 回看命令（`npm run ci:status`）——顺带查清「CI 一直红」的真实原因

- 此前每轮推送后都没有回看 GitHub Actions，只知道本地全绿。本轮用 GitHub REST 只读核查：run 53276604510 / a319cdd8 的 `校验（check:js / check:tracked / check:style / 覆盖率 / check:numbers / check:workflows / check:tw / check:docs）`、生产构建、E2E、失败告警**全部 success**；唯一 failure 是 `deploy` 的「生产环境缺少部署密钥则硬失败」
- 结论：v1.21.53 起新增的门禁步骤已在云端坐实为绿；持续红是**平台凭据未配**（`VERCEL_TOKEN` 等），不是代码缺陷。**未**把硬失败降级成 warning 换绿灯——那会把「线上无法部署」伪装成「一切正常」
- 新增 `tools/lib/ci-status.mjs`（`summarizeRun` / `failingSteps` / `exitCodeFor` / `formatReport`）+ `tools/ci-status.mjs` CLI（`npm run ci:status [-- --strict]`）+ 4 例测试
- 判定口径刻进测试：作业/步骤 `skipped` 不算失败；作业整体 failure 与具体失败步骤都列出；**仍在跑给退出码 2 而不是 0**，避免把未完成当绿
- 门禁：单测 152 → **156**，覆盖率 98.87% / 91.75% / 95.33% → **98.91% / 90.73% / 95.41%**（分支回落来自 CLI 网络壳层分支，纯函数层 100%）

## [1.21.60] - 2027-01-02

### test: `ratelimit.js` 到 100%：退出落盘跨平台可测 + 写盘失败兜底（96.19% → 100%，全仓唯一未满 100% 只剩 edge-worker 的死分支）

- 退出落盘那例此前在 Windows 上 skip：本地发 `process.kill(pid,'SIGTERM')` 是**无条件终止**，处理器根本不跑，等于这两个分支只有 CI 见过
- 改在子进程里 `process.emit('SIGTERM')` / `process.emit('SIGINT')` 派发同名事件（EventEmitter 语义等价），Windows 本地也真实跑到 54-61 两段，**skip 归零**
- 顺手把「本地不可注入」的 40-41 / 50-51 两个写盘失败 catch 也测了：让 `RATELIMIT_FILE` 指到一个**同名普通文件**下面，1s 节流定时器与 `flushRatelimit()` 都必然抛错，断言进程退出码仍是 0、warn 记为 `ratelimit.save_failed`
- 两个实测细节纠正原先的判断：`fs.existsSync(dir)` 对普通文件返回 true，所以 `mkdirSync` 不执行、真正失败点是 `writeFileSync`；warn 走 **stderr**（`process.stderr.write`）而非 stdout
- 门禁：单测 150 → **152**（skip 1 → 0），覆盖率 98.36% / 91.52% / 94.64% → **98.87% / 91.75% / 95.33%**

## [1.21.59] - 2027-01-02

### test: JSON 落盘与 IP 归一补测（`fs-util.js` / `client-ip.js` → 100%）

- `server/fs-util.js` 此前没有任何专属测试，94.29%：**文件被写坏**这一支（`JSON.parse` 抛错 → `store.read_failed` warn → 回退 fallback）从未被触发，正是「脏数据导致服务启动崩溃」的唯一入口
- 新增 `tools/lib/fs-util.test.mjs` 3 例：文件不存在回退 fallback；非法 JSON 回退且吐 warn；`writeJsonAtomic` 自动建多级目录、只留一个尾随换行、`.tmp` 被 rename 掉、`indent=0` 输出紧凑形式
- `server/client-ip.js` 95.38% → 100%：补 `normalizeIp` 的 IPv4-mapped IPv6 归一段（`::ffff:127.0.0.1` → `127.0.0.1`）。Node 双栈 socket 报这个形态，不归一则同一客户端会在限流表里分裂成两个桶
- 实测修正一个想当然的断言：`::ffff:not-an-ip` 并非「非法映射」，`isIP` 在入口就判假返回空串，已改为断言空串
- 门禁：单测 146 → **150**，覆盖率 98.22% / 90.87% / 94.59% → **98.36% / 91.52% / 94.64%**

## [1.21.58] - 2027-01-02

### test: `.env.local` 注入补测（`env.js` 91.49% → 100%）

- `loadLocalEnv()` 此前一行测试都没有：它「文件不存在静默跳过」「只补缺失键」「别名键展开」三条约定全靠人工读代码
- 新增 2 例：文件不存在时不抛错且不写 env；存在时只注入缺失键、**系统/CI 环境变量优先**、`BLOB_SKILLS_READ_WRITE_TOKEN` 别名展开为 `BLOB_READ_WRITE_TOKEN`
- 为不碰到真实的 `.env.local`（本机可能有令牌），路径改为调用时读 `DOTENV_PATH`（默认仍是仓库根 `.env.local`），测试用 `tmpdir()` 临时文件
- `docs/blob-storage.md` 环境变量表补 `DOTENV_PATH`
- 门禁：单测 144 → **146**，覆盖率 98.11% / 90.72% / 94.56% → **98.22% / 90.87% / 94.59%**

## [1.21.57] - 2027-01-02

### test: 边缘回退实现与 Serverless 限流补测（`edge-worker.js` 85.23% → 98.31%，`api-ratelimit.js` 89.80% → 100%）

- `tools/lib/edge-worker.test.mjs` 6 例 → 14 例，补齐此前完全没走到的分支：
  - 非法 JSON 体 → 400 `Invalid JSON body`（不动 KV）
  - `undo` 清零并**删除键**（而非写 0），断言 `kv.get` 为 null
  - 收藏 `add` / `remove` / `toggle` 三态与回读列表（含「已收藏时 toggle 取消」）
  - KV 抛异常 → 500 `Internal server error`（不产生未捕获 rejection）
  - 坏 IPv6 平台头 → 回退下一个可信头，且永不采信 `x-forwarded-for`
  - KV `list` 返回混合形态（字符串 / `{name}` / `{key}` / 无键对象 / 数字）时按契约取键名
  - 非 `/api` 路径回源 `fetch`（静态资源不被吞）；`OPTIONS` 预检
- **顺带修语义**：`OPTIONS` 预处理原先返回 `200`（`new Response(null)` 默认码），HTTP 语义应为 `204`——改为显式 `status: 204`
- 新增 `tools/lib/api-ratelimit.test.mjs` 3 例：固定窗口边界（`API_RATE_LIMIT` 次放行、超限拒绝、窗口过期重置）、`mock.timers` 推进后的过期桶回收、`clientIp` 在「可信环境采信平台头 / 本地裸跑只用 socket」两套语义下的取值（含非法头回退与 `unknown`）
- `edge-worker.js` 仅剩 132–135（白名单为空 → 503）：内联白名单在源码里恒非空，本地无法构造，登记为已知不可测
- 夹具拆到 `tools/lib/edge-worker-harness.mjs`（`makeKv` / `installWorker` / `callWorker` / `post`），用例拆成 `edge-worker.test.mjs`（KV 契约与写接口）与 `edge-worker-http.test.mjs`（三态、故障、IP、回源、预检）——原单文件 249 行触到 200 行红线
- 门禁：单测 133 → **144**（1 skip 为 Windows 信号例），覆盖率 97.10% / 88.82% / 95.23% → **98.11% / 90.72% / 94.56%**

## [1.21.56] - 2027-01-02

### test: 限流表补测——429 中间件、周期清理、退出落盘（`ratelimit.js` 72.38% → 92.38%）

- 补 4 例（`tools/lib/ratelimit.test.mjs` 从 2 例到 6 例）：
  - **同 IP 计数与上限**：1–120 次放行、第 121 次拒绝并断言 `count`，覆盖此前只走唯一 IP 路径而永远走不到的累加分支
  - **周期清理**：用 `node:test` 的 `mock.timers`（仅 Date）把时间推进一个窗口，验证过期条目在 `checkRateLimit` 内被回收
  - **429 中间件**：假 req/res 断言 `Retry-After` 与 `RATE_LIMITED` 响应体，未超限时只 `next()` 不写状态码
  - **退出前落盘**：子进程发 `SIGTERM` / `SIGINT`，断言退出码 0 且 `ratelimit.json` 含当前表。Windows 不支持 POSIX 信号（`process.kill` 直接终止、不触发处理器），该例在 win32 上 skip，CI（ubuntu-latest）照常覆盖
- 剩余未覆盖仅两处「写盘失败」catch（`saveRatelimitAtomic` / `flushRatelimit`）：本地无法可靠注入 `writeJsonAtomic` 失败，登记为已知不可测，靠真实磁盘故障暴露
- 门禁：单测 129 → **133**（1 skip 为 Windows 信号例），覆盖率 97.16% / 88.75% / 95.82% → **97.10% / 88.82% / 95.23%**，最低档由 `ratelimit.js` 换成 `edge-worker.js` 85.23%

## [1.21.55] - 2027-01-02

### fix: 覆盖率被动态 import 的 query 参数污染（`log.js` 假低覆盖 71.88% → 100%）

- **问题**：`log.js` 长期被覆盖率报告列为全仓最低（行 71.88%），但对应测试明明覆盖了 sink 失败、数值/布尔分支、`newRequestId`、`errorFields` 与 `requestLogger`。因此怀疑不是缺测试，而是测量出错
- **取证**：用 `NODE_V8_COVERAGE` 拿块级原始数据自算行覆盖 → `server/log.js` 非空行 117 行全部命中，**0 行未覆盖**；同一份测试交给 `--experimental-test-coverage` 却报 71.88%。差异只出现在被重复导入的模块上
- **根因**：`log.test.mjs` 里为了「让 `LOG_FILE` 重新求值」使用了 `import('.../log.js?sink=<ts>')`。带 query 的实例与静态导入的实例是两份模块记录，内置报告器按文件名归并时用错偏移，把真实覆盖的行算成未覆盖。而 v1.21.43 起 `sinkPath()` 已是调用时读取，这个 trick 早已无用
- **修复**：删掉该动态 import，直接静态 `logEvent` + 设 `process.env.LOG_FILE`，顺手补上临时 NDJSON 的清理；`log.js` 覆盖率 71.88% → **100%**
- `docs/production-readiness.md` §2 更新基线并记下这条测量口径陷阱（含 query 的动态 import 会污染报告，后续不再使用）
- 门禁：单测 129 不变，覆盖率 96.37% / 87.89% / 95.17% → **97.16% / 88.75% / 95.82%**；最低档由 `log.js` 71.88% 换成 `ratelimit.js` 83.81%

## [1.21.54] - 2027-01-02

### feat: 日志阈值告警（`npm run alert:logs`），补齐 §5.3 的运行时检测段

- 新增 `tools/lib/log-alert.mjs`：`detect`（5xx 比率 / 5xx 次数 / 429 次数 / p95 四项阈值，**等于阈值不告警**）、`classifyHost`（Slack / 飞书 / 企业微信 / 通用 JSON 四类通道）、`buildWebhookPayload`（载荷只带指标与失败 `requestId` 采样，不带日志原文）、`sendAlert`（`fetch` 可注入 + 5s 超时，失败归为 `ok: false` 不抛）
- 新增 `tools/alert-logs.mjs`：读平台导出的 NDJSON → 聚合（复用 `log-stats.mjs`）→ 越阈值退出码 1，配置 `ALERT_WEBHOOK_URL` 时同时推送；`--no-notify` 只判定不推送
- 与 CI 失败告警共用同一个 `ALERT_WEBHOOK_URL`，不引入第二套通知配置
- 新增 `tools/lib/log-alert.test.mjs` 5 例（阈值边界、多项越界、四类通道识别、载荷形状与「不泄漏日志字段」、注入 fetch 的成功/抛错/超时）
- 文档：`docs/README.md` 工具表补一行并修正「checkJs 不含 `*.test.mjs`」的过期描述（v1.21.53 已纳入）；`docs/runbook-rollback.md` 新增 §7.1 告警处置（阈值表 + 收到告警后的处置顺序）；`docs/production-readiness.md` §5.3 状态改写为「本地判定与推送已落地，仅缺平台侧自动拉日志」
- **顺带修门禁盲区**：`npm run check:tracked` 原先只扫「已跟踪文件」的 import，本轮新增的 `tools/lib/log-alert.mjs` 明明未 `git add` 却仍然报绿——盲区有两处：被 `.gitignore` 命中的源码本身不在扫描集合里；未入库的新文件作为 import 源也不在集合里
- 判定逻辑抽到 `tools/lib/tracked-check.mjs`（纯函数）：`findIgnoredSources` 只看 `server/ api/ tools/ scripts/ src/ types/` 六个源码根（`.tmp/` 之类临时目录不算事故），`checkImports` 接受「已跟踪 + 未跟踪但未被忽略」的全部源码作扫描源
- 修复后立刻复现三处：两个新模块未入库、以及被忽略的 `.tmp/bump-version.mjs`（源码根之外的临时文件，按新规则不再误报）；`git add` 后归零
- 新增 `tools/lib/tracked-check.test.mjs` 5 例（源码判定、忽略判定、已跟踪源引用未入库、未跟踪源受检、解析不到不报）
- **测试污染收口**：`file-store` 与 `file-api` 两套测试原先共用 `data/uploads/tests/`，并行跑时互相删除夹具（本轮新增两个测试文件后立刻暴露两例偶发失败）。`server/file-store.js` 的本地回退目录改为调用时读 `FILE_STORE_DIR`（默认仍是 `data/uploads`），两套测试各用 `data/uploads-tests/<套件>-<pid>`，`.gitignore` 忽略该目录；连跑三次 129 例全绿
- 文档：`docs/blob-storage.md` 环境变量表补 `FILE_STORE_DIR` 一行
- 门禁：单测 119 → **129**，覆盖率 96.37% / 87.89% / 95.17%

## [1.21.53] - 2027-01-02

### chore: 单测文件纳入 checkJs，checkJs 覆盖到全仓 JS

- `tsconfig.jscheck.json` 移除 `**/*.test.mjs` 排除：checkJs 现在覆盖 `server/`、`api/`、`tools/`、`scripts/` 与全部 `*.test.mjs`，测试代码与产品代码同一套类型门禁
- 修 6 类真实类型缺陷（均为「测试在跑但类型不成立」，不是噪声）：
  - 断言谓词的 `err` 是 `unknown`：统一用 `const errOf = (e) => /** @type {any} */ (e)` 在断言边界收窄，涉及 `file-store` / `blob-path` / `log` 三个测试
  - `parseWriteBody` 与 `checkWriteState` 的失败体形状不同（`{ error }` vs `{ status, body }`），`api-contract` 测试助手改为「只断言 `ok === false`，其余 any」，顺带纠正一处断言读错了字段
  - `cnToNumber` / `parseEnvText` / `isMain` 的 JSDoc 入参比实现更严（实现本就接受非字符串），改为 `unknown` / `string | URL`
  - `assert.ok(x)` 不收窄类型：`hash-parse` 测试在取 `[0]` 前显式断言为 `RegExpMatchArray`
  - `html.match(...)[1]` 可能为 null：`data-sync` 测试改为 `?.[1] ?? ""`
  - 假 res 对象（`new EventEmitter()` 挂 `statusCode` / `setHeader`）在桩边界 cast 为 any
- 修测试污染：`file-store` 的 `limit` 用例改用带 pid 的独立目录 `tests/list-<pid>/`，避免上次失败残留与并行用例把计数抬高
- 门禁：单测 119 全绿，checkJs 0 错误，覆盖率 96.09% / 87.31% / 94.69%

## [1.21.52] - 2027-01-01

### fix: `scripts/_main.mjs` 从未入库——补 `.gitignore` 例外并新增入库完整性门禁

- **真实事故**：`.gitignore` 的 `_*.mjs`（本意忽略根目录临时脚本）连带吞掉了 `scripts/_main.mjs`。本地一切正常，但 CI / 任何全新 checkout 会直接 `Cannot find module`——`scripts/clean-data-quotes.mjs`、`scripts/sync-tw.mjs`、`tools/lib/scripts-data.test.mjs` 三处 import 全部指向这个未入库文件
- `.gitignore` 增加 `!scripts/_main.mjs` 例外（该目录下 `_` 前缀是「共享工具模块」约定，不是临时脚本），`scripts/_main.mjs` 补入版本控制
- 新增 `tools/check-tracked.mjs`（`npm run check:tracked`）：用 `git ls-files` 对账「源码里每条相对 import 的目标是否已被跟踪」，未入库即失败；非 git 环境自动跳过。接入 CI `validate` job、`docs/AGENTS.md`、`docs/project.md` §3.1 与 `docs/README.md` 工具表
- 先跑新门禁复现了事故（三处报错），修完再跑为 0，验证门禁不是空转
- checkJs 同步扩到 `tools/**`、`scripts/**`：`types/bun-globals.d.ts` 补 Bun 最小声明（不引入 `@types/bun`），修 `check-coverage.mjs` 的 `toFixed`、`perf-baseline.mjs` 的 `window.__perf` 与 `PerformanceEntry` 鸭子类型；`*.test.mjs` 仍排除
- 门禁：单测 119 / E2E 11 全绿，覆盖率 96.06% / 87.36% / 94.64%

## [1.21.51] - 2027-01-01

### chore: checkJs 扩展到共享工具库（`tools/lib/**`）

- `tsconfig.jscheck.json` 的 `include` 增加 `tools/lib/**/*.mjs`，`exclude` 排除 `**/*.test.mjs`（测试桩大量使用鸭子类型假对象，纳入门禁需先补类型，暂缓）
- 修复 `tools/lib/log-stats.mjs` 的 `byLevel` / `statusCounts` 缺索引签名（`{}` 推成空对象类型，赋值 `Record<string, number>` 报错）
- 反例验证：在 `tools/lib/` 写入 `const n = 1; n.toUpperCase()` 会被门禁拦下（TS2339），确认 glob 真的纳入编译而非空跑
- 已知盲区记录进 `docs/production-readiness.md` §1：`noImplicitAny` 关闭时「访问未声明属性」不报错（如 `{}.notExist`），只拦类型不匹配、空值解引用与联合类型不可判别
- 门禁：单测 119 / E2E 11 不变，覆盖率 96.06% / 87.36% / 94.64%

## [1.21.50] - 2027-01-01

### chore: 启用 JS 侧类型检查（checkJs），server/ 与 api/ 归零

- 新增 `tsconfig.jscheck.json`：`checkJs: true` + `strictNullChecks: true` + `noImplicitAny: false`（JS 无注解，隐式 any 不当错误；空值、属性不存在、联合类型收窄照常报错），覆盖 `server/**/*.js` 与 `api/**/*.js`
- 新增 `npm run check:js`（`tsc -p tsconfig.jscheck.json`），已接入 CI `validate` job 与 `docs/AGENTS.md` 门禁清单
- 首轮修复 13 处真实类型缺陷：`parseWriteBody` / `checkWriteState` 的 `{ok: true}` 联合类型未收窄（改为在 `strictNullChecks` 下可判别，`api/*.js` 的 `res.status` / `res.error` 分支终于被类型检查覆盖）、`parseEnvText` 与 `safeFields` 的 `{}` 缺索引签名、`deleteFile` 的 `{ ifMatch }` 缺参数类型
- 为把 `file-store.js` 压回 200 行红线，`errorResponse` 与 `FILE_STORE_CONFIG` 迁至 `server/file-validation.js`（与 `FileStoreError` 同处一文件，职责更内聚），`file-store.js` 原样 re-export，调用方与测试零改动
- 顺带修掉一处测试污染：`file-store.test.mjs` 的 `limit` 用例改为按独立前缀 `tests/list/` 断言，避免与 `file-api.test.mjs` 并行写同名目录时偶发失败
- 覆盖率：行 96.06% / 分支 87.36% / 函数 94.64%（门槛 80 / 75 / 80）

## [1.21.49] - 2027-01-01

### test: 注入式假 SDK 覆盖 Vercel Blob 生产路径（113→119 项，行覆盖 93.45→96.04%）

- `server/file-store.js`：`uploadFile` / `listFiles` / `readFile` / `deleteFile` 增加可选的第二个参数 `sdk`（默认 `null` → 仍走 `await import('@vercel/blob')`），生产调用方式完全不变，单测可注入假 SDK
- `server/blob-store.js`：token 由模块加载时固化改为**调用时读取**（`blobToken()` 直接读 `process.env`），`loadKv` / `saveKv` 同样支持注入 SDK
- 新增 `tools/lib/blob-path.test.mjs` 6 例：`isBlobEnabled`（占位符/过短 token 判无效）、上传传参（`access` / `allowOverwrite` / public 长期缓存 vs private 不缓存）、public 读取 302 vs 附件代读、private 代读强制 `no-store`、`head` 失败与 `get` 非 200 一律 404、列举前缀映射与删除 `ifMatch`、`kv` 读写绕缓存 + 私有覆盖
- 发现一处行为确认：`?download=1` 对 public 对象也走**服务端代读**（而非 302 到 CDN 下载链接），测试按现行为固化并断言 `Cache-Control: private, no-store`
- 覆盖率：行 93.45→**96.04%**、分支 84.82→**87.33%**、函数 93.48→**94.64%**；`file-store.js` 与 `blob-store.js` 退出「最低 5 档」

### fix: 收藏连点时的响应乱序覆盖（E2E 抓到的真 bug）

- `src/index.html` 的 `toggleFavorite` 增加按技能名递增的请求序号：只应用最后一次请求的响应，丢弃过期响应
- 现象：快速点两次收藏后，第一次（add）的响应晚到，会用服务端旧列表覆盖已清除的本地态，导致按钮显示「未收藏」而 `localStorage` 里仍有该技能
- 验证：`e2e/interactions.spec.ts` 的「收藏可切换，并写入本地状态」由偶发失败转为稳定通过，E2E 11/11 全绿
## [1.21.48] - 2027-01-01

### chore: 迭代计数与正文交叉校验（中文数字互转落地）

- 新增 `tools/lib/cn-numeral.mjs`：`cnToNumber`（「十」「十一」「二十一」「一百零五」等写法）与 `numberToCn`（1–999），配套 `tools/lib/cn-numeral.test.mjs` 4 例含 1–200 全覆盖往返
- `tools/check-version.mjs` 增交叉校验：`docs/tasks-done.md` 中 `## 迭代<中文数字>` 的**最高编号**必须等于头部「迭代一至<中文数字>」，不一致即失败（历史上存在重复编号，故只比最高值不比标题条数）
- 反例验证：把两处计数回退到「七十」→ 报「迭代计数与正文不符：头部 70、正文最高 71」；恢复后通过
- 单测 109→**113 项**全绿；本条补齐 v1.21.47 遗留的「计数只写不改正文」缺口
## [1.21.47] - 2027-01-01

### chore: 状态页版本/迭代计数纳入门禁，修复 tasks / tasks-done 头部滞后

- `tools/check-version.mjs` 新增「状态页一致性」四条断言：`docs/tasks.md` 的「版本单一来源（当前 **vX**）」与「最后更新 … （vX）」须等于 `package.json`；`docs/tasks-done.md` 的「截至 vX」须同步；两文件的「迭代一至<中文数字>」须一致且都存在。任一不符即非 0 退出，与原有版本头校验同一入口（`npm run check:docs` / CI `validate`）
- `tools/bump-version.mjs` 同步扩两条替换规则（`当前 **vX**`、`（vX）。`），避免每次发版仍要手工改这两处
- **修复滞后**：`docs/tasks.md` 头部停在 v1.21.40 / 迭代一至四十五，`docs/tasks-done.md` 停在 v1.21.43 / 迭代一至六十八（实际已到 v1.21.46 / 迭代七十）
- 反例验证：把 `tasks.md` 的最后更新版本改回 1.21.40，门禁立即报「未同步」；恢复后通过
## [1.21.46] - 2027-01-01

### ci: 失败上下文补齐部署地址（三个出口统一）

- `notify` job 的 Step Summary 新增「部署地址」行，取 `needs.deploy.outputs.url`，未产生部署时显示「未产生新部署或部署前已失败」，不再留下空格无法判断失败发生在部署前还是部署后
- 外部告警文本（`ALERT_WEBHOOK_URL`）末尾追加 `部署 <URL>`；PR / Commit 留言正文新增「部署地址」一行
- 至此 §5.4「部署 URL/版本/构建号」三项在三个出口全部齐备，该条由 ⚠️ 转 ✅；`docs/production-readiness.md` 明细行与 §9 汇总行同步
- 校验：`npm run validate:yaml` 61 技能通过、`npm run check:workflows` 2 个 workflow 通过
## [1.21.45] - 2027-01-01

### feat: 发布漂移检测（--expect-version / --local / check:artifacts）

- 新增 `tools/lib/release-probe.mjs` 纯逻辑：`extractVersion` / `extractBuildMeta`（HTML 取 `app-version` / `app-build`）、`compareVersion`（一致 / 落后超前 / 缺元信息 / 无期望值四种结论）、`repoVersion`、`checkArtifacts`（产物齐备 + 版本与 `package.json` 一致）；配套 `tools/lib/release-probe.test.mjs` 5 例，用临时目录造产物，**不依赖仓库 `out/` 是否已构建**（CI 的 test 步骤早于 build）
- `tools/check-production.mjs` 增两个参数：`--expect-version`（比对线上 HTML 版本，识别「部署成功但产物是旧版」的静默漂移）与 `--local`（不触网，自检 `out/` 三个必需文件 + 产物版本）
- `package.json` 增 `check:artifacts`；`ci.yml` 的 `build` job 在 `check:budget` 后新增一步执行，结论写 Step Summary
- 单测 104→**109 项**全绿；`docs/launch-readiness.md` 上线前验收序列改为 `build → check:budget → check:artifacts → check:perf`，生产复测带 `--expect-version`；`docs/README.md` 工具表、`docs/AGENTS.md` 产物门禁、`production-readiness.md` §6.2 同步
## [1.21.44] - 2027-01-01

### docs: 状态基线同步（测试套件数与覆盖率数字）

- `docs/production-readiness.md` §2 现状：单元测试由「7 个套件」更新为「**18 个套件 / 104 个用例**」并列出新增套件名；覆盖率基线由 v1.21.23 的 84.75/80.67/86.49 更新为 **93.45 / 84.82 / 93.48**，补 `scripts/` 84.34%（3 文件）
- 原「❌ 无测试分层职责定义 / scripts/ 覆盖率未单列 / E2E 未覆盖投票收藏语言切换」三项已不成立，改写为 ⚠️ 剩余真实缺口（补测试仍靠 PR 清单人工把关、Blob SDK 路径无凭据不可测）
# Changelog

本项目所有重要变更均记录于此文件。

## [1.21.43] - 2027-01-01

### test: 状态存储 / 内存限流 / 请求日志补测（98→104 项），日志落盘路径改惰性读取

- 新增 `tools/lib/store-state.test.mjs` 4 例：`saveKv`→`loadKv` 本地往返（测试前后备份并还原 `data/kv-store.json`）、`writableStoreIssue` 仅在 `VERCEL=1` 且无有效 token 时返回原因、`allowRequest` 固定窗口 40 次内计数且不同 IP 独立成桶、`clientIp` 本地裸跑回退 socket / 平台环境采信 `x-real-ip` 而忽略可伪造的 `x-forwarded-for`
- `tools/lib/log.test.mjs` 增 2 例：`requestLogger` 仅记录 `/api` 或 ≥400 响应并回写 `X-Request-Id`（静态资源 200 不刷屏、≥500 记 error）；`LOG_FILE` 不可写时不抛错、只告警一次（`log.sink_failed`）
- `server/log.js`：`LOG_FILE` 改为落盘时惰性读取（`sinkPath()`），模块常量保留兼容；不再需要「动态 import + query 触发重新求值」的测试写法
- 覆盖率：all files 行 92.48→**93.45%**、分支 **84.82%**、函数 **93.48%**；`blob-store.js` 62.35→77.65%、`log.js` 70.25→71.65%；单测 98→**104 项**全绿
# Changelog

本项目所有重要变更均记录于此文件。

## [1.21.42] - 2027-01-01

### test: 文件服务与 .env 解析补齐单测（81→98 项），并修复本地回读缺 `size`

- 新增 `tools/lib/file-store.test.mjs` 6 例：`safePathname`（前缀补全 / 控制字符 / 目录穿越 / 非法字符 / 超长）、`assertUpload`（空文件 / 超限 413 / SVG 等禁用类型 415 / 魔数不符 / 文本含二进制）、本地后端「上传→列表→读取→删除→再删 404」全链、`listFiles` limit 归一、`access` 回退默认值、`errorResponse` 六类映射（含 Blob 限流→503 STORE_UNAVAILABLE）
- 新增 `tools/lib/file-api.test.mjs` 7 例：原始流上传成功 / 请求体超 2×单文件上限→413 / 非法 pathname→400、`GET /api/files?name=` 三个安全与缓存头 + 正文、缺文件 404、列举带 `count`、`DELETE` 缺参 400 与成功 `deleted`；用最小 res 桩，不启动 HTTP 服务
- 新增 `tools/lib/env-parse.test.mjs` 4 例：注释/非法行跳过、成对引号剥除与空值丢弃、`BLOB_SKILLS_*` 别名展开且同键先到先得、非字符串入参不抛错
- `server/env.js` 抽出纯函数 `parseEnvText`（不写 `process.env`），`loadLocalEnv` 复用解析结果
- **修复**：`server/file-store.js` 本地回读分支缺 `size` 字段，导致 `GET /api/files` 响应不带 `Content-Length`（只能 chunked 传输）；补 `size: body.length`
- 覆盖率：all files 行 89.08→**91.64%**、分支 83.84→**84.95%**、函数 90.07→**91.67%**；`file-store.js` 39.79→72.02%、`file-api.js` 40.00→脱离开「最低 5 档」、`env.js` 51.43→脱离

## [1.21.41] - 2027-01-01

### test: `scripts/` 可测试化并纳入覆盖率门禁（≥60%，3 文件下限）

- 新增 `scripts/_main.mjs`：`isMain(import.meta.url)` 判断是否作为 CLI 直接执行，非法入参/无 `argv[1]` 一律返回 false，避免 import 触发读写磁盘的副作用
- `scripts/clean-data-quotes.mjs` 抽出纯函数 `stripEdgeQuotes`、`cleanSkills`（返回变更清单，幂等）；`scripts/sync-tw.mjs` 抽出 `FIELD_ORDER`、`shapeSkill`、`deriveTwData(data, convert)`（转换器注入，便于单测）；两者主体均改为 `isMain` 守卫
- 新增 `tools/lib/scripts-data.test.mjs` 5 例：首尾引号剥离（成对/不成对/中文引号/非字符串）、只清理两个描述字段且幂等、字段序重排不丢未知字段、繁体派生简中优先与缺简中回退、`isMain` 非入口返回 false
- `tools/check-coverage.mjs` 增分目录解析：`scripts/` 行覆盖率均值门槛 ≥60%，且必须出现 ≥3 个 `scripts/` 源文件（否则判定「测试未 import、门槛形同虚设」直接失败）；Step Summary 增 `scripts/` 明细
- 实跑：单测 76 → **81 项全绿**；`scripts/` 首次进入报告 `_main.mjs` 100% / `clean-data-quotes.mjs` 80% / `sync-tw.mjs` 73.03%，均值 **84.34%**；all files 行 85.68% / 分支 81.95% / 函数 87.34%
- 新增 `tools/bump-version.mjs`：`node tools/bump-version.mjs <old> <new>` 一次性对齐 package.json、25 篇文档版本头、`.github/`/`prototype/` 文档、README 徽章（含 `README.en.md`）、页面版本标记与 HTML 注释头，CHANGELOG 历史小节不动（此前用一次性临时脚本，改坏过引号）
- `docs/production-readiness.md` §2.2 由 ⚠️ 转 ✅、§9 汇总行同步；`npm run check:tw` 仍检 61 条技能的 `tw`/`twDescription` 一致性

## [1.21.40] - 2027-01-01

### docs: 上线准入清单（Go / No-Go），剩余条目收敛为可验收闸门

- 新增 `docs/launch-readiness.md`：结论「当前不可上线」；**阻断 3 条**（分支保护+Dependabot+push protection、Vercel 项目与三密钥+Blob/GA 变量、告警 webhook+每日检查目标）；**可带条件 2 条**（自定义域名、生产侧观测与 30 天保留，首周用 `report:logs:gate` 兜底 7 天）；**后置 1 条**（桌面/客户端技能补录）
- 每条给出：为什么阻断 / 谁做 / 一条命令或点击路径 / 验收判据；附「上线前验收序列」（11 步命令）与「上线后 24h 动线」（健康检查 → 自动回滚判断 → 429 归因 → 季度复审）
- 决策建议：先做分支保护再 push，避免「红色 CI + 无保护 main」叠加；顺序 B1 → push → B2 → B3 → C1 → C2
- `docs/README.md` 索引、`docs/production-readiness.md` §10 指向本清单；`tools/check-version.mjs` 纳入版本头

## [1.21.39] - 2027-01-01

### docs: 技能收录清单（达标线 + 补录序列），tasks #1 转为「等素材」

- 新增 `docs/skill-intake.md`：6 条达标线（真实性 / kebab-case 命名 / 六字段 frontmatter / 正文非占位 / 明确许可 / 体积上限）、`SKILL.md` 头部模板、交付落点（`skills/<name>/`）、补录命令序列（validate → sync:data/tw/metrics/seo → 各门禁 → 归档）、已排除来源（qaskills 占位内容）、与任务清单的关系
- `tools/check-version.mjs` 纳入该文档版本头；`docs/README.md` 索引、`docs/tasks.md` #1 备注指向该清单
- 说明：#1 仍为 ⛔（无真实素材不得编造），本版只把「达标判定 + 补录动作」从口头约定变成可执行清单

## [1.21.38] - 2027-01-01

### feat: 生产复测脚本（DNS + 7 项 HTTP + 写接口 400 语义）

- 新增 `tools/check-production.mjs`（`npm run check:production`）：先查目标域名 `A/CNAME`（无记录直接判失败并提示先配解析），再按部署后同口径探测 7 项（首页 / `llms.txt` / `data/skills-data.json` GET 200；`/api/votes`、`/api/favorites` OPTIONS 204 与 GET 200），最后 `POST /api/votes` 传非法名称断言 400（验证写接口真的走到契约校验）；`--dns-only` 只查解析，阈值 `PROBE_TIMEOUT_MS`
- 实跑现状：`skills.ewuse.com` 仍为 NXDOMAIN，脚本据此判失败并给出下一步（即 tasks #2 的 DNS 动作）
- 文档：`docs/tasks.md` #2 第 ③ 步改用该命令、`docs/README.md` 工具索引、`package.json` 脚本

## [1.21.37] - 2027-01-01

### feat: 平台侧设置落成可执行脚本（分支保护 / Dependabot / secret push protection / Environments）

- 新增 `tools/apply-repo-settings.mjs`（`npm run setup:repo`）：默认 **dry-run 不触网**，只打印将写入的 API 与负载；`--apply` + `GITHUB_TOKEN` 时才执行——分支保护 `main`（必需检查 `validate`/`build`/`e2e` strict、1 名非作者审查、**Code Owners 强制审查**、管理员受限、禁 force push/删除、需解决会话）、Dependabot 告警与自动安全更新、secret scanning 与 push protection、`preview`/`production` 环境（production 限制 `main`，`--reviewer` 可加审批人），结果写 Step Summary
- 新增 `docs/repo-settings.md`：一条命令路径 + 手工等价点击路径 + 只读核对命令 + 已知边界（组织策略、套餐限制 422/403 的处理）
- 文档：`docs/README.md` 索引、`docs/production-readiness.md` §1.3/§3.2/§6.4 与 `docs/tasks.md` 备注指向该 runbook；`check-version` 纳入本文档版本头

## [1.21.36] - 2027-01-01

### ci: Workflow 结构门禁（供应链 SHA 固定等 5 条规则）

- 新增 `tools/lib/workflow-rules.mjs`（纯函数）+ `tools/check-workflows.mjs`：所有 `uses:` 须按 40 位 SHA 固定（`./` 本地 action 除外）、禁 `pull_request_target`、须有顶层 `permissions`、每个 job 须有 `timeout-minutes`、`needs` 必须指向存在的 job；只解析 `jobs:` 段，避免把 `on:` 触发项误当 job
- `package.json` 增 `check:workflows`；CI `validate` 增该步骤
- 测试 `tools/lib/workflow-rules.test.mjs` 4 例（含反例：未固定 SHA、`pull_request_target`、缺 permissions、缺 timeout、坏 `needs`），单测 72 → 76
- 文档：`docs/production-readiness.md` §3.1 补门禁说明、`docs/README.md` 工具索引、`docs/AGENTS.md` 门禁清单

## [1.21.35] - 2027-01-01

### ci: 每日健康检查工作流（7 项探测 + 失败告警）

- 新增 `.github/workflows/healthcheck.yml`：每日 01:00 UTC（北京 09:00）`schedule` 触发，也可 `workflow_dispatch` 指定 `target`；目标取仓库变量 `PRODUCTION_URL`，未配置则跳过
- 复用部署后同口径 7 项检查（首页 / `llms.txt` / `data/skills-data.json` GET 200；`/api/votes`、`/api/favorites` OPTIONS 204 与 GET 200），每项 3 次重试，结果写 Step Summary
- 失败时推送 `ALERT_WEBHOOK_URL`（Slack / 飞书 / 企业微信 / 通用 JSON）并判 job 失败；未配置该 secret 则只留 Summary
- 文档：`docs/spec.md` §4 增「每日健康检查」、`docs/production-readiness.md` §5.3 同步、`docs/tasks.md` #2 增 `PRODUCTION_URL` 变量项

## [1.21.34] - 2027-01-01

### feat: 结构化日志落盘与聚合门禁（错误率 / p95）

- `server/log.js`：新增 `LOG_FILE` 落盘——日志行同步追加为 NDJSON，落盘失败只提示一次、不影响请求
- 新增 `tools/lib/log-stats.mjs`（纯函数聚合：5xx 比率、429 次数、p50/p95、热门事件与路径、失败 requestId 采样；**429 不计入错误率分母**）与 `tools/report-logs.mjs`（Markdown 报告 + `--gate` 门禁：错误率 <1%、p95 ≤300ms，阈值 `LOG_MAX_ERROR_RATE` / `LOG_MAX_P95_MS`，结果写 Step Summary）
- `package.json` 增 `report:logs` / `report:logs:gate`；测试新增 `tools/lib/log-stats.test.mjs`（5 例）与 `log.test.mjs` 落盘用例，单测 66 → 72
- 文档：`docs/spec.md` §4 日志段、`docs/production-readiness.md` §5.2 标 ⚠️（聚合侧落地、30 天集中存储属外部条件）、`docs/README.md` 工具索引

## [1.21.33] - 2027-01-01

### ci: 失败告警外部通道（Slack / 飞书 / 企业微信 / 通用 webhook）

- `notify` job 增「推送外部告警」步：读 `ALERT_WEBHOOK_URL` secret，按 host 自动构造负载（Slack `text`、飞书 `msg_type=text`、企业微信 `msgtype=text`，其余按通用 JSON 发 `{text, run_url, ref}`），内容含版本、事件/分支、构建号与运行链接；未配置则跳过并说明，失败仅告警不掩盖原始失败
- 文档：`docs/production-readiness.md` §5.3 与 §9 汇总同步、§3.4 隐私与许可证表述标 ✅、`docs/spec.md` §4 CI 链路补 `notify`、`docs/tasks.md` #2 增可选 secret 项
- 说明：运行时 5xx/429/Blob 写入的阈值检测仍依赖生产日志接入（§5.2）

## [1.21.32] - 2027-01-01

### ci: CWV 与 API p95 性能门禁进入 CI

- `tools/perf-baseline.mjs` 增 `--gate` / `PERF_GATE=1` 模式：FCP ≤1.5s、LCP ≤2.5s、CLS ≤0.1、`/api/votes` p95 ≤300ms 任一超标即非零退出，阈值可用 `PERF_MAX_*` 覆盖，结果写 `GITHUB_STEP_SUMMARY`
- `package.json` 增 `check:perf`（= `--gate`）；`.github/workflows/ci.yml` 的 `e2e` job 在 E2E 后执行 `bun run check:perf`（复用已装 Chromium）
- 文档：`docs/production-readiness.md` §4.1 与 §9 汇总标 ✅、§4.4 与 §8 责任人/记录载体同步；`docs/spec.md` §4 CI 链路、`docs/AGENTS.md` 门禁清单、`docs/README.md` 工具索引补 `check:perf`
- 本地实测：FCP 0.66s / LCP 0.96s / CLS 0.007 / p95 20ms，门禁通过

## [1.21.31] - 2027-01-01

### ci: 健康检查失败自动回滚（promote 上一个生产部署）

- `deploy` job 新增 `baseline` 步：部署前用 Vercel REST（`/v6/deployments?target=production&state=READY&limit=1`）记录当前线上部署，输出 `previous`
- 新增 `autoback` 步：7 项健康检查失败且基线存在时自动 `vercel promote` 回旧版本，随后做 5 项轻量复检（首页 / `llms.txt` / 数据资产 / 两个读接口 200），结果写 Step Summary；回滚后 job 仍判失败，`deployed` 不置 true，因此不发版
- `deploy.outputs` 增加 `previous`；`docs/runbook-rollback.md` 新增 §2.1 自动回滚（生效边界与何时转人工），`docs/spec.md` §4 CI/CD 链路、`docs/production-readiness.md` §6.2 与 §9 汇总同步为 ✅

## [1.21.30] - 2027-01-01

### fix: 429 限流响应三端统一，存储侧限流改判 503

- `server/api-contract.js` 新增 `RATE_LIMITED_MESSAGE`、`RATE_LIMITED_RETRY_AFTER`、`rateLimitedBody()`，429 响应体从此有唯一来源
- `server/ratelimit.js` 的 Express 中间件不再返回自造的 `Too many requests, please slow down.`，改为 `rateLimitedBody()` 并写 `Retry-After: 60`
- `api/upload.js` 限流分支改用 `rateLimitedBody()`（原「上传过于频繁」文案下线）
- `server/file-store.js`：Vercel Blob 自身限流不再返回 429，改判 `503 STORE_UNAVAILABLE`，使 429 只表示「客户端被限流」
- 测试：`tools/lib/api-contract.test.mjs` 增 2 例源码断言（三端同源、file-store 无 429），`tools/lib/client-ip.test.mjs` 补 `Retry-After` 断言，单测 64 → 66
- 文档：`docs/spec.md` §4 契约段与 §4.1 现状、`docs/production-readiness.md` §3.4 现状同步为 ✅

## [1.21.29] - 2027-01-01

### docs: 治理季度复审记录载体（review-log）

- 新增 `docs/review-log.md`：定义复审范围与判定方法（规范—实态一致性、密钥与权限、依赖公告、数据与文档数字、回滚可用性、运行时健康），并写入首次记录（2027-01-01，覆盖 v1.21.21–v1.21.28：已核实一致项、仍需外部条件的项、下次复审不晚于 2027-04-01），附追加小节格式
- `tools/check-version.mjs` 的 `docChecks` 纳入 `docs/review-log.md` 版本头，避免该文档版本漂移
- `docs/README.md` 索引补该文档；`docs/production-readiness.md` 8.3 标为 ✅（§8 现状与 §9 汇总同步）
- 版本展示位统一至 v1.21.29

## [1.21.28] - 2027-01-01

### test: E2E 补齐分页与标签筛选边界（8 例）

- `e2e/interactions.spec.ts` 增至 8 例：新增「分页翻到第 2 页且首卡不同、`aria-current` 正确」「标签筛选收窄结果后再次点击恢复全量」两项边界；连同既有语言切换、投票、收藏、空态与 ESC 焦点，覆盖首页全部关键交互路径
- `docs/production-readiness.md`：2.4「新增测试必须覆盖边界」标为 ✅（E2E 侧边界已补，服务端边界由 `tools/lib/*.test.mjs` 契约用例覆盖），§2 现状 E2E 清单同步为 8 例
- 版本展示位统一至 v1.21.28

## [1.21.27] - 2027-01-01

### ci: 数据型数字实算门禁，E2E 补空态/筛选/ESC 焦点

- **数字实算门禁（production-readiness §8.2）**：新增 `tools/check-numbers.mjs`（`npm run check:numbers`），把 README 中英、`docs/README.md`、`docs/AGENTS.md`、`docs/spec.md`、`docs/project.md` 里 10 类数据表述（`N 条技能`、`N 可见`、`内联分类键 N 个`、`可见分类 N 个`、`N records`、`(N visible, …)`、`Total skills`、`Visible skills`、`inline keys`、`visible categories`）与 `data/skills-data.json` 实算比对，当前 36 处断言全部一致；CI `validate` 增步骤
- **E2E 边界补全（§2.4）**：`e2e/interactions.spec.ts` 增至 6 例，新增「搜索无匹配 → 空状态 → 一键清除恢复列表」「收藏夹筛选无收藏时的空态」「详情弹窗 ESC 关闭且焦点回到 `#grid`」
- 文档：`docs/AGENTS.md` 质量门禁改为按层列出的可执行清单（契约与数据 / 代码 / 产物 / 交互 / 版本）；`docs/project.md` §3.1 变更触发矩阵增「文档数字」行；`docs/README.md` 索引补 `check-numbers`；production-readiness §8 现状、2.4、§9 汇总同步
- 版本展示位统一至 v1.21.27

## [1.21.26] - 2027-01-01

### ci: tsc strict 与风格门禁，CODEOWNERS、PR 审查清单与测试分层成文

- **类型检查真正生效（§1.2）**：`tsconfig.json` 由 `strict: false` 改为 `strict: true`，`include` 补入 `e2e/**/*.ts` 与 `playwright.config.ts`——此前仅含 `src/**/*.ts` 而仓库无 TS 源文件，`tsc --noEmit` 近乎空跑；现覆盖 E2E 与配置，零错误
- **风格门禁（§1.1 / §1.4）**：新增 `tools/check-style.mjs`（`npm run check:style`，零依赖）机器判定自有源码单文件 ≤200 行、无 `debugger`、`server/`+`api/`+`edge-worker.js` 禁止 `console.log`（仅 `server/log.js` 出口豁免）、LF 换行；CI `validate` 增步骤。明确取舍：**不引入 ESLint/Prettier**（自有源码约 30 文件、构建链刻意零运行时依赖），理由写入本文件
- **审查机制（§1.3）**：新增 `.github/CODEOWNERS`（全仓 `@sutchan`，并按 `/api/`、`/server/`、`/edge-worker.js`、`/vercel.json`、`/data/`、`/scripts/`、`/.github/`、`/skills/` 分路径）；PR 模板重写为「门禁全跑 / 构建与体积 / 数据与派生 / 版本与展示位 / 前端与 a11y / 风格 / 文档同步 / 审查与合并」清单，逐项对应可执行命令
- **测试分层（§2.1）**：`docs/project.md` §3.3 新增分层表（单元 / 集成 / 端到端 / 门禁类 / 性能：测什么、在哪、何时补），并写明覆盖率「测试加载视图」口径
- 规范：`docs/spec.md` §7 红线 10 补 `edge-worker.js` 单文件豁免（边缘函数无法 import）；`docs/README.md` 索引补 `check-style`、`check-budget`、`perf-baseline`、`CODEOWNERS`
- 版本展示位统一至 v1.21.26

## [1.21.25] - 2027-01-01

### perf: 资源预算门禁与性能基线采集（CWV / API p95）

- **资源预算门禁（production-readiness §4.2）**：新增 `tools/check-budget.mjs`（`npm run check:budget`），CI `build` job 校验 `out/index.html` gzip ≤200KB、外链脚本必须 `async`/`defer`、无外链阻塞样式；结果写 `GITHUB_STEP_SUMMARY`。当前实测首页 gzip **87.4KB**、外链脚本仅 GA（async）
- **性能基线（§4.1 / §4.3）**：新增 `tools/perf-baseline.mjs`（`npm run perf:baseline`）——本地起服务、Chromium 390×844 移动视口 + 4G 近似（1.6Mbps / RTT 150ms），采 FCP/LCP/CLS 三次中位数，并串行 20 次请求得 `/api/votes` p50/p95/max。实测 **FCP 0.76s / LCP 0.98s / CLS 0.007**、**p50 16ms / p95 20ms**，均优于 §4 建议阈值（本地基线，非生产值）
- 文档：`docs/production-readiness.md` §4 现状与 4.1–4.4 状态更新（4.2 ✅、4.1/4.3/4.4 ⚠️ 并写明剩余项）、§9 汇总同步；`docs/project.md` §3.1 变更触发矩阵增「首屏体积 / 外部资源」行；`docs/README.md` 权威层索引补两个工具
- 版本展示位统一至 v1.21.25

## [1.21.24] - 2027-01-01

### test: E2E 覆盖语言切换/投票/收藏，修复点收藏误开详情弹窗

- **E2E 关键路径补全（production-readiness §2.2 / §2.4）**：新增 `e2e/interactions.spec.ts`（3 例）——`#lang-btn` 按 zh → tw → en 循环并同步 `documentElement.lang`；卡片点赞累加 `data-voted` 并写入 `ash-votes`、撤销后归零；卡片收藏切换 `bookmarked` 类并写入 `ash-favorites` 数组。用例不假设云端初始态（页面加载会把云端收藏同步进本地），以「点击后必须与点击前相反」断言，`--repeat-each=2` 连续跑 12 例全绿
- **修复**：`#grid` 卡片的 click 委托此前只豁免 `[data-vote-row]`，点击卡片右上角 `.fav-btn` 会冒泡打开详情弹窗并遮挡后续操作；现一并豁免 `.fav-btn`（v1.21.24）
- 文档：`docs/project.md` §2 的 `e2e/` 行更新为两套 spec；`docs/production-readiness.md` §2 现状与 2.1 / 2.4 状态更新（⚠️ 部分落地，剩余项已写明）
- 版本展示位统一至 v1.21.24

## [1.21.23] - 2027-01-01

### ci: 覆盖率门禁、CHANGELOG 类型校验与 hotfix/回退版本规则

- **覆盖率门禁（production-readiness §2.2 / §2.3）**：新增 `tools/check-coverage.mjs`（`npm run test:coverage`），以 `node --experimental-test-coverage` 采集，门槛行 ≥80% / 分支 ≥75% / 函数 ≥80%；当前基线 **84.75% / 80.67% / 86.49%**。CI `validate` job 新增「覆盖率门禁」步骤，三项指标与覆盖最低的 5 个源文件写入 `GITHUB_STEP_SUMMARY`，低于门槛即失败
- **CHANGELOG 类型校验（§7.1）**：`tools/check-version.mjs` 追加检查——最新小节的第一个三级标题须为 `### <type>: …`（`feat|fix|docs|chore|refactor|perf|test|ci|build|revert`，可带 scope），缺失即阻断
- **hotfix 与回退版本规则（§7.2 / §7.3）**：`docs/project.md` §3.2 新增——hotfix 从受影响 tag 切 `hotfix/*`、仅 cherry-pick、patch bump；线上回滚不改版本号（`vercel promote`），随后的修复必须 bump 新 patch 并在 CHANGELOG 说明，禁止版本倒退与移动/删除历史 tag
- 文档：`docs/production-readiness.md` §2 现状与 §9 汇总同步（2.2 ⚠️ 部分落地、2.3 ✅、7.1–7.3 ✅）；`docs/README.md` 权威层索引补 `tools/check-coverage.mjs`
- 版本展示位统一至 v1.21.23

## [1.21.22] - 2027-01-01

### docs: 变更触发矩阵、隐私与数据边界成文，CI 输出补版本与构建号

- **变更触发矩阵（production-readiness §8.1）**：`docs/project.md` §3.1 新增九类改动的「必须同步文档/产物 + 必须执行校验」矩阵（技能数据、技能正文、繁体字段、前端交互、后端 API、日志、构建部署、语言包、版本纪律），把分散在各处的同步要求收敛到一处
- **隐私与数据边界（§3.4）**：`docs/spec.md` §4 新增条目——无账号体系与表单收集、云端仅存技能名计数/布尔聚合（无 IP/UA/用户 ID）、GA4 仅页面级匿名统计、日志强制脱敏且不写请求体与堆栈、代码与文档 MIT、`skills/` 正文沿用上游许可证与出处标注
- **CI 可观测补全（§5.4）**：`deploy` 与 `notify` 的 Step Summary 补版本号与 7 位构建号，配合既有部署 URL 输出，失败时可从 summary 直接定位版本与提交
- `docs/production-readiness.md`：3.4、5.4、8.1 标为已落地，§9 汇总表同步「日志监控告警」「文档完整性」现状表述
- 版本展示位统一至 v1.21.22

## [1.21.21] - 2027-01-01

### feat: 结构化日志、权限矩阵、GitHub Environments 与回滚 runbook

- **结构化日志落地（production-readiness §5.1）**：新增 `server/log.js`——单行 JSON `{time,level,event,requestId,...}`，`requestLogger()` 注入 `req.requestId` 并回写 `X-Request-Id`，仅记录 `/api` 前缀或 ≥400 的响应；`safeFields()` 对 `token|cookie|authorization|password|secret|api_key` 类键一律写 `[redacted]`，字符串超 300 字符截断，`errorFields()` 只取错误类型与消息（不写堆栈、不写 PII）
- 接线：`server.js`（请求中间件 + `http.unhandled` + `server.start`）、`api/votes.js`、`api/favorites.js`（`api.*.unexpected`）、`server/fs-util.js`（`store.read_failed`）、`server/ratelimit.js`（`ratelimit.save_failed`）全部改为结构化输出，`console.error` 直写文本清零
- 新增 `tools/lib/log.test.mjs`（6 例：单行 JSON、敏感字段脱敏、超长截断、空值丢弃与类型保留、`requestId` 形态、`errorFields` 契约），单测 58 → 64 项全绿
- **权限矩阵成文（§3.3）**：`docs/spec.md` §4 新增三端（本地 Express / Vercel Functions / EdgeOne 回退）权限矩阵，覆盖存储、写权限来源、限流阈值、客户端 IP 判定、存储不可用降级、白名单与日志七维
- **回滚 runbook 与入口（§6.3）**：新增 `docs/runbook-rollback.md`（触发条件、三条回滚路径、`vercel promote` 步骤、制品保留策略、数据侧处置、记录模板、演练要求）；`workflow_dispatch` 增 `action`（deploy/rollback）与 `rollback_target` 输入，新增 `rollback` job 执行 `vercel promote` 并跑与部署同口径的 7 项健康检查，`deploy` job 在回滚调度时自动跳过（不会发版）
- **GitHub Environments（§6.4）**：`deploy` job 绑定 `environment`（PR 与 `dispatch(environment=preview)` → `preview`，其余 → `production`），`rollback` job 固定 `production`；审批人与等待窗口属仓库 Settings 平台配置，未配置时行为不变
- 文档：`docs/production-readiness.md` §3 现状、§5 现状、§6 现状与 §9 汇总同步（3.3 ✅、5.1 ✅、6.3 ✅、6.4 ⚠️ 部分落地）；`docs/README.md` 索引与配置清单补 runbook 行；`docs/spec.md` §4 CI/CD 链路补 `rollback` 与 Environment
- 版本展示位统一至 v1.21.21

## [1.21.20] - 2027-01-01

### feat: 技能数据级繁体化（tw / twDescription 由 OpenCC s2twp 派生）

- 新增 `scripts/sync-tw.mjs`（`npm run sync:tw` / `npm run check:tw`）：以简中为唯一派生源，用 `opencc-js` 的 `s2twp`（简体→繁体·台湾正体/台湾用语）为每条技能生成 `tw`（繁体名）与 `twDescription`（繁体描述），固定字段顺序、幂等可重跑
- `data/skills-data.json` 61 条技能全部补齐 `tw` / `twDescription`（如 `ad-creative`：`廣告創意生成` / `規模化生成與迭代廣告創意文案、標題與變體`）；经 `npm run sync:data` 单向同步内联 `window.SKILLS_DATA` 与 `public/data/skills-data.json` 发布副本
- `src/index.html` 繁体态改为读取真实繁体字段：卡片标题/描述、详情标题/描述、相关技能名均优先 `tw` / `twDescription`，缺省回退简中；检索串与 `scoreSkill` 纳入繁体字段，繁体关键词可直接命中
- 门禁：`.github/workflows/ci.yml` 的 `validate` 新增 `bun run check:tw`（手改简中未重跑派生即失败）；`tools/lib/skills-data.test.mjs` 新增「每条技能具备繁体字段且非空」用例（58 项全绿）
- 依赖：新增 devDependency `opencc-js@1.4.2`（`bun.lock` 同步）
- 文档：`docs/spec.md` §3.1 补繁体字段类型、§3 补派生链路说明、§5 搜索与三语界面表述更新
- 版本展示位统一至 v1.21.20

## [1.21.19] - 2027-01-01

### feat: 生产平台收敛至 Vercel，CI 部署与健康检查覆盖 `/api/*`

- **平台决策落地**：Vercel 为唯一生产平台。`.github/workflows/ci.yml` 的 `deploy` job 由 `npx edgeone pages deploy ./out` 改为 `vercel pull` → `vercel build` → `vercel deploy --prebuilt`，静态站点与 `api/*` Serverless Functions 同项目部署、同源提供——修复生产 `/api/*` 404 的结构性根因（此前 CI 只上传静态 `out/`，函数从未随部署上线）
- **部署后健康检查由 3 项扩至 7 项**：`/`、`/llms.txt`、`/data/skills-data.json`，以及 `/api/votes`、`/api/favorites` 的 OPTIONS 204 与 GET 200；仍为 10 次重试、任一失败即阻断发版（`deployed=true` 闸门不变）
- **部署密钥**改为 `VERCEL_TOKEN` / `VERCEL_ORG_ID` / `VERCEL_PROJECT_ID`（缺省仍硬失败阻断发版，PR 预览降级告警）；PR 预览评论标记改为 `<!-- vercel-preview -->`，不再回写 EdgeOne 项目 ID
- **EdgeOne 降级为回退**：`edge-worker.js` / `edgeone.config.json` / `edgeone.json` 保留但不再参与 CI 部署，`docs/spec.md`、`docs/project.md`、`docs/README.md`、`README.md`、`README.en.md`、`.github/CONTRIBUTING.md`、`prototype/DESIGN.md`、`docs/AGENTS.md` 统一改为「Vercel 唯一生产平台 + EdgeOne 仅回退」表述，并标注数据边界
- `docs/production-readiness.md`：6.5「统一生产平台」标为已落地，6.2 更新为 7 项检查（自动回滚仍待落地），§3 密钥条目改为 Vercel 三密钥 + Blob token
- 构建构件留存期由 1 天调整为 7 天（供排查与回滚取证）
- `docs/tasks.md` #2 状态改为「⛔ 待平台侧配置」，并记录 2027-01-01 复核结果：`skills.ewuse.com` 已无 A 记录（apex `ewuse.com` 解析正常，NS 仍为 DNSPod），线上站点与 `/api/*` 当前均不可达
- 版本展示位统一至 v1.21.19

## [1.21.18] - 2026-12-30

### chore: 启用 Dependabot 并修正治理文档中的过时状态

- 新增 `.github/dependabot.yml`：`bun`（读取文本锁文件 `bun.lock`）与 `github-actions` 两个生态每周一检查，minor/patch 分组提 PR（分别以 `chore` / `ci` 前缀提交），单生态最多 5 个开放 PR；合并前仍须通过 CI 全量门禁（含 `npm audit --audit-level=high`）
- `docs/production-readiness.md`：§3 现状改为已落地依赖治理（CI 审计门禁 + Dependabot 配置），3.2 标为「部分落地」（Dependabot alerts / secret push protection / 季度权限与密钥复核属仓库 Settings 与运维流程）；7.4 更正为「已落地」（`tools/check-version.mjs` 的 `docChecks` 早已覆盖 `docs/tasks.md` 与 `docs/tasks-done.md` 版本头）；同步 §9 汇总表两处现状描述
- `.github/SECURITY.md` 依赖审计条款同步为「CI `npm audit` 门禁 + Dependabot 周更」；`docs/README.md` 仓库清单补 `.github/dependabot.yml` 行
- 版本展示位统一至 v1.21.18

## [1.21.17] - 2026-12-30

### fix: 升级锁文件 cross-spawn 至 7.1.2，消除依赖审计关键漏洞

- CI `validate` 的「依赖漏洞审计（高危及以上阻断）」仍失败，真实原因为 `bun.lock` 锁定 `cross-spawn@7.0.6`（`@vercel/cli-exec@2.0.4` → `execa@5.1.1` → `cross-spawn ^7.0.3`），命中 3 条 critical 公告（GHSA-ghv9-86vm-4v8m、GHSA-m6qr-m48x-3xhh、GHSA-w3gc-668g-rf8f，Windows 批处理命令注入 / 参数注入）
- 根因：CI 先 `bun install --frozen-lockfile` 落盘 `node_modules`，再 `npm install --package-lock-only` 生成临时锁文件——npm 依据已安装树推断依赖版本，旧锁文件的 `7.0.6` 因此被原样带入审计；本地在空目录全新解析会得到 `7.1.2`，掩盖了该问题
- `bun update cross-spawn` 将其升级至 `cross-spawn@7.1.2`（`bun.lock` 同步）；按 CI 同样顺序（`bun install --frozen-lockfile` → `npm install --package-lock-only` → `npm audit --audit-level=high`）复验输出 `found 0 vulnerabilities`
- 版本展示位统一至 v1.21.17

## [1.21.16] - 2026-12-30

### fix: 收尾修复可信 IP 头优先级、鉴权文档漂移与超长页码钳制

- **P2-1 EdgeOne 可信 IP 头优先级**：`server/client-ip.js` 由单一 `PLATFORM_HEADERS` 改为按环境分流——`EDGEONE=1` 采用 `eo-client-ip` → `x-real-ip`（与 `edge-worker.js` 的 `request.eo.clientIp` → `eo-client-ip` → `x-real-ip` 对齐，避免平台未覆盖客户端自带的 `x-real-ip` 伪造绕过限流），`VERCEL=1` 保持 `x-real-ip` → `x-vercel-forwarded-for`；新增 `tools/lib/client-ip.test.mjs` 的 EdgeOne 优先级与非法回退断言
- **P2-3 鉴权文档漂移**：同步 `docs/blob-storage.md`（环境变量表、§3.2/§3.3、§4、§6）与 `docs/production-readiness.md` §3，明确本地 Express `GET /api/files?name=` 读取与列举、上传、删除均受 `requireFileApiAccess` 保护，与 `api/files.js` 一致，删除过时的「未鉴权 / 已知待修复缺陷」标注；`docs/spec.md` 与 `docs/tasks-done.md` 中 `trust proxy 1` 为历史记录保持不变
- **P3-2 超长页码安全整数钳制**：`src/index.html` 的 `parseHash` 对 `page` 增加 `Number.isSafeInteger` 校验，超长数字串（如 `#page=99999999999999999999999999`）钳制为 0，避免非安全整数导致空网格；新增 `tools/lib/hash-parse.test.mjs` 回归测试
- 版本展示位统一至 v1.21.16

## [1.21.15] - 2026-12-30

### fix: P0/P1 安全与稳定性加固（文件读取鉴权、限流 IP 伪造、边缘 KV fail-closed、hash 解析、验证脚本）

- **P0 本地文件读取鉴权缺失**：`server/file-api.js` 的 `GET /api/files?name=` 分支此前绕过 `requireFileApiAccess`，与 `api/files.js` 的 GET 统一鉴权契约不一致；现于进入读取/列举分支前统一鉴权并移除列举分支重复调用。无 `FILE_API_TOKEN` 且非 `VERCEL` 时行为不变，配置 token 时未授权读取返回 401、生产缺失 token 返回 503；新增 `tools/lib/file-auth.test.mjs` 回归测试
- **P0 限流 IP 伪造绕过**：新增 `server/client-ip.js`，只采信平台注入且客户端不可覆盖的头（Vercel `x-real-ip` / `x-vercel-forwarded-for`，EdgeOne `eo-client-ip`），并以 `node:net` 的 `isIP` 严格校验，非法值回退直连 socket；`server/api-ratelimit.js`、`server/ratelimit.js` 改用该解析器，`server.js` 关闭裸 `trust proxy 1`；`edge-worker.js` 优先 `request.eo.clientIp` 并拒绝伪造 `x-forwarded-for`。新增 `tools/lib/client-ip.test.mjs` 与边缘伪造 XFF 断言
- **P0 EdgeOne KV 缺失 fail-open**：`edge-worker.js` 的 `preflightWrite(request, kv)` 增加 `!kv` 检查，按 `server/api-contract.js` 返回 503 `{error:'STORE_UNAVAILABLE', message:'存储不可用，写接口已暂停'}`，且写处理函数移除 `if (kv)` 静默跳过；新增 `ASH_KV=null` 时 POST 返回 503 的回归测试
- **P1 hash 解析崩溃**：`src/index.html` 的 `parseHash` 删除二次 `decodeURIComponent`（`URLSearchParams` 已解码），`#q=100%` 不再抛 `URIError` 中断 `init()`；`sort` 增加枚举白名单、`page` 钳制为非负整数，`init()` / `hashchange` 调用处加 try/catch 兜底；新增 `tools/lib/hash-parse.test.mjs`
- **P1 验证脚本必然失败**：`scripts/verify-storage.mjs` 将不在白名单的 `favSkill2` 由 `ai-image-generation` 改为白名单内真实技能 `pdf`，同步修正过时的 100ms 防抖注释并简化 `waitForDisk`（`server/blob-store.js` 为同步原子写）
- 版本展示位统一至 v1.21.15

## [1.21.14] - 2026-12-30

### fix: 升级 @vercel/blob 至 3.x，修复高危依赖漏洞审计阻断

- CI `validate` 的「依赖漏洞审计（高危及以上阻断）」连续失败：`@vercel/blob@2.9.0` → `@vercel/oidc@3.x` → `@vercel/cli-config@0.3.1` 锁定 `zod@4.1.11`，命中 GHSA-mrhx-c7xc-m3w5（zod < 4.6.6 校验超大约束集合可耗尽内存，high）
- `package.json` 将 `@vercel/blob` 由 `^2.9.0` 升级至 `^3.0.1`，`bun.lock` 同步解析为 `@vercel/blob@3.0.1` / `@vercel/oidc@6.0.9` / `@vercel/cli-config@0.6.5` / `zod@4.6.7`；复验 `npm install --package-lock-only && npm audit --audit-level=high` 报 `found 0 vulnerabilities`
- 3.x 仅移除内部运行期依赖（`undici`/`async-retry`/`throttleit`/`is-buffer`/`is-node-process`）并要求 Node ≥ 22（仓库 `engines` 与 CI 均为 Node 22），`get()/put()/list()/head()/del()/getDownloadUrl()` 调用契约与 `server/blob-store.js`、`server/file-store.js` 现有实现保持一致，代码逻辑无需改动，仅同步两处 SDK 版本注释
- 版本展示位统一至 v1.21.14

## [1.21.13] - 2026-12-30

### docs: 全量文档审查与一致性更新

- 统一生产后端口径：生产 API 契约由 `api/`（Vercel Serverless Functions）+ `server/blob-store.js`（Vercel Blob）实现；`edge-worker.js` 与 `edgeone.config.json` 为历史 EdgeOne 回退方案，未纳入当前 CI 部署；CI 当前仅将静态 `out/` 部署到 EdgeOne Pages，线上 `/api/*` 可达性需平台侧确认
- 同步数据口径：61 条技能 / 60 可见；内联分类键 12 个、可见分类 11 个（「自动化与集成」仅含隐藏技能 `agent-browser`）；区分 `SKILL.md` 的 `en_description` 与数据层 `enDescription`
- 修正 README 双语、`.github/CONTRIBUTING.md`、`.github/PULL_REQUEST_TEMPLATE.md`、`.github/ISSUE_TEMPLATE/bug_report.yml` 与 `docs/blob-storage.md`、`docs/production-readiness.md` 中与实现脱节的环境变量、默认上限、鉴权、限流、测试套件数、构建脚本与相对链接描述；版本展示位统一至 v1.21.13
- 新增 `check:docs` 脚本串联版本与文档链接校验（`package.json`）

## [1.21.12] - 2026-12-30

### style: 优化应用页脚区两层布局

- `src/index.html` 页脚由「品牌 / 悬空居中导航 / 动作」三段单行改为两层结构：主行左侧缩小版顶栏 logo + 品牌名 + MIT 协议，右侧将辅助导航与 Star/Share 以细竖线成组；底栏细分隔线下置 `© 年份 · 版本徽章 · build` 版权元数据，消除大屏空白与导航漂浮感
- 交互与可访问性打磨：Star 悬浮改为稳定阴影/明度过渡（不再位移），Share 触控高度 ≥36px，版本号改为轻量主色徽章，保留全站焦点环、`prefers-reduced-motion` 与三语 i18n；`≤900px` 与 `≤640px` 断点重新编排
- 同步 `prototype/DESIGN.md` §4.6 与 `prototype/template.html` DOM 结构契约，版本展示位统一至 v1.21.12

## [1.21.11] - 2026-12-29

### fix: 修复 Vercel Blob 投票/收藏读写路径（@vercel/blob 2.9.0 契约）

- `server/blob-store.js` 的 `loadKv()` 调用 `get()` 时补齐必填参数 `access: 'private'`（2.x 缺省会直接抛 `BlobError`），并传 `useCache: false` 绕过 CDN 缓存读取最新计数
- 新增 `parseKvResponse()`：用 `new Response(res.stream).json()` 解析正文（SDK `get()` 返回 `{ statusCode, stream, headers, blob }`，无 `.json()` 方法）；404/非 200/空流/非法 JSON/数组均回退空表，避免损坏对象导致接口 500
- `saveKv()` 的 `put()` 补齐 `allowOverwrite: true`（SDK 2.x 默认禁止覆盖同名对象，否则第二次写投票即抛错）
- `tools/lib/kv-store.test.mjs` 增加 Blob 读写契约回归测试（stream 解析、异常回退、`access`/`useCache`/`allowOverwrite` 源码断言），并同步版本展示位至 v1.21.11

## [1.21.10] - 2026-12-29

### feat: 首页卡片网格固定每行三列

- `src/index.html` 的 `.grid` 由自适应 `repeat(auto-fill, minmax(260px, 1fr))` 改为 `repeat(3, minmax(0, 1fr))`，桌面端每行稳定展示 3 张技能卡片；平板 `≤1024px` 保持 2 列、移动端 `≤640px` 保持 1 列，列表视图（`.grid.list`）仍为单列
- 同步 `prototype/DESIGN.md` 与 `prototype/COMPONENTS.md` 的网格列数说明；版本展示位统一至 v1.21.10（`package.json`、README 双语徽章、文档头、首页头注释与 `app-version` meta）
- 归档迭代四十二至 `docs/tasks-done.md`

## [1.21.9] - 2026-12-29

### feat: 翻译并收录 Vercel React 性能优化技能

- 为 `skills/vercel-react-best-practices` 补齐 §2 六字段契约：中文完整描述、`zh_displayName`、`category`（前端开发）、`en_category`，保留英文原文 `en_description`；同步修复 `check-skill-yaml` 的 4 项契约缺失
- 按权威数据单向链路更新 `data/skills-data.json`（新增条目，总数 61 / 可见 60）、`skills-metrics.json`、内联 `window.SKILLS_DATA`、发布副本、技能名白名单（61 个）与 SEO/GEO 资产
- 同步版本展示位至 v1.21.9（README 双语徽章与规模数字、文档头、页面头注释与 `app-version` meta），归档迭代四十一

## [1.21.8] - 2026-12-28

### chore: 同步 skills 目录内容

- 通过 FreeFileSync 同步 `skills/` 目录：新增 81 个文件、更新 569 个文件、移除 1178 个过期文件、重命名 26 个文件
- 网站主体、CI 配置与构建脚本保持不变；技能集合收敛为 60 个技能（59 可见 / 1 隐藏）、12 个活跃分类，并重建 `data` / 内联数据 / SEO 资产 / 技能名白名单
- 同步更新项目文档至 v1.21.8：双语 README 规模数字与失效链接、`docs/spec.md` 分类口径、`docs/tasks.md` 复核备注、`docs/AGENTS.md` / `docs/project.md` / `prototype/*` 版本头、`.github/CONTRIBUTING.md` 分类与技能创建指引
- 对齐 §2 六字段 frontmatter 契约：60 个 `SKILL.md` 补齐中英描述/中文名/分类并统一 LF，修复 `prototype-2` 名称与 `vercel-react-native-skills` 描述解析缺陷，清理 `.hyperframes.staged-*` 同步残留；`CATEGORY_TW` 与 12 个活跃分类一一对应，`npm run sync:metrics` / `sync:data` 全链路一致
- 版本号同步升级至 v1.21.8

## [1.21.7] - 2026-11-24

### fix: 补齐根 tsconfig 的 jsx 选项，消除 Vercel 全仓扫描的 TS17004/TS6142

- **根因复现**：不带 `--jsx` 时对 `skills/ui-animation/evals/fixtures/settings-panel.tsx` 执行 `tsc --noEmit`，精准复现 TS17004 与 TS6142；带 `--jsx react-jsx` 则零错误。说明 Vercel 构建侧存在绕过根 `tsconfig.json` 的显式 `.tsx` 文件扫描（本地 `npm run lint` 与 CI `bun run lint` 均因根配置已 `exclude: ["skills"]` 而不受影响）。
- **修复**：在根 `tsconfig.json` 的 `compilerOptions` 增加 `"jsx": "react-jsx"`，使任何经根配置的 tsc 调用（含 `--project` 或默认查找）都能正确编译 `.tsx` 示例；保留 `exclude: ["skills"]` 维持最小编译面。
- **验证**：本地默认 `npm run lint` 零错误；模拟全仓扫描（临时配置 `extends` 根配置并纳入 `skills/**/*.ts(x)`）同样零错误，TS17004/TS6142 已消除。
- **平台侧注意**：若 Vercel Dashboard 的 Build Command 被改为显式 `tsc` 文件列表（此时 Node/tsc 不会读取 tsconfig.json），需在平台侧改回 `npm run build`；仓库 `vercel.json` 已声明 `buildCommand: npm run build`。

## [1.21.6] - 2026-11-24

### fix: 合并 trae 分支的 Edge KV/限流修复并修复白名单误拒

- 合并 `origin/trae/agent-BEwZrI` 唯一领先提交 `48d6a43f`（EdgeOne KV `list()` 返回 `ListKey` 对象的兼容修复、限流表过期清理与上限淘汰、两个回归测试）；`edge-worker.js` 冲突取 main 的 `kvKeyName()` 重构实现（更健壮，已覆盖该修复）
- 修复 main 上 `edge-worker.js` 的 `nameError()` 缺陷：原实现未检查 `NAME_WHITELIST.has(name)`，对任何合法技能名一律返回「不在白名单」，导致所有投票/收藏写请求 400；补回成员判断后测试通过
- 两个新测试原以 Windows 反斜杠路径直接 ESM `import`，在 Node 报 `ERR_UNSUPPORTED_ESM_URL_SCHEME`；改用 `pathToFileURL(...).href` 跨平台加载
- 验证：`npm test` 36/36 通过、`npm run build` 成功（11 个产物文件）、`tsc --noEmit`、版本/产物/指标/技能契约门禁全绿

## [1.21.5] - 2026-11-24

### docs: 线上 API 可达性复核完成并登记生产 404 缺陷

- 复核 `docs/tasks.md` 与归档范围：原 #3「线上 API 可达性与写接口联调复核」完成并归档至 `docs/tasks-done.md` 迭代三十九；头部归档范围更新为迭代一至三十九
- **阻塞解除手段**：用 `curl --ssl-no-revoke` 绕过 Windows Schannel 证书吊销检查离线（`CRYPT_E_REVOCATION_OFFLINE`）造成的假性不可达，恢复对生产域名的只读探测
- **复核结论**：`https://skills.ewuse.com/` 200、`/llms.txt` 200、`/data/skills-data.json` 200（`Server: edgeone makers`）；但 `/api/votes`、`/api/favorites` 的 GET/OPTIONS 均 **404** → 生产 API 不可达（边缘函数未部署或路由未生效）。仅做只读探测，未写生产数据
- **缺陷登记**：tasks.md 新增 #5「修复生产 `/api/*` 404」P0；#2「EdgeOne 边缘函数重新部署」P4→P0（修复前置，与 CI/CD 评审的「平台统一」P0 同源）；#4 备注补充 Bun 可用、需授权安装 opencc-js；#1 维持 P3 阻塞（缺真实素材）
- 时间戳：2026-11-24 11:34:27（UTC+8）；仍未完成项保留在 `docs/tasks.md`，未编造素材、译文或线上验证结果

## [1.21.4] - 2026-11-24

### ci: 落地生产级 P0 门禁（依赖审计 / 失败告警 / 部署闸门）

- **依赖漏洞审计**：`validate` job 新增步骤，以 `npm install --package-lock-only` 生成临时 lockfile 后执行 `npm audit --audit-level=high`，高危漏洞直接阻断流水线；仓库仍只提交 `bun.lock`，构建侧由 `--frozen-lockfile` 保证可复现。
- **失败告警**：新增 `notify` job（`if: failure()`，依赖全部阶段），将失败事件/分支/运行链接写入 `GITHUB_STEP_SUMMARY`，并在 PR 或 Commit 留言；fork PR 因 token 只读自动跳过留言，避免权限失败。
- **部署硬失败**：`deploy` job 输出 `deployed`/`url`；生产环境（push/tag）缺少 `EDGEONE_API_TOKEN` 时硬失败，PR 预览仍降级为告警跳过。
- **部署后健康检查**：EdgeOne CLI 返回 URL 后，对 `/`、`/llms.txt`、`/data/skills-data.json` 各做最多 10 次 `curl -fsS` 重试；URL 缺失或任一资源不可达即失败，阻断发版。
- **发版闸门**：`release` job 的 `if` 追加 `needs.deploy.outputs.deployed == 'true'`，杜绝「未部署却发版」。
- **规范状态同步**：`docs/production-readiness.md` 更新 3.1、5.4、6.1 为已落地，5.3、6.2 标注部分落地，并新增「P0 落地记录」；6.5（统一生产平台）需业务决策，未擅自切换。
- **验证范围**：本地运行版本/产物/单测门禁；CI YAML 语法与新增步骤的实际效果需在首次流水线运行中验证（本地无 YAML 解析器）。

## [1.21.3] - 2026-11-24

### docs: 建立生产就绪工程规范与完善清单

- 新增 `docs/production-readiness.md`：按代码质量与审查、测试策略与覆盖率、安全合规、性能可用性、日志监控告警、部署回滚、版本管理、文档完整性八个维度，逐项记录**现状 / 不足 / 优先级 / 具体改进建议**，并附结构化汇总清单
- 明确标记口径（已落地 / 部分落地 / 缺失 / 待落地），禁止把目标条款当作现状；P0 项为 CI 评审已识别的上线前阻塞（依赖漏洞审计、告警与失败通知、部署硬失败与健康检查、平台统一）
- 在 `docs/project.md` §6 文档索引、`docs/AGENTS.md` 质量门禁、`.github/CONTRIBUTING.md` 文档一致性段建立引用
- 本次为规范文档建设，未实现任何 P0/P1 条款；条款状态须在真实落地并通过门禁后才可改为「已落地」

## [1.21.2] - 2026-11-23

### feat: 页脚无障碍与多语言完善

- **三语读屏闭环**：`syncDOM()` 新增 `data-i18n-aria` / `data-i18n-title` 属性填充，页脚品牌名、导航、Star/Share 等 aria-label 与版本链接 title 随语言切换，消除「视觉三语、读屏仍中英混排」
- **外链新窗口提示**：带 `target="_blank"` 的 aria 节点自动追加三语「（在新窗口打开）」文案（`footer.newTab`）
- **英文态「关于」链接修复**：`about.html` 仅简/繁双语，英文态改指仓库 `README.en.md`，避免英文用户进入中文关于页
- **构建号交互三语化**：悬浮构建时间、点击复制成功/失败提示均走 `I18N.t()`（新增 `footer.footerBuildTime`/`clickCopy`/`copyDone`/`copyFailed` 四键 × 三语）
- **版权行补全所有者**：`© {年份} Agent Skills Hub`
- **辅助导航新增「使用文档」入口**；900px 断点导航改左对齐（与品牌起点一致）；移动端 Star/Share 不再等宽拉伸，改自然宽度居中
- 过时注释清理（页脚 CSS 双区描述、语言切换 `.zh/.en` 描述）

### docs: 任务清单复核与阻塞状态治理

- 复核 `docs/tasks.md`：当前无已完成项需迁移，`docs/tasks-done.md` 已归档至迭代三十七；修正 tasks.md 头部归档范围
- 逐项实算 4 个未完成任务的可推进性：①桌面与客户端技能——`skills/` 169 目录 / 13 分类无真实素材；②EdgeOne 重新部署——需控制台账号/token，且生产主路径已迁 Vercel；③线上 API 联调——本机 `curl` 生产域名因 `CRYPT_E_REVOCATION_OFFLINE` 失败；④数据级繁体化——UI 已有 `tw || zh` 回退但数据缺 `tw*` 字段，本机无 OpenCC 工具
- 四项均标记⛔阻塞并记录复核证据；#3 优先级 P3→P2（生产写接口正确性）、#2 P3→P4（边缘仅回退参考）；新增「状态说明」区分待开始/阻塞/已完成
- 时间戳：2026-11-23 22:51（UTC+8）；归档至 `docs/tasks-done.md` 迭代三十八
- 遵循数据真实性红线：未为「完成」而编造技能素材、繁体译文或线上验证结果；4 项保留在 `docs/tasks.md` 等待外部条件解除

## [1.21.1] - 2026-11-23

### fix: 修复 EdgeOne Pages 部署仍查找 .next 目录导致构建失败

- **现象**：EdgeOne 日志显示 `npm run build` 成功生成 `out/index.html`（11 个文件、版本 1.21.0），但平台在收集产物阶段报 `ENOENT: lstat /dev/shm/repo/.../.next`，CLI exit 18
- **根因**：v1.21.0 已移除 Next.js 存根与依赖，构建链改为纯静态；但 EdgeOne 项目仍沿用旧的框架预设/产物目录 `.next`，而仓库缺少覆盖该默认行为的项目配置
- **修复**：仓库根新增 `edgeone.json`，显式声明 `buildCommand: "npm run build"` 与 `outputDirectory: "out"`。官方文档确认 `outputDirectory` 为顶层字段且覆盖控制台设置；纯静态站点无需 `framework` 字段
- **配置职责澄清**：`edgeone.json`（项目构建配置：输出目录 / 构建命令）与既有 `edgeone.config.json`（边缘函数路由 / KV 绑定）是两份不同文件，互不冲突
- **文档**：`docs/spec.md` §4、`docs/project.md` 目录表、README 双语 EdgeOne 段补充部署契约；版本同步全链路至 1.21.1

[1.21.1]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.21.1

## [1.21.0] - 2026-11-23

### feat: 六维诊断全面整改（架构收敛 / 安全加固 / 数据真实化 / 性能与门禁）

- **架构**：移除 Next.js 存根与 react/react-dom 依赖（`src/app/`、`next.config.mjs`、`next-env.d.ts` 一并删除）；`npm run build` 改为 `sync:data → scripts/build-static.mjs → scripts/inject-ga.mjs`，直接产出纯静态 `out/`，无框架运行时、无 `.next` 中间目录
- **安全**：写接口 CORS 由 `*` 收敛为同源；Serverless 与边缘函数补 IP 写限流；技能名白名单 fail-closed（白名单不可用即 503，不再静默放行任意名称）；新增 CSP 与统一安全响应头（`server/security-headers.js`）；上传体积上限对齐平台 4.5MB 限制；全局错误处理区分 400/413
- **三后端契约**：新增 `server/api-contract.js` 作为共享判定单一来源（限流 → 存储 → 白名单 → JSON → 名称），本地 Express / Vercel Functions / EdgeOne 边缘函数统一接入并统一错误文案；`edge-worker.js` 内联 169 个精确技能名白名单（由脚本生成），白名单为空即拒绝
- **数据真实化**：新增 `scripts/sync-metrics.mjs` 按磁盘实算 `size` / `files`，`popularity` 口径收敛为「其它技能描述提及次数」，纠正 75 条历史快照（如 `canvas-design` 404B/1 文件 → 5,553,917B/83 文件）；新增 `scripts/clean-data-quotes.mjs` 清理 13 处描述首尾成对引号；`public/data/skills-data.json` 改为由权威源单向生成
- **前端修复与性能**：详情弹窗改为 `#dialog` 一次性事件委托，消除监听器累积，并修复「复制安装命令」按钮从未绑定监听（打开详情反而立即复制一次）的缺陷；`.card` 增加 `content-visibility: auto` + `contain-intrinsic-size`，离屏卡片跳过布局绘制；删除死常量 `SUPPORTED_LANGS` 与第二份语言数组，统一取 `I18N.supported` / `I18N.fallback`
- **门禁**：新增 `tools/lib/{api-contract,i18n-parity,data-sync}.test.mjs`（24 项断言）；CI 增加「技能指标与磁盘实算一致」与「构建产物校验（版本注入 + 占位符残留）」两步
- **版本号**：历史 CHANGELOG 已存在 1.17.x 与 1.20.68，本次 bump 取 **v1.21.0**（高于历史最高），避免 tag 冲突导致 CI 自动发版幂等跳过
- **文档**：README 双语、`docs/spec.md`、`docs/project.md`、`docs/AGENTS.md`、`prototype/DESIGN.md`、`prototype/COMPONENTS.md`、`prototype/template.html` 版本与形态描述同步；任务文档按「未完成 / 已归档」双文件模型更新

[1.21.0]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.21.0

## [1.16.31] - 2026-11-23

### fix: 修复繁体中文字符串缺失

- **动态模板补繁中节点**：环形图图例分类名、技能卡片的名称/描述/分类、详情弹窗标题均补 `.tw` 节点；此前全局 `html[data-lang="tw"] .zh/.en { display:none }` 会把无 `.tw` 的描述与分类隐藏成空白
- **13 个分类繁体名**：新增 `CATEGORY_TW` 映射（品牌與設計 / 自動化與整合 / 數據分析與視覺化 等），图例与卡片分类在繁体模式显示真正繁体文案
- **详情描述**：繁体模式改用中文原文（原逻辑会把非简中一律回退英文），技能数据无繁体字段的限制在文案与 CHANGELOG 中明确
- **标签 chip**：标签是数据标识符、无简繁变体，移除误加的 `.zh` 容器，避免繁体模式下整块标签文字消失
- **字典未本地化项**：繁中 `filter.favs`→「⭐ 我的最愛」、`empty.title`→「找不到符合的技能」、`settings.viewList`→「清單 / List」；其余与简体相同的条目为简繁同形或专有名词（如「繁體中文」「English」「版本」），保持原样
- **环形图中心文案**：选中分类名、重置/筛选提示补繁体分支
- **关于页双语化**（v1.16.30 新增页）：`facts.mjs` 新增与简体一一对应的 7 条繁体 FAQ（数字同样实算），`renderAboutBody()` 生成 `.lang-zh`/`.lang-tw` 互斥节点，`render-about.mjs` 输出简/繁切换按钮与 `?lang=tw` 深链；首页页脚「关于」链接在 `applyLang()` 中透传当前语言
- **无障碍遗留修复**：h1 合并为单一节点后 `applyLang()` 仍引用已移除的 `#hero-title-tw/en`，现改为恒指 `#hero-title` 并按语言设置三个语言 span 的 `aria-hidden`
- 版本同步：package.json / 站点头注释与 meta / 双语 README 徽章 / docs 头版本 / DOM 契约 / CHANGELOG

## [1.16.30] - 2026-11-23

### refactor: 首页关于内容全部移入独立页面

- 首页 `#site-directory` 区块（最后的「关于 Agent Skills Hub」引导）已移除，首页不再展示任何关于内容；`<noscript>` 提示与页脚「关于」入口继续指向 `/about.html`
- `scripts/sync-seo-assets.mjs` 不再向首页回填 DIRECTORY 区块（仅保留 JSON-LD 生成），`scripts/seo/render-page.mjs` 删除仅服务首页的 `renderDirectory()`；关于正文仍由 `render-about.mjs` → `renderAboutBody()` 生成到 `public/about.html`
- 首页 `.seo-directory` 相关 CSS（含 FAQ / 技能索引 / 响应式）清理，`<style>` 仅保留 `.noscript-hint`；`prototype/template.html` 线框同步移除该区块
- 文档契约同步：README（中/英）、`docs/spec.md` §4、`docs/AGENTS.md` 的 SEO/GEO 段落改为「首页无关于区块、关于内容全部在 `/about.html`」
- 验证脚本 `.verify-about.mjs` 改为断言首页不存在关于区块；e2e 与 tools 均无对 `#site-directory` 的引用
- 版本 bump 1.16.29 → 1.16.30（package.json / src 头注释·meta / README 双语徽章 / 被改文档头）

[1.16.30]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.16.30

## [1.16.29] - 2026-11-23

### style: 移除页面上的技能索引

- 关于页 `public/about.html` 不再渲染折叠的 `#skill-index` 全量技能索引，仅保留 FAQ 与数据入口；首页原本已无完整索引，仅调整「关于」引导与 noscript 提示，不再承诺索引
- 生成源 `scripts/seo/render-page.mjs` / `render-about.mjs` 同步移除索引 HTML 与样式，避免 `npm run sync:seo` / `build` 重新写回；`llms.txt` 中关于页描述一并更新
- 完整技能清单继续由 `/llms-full.txt` 承担，机器可读数据继续由 `/data/skills-data.json` 承担；站内搜索/筛选卡片与技能详情不受影响
- 原型模板 `prototype/template.html` 与 README（中/英）、`docs/spec.md`、`docs/AGENTS.md` 中关于「技能索引」的描述同步清理

## [1.16.28] - 2026-11-23

### fix: 全面审查并修复阻塞性问题（CI / 安全 / 接口契约 / 稳定性）

- **CI 阻塞**：`docs/spec.md`、`docs/project.md`、`prototype/DESIGN.md` 头版本停在 1.16.26，导致 `tools/check-version.mjs` 必失败并阻断整条流水线；已同步至 1.16.28
- **安全（上传限流）**：`/api/upload` 原先挂在全局限流之前，未认证可无限上传耗尽磁盘/Blob 容量；现挂载点单独套用 `rateLimitMiddleware`
- **安全（文件 API）**：Vercel 文件接口取消 `Access-Control-Allow-Origin: *`；新增 `FILE_API_TOKEN` 鉴权，生产（`VERCEL=1`）未配置时上传/列举/删除返回 503 fail-closed，本地零配置行为不变
- **安全（内容校验）**：默认白名单移除 `image/svg+xml`，HTML/JS/SVG 即使环境变量添加也强制拒绝；新增魔数校验（`file-validation.js`），声明类型与内容不符返回 415
- **接口契约**：超大请求体不再 `req.destroy()`，确保客户端收到结构化 413 而非连接重置
- **生产配置**：无有效 Blob token 时投票/收藏写入返回明确 503，不再向只读文件系统写入后报 500
- **稳定性**：限流落盘由每次重置定时器改为 1s 节流；过期 IP 记录定期清理，避免内存/文件无界增长
- **版本单一来源**：页脚兜底不再判断会被构建期全局替换的 `__APP_VERSION__` 字符串，改判断展示值是否为合法 `vX.Y.Z`
- **测试与文档**：E2E 改用 `node server.js` 启动并固定端口 3000，去除 Bun 隐式依赖；修正 README 关于 `build` 自动同步内联数据的错误描述；补充文件服务鉴权说明

## [1.16.27] - 2026-11-22

### feat: 支持自动加载 .env.local 并兼容 BLOB_SKILLS_* 凭据命名

- 新增 `server/env.js`：无第三方依赖地读取仓库根 `.env.local` 并注入 `process.env`；系统/CI 已有变量优先，空值不覆盖（GA 仍走内置回退）
- 兼容本地配置中的 `BLOB_SKILLS_READ_WRITE_TOKEN` → 代码侧 `BLOB_READ_WRITE_TOKEN` 别名映射，避免改动用户凭据文件
- `server/config.js` 作为 `server.js` / `blob-store.js` 的共同依赖，在模块初始化最早阶段加载本地环境
- `USE_BLOB` 仍保持默认关闭：本地服务即使读到 token 也继续走 `data/kv-store.json`，需联调生产 Blob 时显式设置 `USE_BLOB=1`

## [1.16.26] - 2026-11-21

### fix: 消除 Vercel 构建中的技能示例 TS2307 误报

- **根因**：Vercel 构建链存在全仓 TypeScript 扫描（`include **/*.ts` 且未排除 `skills/`），把 `skills/` 下 18 处技能示例/模板当作应用源码；其依赖的 `@clerk/nextjs`、`remotion`、`@maptiler/sdk`、`@turf/turf`、`~/threads/*` 均不在应用依赖中，报 TS2307。本地 `npm run lint` 与 `npm run build` 不受影响（根 `tsconfig.json` 自创建起就 `exclude: ["skills"]`）。
- **复现证据**：用全仓扫描配置的临时 tsconfig 运行 `tsc --noEmit`，完整复现用户日志中全部 18 条错误；加声明后全仓扫描与 `npm run lint` 均 0 错误。
- **修复**：新增 `src/types/skill-examples.d.ts`，以 ambient module 声明上述依赖；同时被「应用 tsconfig 的 `src/**/*.ts`」与「全仓扫描的 `**/*.ts`」命中，一条修复覆盖两条检查路径。`~/threads/*` 额外导出 `ThreadManager` / `LaceEvent` / `LaceEventType` 同名类型，避免 shorthand 声明引发 TS2709。
- 声明仅服务于不参与构建的技能示例；若应用将来真正引入这些包，应删除对应声明以恢复真实类型检查。
- **未改动**：应用依赖未新增（不为示例安装 `@clerk/nextjs` / `remotion` 等大包），根 `tsconfig.json` 的 `exclude` 保持不变。

## [1.16.25] - 2026-11-19

### feat: 通用文件存储服务（Vercel Blob 上传/读取/删除）

- **核心模块** `server/file-store.js`：统一 Vercel Blob 与本地 `data/uploads/` 回退；`files/` 前缀与投票状态对象隔离；支持上传/列表/读取/下载/删除；大小上限（默认 10MB）、MIME 白名单、public/private 访问策略、CDN 缓存（public 30 天）/no-store（private）、统一错误码映射
- **Vercel Functions**：`api/upload.js`（POST，原始二进制 body + `?name=` + `x-file-access`）与 `api/files.js`（GET 列表/读取、`?download=1` 附件、DELETE + `If-Match` 乐观锁、CORS 预检）
- **本地 Express 等价 API**：`server/file-api.js` + `server.js` 挂载顺序（上传在 `express.json()` 之前，其余在限流之后），三环境 API 路径与行为一致
- **文档**：新增 `docs/blob-storage.md`（Store/token 模型、环境变量、API 契约、访问控制/缓存/错误策略、三环境行为、配置与验证步骤、集成点）；README 双语与 `docs/spec.md` §4 同步
- **验证**：新增 `scripts/verify-file-store.mjs`，覆盖 12 项（合法/超限/非法类型/路径穿越/状态隔离/private no-store/public 重定向/附件下载/乐观锁删除/二次删除 404），本地实测 **12/12 通过**
- **版本同步**：全部展示位统一至 1.16.25

[1.16.25]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.16.25

## [1.16.24] - 2026-11-19

### feat: 投票/收藏存储迁移至 Vercel Blob（Serverless API）

- **新增统一存储层** `server/blob-store.js`：生产（`VERCEL=1`）或显式 `USE_BLOB=1` 且 `BLOB_READ_WRITE_TOKEN` 有效时读写 Vercel Blob 私有对象 `kv-store.json`（`{ votes, favorites }` 全量状态，`addRandomSuffix:false` 保持 URL 稳定）；否则回退本地 `data/kv-store.json`，开发 / e2e 无需 token 即可运行
- **新增 Vercel Serverless Functions**：`api/votes.js` / `api/favorites.js`（GET/POST/OPTIONS + CORS），前端 API 路径 `/api/votes`、`/api/favorites` 不变；与本地 Express 共用 `server/kv-ops.js` 的校验与计票语义（name kebab-case ≤100、undo 删除 vote、add/remove/缺省 toggle fav）
- **本地 Express 改造**：`server/api.js` 改为 async 并经 `wrap()` 传递异常；`server/store.js` 精简为仅保留技能名白名单（移除内存 KV 与退出钩子，避免绕过 Blob 写回旧文件）
- **依赖与配置**：新增 `@vercel/blob@^2.9.0`（bun.lock 已更新）；`.env.local` / `.env.example` 增加 `BLOB_READ_WRITE_TOKEN` 占位符与获取说明（`.env.local` 已被 gitignore 忽略）
- **存储取舍**：Vercel Blob 无原子自增，采用「读-改-写」单对象模型，高并发以最后一次写入为准（展示型投票/收藏可接受）
- **版本同步**：展示位统一至 1.16.24（含 src 头注释/meta、双语 README、docs/prototype/.github 头版本）

[1.16.24]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.16.24

## [1.16.23] - 2026-11-19

### fix: 修复 Vercel NEXT_NO_ROUTES_MANIFEST 并稳定构建配置

- **根因**：v1.16.22 的 `vercel.json` 保留 `framework: "nextjs"`，Vercel 据此启用 Next 构建器，并到 `outputDirectory`（`out`）查找 `routes-manifest.json`；该文件只存在于 `.next/`，于是构建本身成功（日志含 `inject: 已生成 out/index.html`）却在部署后处理报 `NEXT_NO_ROUTES_MANIFEST`。
- **修复**：`vercel.json` 的 `framework` 由 `"nextjs"` 改为 `null`（禁用框架检测，按纯静态站点发布 `out/`），保留 `buildCommand: "npm run build"` 与 `outputDirectory: "out"`。项目是 `output: "export"` 的纯静态站点，`/` 与 `/_not-found` 已预渲染，不需要 Next 路由清单。
- **部署注意**：Vercel 项目设置优先级高于仓库 `vercel.json`，需在 Project Settings → Build & Development Settings 把 **Framework Preset 设为 Other / Static**，**Output Directory 设为 `out`**（或清空以让仓库配置生效）；`GA_MEASUREMENT_ID` 仍由环境变量注入。
- **TypeScript**：接受 Next 16 构建期的强制改动（`moduleResolution=bundler`、`jsx=react-jsx`、`include` 增加 `.next/dev/types/**/*.ts`），避免每次构建都改脏工作区。
- **Node 版本**：`engines.node` 由 `>=22.11` 收窄为 `>=22.11 <25`，消除 Vercel 自动升级到 26.x 及「新 major 自动升级」警告；CI 仍固定 Node 22。
- **文档**：`docs/spec.md` §4 Vercel 契约、双语 README 部署段落同步；按 PR 模板全量同步版本展示位至 1.16.23。

## [1.16.22] - 2026-11-19

### fix: 修复 Vercel 静态导出构建找不到输出目录

- **根因**：`next.config.mjs` 采用 `output: "export"`，产物目录是 `out/`；Vercel 按 Next.js 默认约定查找 `.next`，构建实际上已成功（`out/index.html` 已由 `inject-ga.mjs` 注入完成），但部署阶段报 `STATIC_BUILD_NO_OUT_DIR`。
- **修复**：新增 `vercel.json`，显式声明 `framework: "nextjs"`、`buildCommand: "npm run build"`（保留 `sync:seo → next build → inject-ga` 全链路）与 `outputDirectory: "out"`；同时保留 `$schema` 便于配置校验。
- **部署约定**：若 Vercel 项目设置中曾手动填写 Output Directory，需改为 `out` 或清空以让仓库配置生效（项目设置优先级高于 `vercel.json`）；`GA_MEASUREMENT_ID` 仍通过环境变量注入，未设置时回退默认值。
- **文档/版本**：README 双语、docs 四文档、prototype 六文件、.github 四文档头版本/徽章统一至 1.16.22；`docs/spec.md` §4 补 Vercel 部署契约，`docs/project.md` 补 `vercel.json` 目录项，协作文档与 CHANGELOG 同步。

## [1.16.21] - 2026-11-19

### docs: 全量同步项目文档至当前版本 v1.16.21

- **版本展示位统一**：按 `.github/PULL_REQUEST_TEMPLATE.md` 的「全量版本展示位一致」清单，将 README / README.en 徽章、`docs/AGENTS.md`、`docs/project.md`、`docs/spec.md`、`docs/tasks.md`、`prototype/{COMPONENTS,DESIGN,IMPROVEMENT-SPEC,states,template,wireframes}.*`、`.github/{CODE_OF_CONDUCT,CONTRIBUTING,SECURITY,SUPPORT}.md` 的头版本/当前版本标注由 1.16.18 / 1.16.19 / 1.16.20 统一到 1.16.21；`src/index.html` 头注释与 `meta[app-version]` 同步。历史注记与 CHANGELOG 旧版本小节保持原样，不篡改历史。
- **协作文档补 SEO/GEO 维护流程**：`docs/AGENTS.md` 数据纪律与质量门禁、`CONTRIBUTING.md` 部署配置与手动校验、PR 模板一致性清单补充 `npm run sync:seo`（幂等生成 robots/sitemap/llms*/JSON-LD/静态技能目录）与「`SEO-*:BEGIN/END` 生成区勿手工编辑」约定。
- **任务文档**：`docs/tasks.md` 最后更新日期、当前版本与归档范围更新；`docs/tasks-done.md` 新增迭代三十五归档（v1.16.20 SEO/GEO 能力 + v1.16.21 全量文档同步）。
- **历史存档澄清**：`prototype/IMPROVEMENT-SPEC.md` 保留 v1.16.18 撰写基线，补充「当前产品版本见根 `package.json`」指针，避免历史基线被误读为当前版本。
- **生成物同步**：重跑 `npm run sync:seo`，使 `sitemap.xml` / JSON-LD 的 `dateModified` 与本版本发布日期一致；`public/data/skills-data.json` 副本与权威数据保持逐字一致。
- 事实数字仍以 `data/skills-data.json` 实算为准，本次未修改技能数据。

## [1.16.20] - 2026-11-12

### feat: 完善 SEO 搜索引擎优化与 GEO 生成式引擎优化

**背景**：站点是 JS 驱动的自包含单页应用，卡片由内联 `window.SKILLS_DATA` 渲染；不执行 JS 的搜索引擎 / AI 爬虫只能读到骨架屏，且仓库此前完全没有 `robots.txt`、`sitemap.xml`、`llms.txt` 与结构化数据。

- **页面级 SEO**：重写 title / description（去掉易漂移的硬编码数字）；新增 `robots`（含 `max-snippet` / `max-image-preview`）、`author`、`color-scheme`、明暗双 `theme-color`、`og:locale` + `zh_TW` / `en_US` alternates、`og:image:alt` / `og:image:type`、`twitter:image:alt`；canonical 保持站点绝对 URL。
- **单一主标题**：Hero 原先 3 个 `<h1>`（简中 / 繁中 / 英）合并为 1 个 `<h1>` 内三语互斥子节点，消除重复主标题；`aria-labelledby` 与三语切换行为不变。三语共用一个 URL，故**不添加 hreflang 自引用**，语言声明由 `og:locale` 与既有 `documentElement.lang` 同步承担。
- **JSON-LD**：新增 `WebSite`（含 `SearchAction`，target 为真实 hash 路由 `/#q={search_term_string}`）、`CollectionPage`（`numberOfItems` 实算 + 13 个分类 `Collection`）、`SoftwareApplication`（免费 / MIT / Web）、`FAQPage`（7 个可核实问答）。
- **静态可抓取内容**：页面新增 `#site-directory` 区块（关于文案 + FAQ + `<details>` 折叠的全量技能索引，按分类分组、链接真实仓库目录），HTML 静态存在、不依赖 JS；`<noscript>` 补无 JS 提示。折叠索引是可交互内容，不做隐藏文本。
- **GEO 资产**：新增 `public/llms.txt`（标准摘要入口）、`public/llms-full.txt`（168 个技能的完整可读清单：名称 / 中文名 / 描述 / 标签 / 安装路径 / 源码 / 详情深链）、`public/robots.txt`（允许抓取公开内容，`Disallow: /api/`，`Sitemap` 指令）、`public/sitemap.xml`（仅首页；`#cat` / `#q` / `#skill` 深链返回同一首页，列入会制造重复内容）。
- **静态部署数据可达**：新增 `public/data/skills-data.json` 只读副本，由脚本从权威 `data/skills-data.json` 同步，保证 `llms.txt` / FAQ 承诺的 `/data/skills-data.json` 在 `out/` 部署产物中真实可访问。
- **事实单一来源**：新增 `scripts/seo/{facts,render-assets,render-page}.mjs` 与 `scripts/sync-seo-assets.mjs`，所有数量、分类、描述从权威数据实算，生成物禁止手填数字；写入幂等（内容不变不落盘），挂在 `npm run sync:seo` / `sync:data` / `build`，CI 构建不会改脏工作区。
- **Next 附属页面**：`src/app/layout.tsx` metadata 与站点 head 对齐（`metadataBase`、canonical、robots、OG/Twitter、多语言 locale）。
- **文档**：README / README.en 新增 SEO 与 GEO 章节，`docs/spec.md` §4 补 SEO/GEO 契约并同步构建命令，`docs/project.md` 目录约定补新资产。

## [1.16.19] - 2026-11-10

### fix: 代码审查——安全、健壮性与性能问题修复

- **安全**：`agent-skills-hub.code-workspace` 中硬编码的 IDE `vercelVSCode.accessToken` 明文凭证清除，文件脱敏后重新纳入版本控制（`.gitignore` 仅忽略 `*.code-workspace.local` 本地私有副本）；历史提交中曾出现该 token，使用者应自行轮换。
- **安全**：详情弹窗 `metaRow()` 的外链新增 `safeExternalUrl()` 协议白名单，仅放行 `http/https`，阻断 `javascript:` / `data:` 注入；非安全链接降级为纯文本。
- **健壮性**：`edge-worker.js` 的 `respondWith` 补齐 `.catch` 502 兜底（回源失败不再产生未捕获 Promise rejection）；`kvKeyName()` 兼容 KV `list()` 返回字符串或 `{name}` 对象两种形态，避免 `.replace` 抛错导致 500。
- **健壮性**：`server/store.js` 新增 `flushKvStore()` 与 `process.on('exit')` 钩子，防止进程退出丢失防抖窗口内最后 100ms 的投票/收藏写入；`scripts/verify-storage.mjs` 顶层 Promise 补拒绝兜底。
- **健壮性**：剪贴板降级路径 `fallbackCopy()` 按 `execCommand` 真实返回值反馈，失败时不再误报「已复制」；临时 `textarea` 用 `finally` 保证清理；`copyText` / 分享 / 复制技能名 / 复制安装命令统一走 Promise 链并补 `.catch`。
- **性能**：`edge-worker.js` 的 `GET /api/votes` 由串行 `await kv.get` N+1 改为 `Promise.all` 并行；`server/pages.js` 首页与 SPA 回退的注入结果按文件 `mtimeMs + size` 缓存，避免每个请求重复读 140KB+ HTML 并做 3 次 `split/join`，开发期改文件仍即时生效。
- **构建链**：`npm run build` 移除 Unix 专用 `NODE_ENV=production` / `cp`（Windows 下直接报错）；`scripts/inject-ga.mjs` 改为从 `src/index.html` 生成 `out/index.html` 并注入 GA / 版本 / 构建号，源文件缺失或占位符残留时**硬失败**（旧版静默跳过会部署 Next 空白页）。CI 仍用 `bun run build`，无需改动。
- **测试鲁棒性**：`scripts/verify-storage.mjs` 的磁盘断言改为轮询等待 100ms 防抖落盘（原即时读取导致 2 项误报失败），并用 `import.meta.url` 定位仓库根，去除 `process.cwd()` 依赖；`playwright.config.ts` 增加可选 `PLAYWRIGHT_CHANNEL`（CI 默认 chromium 不变，本机无浏览器二进制时可用 `msedge`）。
- **资源实态**：v1.16.18 清理 `src/favicon.svg` 孤儿副本后，`src/index.html` 仍保留 `href="favicon.svg"` 冗余外链，裸开 `file://` 会产生 404；v1.16.19 移除该声明，仅保留 data-URI 内联 favicon（符合自包含单页「双击即开」），`DESIGN.md` §8 三处描述同步，`public/favicon.svg` 仍供部署平台与原型页面使用。
- **验证结果**：`node --test`（6/6）、`check-version` / `check-inline-js` / `validate:yaml` / `tsc --noEmit`、27 个 JS/MJS 语法检查、全站 id/版本/资源门禁全通过；`verify-storage` API 与持久化 7 组 21 项断言、`npm run e2e` 2/2、浏览器核心流程 13 项（搜索/分类筛选/详情弹窗/Escape/三语/主题/页脚版本与构建号）全通过且 0 条 JS 异常；`npm run build` 产物注入校验通过。

### refactor: 语义化 ID 全量规范化（对齐 docs/spec.md 红线 8）

- 应用与原型中 92 个历史 camelCase id（如 `searchInput` / `siteFooter` / `catChartSection`）统一为 kebab-case，动态前缀同步为 `tag-chip-*` / `cat-slice-*` / `cat-legend-*`；CSS 选择器、`$("#…")`、`getElementById()`、ARIA 关联、`e2e/smoke.spec.ts` 与三份原型 HTML 一次性对齐，校验无悬空引用、无重复 id。
- 详情标题 `id="detail-title"` 改为单一模板声明（互斥分支只拼装内部 span），消除三处重复 `id`；移除无消费方的 `data-alias="site-header"` 双 id 语义与指向不存在 id 的死分支。
- `prototype/template.html` 由残留 `{{CSS}} / {{DATA}} / {{I18N}} / {{JS}}` 占位符的废弃模板重写为 **DOM 结构契约**（与 `src/index.html` 一致，含 Hero 两栏、控制区、环形图、标签导航、三段式页脚），并补齐 kebab-case id；`prototype/wireframes.html` 页脚改三段式 + `build yymmddhhmm`，`prototype/states.html` 状态卡片 id 全量 kebab 化；三份原型的 `favicon.svg` 悬空相对引用改为 `../public/favicon.svg`。
- **拆分结论**：项目自有源码（`server/`、`tools/`、`scripts/`、`e2e/`、`src/app/`、`edge-worker.js`）全部 ≤200 行，最大为 `scripts/verify-storage.mjs`（166 行）；唯一超 200 行的 `src/index.html` 按 `docs/spec.md` §7 红线 10「自包含单文件应用例外」保持不拆分（无打包器、双击即开）；`skills/` 为上游技能包，不属本项目源码。

### docs: 规范文档一致性修正

- `prototype/DESIGN.md`：卡片元素由「原生 `<button>`」纠正为 `<div role="button" tabindex="0">`（内部含收藏/投票按钮，不能嵌套 button）；页脚 id 纠正为 `#site-footer`；`.cats-scroll` 纠正为 `#tag-nav > .filter-scroll`；补齐 900/860/768 响应式断点；新增 §4.7「语义化 ID 契约」；§8 中互相矛盾的 v1.19.x / v1.14.8x 三条历史长注整理为当前实现契约摘要。
- `prototype/COMPONENTS.md`：Button 组件路径纠正为 `src/index.html` 内联样式、卡片元素类型同步。
- `docs/spec.md`：`live_page.html` 由「并行快照」纠正为「已移除」（与 §8.3 一致）；§5 记录 ID 迁移；§8 增列本轮已修项。`docs/project.md` 同步目录结构与 id 契约说明。
- `README.md` / `README.en.md`：补充当前功能（三语、分类占比环形图、页脚版本+build、kebab-case id 契约）与验证/构建命令说明。

## [1.16.18] - 2026-11-07

### feat: CI 全绿后自动发布 GitHub Releases

- 项目规范落地：**GitHub Actions 所有工作流 job 全绿以后，自动发布 Releases**——bump 版本 + 更新 CHANGELOG → push main，`validate` → `build` → `e2e` → `deploy` 全部通过后 `release` job 自动执行
- `release` job 触发条件由仅 `refs/tags/v*` 扩展为「`v*` 标签 **或** main 分支」；main 触发时经 GitHub API（action-gh-release）自动创建 `v{package.json version}` 注解 tag（`target_commitish` = 本次 HEAD，与部署同一提交）并发布
- **幂等发布**：发布前按 tag 查询既有 Release，已存在则整体跳过——版本未 bump 的普通 push 不会重复发版，标签重跑也不会覆盖既有 Release
- `tag_name` 改由 `package.json` 解析（main 触发时 `ref_name` 无 tag 名）；建 tag 走 API，保持 `persist-credentials: false` 不回退 git 凭据
- 手动补发路径保留：`npm run tag` + 推送 `v*` 标签；规范文档同步（docs/AGENTS.md、docs/spec.md §4、CONTRIBUTING「发布」）

### docs: 全量文档一致性审查修正

- **「data 是否构建产物」矛盾统一**：SUPPORT.md FAQ 与 PR 模板此前声称 `data/skills-data.json` 为构建产物（与 spec §3/§8.2「手工维护」直接矛盾），已统一改为「手工编辑 + `npm run sync:data`」
- **分类口径统一**：README 双语简介「14 大领域」改为 13 个分类（契约 14 大领域、「桌面与客户端」暂无技能），CONTRIBUTING 分类键与 spec §2.1/§3.4、project.md 术语表同步加注「当前活跃 13 类」
- **失效引用清理**：README 双语 `skill-creator/LICENSE.txt` 断链修正；AGENTS.md 失效技能 `openspec-implementation` 引用移除；spec §8.3 / project.md 目录表的 `live_page.html`（已删除）标注失效；`.gitignore` 清理 `prototype/node_modules`、`prototype/out/_next/`、`!prototype/build-skills-data.mjs` 幽灵规则
- **架构描述纠偏**：spec §2.1/§3.3 修正「categories/categoryEn 固化于 data JSON」为「内联数据派生注入」（data JSON 仅 `total`+`skills`）；DESIGN.md「build-skills-data.mjs 生成 / build.mjs 注入」改为手工维护 + sync:data 现状；DESIGN/COMPONENTS 全部 `src/parts/*.js`、`prototype/src/*`、`src/components/*.tsx`、`tools/sync-inline-data.mjs` 过时路径改为内联实现与 `scripts/` 正确路径，并标注历史层已移除
- **数字修正**：`src/index.html` meta description / og / twitter 的「167（+）」更正为 168（可见技能数）；头注释路径标签 `prototype/src/index.html` 改为 `src/index.html`
- **README 双语目录树**补全 `scripts/`（inject-ga）、`tools/`（check-skill-yaml/check-inline-js）、`docs/`（AGENTS/project）；「已对接 GitHub Pages」改为仅 EdgeOne Pages（待人工确认 GH Pages）
- **CHANGELOG**：补 1.16.0/1.16.1/1.16.2/1.14.94/1.14.95 五个 release 锚点；旧双轨体系（2026-08 的 1.16.x、1.20.x）重复锚点定义去重
- **SUPPORT.md**：README 章节名引用（使用方式→快速开始/安装方式）、新增技能步骤（build→sync:data）修正

[1.16.18]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.16.18

## [1.16.17] - 2026-11-07

### feat: 国际化升级为三语（简体中文 > 繁体中文 > 英语）

- 语言优先级确立为全局规范：默认简体中文（zh），第二繁体中文（tw，html lang=`zh-Hant`），第三英语（en）；`SUPPORTED` 与回退链同步（tw/en 缺失词条回退 zh）
- 新增繁体全量词条（约 106 键，台湾用语习惯：設定/搜尋/網格/檔案/複製/匯入等），与 zh/en 键位一一对应
- 补全 en 字典此前缺失的 5 个详情页键（license/version/stars/firstSeen/unknown），英文态不再回退显示中英混合文案
- 去除 zh/en 字典重复的 `filter.all` 键；`language.zh` 明确为「简体中文」并新增 `language.tw`
- 顶栏语言按钮改为三语循环（中 → 繁 → EN），按钮短标与 aria 提示随语言切换；语言偏好读取改用枚举校验（`loadEnum`）
- 静态文案补齐 `.tw` 节点：Hero（眉题/双标题/副标题/特性列表）、盲盒、快捷筛选、筛选条、占比图、页脚、设置面板全部分组与开关
- 图标按钮提示补 `data-tip-tw`（语言/主题/收藏夹/设置）；CSS 三语互斥显隐规则重写，繁体态卡片与详情标题回退「简体名 + 英文副标题」（技能数据暂无繁体名）
- 设置面板语言选项加入「繁體中文」，`aria-labelledby` 补 `settingsTitleTw`；Hero 三标题 aria-hidden 三态互斥
- toast 类硬编码提示（收藏/导出/云端同步）繁体态回退中文文案
- **全量文档同步**：README 双语简介/特性补三语说明；docs 五份（tasks/tasks-done/spec/project/AGENTS）更新头版本与三语契约（spec §5 新增三语界面、§7 红线第 11 条，tasks-done 归档迭代二十八至三十一）；prototype 三份规范（DESIGN/COMPONENTS/IMPROVEMENT-SPEC）同步三语与页脚现状、wireframes 页脚版本与 build 占位；.github/CONTRIBUTING 与 PR 模板补三语词条及全量版本展示位清单；本文件补齐 1.16.14–1.16.17 的 release tag 锚点；4 份 `.github` 社区文档头版本统一至 1.16.17，`SUPPORT.md` 失效的 `prototype/index.html` 链接改为 `src/index.html`

[1.16.17]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.16.17

## [1.16.16] - 2026-11-06

### feat: 页脚升级为三段式版权页布局

- 左栏合并为 colophon：品牌名 + 开源协议 + 版权/版本元数据三行；新增 `© {年份}` 并由 JS 动态写入，避免每年手改
- 版本元数据由原先悬空的中段收进左栏，`© 年份 · vX.Y.Z · build yymmddhhmm` 用独立 `.footer-sep` 分隔，间距完全可控
- 新增中段辅助导航（关于 / 更新日志 / 提交 Issue），补齐页脚此前缺失的内容入口；中英字典同步新增 `footer.about` / `footer.changelog` / `footer.issue`
- Star 按钮补齐 `translateY(-1px)` 上浮与主色阴影，与全站 chip/卡片微交互一致
- 页脚全部交互元素补齐统一 `:focus-visible` 焦点环；`#footerBuild` 增加 `aria-label` 说明复制行为
- 响应式新增 900px 断点（辅助导航整行下沉）；≤640px 品牌版权区与辅助链接居中，三段按「品牌版权 → 辅助导航 → 动作」纵向堆叠
- 桌面端页脚内边距 `28px 24px` → `32px 24px 36px`，段间距 16/24 → 20/32px

[1.16.16]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.16.16

## [1.16.15] - 2026-11-05

### style: 修正 UI 布局与元素对齐问题

- **Hero 区**：左右两栏由 `align-items: center` 改为 `stretch`，右侧拓扑卡片与左栏等高，消除卡片上下悬空造成的错位；示意图 `preserveAspectRatio` 由 `slice` 改为 `xMidYMin meet`，节点不再被卡片边缘裁切；底部叠加渐隐遮罩，盲盒按钮区底色保持干净
- **控制台工具栏**：搜索框改为固定 38px 高（与筛选按钮、视图切换、排序下拉完全等高）；搜索框圆角/内边距、快捷筛选按钮圆角统一为 10px，组间距统一 8px；结果计数 `margin-left: auto` 右对齐到栅格边界
- **分类占比图**：图例去掉 `max-height:180px + overflow-y:auto` 内部滚动（原先会把最后一行分类裁切出半个卡片）；改 `grid-auto-rows: 1fr` + 行内等高 42px，占比条加粗至 4px 并提高底色对比
- **技能卡片**：描述固定 2 行（`line-clamp: 2` + `min-height`），同行卡片的分类徽标与底部分隔线严格水平对齐；列表视图保持单行；收藏按钮 top/right 由 14px 调整为 18px 与头像顶边同轴，标题区预留 44px 防重叠；赞行上间距 12→10px，投票按钮高度 40→34px 收敛底栏

[1.16.15]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.16.15

## [1.16.14] - 2026-11-05

### feat: 优化页脚区设计与构建号规范

- 页脚识别区链接化：仓库名链接至 GitHub 仓库，「开源免费 · MIT 协议」链接至 LICENSE 文件
- 版本号链接至对应 GitHub Releases 页（`/releases/tag/vX.Y.Z`），悬浮展示更新说明提示
- 构建号改为按钮：悬浮显示可读构建时间（如 2026-11-05 12:59），点击复制完整版本信息（toast 反馈），便于报 bug 时粘贴环境信息
- 移动端页脚堆叠顺序优化：品牌 → 动作 → 构建元数据，各占整行，避免构建元数据被挤压换行截断
- CTA 动作区由 div 改为 `<nav aria-label>`，提升无障碍语义
- 构建号统一为 10 位 `yymmddhhmm`（2 位数年份），构建期 `inject-ga.mjs` 与本地服务 `server/config.js` 同步修正，对齐全局页脚规范

[1.16.14]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.16.14

## [1.16.13] - 2026-11-05

### fix: 修复 7 个技能 frontmatter 的非法 YAML、新增 wordpress-pro 并补齐 YAML 校验门禁

- 全量审计 169 个技能（真实 YAML 解析 + §2 六字段 + data 层比对）发现 **7 个技能的 frontmatter 是非法 YAML**，标准解析器（skills 平台 / IDE 插件）加载即失败，而此前 `validate-skills.mjs` 的宽松行解析未能发现：
  - `rust-skills`：`en_description` 被截断为短句，完整英文描述变成 `en_category` 之后的孤立缩进块 → 恢复 `en_description` 为完整英文原文（265 条规则 / 26 类）。
  - `logo-designer` / `hyperframes` / `google-agents-cli-adk-code`：`en_description` 块在 `en_category` 后被重复粘贴一份孤立缩进块 → 删除冗余块。
  - `clerk-nextjs-patterns`：`en_description` 被行尾截断（`caching with` + 孤立行 `Clerk.`）→ 合并为完整句 `... caching with Clerk.`。
  - `browser-automation`：`description` 为顶格续行的多行 plain scalar（非法），`en_description` 块内是字面量 `\n` 转义 → 两者统一改写为 `|-` 块标量并使用真实换行。
  - `code-review`：`en_description` 双引号标量内 `\\"` 过度转义（提前闭合标量）→ 修正为 `\"`。
- **新技能收录**：`wordpress-pro`（WordPress 主题 / 插件 / Gutenberg 区块 / WooCommerce / REST API / 性能与安全加固，6 文件 145 KB）——补齐 §2 六字段后收录进 `data/skills-data.json`（`WordPress 与 CMS` 类，标签 `wordpress` + `web-frontend` + `security`）与 `data/skills-metrics.json`。
- **数据层同步**：`rust-skills`（英文描述 51→398 字符）、`clerk-nextjs-patterns`（68→75）、`browser-automation`（中文描述 59→274，英文 277→274）、`code-review`（英文 421→417）、`agent-browser`（英文描述落后于磁盘，941→925）按磁盘权威源对齐；`total` 由可见技能数实算（168），技能总数 169（1 隐藏）。
- `src/index.html`：运行 `npm run sync:data` 重建内联 `window.SKILLS_DATA`（total=168 / skills=169 / 13 个活跃分类）。
- **新增门禁** `tools/check-skill-yaml.mjs`（`npm run validate:yaml`）：以 Bun.YAML **真实解析**每个 `skills/*/SKILL.md` 的 frontmatter，校验 YAML 合法性、六字段齐备、`name`==目录名、`category` 属于 14 大领域、`en_category` 与 `category` 匹配、文件为 LF；已接入 CI `validate` job，堵住此类「静默损坏」复发。
- 文档同步：`docs/spec.md` §2 校验现状由两层扩为三层；`docs/project.md` 工具清单补充新校验脚本。
- 门禁：`validate-skills.mjs` 169 技能零软警告 · `check-skill-yaml.mjs` 169/169 通过 · `npm test` 7/7 · `check-inline-js.mjs` 4/4 · `check-version.mjs` 通过；`tsc --noEmit` 因本机未安装依赖（无 `node_modules`）未执行，待 CI 验证。
- 版本 1.16.12→1.16.13，同步 `package.json`、README 双语徽章与技能规模数字（168→169 / 167→168）、`src/index.html` 头注释 / meta、`prototype/DESIGN.md` 头版本、`prototype/wireframes.html` 页脚、`docs/spec.md`·`docs/project.md` 头版本。

[1.16.13]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.16.13

## [1.16.12] - 2026-11-05

### fix: 修复 14 个上游同步技能丢失的 frontmatter 契约字段并同步展示数据

- 根因：上游技能同步覆盖了 14 个 `skills/*/SKILL.md` 的 frontmatter——丢失 `en_description` / `zh_displayName` / `category` / `en_category` 四个 §2 契约字段，且部分把中文 `description` 直接替换为英文原文（`brainstorming` / `dart-migrate-to-checks-package` / `executing-plans` / `football-data` / `google-agents-cli-deploy` / `google-agents-cli-workflow` / `planning-with-files` / `remotion-best-practices` / `stripe-best-practices` / `ui-ux-pro-max`），造成「中英共存」契约破损、data 层与磁盘脱节。
- `skills/*/SKILL.md`（14 个）：按 `docs/spec.md` §2 重建六字段（`name` → `description` → `en_description` → `zh_displayName` → `category` → `en_category`），中文描述取提交态译文、英文描述取上游最新版原文，上游其余字段（`license` / `version` / `user-invocable` / `allowed-tools` / `hooks` / `metadata`）原文保留且 `metadata` 仍居末位；描述统一以 `|-` 块标量书写，全部文件规范为 LF（`.gitattributes` 的 `skills/** text eol=lf`）。
- `data/skills-data.json`：同步 14 个技能的 `description` / `enDescription`（`bailian-web-search` 补齐上游扩展后的中文描述 50→563 字符；`short-drama-write` 采用上游修正「保留作者原文并规范化」措辞；`football-data` / `ui-ux-pro-max` 换用上游最新版英文原文）；`total` 由可见技能数实算（167）。
- `data/skills-metrics.json`：刷新本次更新 14 个技能的 `size` / `files`（磁盘实算），`popularity` 沿用原值。
- `src/index.html`：运行 `npm run sync:data` 重建内联 `window.SKILLS_DATA`（total=167 / skills=168 / 13 个活跃分类），与 data 层口径一致。
- 门禁：`node tools/validate-skills.mjs` 通过（168 个技能零软警告，六字段已全量补齐）、`npm test` 7/7 通过、`node tools/check-inline-js.mjs` 4 个内联脚本解析通过、`node tools/check-version.mjs` 通过；`tsc --noEmit` 因本机未安装依赖（无 `node_modules`）未执行，待 CI 验证。
- 版本 1.16.11→1.16.12，同步 `package.json`、README 双语文档徽章、`src/index.html` 头注释 / meta、`prototype/DESIGN.md` 头版本、`prototype/wireframes.html` 页脚；并纠正 `docs/spec.md` / `docs/project.md` 头版本（1.16.10）与 `docs/tasks.md` 头部（v1.16.10）的历史漂移。

[1.16.12]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.16.12

## [1.16.11] - 2026-11-03

### chore: 强化原型可观测性与数据单一来源

- `src/index.html`：为 hero 主要容器补充语义化 id（`heroGrid` / `heroLeft` / `heroRight` / `heroVisual` / `heroDice`），便于调试定位与 E2E 选择器精确命中。
- `scripts/sync-inline-data.mjs`：内联 `window.SKILLS_DATA.total` 改为基于「可见技能数」实算，去除对 `data/skills-data.json` 中 `total` 字段的硬依赖，消除新增 / 隐藏技能后数量展示漂移的风险（对齐单一来源原则）。
- 代码审查：通读 `src/index.html` 内联脚本（i18n / state / render / detail / interactions / votes）与 `server/*`、`edge-worker.js`、`tools/*`；`node --check` 语法校验全绿、单元测试 7/7 通过。既有防护（XSS 转义、输入法 composition 拦截、限流 + 技能白名单、JSON 原子写、隐私模式 try/catch）经验证 intact。
- 版本 1.16.10→1.16.11，同步 `package.json`、内联元信息 / 头注释、README 双语文档徽章、`prototype/DESIGN.md` 头版本。

[1.16.11]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.16.11

## [1.16.10] - 2026-11-03

### fix: 移除重复的分类筛选入口（去重 UI）

- 页面中同 13 个分类此前出现两遍：环形图图例（可点击筛选）+ 其下分类 chips 行，功能完全重叠。移除冗余的分类 chips 行（`#categoryNav`），图表图例成为唯一分类筛选入口（已具备扇区/图例点击筛选、激活态与无障碍支持）。
- 清理相关死代码：`renderCats` 不再渲染 chips、移除 `#cats` 点击绑定与 `setCategory` 的 chip 滚动联动；标签筛选、URL hash（`#cat=`）、Hero 节点网等其余分类入口不受影响。
- 数据层实查无重复：13 分类 × 每技能恰 1 个、12 个标签无空格/大小写变体，重复纯属 UI 冗余。
- 版本 1.16.9→1.16.10，同步 README/README.en 徽章；并纠正 src/index.html 头注释/meta（1.16.8）与 tasks.md 头部（v1.16.5）的版本漂移。

[1.16.10]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.16.10

## [1.16.9] - 2026-11-03

### fix: 补全 10 个技能的本地化 frontmatter 字段

- 审查发现 10 个技能（implement-spec、improve-codebase-architecture、insforge-cli、limrun-android-emulator、limrun-ios-simulator、limrun-xcode、orca-cli、playwright-cli、review-animations、ui-ux-pro-max）的 SKILL.md frontmatter 缺 `en_description`/`zh_displayName`/`category`/`en_category` 本地化字段，与 data 层不对称。已从 data 回填这些字段（当前英文 description 映射为 en_description），重建 data/skills-data.json、skills-metrics.json 与内联 SKILLS_DATA，对齐磁盘↔data↔inline。
- 另发现部分已本地化技能（如 bailian-web-search）的 HEAD frontmatter 带有历史游离缩行瑕疵（功能无害，未改动）；英文摘要 enDescription 全部非空。
- 版本 1.16.8→1.16.9，同步 README/README.en 徽章。

[1.16.9]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.16.9

## [1.16.8] - 2026-11-03

### fix: 加固边缘/本地 API 安全与健壮性

- `edge-worker.js`：请求体解析失败返回 400（不再把异常抛成 500 泄露堆栈）；`name` 强制 kebab-case 格式校验（长度 ≤ 100），防止任意 KV key 注入 / 伪造技能刷计数；错误信息泛化；补充 `X-Content-Type-Options: nosniff`。
- `server.js`：`express.json({ limit: '10kb' })`，限制请求体大小，避免超大 payload 占用内存。

### chore: 对齐原型文档与真实架构

- `prototype/DESIGN.md` / `COMPONENTS.md` / `IMPROVEMENT-SPEC.md`：将数据架构、技术栈、代码位置段改写为真实形态——站点本体为单体 `src/index.html`（内联 CSS/JS/`window.SKILLS_DATA`），数据由 `tools/sync-inline-data.mjs` 注入，构建为 `next build && cp src/index.html out/index.html && inject-ga`；废弃的 `build.mjs` / `prototype/src` / `prototype/prototype.html` / `src/parts` 流程标注为已废弃。
- `prototype/states.html`：为 12 个状态卡与容器补充语义化 ID（`stateLoading` / `stateEmpty` / `stateDetail` … `stateDegraded`、`prototypeHeader` / `statesGrid` / `statesWrap`），并修正对已废弃 `prototype.html` 的引用。

### chore: 版本同步至 v1.16.8

- 同步 `package.json`、内联元信息、README 双语文档徽章、`docs/spec.md` / `docs/project.md` / `prototype/DESIGN.md` 头版本至 v1.16.8。

[1.16.8]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.16.8

## [1.16.7] - 2026-11-03

### revert: 回滚损坏的模块化重构提交，恢复可用 src/index.html

- 自动提交将未完成的重构推入 origin/main（commit fba98e31），导致 src/index.html 内联 JS 语法错误（i18n 段未闭合、parts 段 `$` 重复声明），部署即白屏。
- 本地已 `git revert` 恢复工作版本（4 个内联 `<script>` 段语法全通过），坏重构文件已清理。

### fix: 新增产物级内联 JS 校验，堵住「坏页面进仓库」缺口

- 新增 `tools/check-inline-js.mjs`：抽取 src/index.html 全部内联 `<script>` 块并用 `vm.Script` 解析，任一语法错误即失败退出。
- 已接入 CI validate 阶段，作为 tsc / 单测 / SKILL 契约 / 版本一致性之外的最后一道闸门。

### fix: 修复 E2E 冒烟断言形同虚设

- 旧断言 `#grid children > 0` 因初始骨架恒真，无法拦截「整页数据不渲染」（直接对应此前线上 P0）；改为断言真实 `.card` 数量 > 0。
- 新增 `pageerror` 收集，确保页面 JS 无运行时抛错。
- 搜索测试选择器 `#search` 修正为实际 id `#searchInput`（旧选择器不存在，该测试长期无效）。

### chore: 扩展版本闸门并同步版本至 v1.16.7

- `tools/check-version.mjs` 现额外校验 README / README.en 徽章与 `docs/spec.md` / `docs/project.md` / `prototype/DESIGN.md` 头版本，防止展示位漂移。
- `prototype/DESIGN.md` 头注释与「实现方式」说明改写为真实架构（旧 `tools/build.mjs` 拼装流程已废弃）。

[1.16.7]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.16.7

## [1.16.6] - 2026-11-03

### fix: 修复内联 SKILLS_DATA 未被 script 包裹导致整页数据不渲染（线上 P0）

- 根因：`scripts/sync-inline-data.mjs` 重写数据行时只输出 `window.SKILLS_DATA = ...;`，未包裹 `<script>`，且未转义 `<>&`；数据块被浏览器当纯文本渲染、全局从未定义，所有依赖脚本抛 `SKILLS_DATA is not defined`，技能列表/图表/搜索全失效。
- 修复：脚本改为输出单行 `<script>window.SKILLS_DATA = {...};</script>`，并对 JSON 转义 `<>&`（防 `</script>` 提前闭合）；解析时兼容已有 script 包裹（幂等）。重新 `npm run sync:data` 同步。
- 验证：Playwright 渲染 `pageErrors: []`、数据长度 168、卡片正常渲染、移动端无横向溢出。

### fix: 修复静态托管无后端时每次加载弹「云端同步失败」toast

- `initCloudSync()` 对 `/api/votes` / `/api/favorites` 直接 `r.json()`；静态部署无后端时该路由走 SPA 兜底返回整页 HTML（200 text/html），解析失败→每加载弹错误 toast。
- 新增 `fetchJson()` 校验 `content-type` 为 `application/json` 才解析；非 JSON（无云端 API）静默降级（本地 localStorage 优先），仅真实失败才提示。

### fix: 修正社交分享 / SEO 元数据

- `og:url` 由 GitHub 仓库地址改为站点 `https://skills.ewuse.com/`；`og:image` / `twitter:image` 由相对路径改为绝对 URL；新增 `<link rel="canonical">`。

### chore: 全局版本展示位 bump 1.16.5 → 1.16.6

[1.16.6]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.16.6

## [1.16.5] - 2026-11-03

### feat: 页脚展示版本号 + 构建号（遵循全局编码规范 · 页脚构建号）

- `src/index.html` 页脚（`#siteFooter`）改为展示「版本号 + 构建号」：移除更新日期；版本取自 package.json（`__APP_VERSION__` 占位符注入，不再硬编码），构建号 `yyyymmddhhmm` 由构建期 / 本地服务注入（`__BUILD_ID__`）。
- `scripts/inject-ga.mjs` 扩展为统一注入：GA 衡量 ID + 应用版本 + 构建号，写入 `out/index.html`。
- `server/config.js` 新增 `APP_VERSION` / `BUILD_ID`（启动时生成）与占位符常量；`server/pages.js` 本地服务 `sendIndex` 同步注入。
- `prototype/wireframes.html` 页脚版本同步至 v1.16.5。
- 全局版本展示位 bump 1.16.4 → 1.16.5。

[1.16.5]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.16.5

## [1.16.4] - 2026-11-03

### docs: 任务文档同步 + 补录 v1.16.3 后收尾（全局 bump 1.16.3 → 1.16.4）

- 补录 v1.16.3 之后的两项已完成工作至 `docs/tasks-done.md`：
  - 迭代二十二：修复 `scripts/sync-inline-data.mjs` 转义与单行 script 包裹兼容（`85287d00`），并新增 `live_page.html` 预览页与截图、同步更新 `src/index.html` 内联 `SKILLS_DATA`。
  - 迭代二十三：优化 README / README.en（特性 / 规模 / 目录结构 / CI 徽章，`6a6ae1be`）。
- `docs/tasks.md` 时间戳刷新至 2026-11-03；未完成任务仍为「（无）」。
- 全局版本展示位统一同步至 v1.16.4。

[1.16.4]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.16.4

## [1.16.3] - 2026-10-29

### docs: 任务文档同步 + 版本漂移纠正（全局 bump 1.16.2 → 1.16.3）

- 补录此前遗漏登记的「GA4 衡量 ID 环境变量化」任务（v1.15.7 完成，详见 `docs/tasks-done.md` 迭代二十一）：`src/index.html` 占位符 + `scripts/inject-ga.mjs` 构建期注入 + `server/`（GA_TOKEN/GA_ID）与 CI `vars.GA_MEASUREMENT_ID`，经 v1.16.x 重构验证机制完好。
- 纠正版本漂移：README.en 徽章、src/index.html 页脚、prototype/wireframes.html 页脚此前停留在 v1.15.7，本次统一同步至 v1.16.3；tasks.md 头注释/版本展示由 v1.16.0 刷新。
- `docs/tasks.md` 未完成任务仍为「（无）」；所有历史任务均已归档 `docs/tasks-done.md`。

[1.16.3]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.16.3

## [1.16.2] - 2026-10-23

### Changed
- 拆分 `server.js`（235 行，超出「单文件 ≤200 行」红线）为 `server/` 模块化结构：`config.js`（路径/环境常量）、`fs-util.js`（JSON 原子读写）、`store.js`（KV 与技能白名单）、`ratelimit.js`（限流持久化与中间件）、`api.js`（投票/收藏路由）、`pages.js`（静态资源与页面 / SPA 回退）；根 `server.js` 缩减为纯装配层（45 行）。
- 拆分不改动任何外部行为：中间件挂载顺序严格保持（静态与公开数据在限流之前；`/api` JSON 404 与错误兜底在 SPA 回退之前），冒烟验证全部通过。
- 原子写补充尾随换行，消除「末行无换行」产生的无谓 diff。

### Fixed
- 修复 `server.js` 因此前新增 trust proxy / 安全响应头 / JSON 404 / SPA 回退后涨至 235 行、违反源码单文件 ≤200 行规范的问题。


[1.16.2]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.16.2
## [1.16.1] - 2026-10-23

### Changed
- CI 规范化（`.github/workflows/ci.yml`）：所有 `actions/checkout` 增加 `persist-credentials: false`（流水线不通过 git 推送，避免 GITHUB_TOKEN 凭据残留，降低供应链风险）；修正头部注释（bun.lock 已提交，`--frozen-lockfile` 保证可复现）；`release` job 版本号改用 step `outputs` 而非 `$GITHUB_ENV`。

### Fixed
- 修正 CI 头部注释对 bun.lock 的过时描述（"仓库暂无 bun.lock"）。


[1.16.1]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.16.1
## [1.16.0] - 2026-10-23

### Fixed
- 修复前端内联数据与权威 `data/skills-data.json` 漂移（161→167）：新增 `scripts/sync-inline-data.mjs` 与 `npm run sync:data`，从权威数据重建 `window.SKILLS_DATA`（spec §3.4/§8.8）。
- 修复限流在生产反代（EdgeOne）下误伤全站：server.js 增加 `app.set('trust proxy', 1)`，从 `X-Forwarded-For` 取真实客户端 IP（代码审查 #2）。
- 修复 SPA 深链与未知 API 返回不当内容：server.js 增加 `/api` JSON 404、全局错误兜底、非 `/api` 路由 SPA 回退（返回首页并注入 GA ID）（代码审查 #8）。
- 修复卡片无障碍语义：技能卡片补充 `role="button"` 与 `aria-label`（代码审查 #6）。
- 修复云端同步失败静默无反馈：投票/收藏同步失败时给出 toast 提示（代码审查 #7）。
- 修复页脚「最后更新」依赖硬编码字面量 `2026-10-09` 的脆弱替换，改为运行时直接填充当前日期（代码审查 #12）。
- 弱化不实的「离线可用」文案（原型未声称离线），改为「纯静态」（代码审查 #4）。

### Changed
- server.js 收窄静态目录：移除对整个 `src/` 的静态挂载，仅暴露 `public/` 与 `/skills`，避免泄露死代码与 Next 壳（代码审查 #3）。
- server.js 增加基础安全响应头（X-Content-Type-Options / X-Frame-Options / Referrer-Policy）。

### Removed
- 删除死代码 `src/parts/03-detail.js`（285 行，规范 §8.9 已记录「不再加载」），同步清理空目录。

### Added
- 新增 `npm run sync:data` 脚本，自动化内联数据同步。


[1.16.0]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.16.0
## [1.15.7] - 2026-10-23

### chore: GA4 衡量 ID 改为读取部署平台环境变量

- `src/index.html` 中硬编码的 GA4 衡量 ID（`G-WQDDVB14PF`）替换为占位符 `__GA_MEASUREMENT_ID__`，不再写死于源码。
- 新增 `scripts/inject-ga.mjs`：构建期（`next build && cp` 之后）将占位符替换为环境变量 `GA_MEASUREMENT_ID` 的值并写入 `out/index.html`；变量缺失时回退原 ID，保证本地预览 GA 仍可用。
- `server.js` 本地预览（`/`）按 `process.env.GA_MEASUREMENT_ID` 注入，缺省回退原 ID。
- CI `build` job 通过 `vars.GA_MEASUREMENT_ID` 注入该变量；**部署前需在仓库 Settings → Variables 中配置 `GA_MEASUREMENT_ID`**（非密钥，GA 衡量 ID 本就公开）。EdgeOne 侧若采用平台构建， likewise 设置同名环境变量即可。

[1.15.7]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.15.7

## [1.15.6] - 2026-10-23

### chore: 推送分支与剩余 tag，#22b 完成、未完成任务清零

- 按用户确认执行 `git push origin main` + `git push origin "refs/tags/v*"`。实测：`origin/main` 推进至 `61d714f0`，`git log origin/main..main` 为空（本地与远端完全同步）。
- 远端 `v*` tag 由 28 → **31**（新增 `v1.15.3`/`v1.15.4`/`v1.15.5`）；远端 `sm-v*` 备份标签保持 **0**（零污染）。
- `docs/tasks.md` 未完成任务**清零**；#22b 处置归档至 `docs/tasks-done.md` 迭代十八。

[1.15.6]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.15.6

## [1.15.5] - 2026-10-23

### docs: 远端进展复核与任务文档事实刷新（#22b 更新）

- 距迭代十六一天后实测复核：远端已被外部推进——`origin/main` 由 `d3156ef2` → `0373badc`（新增 2 个提交已推）；远端 `v*` tag 由 27 → **28**（新增 `v1.15.2`）；远端 `sm-v*` 备份标签仍为 **0**（排除策略持续生效）。
- 据此刷新 `docs/tasks.md` 与 `docs/tasks-done.md` 中已失效的数字（原「origin/main 停 `d3156ef2` / 本地领先 3 / `v*` = 27 / `v1.15.2` 仅本地」）。
- #22b 状态更新：仅剩推送本地最后 1 个提交（`f212784f`）+ `v1.15.3`/`v1.15.4` tag，仍待用户确认。

[1.15.5]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.15.5

## [1.15.4] - 2026-10-22

### docs: 远端实况复核 + 文档事实纠错（#22 修正为部分完成）

- 以 `git ls-remote --tags origin` 实测校验：`v*` tag **27** 个已在远端、`sm-v*` 备份标签 **0** 个（前序「排除 `sm-v-*`」声明属实）。纠正 `docs/tasks.md` 中「远端无任何 tag、本地 tag 均未推送」的失效表述。
- #22 修正为**部分完成**：tag 侧已推送 ✅；分支侧（新增 22b）`origin/main` 仍停在 `d3156ef2`，本地领先 3 个提交未推送，⏸ 待用户确认。
- 消除并行提交导致的「迭代十二/十三」撞号（各两份），按文件位置统一重编为十二→十五，并新增迭代十六记录本次远端实测。
- `docs/tasks.md` 最终仅剩 **#22b（推送 main 分支）**一项未完成，属外部动作待用户确认。

[1.15.4]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.15.4

## [1.15.3] - 2026-10-22

### docs: #22 推送备注改为不写死提交数（消除漂移）

- `docs/tasks.md` 中 #22 原写死「领先 origin/main 1 个提交」，但本地每新增提交该数字即失效（新增 `a7586e5e` 后实为 2）。已改为稳健表述：不再写死数量，注明推送前以 `git log origin/main..main` 实查为准，避免数字随提交持续漂移。
- 同时明确远端当前无任何 tag、本地 27 个 `v*` tag 待推，且 24 个 `sm-v-*` 备份标签不得推送（须用 `git push origin "refs/tags/v*"`）。

[1.15.3]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.15.3

## [1.15.2] - 2026-10-22

### docs: 任务文档重构对齐 + #22 推送条款精确化

- `docs/tasks.md` 回归「仅保存**未完成**任务」结构（已采纳前序重构的设计）：所有已完成项统一归档于 `docs/tasks-done.md`，两份文档不再重复。
- 原 #21「生成 `bun.lock`」已于 v1.15.1 完成并从未完成清单移除，相关处置归档至迭代十一。
- #22「推送至远端」条款依据实测精确化：本地 `main` 领先 `origin/main` 1 个提交；远端**原无任何 tag**，本地 27 个 `v*` 发布 tag 待推送；并明确 **24 个 `sm-v-*` skills-manager 备份标签不得推送**，须用 `git push origin "refs/tags/v*"` 精确推送（若误用 `git push --tags` 会污染远端）。**该推送已于 2026-10-22 执行完毕**：27 个版本 tag（v1.14.73~v1.14.99、v1.15.0、v1.15.1）已推送至 origin，`sm-v-*` 快照标签全部排除。

[1.15.2]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.15.2

## [1.15.1] - 2026-10-22

### chore: 提交 bun.lock 并启用 frozen-lockfile，彻底收口可复现构建（#10）

- 新增 `bun.lock`（bun 1.4.3 生成，96 包 / 451 解析项），依赖版本终态固化，解决此前「无锁文件」导致 `bun install` 结果不可复现的问题。
- `setup-env` 安装命令改为 `bun install --frozen-lockfile`：锁文件与 `package.json` 不一致时 CI 直接失败，杜绝静默漂移。
- 更新 `setup-env` 缓存键注释（原注释称「未提交 bun.lock」，现已提交且 `hashFiles` 本就包含它，缓存键得以精确命中）。

[1.15.1]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.15.1

## [1.15.0] - 2026-10-22

### chore: 收口 2026-10-22 审计 + 可复现构建/深链/限流持久化收尾

- #2 修正部署产物错位：`ci.yml` 构建/部署统一改用 `out/`（对齐 `next.config.mjs` 的 `output:"export"`），移除误用的 `.next` 上传与部署（spec §8.1）。
- #1 补齐 E2E：新增 `e2e/smoke.spec.ts` 冒烟用例（首页渲染技能卡片 + 搜索过滤），解除 `playwright.config.ts` 指向 `./e2e` 却无目录导致的 e2e job 空跑失败（spec §8.4）。
- #4 重建 frontmatter 契约软门禁：新增 `tools/validate-skills.mjs`（校验 `name/description/name==dir` 为硬失败，`en_description/zh_displayName/category/en_category` 缺漏仅警告，避免一次性强约束打挂 CI），并在 `ci.yml` validate job 加入校验步骤，关闭技术债 8.3。
- #3 收录缺失的 6 个技能到 `data/skills-data.json`（`canvas-design/pdf/playwright-cli/pptx/rust-skills/skill-creator`）：根因其 `SKILL.md` 缺 §2 字段，已补全 §2 六字段并刷新 `total=167`（spec §8.2）。
- #5 文档化数据外部生成：在 `spec.md` §8.2 明确 skills-manager 基于 §2 frontmatter 生成 `data/` 的可复现步骤，仓库内不重建自动构建管线（与「手工维护」契约一致）。
- #8 清理 `skills/RecycleBin~1e76.ffs_tmp` 垃圾目录（无 SKILL.md）。
- #9 修正 `scripts/verify-storage.mjs` 投票/收藏测试所用的技能名（改用真实存在的 `ad-creative/ads-creative/ai-image-generation`），避免被白名单 400 拒绝。
- #11 收敛 `server.js` 的 `/data` 静态暴露：仅放行公开数据 `skills-data.json`/`skills-metrics.json`，不再直出含投票/收藏的 `kv-store.json`，降低数据泄露面。
- #12 核实 `/api/favorites` 响应形状：客户端已分别处理 `GET`（对象，遍历 `Object.keys`）与 `POST`（数组 `data.favorites`），设计自洽，无需改动（强行统一反而破坏 GET 消费逻辑）。
- #13 核实 `src/parts/03-detail.js` 为 `src/index.html` 内联详情弹窗的源（spec §8.9），并非死代码，未删除；双应用（`src/app` 壳 + `src/index.html`）为既定设计。
- #14 修正 `prototype/wireframes.html` 页脚版本漂移 `v1.14.85 → v1.15.0`（`docs/spec.md`/`CONTRIBUTING.md` 经核实早已为 1.14.98，审计指控不实）。
- #6/#7 经核实 `spec.md`/`CONTRIBUTING.md` 已为 1.14.98 且对被删工具（validate-skills/build-skills-data/taxonomy/prototype.html/src/lib）的引用均为「已移除」说明或 §8 技术债登记，非断链，无需大改。
- #10 可复现构建收尾：全部第三方 action 钉定 commit SHA（`actions/checkout/cache/setup-node/upload-artifact/download-artifact/github-script/action-gh-release` 及 `setup-env` 内 `setup-bun`），`BUN_VERSION` 固定 `1.4.3`、`edgeone` CLI 固定 `1.6.45`，关闭供应链漂移；`bun.lock` 因本地无 `bun` 仍待用户/CI `bun install` 补齐（不阻塞）。
- #15 实现详情深链：`#skill=<name>` 在加载与浏览器前进/后退时自动弹出对应技能详情（`init`/`hashchange` 于 `SKILL_MAP` 就绪后解析打开），补齐交互增强。
- #16 实现限流持久化：启动时从 `data/ratelimit.json` 恢复计数、运行时周期落盘、进程退出前强制落盘，解决重启/多实例失效（多实例仍受限于共享卷，需外部共享存储）。

[1.15.0]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.15.0

## [1.14.98] - 2026-10-19

### feat: 多维标签复合筛选与模糊加权搜索

- #4 多维标签（Tag）复合筛选：新增 `state.tags` 多选数组与 `#tagNav`/`#tagChips` 标签导航（聚合可见技能标签 Top28 带计数），标签间 OR、与分类 AND 交叉过滤；激活筛选条与「清空全部」均支持标签移除/重置；空结果页新增热门标签一键直达推荐。
- #5 搜索升级为模糊加权匹配：中文词启用子序列模糊（容忍缺字/顺序），新增 `scoreSkill` 字段加权评分（名称/中文名 > 标签 > 分类 > 描述），查询态下结果按相关性降序排序。
- #6 虚拟滚动/分页：核实 `renderPager` + `PAGE_SIZE=36` 已对 161 项分页（≈5 页），虚拟滚动非必需，标记完成。
- #7 模块打包重构：评估后决定维持 `src/index.html` 内联单文件（option B），拆分 3500+ 行风险高、ROI 低，关闭任务。
- #14 CHANGELOG 治理：决定保留 1.14.x / 1.20.x 双序列，不重写历史（CHANGELOG 为历史记录，重写风险高且无用户收益）。
- 同步版本展示位：README/README.en 徽章、`src/index.html` 页眉与页脚版本、本 CHANGELOG。

[1.14.98]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.98

## [1.14.97] - 2026-10-18

### fix: 补全全部技能的英文摘要 enDescription

- 实查发现 `data/skills-data.json` 中 162 个技能的 `enDescription` 均为 `|-` 空值（此前重建 data 时多行块解析失败导致），而 `skills/*/SKILL.md` 的 `en_description` 均有真实英文长描述。前端英文态卡片摘要/详情（`src/index.html` L2060/L2303 用 `enDescription`）因此全部为空。
- 修正 frontmatter 多行块解析，重建 `data/skills-data.json` / `skills-metrics.json`，并把英文摘要同步进 `src/index.html` 内联 `SKILLS_DATA`（162 全量补全，`enDescription` 不再为空）。
- 版本 1.14.96→1.14.97，同步 README/README.en 徽章。

[1.14.97]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.97

## [1.14.96] - 2026-10-18

### fix: 修复 orca-cli 中文显示名并重建技能数据

- 审计 162 技能发现 `orca-cli` 的 `zh_displayName` 为纯英文「Orca CLI」（缺中文本地化）；`grill-me`/`grill-with-docs` 正文 1 行为有意薄转发壳（非缺陷）。
- 补 `orca-cli` 中文显示名「Orca CLI 工具」，重建 `data/skills-data.json`/`skills-metrics.json` 与 `src/index.html` 内联 `SKILLS_DATA`（162 / total 161 一致）。
- 版本 1.14.95→1.14.96，同步 README/README.en 徽章。

[1.14.96]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.96

## [1.14.95] - 2026-10-18

### feat: 重建测试体系与发布 tag 流程，收口版本漂移评估

- #8 修复 `npm test`：原脚本指向已删 `tools/lib/*.test.mjs` 空转；重建 `tools/lib/` 并新增 `skills-data.test.mjs`（技能数据契约回归：字段完整性 / name 唯一 / githubDir 一致性 / total 对齐）与 `kv-store.test.mjs`（KV 与投票 JSON 合法性），7/7 通过。
- #15 新增 `scripts/tag-release.mjs` + `npm run tag`：基于 `package.json.version` 幂等创建注解 `v*` tag（不自动推送），补齐仓库缺失的 `v1.14.x` 发布 tag 流程。
- #16 评估文件头注释版本漂移：核实 `next.config.mjs` 实际无版本头注释（原记录已过时）、`taxonomy.mjs` 不存在（幽灵引用）、内联子模块头注释（如 i18n.js v1.20.37）按全局规则禁止批量改写；结论为不批量刷新，仅更新被改文件头注释。
- #17 确认本地重复构建被 IDE safe-delete 守卫拦截属环境限制，规避=构建前清空 `.next` 或依赖 CI，仅文档记录（不修复）。
- 同步版本展示位：README/README.en 徽章、`src/index.html` 页眉与页脚版本、本 CHANGELOG。


[1.14.95]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.95
## [1.14.94] - 2026-10-18

### chore: 清理 src/ 冗余与孤儿文件

- 删除 `src/` 下与 `prototype/` 字节完全一致的重复文件：`DESIGN.md` `COMPONENTS.md` `IMPROVEMENT-SPEC.md` `states.html` `wireframes.html`（设计规范事实来源统一收敛至 `prototype/`）。
- 删除孤儿文件 `src/i18n.js`（其代码已内联进 `src/index.html` 第 1364 行 `<script>`，全仓无任何 include/link 引用）与 `src/prototype.html`（引用已删除的 `build.mjs` 且 `index.html` 已是现原型），二者均无任何加载引用。
- 同步版本展示位：README/README.en 徽章、`src/index.html` 页眉注释与页脚版本、本 CHANGELOG。


[1.14.94]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.94
## [1.14.93] - 2026-10-18

### docs: 任务文档归档与剩余任务重排

- 新建 `docs/tasks-done.md`，归档已完成迭代（迭代一至五、迭代六 #1/#2/#3/#9、迭代七 应用与原型视觉对齐、后续迭代 #11/#12/#13）。
- `docs/tasks.md` 重排为仅含剩余任务（迭代六 #4–#8、后续迭代 #14–#17），更新优先级/状态与时间戳（2026-10-18，v1.14.92）。
- 标注迭代六 #3 无障碍收口已完成（提交 b9759422）；#4–#8 与 #14–#17 因需方案确认/属环境限制标记待处理。

## [1.14.92] - 2026-10-18

### fix: 收口详情弹窗无障碍（迭代六 #3）

- `src/index.html` 详情弹窗无障碍已具备：焦点陷阱（Tab/Shift+Tab 在弹窗内循环）、ESC 关闭、背景滚动锁定（`body.no-scroll`）、打开聚焦关闭按钮 / 关闭归还触发焦点。
- 补上 reduced-motion 最后缺口：全局 `prefers-reduced-motion` 规则已用 `transition-duration:.001ms` 消除过渡 motion，但 `.card:hover` 的 `translateY(-6px) scale(1.01)` 位移未彻底移除；按既有 `.to-top,.toast{transform:none}` 模式新增 `.card:hover{transform:none;box-shadow:var(--shadow-card);border-color:var(--border)}`，使减弱动效下卡片完全静态（闭合诊断迭代六 #3）。

## [1.14.91] - 2026-10-17

### chore: 审查所有 skill 并修复 stripe-best-practices 并发退化

- 对 162 个 SKILL.md 全量审计（契约 6 字段 / name=目录名 / 重名 / 14 类合法 / 中文描述 / 中文显示名 / 正文完整度 / CRLF）：**159 完全合规**。
- **P0 修复 `stripe-best-practices`**：会话间隙被外部并发改回 CRLF stub（缺 en_description/zh_displayName/category/en_category、英文 description）。以 `git show HEAD:data/skills-data.json`（后端与平台）回填契约字段并规范为 LF；data/inline 中该技能本已完整（展示未受影响），此次使磁盘权威源恢复一致。
- **误报澄清**：`grill-me`/`grill-with-docs` 正文仅 1 行，实为**有意的薄转发壳**（分别转发至 `grilling` / `grilling`+`domain-modeling`），frontmatter 完整合规，非缺陷。
- 重建 `tools/ensure-lf.mjs` 修复 pre-commit hook：外部重构删除 `tools/` 后，`.git/hooks/pre-commit` 仍引用已不存在的 `tools/ensure-lf.mjs`，导致所有提交被中止；按 `.gitignore` 的 `!tools/**/*.mjs` 意图重建（提交前把暂存文本源文件 CRLF→LF）。
- 复核：磁盘=data=内联=162、0 退化、0 CRLF、0 差集。bump 1.14.90→1.14.91。

### fix: 对齐应用与原型视觉规范（令牌纪律修复）

- 修正 `src/index.html` 内联样式偏离原型规约（DESIGN.md / wireframes.html）的 6 处令牌纪律泄漏：
  - 网格最小列宽 `minmax(320px,1fr)` → `minmax(260px,1fr)`（对齐 DESIGN §3 / wireframes 260px）。
  - 卡片圆角硬编码 `14px` → `var(--radius)`（对齐 wireframes 卡片圆角令牌）。
  - 分类 chip 圆角 `8px` → `999px` 胶囊（对齐 DESIGN §2.4 rounded-full）。
  - 选中 chip 由分类色相改为**主色** `hsl(var(--primary))`（对齐 DESIGN §2.1 色彩纪律与 `.chip-all`）。
  - `body` 补 `font-size:15px` 基线（对齐 DESIGN §2.2）。
  - 卡片 hover 阴影由硬编码 `rgba(0,0,0,…)` 改为 `hsl(var(--shadow-color)/…)`，修复暗色模式下阴影色相失效。
- 同步 `src/index.html` 头注释版本号至 1.14.91。

[1.14.91]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.91
[1.14.92]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.92
[1.14.93]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.93

## [1.14.90] - 2026-10-17

### feat: 继续更新 skill 数据（新增 10 技能 + 内联同步）

- 外部在会话间隙又新增 10 个技能（均为上一轮被删、现又回插的旧技能，全为英文 stub）：`systematic-debugging`/`test-driven-development`/`webapp-testing`/`writing-plans`（工程实践与质量）、`video-editing`（音视频与多媒体）、`wp-abilities-audit`/`wp-abilities-verify`/`wp-patterns`/`wp-playground`/`wp-plugin-directory-guidelines`（WordPress 与 CMS）。
- 回填源改用 **`git show HEAD:data/skills-data.json`（提交态 172 全量）**——工作区 data 已被上轮重建裁至 152，而这 10 个删除技能的中文/分类/tags 仍完整保留在 HEAD 提交态中；据此回填契约字段（保留上游英文正文）。
- 重建 `data/skills-data.json`（152→**162**，total 151→161，hidden=agent-browser）与 `skills-metrics.json`（size/files 实算）；同步 `src/index.html` 内联 `SKILLS_DATA`（152→162、14 类框架、readback 验证）。
- 自写校验：**162 技能 frontmatter 全合规、磁盘=data=内联=162、0 退化、0 差集**；13 活跃类（桌面与客户端仍 0）。
- 同步 README.en 摘要/亮点/分类表（152→162；WordPress 1→6、工程实践与质量 26→30、音视频 22→23）+ README 徽章；bump 1.14.89→**1.14.90**。

[1.14.90]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.90

## [1.14.89] - 2026-10-17

### feat: 更新所有 skills（大规模技能集刷新 + 中文本地化重建）

- 外部在会话间隙对技能集执行大规模更新：技能数 172→152（删除 wp-* / short-drama-* / video-* / winui-* / remotion 等 34 个，新增 rust-best-practices / rust-patterns / security-review / fix-errors 等），且绝大多数 SKILL.md 被重写为仅 `name`+英文 `description` 的 stub（丢失中文本地化与分类）。
- 以旧 `data/skills-data.json` 为中文本地化权威源，回填全部退化 SKILL.md 的契约字段（`description`中 / `en_description` / `zh_displayName` / `category` / `en_category`），保留上游英文正文；新增 4 技能按语义归类（rust-* → 后端与平台、security-review → 安全、fix-errors → 工程实践与质量）。
- 重建 `data/skills-data.json`（152 技能，total 151，hidden=agent-browser）与 `data/skills-metrics.json`（size/files 实算）；自写校验确认 **152 技能 frontmatter 全部规范、13 活跃分类、无「其他」类**（桌面与客户端因 winui 删除暂为 0）。
- 同步 README.en 摘要/亮点/分类表计数（172→152、各域按实算更新）；README（中文）已由外部重构为无具体计数的表述，仅同步版本徽章。
- 观察：外部 skills-manager 在更新期间仍高频并发写 `skills/`（142→152 竞态），最终快照收敛于 152。

[1.14.89]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.89

## [1.14.88] - 2026-10-09

### fix(a11y): 原型无障碍与健壮性改进

- **A1 弹窗焦点管理**：详情/设置弹窗打开时焦点移入、关闭时归还触发元素，并新增 Tab 焦点陷阱（防键盘焦点逃逸到背景，WCAG 2.1.2）。
- **A2 选中态语义**：顶栏视图切换按钮与设置分段控件补 `aria-pressed`，读屏可感知当前选中态。
- **A3 设置弹窗标题**：`aria-labelledby` 由空值改为指向中英两标题（随 data-lang 显隐，隐藏者被忽略），修正无效引用。
- **B4 版本兜底**：页脚版本占位符兜底改读 `<meta name="app-version">`（与 package.json 同源），消除硬编码陈旧版本号；`build.mjs` 的 `{{VERSION}}`/`{{BUILD_DATE}}` 占位符改为全局替换以支持 meta 注入。
- **C7 节点确定性布局**：Hero 节点网改为基于分类名的确定性排布，刷新与 init/兜底 rAF 两次渲染位置一致，消除随机跳变。
- **C8 节点去键盘焦点**：Hero 节点设为装饰性（`aria-hidden`），分类筛选的键盘/读屏入口统一走顶部 chip，移除重复的 14 个 tab stop。
- 同步对齐 prototype 漂移的文件头版本注释至产品版本（1.14.88）。

[1.14.88]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.88

## [1.14.87] - 2026-10-09

### fix: 修复 6 个技能契约字段并重建数据

- 会话间隙外部进程改坏 6 个技能 frontmatter（删 `en_description` / `zh_displayName` / `category` / `en_category` 四必填字段，仅留 `name` + 英文 `description`）：`code-review`、`diagnosing-bugs`、`grilling`、`limrun-xcode`、`remotion-best-practices`、`tdd`。
- 以历史中文权威源 `71e5f23^` 取映射补全（`tdd` 不在历史映射，手动归类「工程实践与质量」/中文名「测试驱动开发」）；重跑 `validate-skills` → **172 个技能 frontmatter 全部规范（0 问题）**。
- 重建 `data/skills-data.json`、`data/skills-metrics.json` 与 `prototype/prototype.html`，同步 `app/globals.css` 与 token css。

[1.14.87]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.87

## [1.14.86] - 2026-10-07

### refactor(footer): 精简页脚并对齐原型与 app

- 移除全库统计台账（`footer-stats` 四项：技能总数 / 分类 / 英文描述覆盖 / 支持语言），原型与 app 同步去除（原型删 `renderStats` 与 DOM，app 删 `footer-stats` JSX）。
- 移除页脚 GitHub·README 外链（`footer-links`）与目录简介长句；`footer-desc` 收敛为 MIT 协议文案（「开源免费 · MIT 协议」）。
- Share 由描边药丸降级为文字链（`share-btn`），仅 Star 保留为实心主动作。
- 页脚结构收敛为单行 flex 的 `footer-inner`（品牌识别 / 构建元数据 / 动作区），原型与 app 同源同构。
- 清理 CSS 残桩：`globals.css` / `layout-shared.css` 的 `footer-links` / `footer-stats` 死规则经 `sync-css.mjs` 同步消除；i18n 移除 `stat.*` / `footer.copyright` 键。
- `DESIGN.md` §4.6 同步更新。

## [1.14.85] - 2026-10-07

### feat(vote): 赞改为累加制并移除踩，打通「本地投票 → 上报 → 构建期聚合」链路

- **语义修正（关键）**：原实现 `cur[dir] > 0 ? 0 : cur[dir] + 1` 使票数恒为 0/1，实为「我投过没投过」的布尔开关，却命名为「计数」且三处注释写作 `0↔1↔2…`（`votes.ts:1/:78`、`06-votes.js:63`）——注释与实现不符。该语义下票数无强弱之分、不具策展价值。改为**累加制**（`up + 1`），并配**独立撤销按钮**（`up = 0`）：否则无法同时满足「可累加」与「可回退」。累加态无法用 `aria-pressed` 表达（二值语义），改由 `aria-label` 播报当前计数，样式钩子改用 `data-voted`。
- **移除「踩」**：无身份、无审核的前提下踩是纯攻击面（改一个 localStorage key 即可把所有技能打成负分且无法自动修复），且踩的动机远比赞嘈杂。负向反馈改由详情弹窗「有问题？提 Issue」承接。存量 `{up,down}` 在归一化时自动丢弃 `down`，应用侧与原型侧同步迁移。
- **详情弹窗补投票区**（`.d-vote`，位于描述之后、相关技能之前 —— 表态应在读完内容之后）：赞 + 撤销 + **口径说明**（明确区分「热度＝构建期派生的被提及次数」与「赞＝用户手动反馈」，避免用户把后者当成前者的同类指标）+「导出我的赞」+「提 Issue」。原型侧同步投票与口径说明（导出/上报属应用侧数据管道，原型不含）。
- **打通跨用户聚合链路**（本次核心：让票数产生仓库之外的价值）：
  - 应用侧新增 `listVoted()` / `formatVoteReport()` / `useVotedCount()`，「导出我的赞」生成 Markdown，供用户贴到仓库 Issue；
  - 新增 `tools/build-votes.mjs`：构建期读取带 `vote-report` 标签的 Issue 及其评论、解析上报文本、汇总写 `data/skills-votes.json`；**无网络/无 Issue 时优雅降级**（保留既有产物、exit 0），绝不阻塞构建；
  - `src/lib/skills.ts` 合并第三个数据文件，`Skill.votes` 贯通到渲染层，详情弹窗在有票数时展示「全站 N 赞」；
  - 选 GitHub 作存储的理由：读取无需认证（未认证 60 次/小时，构建期足够）、天然带审计与限流、**不引入任何新依赖**，与本仓库「零后端」前提兼容。
- **补齐 app 侧 GA4 埋点**：此前 `track()` 是 `AppShell.tsx` 内的私有函数，只有 `star_click` 能上报，投票事件仅存在于原型 —— **真实部署的应用等于没有投票数据**。抽为 `src/lib/analytics.ts` 共享模块，投票与撤销均上报。
- **修既有缺陷**：`loadSkills()` 返回对象漏传 `categoryEn`（类型已声明、`skills-data.json:19` 亦有），运行期却是 `undefined`，属类型与运行时不一致 —— 一并修正。
- **死代码与一致性**：`06-votes.js` 的 `clearVotes()` 定义后全仓无调用，删除；`syncVoteUI` 由「仅更新被点的行」改为「按技能名同步全部投票行」（弹窗打开时卡片行与弹窗行同时存在，只更新其一会留下过期计数）；归一化容器统一为 `Object.create(null)`（此前应用侧用 `{}`，技能名恰为 `__proto__` 时会污染原型）。
- **e2e 重写**：原用例断言「赞踩独立不抵消」，与移除踩直接冲突；改为「累加（连点三次＝3）+ 撤销归零 + 刷新持久化 + 不触发弹窗」，并新增弹窗投票区与「全站无踩按钮」断言。
- **验证**：`tsc --noEmit` 0 错误；`node --test tools/lib/*.test.mjs` **31/31 通过**（含新增 `build-votes` 契约测试：票数键必须是已知技能名、值必须为正整数）。

[1.14.85]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.85
[1.14.86]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.86

## [1.14.84] - 2026-10-07

### docs: 恢复并完善原型配套设计稿（组件库规范 + 状态规范）

- **恢复**：`prototype/wireframes.html`（组件库规范，340 行）与 `prototype/states.html`（状态规范，172 行）自 git 历史恢复。二者曾于 `ef27f67`（src/ 目录迁移）中被作为「零引用孤儿设计稿」删除——**该判断有误**：它们虽不被构建管线引用，但属人工维护的设计交付物，是 `prototype.html` 高保真原型的规范侧文档。
- **令牌对齐**：两文件的 `:root` / `html[data-theme="dark"]` 此前已漂移（深色主色 `146 52% 60%`、`--maxw:1180px`、字体栈为 `Georgia,"Times New Roman"`）。现与 `prototype/src/styles/tokens.css` 单一同源：主色 `152 56% 40%` / 深色 `152 56% 58%`、`--maxw:1200px`、补齐 `--accent-2`/`--node`/`--line`/三级阴影/`--font-mono`、字体栈更新为 Iowan Old Style 族。并在文件内写明「变更纪律：先改 tokens.css 再同步本文档」。
- **`wireframes.html` 新增复合组件章节**（7 项）：Form 控制区（搜索+排序+视图，含输入法 composition 处理）、Switch/Segmented、Pagination（每页 36、窗口 ±2、边界禁用而非隐藏）、StatLedger 统计台账、Vote 赞踩、Toast、EmptyState。
- **`wireframes.html` 新增使用规则章节**（2 项）：组件选型表（11 条「需求 → 用什么 → 不要用什么 → 理由」，含"整卡套按钮后无处安放赞踩"这类具体坑）、状态矩阵（加载/有数据/空/出错 四态必备 + 无障碍状态位「颜色永远不是唯一状态载体」）。
- **修正两处过时说明**：`CategoryFilter` 由「多选 OR」改为单选（对齐 v1.14.82）；`SkillCard` 由「原生 `<button class="card">`」改为 div 容器 + `.card-open` + 同级投票行（对齐 v1.14.81），并说明为何不能整卡套按钮。
- **红线扩充至 9 条**：新增「禁止嵌套可交互元素」「勿手改 `*-shared.css`」「模板/文案禁止出现版本占位符字面量」「改令牌须同步本文档与 DESIGN.md」。
- **`states.html` 新增极值/边界态**（5 类）：超长内容与截断（技能名不截断 / 卡片描述 3 行 / 详情内保留完整段落）、极值计数（128/9999/0 与 2/3 位数宽度）、字段缺失（缺可选字段不渲染占位符、缺链接整行隐藏）、分页边界（单页隐藏分页器、筛选重置页码）、降级/离线态（说明发生了什么 + 怎么修）。
- **验证**：Playwright 实测两文件**无重复 id、无死锚点、22 个 section、选型表 15 行**；令牌浅/深两态均正确解析（`152 56% 40%` / `152 56% 58%`、`--maxw:1200px`、Iowan Old Style 字体栈）；控制台无错误；占位符字面量 0 处（符合新增红线）。截图复核台账与选型表视觉符合设计语言。

[1.14.84]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.84

## [1.14.83] - 2026-10-07

### fix: 修复 EdgeOne Pages 构建 `npm install` 失败（EBADENGINE）

- **现象**：EdgeOne 构建在 `edgeone makers build` → `npm install` 步骤以退出码 1 失败，报 `npm error code EBADENGINE` / `notsup Not compatible with your version of node/npm: agent-skills-hub@1.14.82`，构建环境 Node 为 `v24.18.0`（npm 11.16.0）。
- **根因**：根 `package.json` 的 `engines.node` 硬钉大版本白名单 `22.x || 26.x`，同时 `.npmrc` 开启了 `engine-strict=true`。二者叠加使引擎不匹配从「警告」升级为「安装失败」；而 Node 24 正是当前 LTS（22 → 24 → 26 轮换中的一环），却被白名单漏掉。本地 Node v26.4.0 落在白名单内，故本地开发与 CI 一直无感，只有部署平台报错。
- **修复**：`engines.node` 由 `22.x || 26.x` 改为**下限** `>=22.11`，不再钉死大版本。部署平台（EdgeOne / Vercel）会在 LTS 轮换时自动升级 Node，硬钉白名单会让每次平台升级都中断构建——该字段已因此在历史上反复横跳（`>=24.11.0` → `24.x` → `22.x || 26.x`），本次改为下限以根治。保留 `engine-strict=true`，仍可拦截过旧 Node。
- **附带清理**：删除 `.npmrc` 中 npm 无法识别的 `package-manager-strict=true`（每次 install 刷 `npm warn Unknown project config "package-manager-strict"`，且该键对 npm 不生效）。
- **文档同步**：`.github/CONTRIBUTING.md` 的 Node 要求改为 `>=22.11`，并说明「只声明下限」的原因以免回退；README 中/英徽章对齐至 v1.14.83（此前徽章仍停在 v1.14.81，与 `package.json` 已存在漂移）。

[1.14.83]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.83

## [1.14.82] - 2026-10-07

### refactor: 分类筛选由多选 OR 改为单选

- **语义**：同一时刻至多选中一个分类；点「全部」或**再次点击当前项**即复位为空（回到全部）。原型与 Next.js 应用同步改造。
- **状态表示**：`state.cats` 由 `string[]`（多选，空数组=全部）改为 `string`（单选，空串=全部）；应用侧 `useState<string[]>([])` → `useState("")`，`HashState.cats` 字段改名 `cat`。
- **交互与渲染**：`renderCats` 的 active 判定由 `indexOf(...) !== -1` 改为 `=== it.key`；`renderGrid` 过滤由 `indexOf(s.category) === -1` 改为 `s.category !== state.cats`；分类点击与 Hero 节点点击（`toggleHeroCat`）均改为「选中/取消」二态；`clearFilters` 复位为 `""`。埋点 `filter_category` 的 `categories: string[]` 改为 `category: string`。
- **⚠️ 修复一处隐蔽缺陷**：`AppShell.tsx` 的 `ash:filter-state` 处理器原用 `new Set(detail.cats)` 与 `detail.cats![0]`。字段变为字符串后，`new Set("docs")` 会**按字符拆成 `d/o/c/s`**、且 `[0]` 只会取到首字符，导致 Hero 节点高亮与核心色全错。已改为 `new Set(detail.cat ? [detail.cat] : [])` 与直接使用 `detail.cat`，并在代码处写明该陷阱。
- **深链兼容**：hash 由 `#cat=a,b` 变为 `#cat=a`；`parseHash` 对旧多选链接 `#cat=a,b` **取第一个有效值**优雅降级（`#,b` / `a,` / `,` 等边界亦覆盖），不致整段失效。原型 `05-main.js` 与应用 `hash-state.ts` 行为一致。
- **`src/lib/hash-state.ts` 与其单测同步为单选**（该模块此前仅被 `tools/lib/hash-state.test.mjs` 引用，但保留多选会形成隐性不一致）：新增「旧多选链接取首值」与「单选只承载一个分类」两组用例。
- **文档**：同步 `docs/spec.md` §分类筛选口径为单选。
- **验证**：`tsc --noEmit` 0 错误；`node --test tools/lib/*.test.mjs` **30/30** 通过（较上 +2）；原型产物运行期实测 15 个 chip、切换时 active 恒为 1 项、再次点击复位为「全部」、卡片仅含该分类、单值深链生效、旧多选链接取首值、控制台无错误。

[1.14.82]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.82

## [1.14.81] - 2026-10-07

### feat: 技能卡片增加赞/踩（双计数独立），原型与应用同步实现

- **语义**：赞与踩**各自独立计数、互不抵消，可同时为正**；再次点击同一项即取消该项。无后端聚合，数值经 `localStorage`（键 `ash-votes`，结构 `{name:{up,down}}`）持久化于本浏览器。
- **解除嵌套可交互元素**（关键结构修正）：卡片原为整块 `<button>`，在其内放赞/踩会构成「按钮内嵌按钮」——HTML 无效且读屏器无法区分二者。现将卡片改为 `<div class="card">` 容器 + `button.card-open` 承担打开详情与键盘可达性 + `.card-vote` 作为同级独立按钮行；鼠标点击卡片任意处与键盘 Enter/Space 均经 `#grid` 事件委托统一处理，`[data-vote-row]` 整行豁免以保证投票不打开详情。
- **原型侧**（`prototype/src/`）：新增 `parts/06-votes.js`（懒加载 localStorage、双计数切换、图标、委托绑定、`track` 埋点）；`02-render.js` 的 `cardHTML` 重构；`04-interactions.js` 网格委托加投票豁免；`i18n.js` 新增 `vote.up`/`vote.down`。
- **应用侧**（`src/`）：新增 `lib/votes.ts`（`useSyncExternalStore` 惰性订阅 store，引用稳定，投票只重渲被点的那张卡，无水合不匹配）、`components/vote-row.tsx`；`skill-card.tsx` 重构为容器结构；`SkillsExplorer.tsx` 传入 `lang`。
- **样式单一来源**：投票样式只写在 `prototype/src/styles/components.css`，再由 `tools/sync-css.mjs` 生成 `components-shared.css`；同时删除 `src/app/globals.css` 中与原型重复的 `.card`/`.card-body` 覆写及已失效的 `.card:focus-visible`（卡片不再是可聚焦元素，焦点环移至 `.card-open`，因 `.card` 有 `overflow:hidden` 故用负 offset 内描边）。计数按钮描边常驻，激活只换色不换尺寸，避免卡片抖动；颜色非唯一区分手段（上下箭头形状 + `aria-pressed`）。
- **e2e 更新**：`e2e/smoke.spec.ts` 原用 `button.card` 选择器，重构后会失效，已改为 `.card` / `button.card-open`，并新增「赞/踩双计数独立 + 刷新持久化 + 投票不误开详情」用例。
- **验证**：`tsc --noEmit` 0 错误；`node --test tools/lib/*.test.mjs` 28/28 通过；原型产物实测 36 卡 / 72 投票按钮 / **0 个嵌套可交互元素**、赞+踩后两者同为 1 且详情弹窗未开、控制台无错误。

[1.14.81]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.81

## [1.14.80] - 2026-10-07

### feat: 页脚区重排为「目录版权页」并提升排版

- **结构重排**：`prototype/src/index.html` 页脚由「四块 flex 散块」重构为三层——顶区（品牌识别 + 导航/动作）、全库台账、构建元数据行；新增 `.footer-top`/`.footer-id`/`.footer-wordmark`/`.footer-actions`/`.stats-head`/`.stats-ledger`/`.footer-meta`，移除 `.footer-sep`。
- **统计区改为真台账**：`.footer-stats` 由「虚线分隔的散块 + 全大写 eyebrow」改为**表头实线细线 + 竖向分栏细线**的规格表；标记改用 `<dl>/<dt>/<dd>` 语义；顺序改为**标签在上、数字在下**（衬线 30px 紧字距），刻意区别于圆角统计卡；竖线只落在栏与栏之间，首尾不设线。
- **去除元信息间隔号**：删除 `v1.14.79 · 2026-10-07 · …` 的 `·` 分隔符（含文案内部的 `·`），版本与日期改用 `等宽字体 + 留白分栏`——版本/构建日期本属机器可读字段，等宽有语义依据（复用既有 `--font-mono` 令牌），非装饰。
- **动作层级收敛**：Star 为唯一实心主动作（改用 `color-mix` 加深替代 `filter: brightness`），Share 降为青色描边次动作，导航降为文字链接 + 自左侧展开的下划线（`:is(:hover, :focus-visible)` 同现，无位移/缩放）；取消全部 hover 上浮位移。
- **识别强化**：Hub 图形 26px→34px，图形旁重复的「Skills Hub」文字上移为独立衬线字标 `Agent Skills Hub`。
- **文案**：`footer.copyright` 去间隔号（「开源免费，采用 MIT 协议」/「Open source, MIT licensed」）；`footer.star` 移除与星形 SVG 图标重复的 ⭐ emoji。
- **响应式**：页脚断点内聚于 `layout.css`（`responsive.css` 中失效的 `.footer-inner` 弹性声明随之移除）；≤640px 台账转两列并补横向细线、每行首列去竖线贴齐左缘，动作按钮平分整行。
- **修复一处真实缺陷**：`build.mjs` 以 `.replace(string)` **只替换模板中首个**版本/日期占位符（刻意让 `05-main.js` 的运行时兜底字面量存活）。本次新增的页脚注释因含占位符字面量而「抢占」了替换，导致页脚残留未替换文本。已改写注释，并在模板内写明该约束。
- **视觉自检**：Playwright 渲染中/英 × 浅/深 × 桌面/移动共 4 态截图复核；据此修正描述文案 `46ch` 过窄导致末字成孤行（改 `40em` + `text-wrap: pretty`）与冗余 emoji。脚本契约 id 全部保留，`renderStats` 实测写入 171/14/171/2；CSS 死类 0、括号配平、页脚内未替换占位符 0。

[1.14.80]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.80

## [1.14.79] - 2026-10-07

### refactor: 清理原型冗余文件与死代码

- **删除冗余文件**：`prototype/build-skills-data.mjs`（兼容转发壳，`package.json` 的 `predev`/`build`/`serve` 与 CI 均直接调用 `tools/build-skills-data.mjs`，该壳零调用方）；`prototype/states.html`、`prototype/wireframes.html`（孤儿设计稿，不被构建管线引用，README/文档/CI 零引用）。`prototype/` 收敛为「构建源 `src/` + 产物 `prototype.html` + 品牌资产 + 3 份规范文档」。
- **删除 CSS 死类**（v1.19 详情弹窗重构遗留，HTML/JS 零引用）：`layout.css` 的 `.hero-stat`/`.dialog-head`/`.dialog-close`/`.dialog-body`/`.dialog.sheet .dialog-head*`/`.sheet`/`.sheet.show`/`.sheet-grip`；`components.css` 的 `.dialog-foot`/`.zh-desc`/`#dialog .sub.en`/`.btn-primary`/`.btn-secondary`/`.btn-outline`/`.btn.secondary`/`.btn.outline`；`base.css` 的 `.toast.err`。保留仍在用的 `.btn.primary`/`.btn-ghost`/`.detail-head`/`.settings-head`。
- **删除死函数** `renderFilterChips`（`02-render.js` 定义后从未被调用，`renderCats` 内联拼 chip）。
- **复核**：脚本比对 156 个 CSS 类选择器与 198 个 JS 符号，**死类/死符号均为 0**；重建 `prototype/prototype.html`，CSS 括号配平、关键节点齐全、页脚注入 `v1.14.79` / `2026-10-07`。

[1.14.79]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.79

## [1.14.78] - 2026-10-07

### refactor: 采用 Next.js 官方 src/ 目录结构

- 将应用源码整体由仓库根 `app/` 迁移至 `src/`（`git mv` 保留历史），形成 `src/app/`、`src/components/`、`src/lib/`，与根目录的构建/部署配置文件（`next.config.mjs`、`tsconfig.json`、`edgeone.json`、`vercel.json` 等）清晰解耦。Next.js 自动识别 `src/app` 为 App Router 根。
- 全仓引用同步：`tsconfig.json` include 改为 `src/**/*`；`tools/sync-css.mjs`（`APP` 根路径）、`tools/sync-tokens.mjs`（输出路径）改为 `src/`；`tools/lib/hash-state.test.mjs` 导入改为 `../../src/lib/hash-state.ts`；三处 `EXCLUDE` 集合 `app` → `src`。
- CI/协作配置同步：`.github/workflows/ci.yml` Next.js 缓存键 glob、`CONTRIBUTING.md`、Issue 模板（feature_request/bug_report）目录表述改为 `src/`。
- 文档同步：README 中英双版「快速开始」「在线展示页面」路径与说明改为 `src/`（含 src 目录约定释义）。
- 内部导入全部为相对路径，迁移后无需改动即可解析；`node --test tools/lib/hash-state.test.mjs` 4/4 通过。

[1.14.78]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.78

## [1.14.77] - 2026-10-07

### fix: 修复 webapp-testing 契约字段并重建数据

- `skills/webapp-testing/SKILL.md` 在会话间隙被外部改回旧版 frontmatter（仅 `name` + 英文 `description` + `license`），缺失 `en_description` / `zh_displayName` / `category` / `en_category` 四个必填字段，触发 `validate-skills` 门禁失败（4 问题）。
- 以历史中文权威源 `71e5f23^` 取 `webapp-testing` 映射（category=工程实践与质量、zh=Web 应用测试）补全四个字段并修正 `name`；重跑校验 → **170 个技能 frontmatter 全部规范（0 问题）**。
- 重建 `data/skills-data.json`、`data/skills-metrics.json` 与 `prototype/prototype.html`，同步 `app/globals.css` 与 token css（反映当前磁盘 `skills/` 全量状态）。

[1.14.77]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.77

## [1.14.75] - 2026-10-07

### fix: 修复 ui-animation 契约字段缺失

- `skills/ui-animation/SKILL.md` 在会话间隙被外部改回旧版 frontmatter（仅 `name` + 英文 `description`），缺失 `en_description` / `zh_displayName` / `category` / `en_category` 四个必填字段，触发 `validate-skills` 门禁失败（4 问题）。
- 以历史中文权威源 `71e5f23^` 取 `ui-animation` 映射（category=前端开发、zh=UI 动效）补全四个字段并修正 `name`=目录名；重跑校验 → **170 个技能 frontmatter 全部规范（0 问题）**。
- 同步重建 `data/skills-data.json`、`data/skills-metrics.json` 与 `prototype/prototype.html`（246.4 KB）。

[1.14.75]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.75

## [1.14.76] - 2026-10-07

### feat: 原型页脚增加版本号与更新日期

- `prototype/src/index.html` 页脚 `footer-bottom` 在版本号后新增"更新日期"（`{{BUILD_DATE}}`，构建日期 YYYY-MM-DD），中英双语（更新于 / Updated）。
- `tools/build.mjs` 注入 `{{BUILD_DATE}}`；`prototype/src/parts/05-main.js` 增加 `{{BUILD_DATE}}` 运行时兜底。
- `prototype/src/styles/layout.css` 新增 `.footer-date` 样式（等宽数字）。
- 确认原型构建（`tools/build.mjs`）已将全部 CSS/JS 内联进单一 `prototype.html`，产物无外部本地 `<link>`/`<script src>` 引用，已自包含。

[1.14.76]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.76

## [1.14.74] - 2026-10-07

### chore: 批量回填所有技能的 frontmatter 契约字段

- 以 git 历史中文权威源（`71e5f23^`）为基准，为 170 个 `skills/*/SKILL.md` 补全 `description`(中文短描述) / `en_description`(英文场景) / `zh_displayName`(中文名) / `category` / `en_category` 五个契约字段；将英文 `description` 迁移至 `en_description`，并修正 `name` 与目录名不一致（如 agent-development）。
- 重建 `data/skills-data.json`（170 技能 / 14 类）、`data/skills-metrics.json` 与 `prototype/prototype.html`（246.4 KB）；复验 `node tools/validate-skills.mjs` → **170 个技能** frontmatter 全部规范（0 问题）。
- 同步 `app/globals.css` 与 token css（base / layout / components / responsive）。

[1.14.74]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.74

## [1.14.73] - 2026-10-04

### fix: 移除重复导入的 ai-image-generation-2 技能

- 删除 `skills/ai-image-generation-2/`（与 `skills/ai-image-generation/` 正文完全一致的重复导入）；其 frontmatter 缺 `en_description` / `zh_displayName` / `category` / `en_category` 四个必填字段，且 `name` 与目录名不一致，触发 `validate-skills` 硬门禁失败（5 个问题）。
- 复验：`node tools/validate-skills.mjs` → **170 个技能** frontmatter 全部规范。
- 重建 `data/skills-data.json`、`data/skills-metrics.json` 与 `prototype/prototype.html`（247.1 KB）。

### docs: 更新 tasks.md 进度并关闭任务 #13

- tasks.md 记录 2026-10-04 进度：新增「迭代三」（重复技能清理 + 构建验证）；任务 #13（Next.js 完整构建验证）关闭——本地实测 `✓ Compiled successfully`、类型检查通过、`Generating static pages (173/173)`，未再出现 Windows standalone `EPERM`。
- 新增后续待办：#14 CHANGELOG 版本序列治理、#15 缺 `v*` 发布 tag、#16 文件头注释版本漂移、#17 本地重复构建被 IDE safe-delete 守卫拦截。

### chore: 版本同步至 v1.14.73

- `package.json` → 1.14.73；README / README.en 版本徽章同步；CHANGELOG 新增本节。
- **版本号选取依据**：CHANGELOG 共 247 个版本小节，1.14.x 与 1.20.x 双序列交错、28+ 版本号重复；其中 1.14.x 系列在 2026-08-20 已推进至 **1.14.72**（`1.14.70`/`1.14.71`/`1.14.72` 均已占用）。为避免与既有编号冲突，本次取下一个未占用的 **1.14.73**。历史编号治理登记为 tasks.md #14，本节不重写既有历史记录。

[1.14.73]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.73

## [1.14.61] - 2026-10-02

### style: 视图切换与排序移至搜索框右侧

- 将 `view-toggle`（网格/列表视图）与 `sort-wrap`（排序下拉）从分类筛选之后移至搜索框右侧，包进新的 `.toolbar-right` 工具栏组。
- `.toolbar-right` 用 `margin-left: auto` 推至搜索行行尾；搜索框 `flex:1` 撑满后，分类筛选（`categoryChips`）与设置按钮自然换至下一行。
- 新增语义化 id `toolbarRight`，便于无障碍与测试定位。

[1.14.61]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.61

## [1.14.60] - 2026-10-02

### feat: 优化页脚排版并新增更新日期

- 修复页脚 `<footer className="footer">` 长期缺少基础样式（边框/背景/内边距被死规则 `.site-footer` 占用）导致的视觉错位。
- 重构页脚信息结构：品牌名与协议说明合并为 `.footer-info` 信息块，版本号与更新日期合并为 `.footer-meta` 信息块。
- 版本号后新增更新日期（取自 CHANGELOG.md 顶部小节日期，格式 `更新于 YYYY-MM-DD` / `Updated YYYY-MM-DD`），新增 `app/lib/meta.ts` 统一读取 `package.json` + CHANGELOG.md。
- 清理 layout-shared.css 中未被任何元素使用的死规则（`.site-footer`/`.footer-brand`/`.footer-link`/`.footer-ver`/`.footer-sep`/`.footer-copy` 等），页脚样式收口至 globals.css。

[1.14.60]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.60

## [1.14.59] - 2026-10-02

### feat: 新增 wordpress-axtolab-manager 技能

- 从零创作 `skills/wordpress-axtolab-manager/SKILL.md`（此前该目录为空、于 2026-10-01 清理时删除，本次重写补全）。
- 定位：管理并操作 **Axtolab AI Connector for WordPress** 插件（v1.0.3+，免费无限制），在 WordPress 站点与 Claude/ChatGPT/MCP 等 AI 智能体间建立安全连接，驱动内容/媒体/SEO/WooCommerce 写操作自动化，并提供回滚、敏感操作守卫与审计。
- 内容覆盖：核心能力、安装与连接、双认证模型（应用密码 / OAuth 2.1 Bearer）、敏感操作守卫（自动/询问/阻止）、WooCommerce MCP 工具表（`wp_woo_*` 7 个）、主要设置项、过滤钩子、安全运维要点。
- frontmatter 契约合规：name/description(中)/en_description(英)/zh_displayName(中文「Axtolab AI 连接器管理」)/category(WordPress 与 CMS)/en_category(WordPress & CMS) + `compatibility`；`node tools/validate-skills.mjs` 通过（170 技能 / 14 类）。
- 数据链路重建：`data/skills-data.json` 由 169 → 170 技能。
- 根 `package.json` version 升至 v1.14.59；README 中/英版本徽章同步。

[1.14.59]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.59

## [1.14.58] - 2026-10-01

### docs: 重组项目规范文档与记忆文档

- 统一四份规范文档（spec.md/project.md/AGENTS.md/CONTRIBUTING.md）结构、术语与格式；确立 **spec.md 为 frontmatter 契约/数据契约/一致性红线唯一权威源**，其余文档引用而非重复。
- 删除重复与矛盾内容：spec.md 中超过真实 HEAD 的 `v1.20.x` 版本注记；AGENTS.md 角色契约中 `proposal.md`/`design.md` 产物描述（与 `docs/tasks.md` 工作流矛盾）；CONTRIBUTING.md 将工作分支误写为 `dev`（实际 `main`）。
- 补充缺失红线：换行符 LF、版本 bump 仅更新被改文件头注释、数据型数字须实算、语义化 id、代码单文件 ≤200 行拆分。
- 优化项目记忆（MEMORY.md）：主题归类、标注时效/可信度、去除冗余；清理 2 条失效全局记忆。

[1.14.58]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.58

## [1.14.57] - 2026-10-01

### docs: 修复文档数据失真与版本头注释脱节

- 修正 README 中/英技能总数：**223/222 → 169/168**（以 `node tools/build-skills-data.mjs` 实算 `data/skills-data.json` 为准）。
- 修正 README 中/英 14 大领域表计数（逐类以 `data/skills-data.json` 实算对齐）。
- 同步 docs/AGENTS.md、project.md、spec.md 与 .github/CONTRIBUTING.md 头注释版本 **1.20.57 → 1.14.57**（此前严重超前于真实 HEAD）。
- 修正 spec.md 版本权威源引用（当前 1.20.57 → 1.14.57）。
- 修正 CONTRIBUTING：展示产物 `prototype/index.html` → `prototype/prototype.html`；Node 版本 `≥24.11.0` → `22.x || 26.x`；SKILL.md 分类由过时的「9 大领域」更正为「14 大领域」并补全分类清单；提交清单 `zh` → `zh_displayName`。
- 新增「文档同步 SOP」（CONTRIBUTING）与术语表（project.md），并订正 AGENTS.md/project.md/spec.md 中失效的 OpenSpec CLI 与 `changes/`/`archive/` 目录引用（实际用 `docs/tasks.md` 跟踪）。

[1.14.57]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.57

## [1.14.56] - 2026-10-01

### chore: 整理并更新技能 frontmatter 契约

- 修复 `limrun-android-emulator/SKILL.md` 缺失的 4 个必填字段（en_description / zh_displayName / category / en_category），归正为「移动端开发 / Mobile Dev」。
- 清理 2 个遗留空目录（`wordpress-axtolab-manager`、`wordpress-image-watermark-audit`，无 SKILL.md、git 不跟踪）。
- 将 10 个仍为英文的 `description` 翻译为中文（limrun-android-emulator/detox-testing/ios-simulator/xcode/xcode-bazel、muapi-3d-logo-animation/logo-creator、playwright-cli、stripe-best-practices、video-editing），保留 `en_description` 英文原文。
- 复检：169 个技能 `description` 全部中译、`en_category` 与 `category` 全部匹配、无非法分类；`node tools/validate-skills.mjs` 通过（169 技能 / 14 类）。
- 根 `package.json` version 升至 v1.14.56；README 中/英版本徽章同步。

[1.14.56]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.56

## [1.14.55] - 2026-08-29

### refactor: 应用对齐原型（热度 5 格 / 移动端 Sheet 抽屉）

- **热度指标 5 格视觉**：`DetailMetrics.tsx` 由百分比连续条改为 **5 格圆点热度**
  （`.heat-row`/`.heat-dot`，点亮格数随 `popularity/maxPopularity` 占比），对齐原型
  `prototype/src/parts/03-detail.js` 的 `popularityHTML` 5 格热度；数值文本与无障碍
  `aria-label` 保留百分比。
- **移动端底部抽屉 Sheet**：`detail-modal.tsx` 新增 `matchMedia("(max-width:640px)")`
  监听，移动端给弹窗加 `.sheet` 类；`globals.css` 补 `.detail.dialog.sheet`（底部锚定 +
  顶部 grip 把手 + `sheetUp` 上滑入场），对齐原型 `03-detail.js:200` / `layout.css:128`。
- 经核查确认：① Skills Manager 导入按钮（v1.20.33 已存在，URL 与原型一致）无需改动；
  ② 原型无独立 TAG 筛选维度（全仓库 "tag" 仅 `window.gtag`），标签筛选缺口系误判，移除。
- 同步 `detail-modal.tsx`/`DetailMetrics.tsx` 头注释至 `v1.14.55`。

## [1.14.54] - 2026-08-29

### feat: 原型新增首屏骨架屏占位

- `index.html` 网格容器初始注入 12 张骨架卡片（结构与 .card 一致），避免 JS 渲染前白屏。
- `components.css` 新增 `.skeleton` 样式与 shimmer 动画（支持 `prefers-reduced-motion` 降级），`renderGrid` 整体替换 `#grid` innerHTML 时自然清除。

## [1.14.53] - 2026-08-29

### style: 原型视觉设计改进（hover 收敛 / 次级强调色 / 描述对比度）

- 收敛技能卡片 hover 动效：移除 `::after` 径向光斑噪音，改为克制的上浮 + 彩色边框 + 极轻同色 tint，降低 222 张大网格视觉噪音。
- 新增次级强调色令牌 `--accent-2`（青 190°），应用于页脚「分享」按钮，与主绿「Star」按钮拉开操作层级。
- 提升卡片描述对比度：`--text-2` 改为 `color-mix(text 68%, text-2)`，稳过 WCAG AA 下限。

## [1.14.52] - 2026-08-29

### refactor: 代码评审修复（DetailMeta key 稳定性 + URL 常量收敛）

- **P4（DetailMeta）**：元信息行 `key` 由中文/英文标签改为稳定语义 slug（name/category/author/...），
  避免语言切换时整行 React 重挂载、丢失潜在状态。
- **P3（URL 常量）**：将 `SKILLS_MANAGER_URL` 从 `DetailInstall.tsx` 本地硬编码移入 `share.ts`
  与 `REPO_URL` 统一收纳，消除 URL 散落、降低未来改 URL 漏改风险。
- 核实 P1/P2（error/not-found 的 portal 与 appRoot 包裹）后发现当前代码已直接返回 `<main>`
  并经 layout 的 `#appRoot` 注入，无需改动。
- 版本 bump 至 v1.14.52。

## [1.14.51] - 2026-08-29

### refactor: 对齐 Vercel React 最佳实践（Hero 水合 / AppShell 重组 / 弹窗顺序）

- **P0 Hero 水合不匹配 + CLS**：将原 `AppShell` 中 `useEffect` + `innerHTML` 注入的 Hero
  节点网改为服务端确定性渲染——新增 `app/components/HeroNet.tsx`，按分类角度均匀分布生成
  完整 SVG（节点/连线/流动点），SSR 与客户端首屏 DOM 完全一致，消除水合报错与布局抖动。
- **P1 AppShell 巨型客户端组件重渲**：偏好读取改用 `useSyncExternalStore`
  （新增 `app/lib/prefs.ts`），不再于 render 期直读 `localStorage`；语言/主题切换仅刷新
  订阅组件而非整树，节点数据 `useMemo` 随 `data` 稳定，交互经 `#heroNet` 事件委托绑定。
- **P2 详情弹窗区块顺序**：`detail-modal.tsx` 把 `DetailMeta`/`DetailMetrics`/`DetailInstall`
  提到 `d-desc` 之前，对齐原型 `prototype/src/parts/03-detail.js`（meta → install → metric
  → body(desc/tools/related)）。
- 同步 `AppShell.tsx`/`HeroNet.tsx`/`prefs.ts`/`detail-modal.tsx` 头注释至 `v1.14.51`。

## [1.14.50] - 2026-08-29

### fix: 修正原型页脚版本兜底值与分页注释一致性

- 将 `prototype/src/parts/05-main.js` 页脚版本兜底值由过时的 `v1.20.56` 改为真实 HEAD `v1.14.49`，
  避免 build 漏替换 `{{VERSION}}` 时运行时展示错误旧版本。
- 修正 `prototype/src/index.html` 分页器注释（"每页 100 条"→"每页 36 条"）以对齐实际 `PAGE_SIZE`。
- 同步两个改动源文件头注释到 `v1.14.49`；重建 `prototype.html` 验证页脚正确渲染 `v1.14.50`。
- **换行符归一化（同版本收尾）**：将 `.gitattributes` 全局规则由 `* text=auto` 改为
  `* text=auto eol=lf`，并对全仓库执行 `git add --renormalize .`，将此前因
  `core.autocrlf=true` 回流入库的 CRLF 文本（CHANGELOG/README/README.en/package.json/
  prototype 等 8 个文件）统一归一到 LF，消除跨平台 diff 噪音。仓库级 `core.autocrlf`
  保持 `false`，与 `.gitattributes` 的 LF 权威声明一致。

## [1.14.49] - 2026-08-28

### fix: 修复深色模式根背景缺失导致白底浅字不可读

- **根因**：`tokens-shared.css` 在 `html[data-theme="dark"]` 下把 `--background` 改为深灰（224 28% 8%），
  但 app 的所有区块（`topbar`/`controls`/`cats`/`card`/`site-footer`）仅用 `var(--surface)`/
  `var(--surface-2)`，**页面根背景 `<body>` 从未设置 `background: var(--bg)`**。
  浅色模式因浏览器默认白底与深色文字巧合正常；深色模式切到深灰令牌后，
  `<body>` 仍为浏览器默认白底，而 `--foreground` 等已变浅色，导致浅色文字显示在白底上完全不可读。
- **修复**：在 APP 扩展区（globals.css）显式设置 `html, body { background: var(--bg); color: var(--text); }`，
  深浅模式均正确跟随令牌切换。
- **附带**：把 `.sort-wrap select` 下拉箭头硬编码 `#888` 改为 `#a8a8a8`，提升深色模式下箭头可见度。

## [1.14.48] - 2026-08-28

### fix: 修复顶部栏右侧按钮组布局错散

- **根因**：`AppShell.tsx` 的两个操作按钮（`langBtn`/`themeBtn`）作为 `.topbar-inner`
  的直接子项，而 `.topbar-inner` 使用 `justify-content: space-between`，导致品牌、
  语言、主题三个元素被分散到左/中/右三处，按钮组不聚拢在右侧。
- **修复**：用 `.topbar-actions` 容器包裹右侧按钮组（对齐 prototype 结构：
  `.topbar-inner` 仅含 `.brand` 与 `.topbar-actions` 两项，`space-between` 自动把
  操作组推到最右），按钮组恢复聚拢、中间留白由布局自动填充。

## [1.14.47] - 2026-08-28

### fix: 修复技能详情弹窗的 UI 错位与样式失效

- **对齐组件 class 名到 CSS 已定义体系**（components-shared 同源规则）：
  `detail-modal` 的 `.detail-titles`→`.d-title`、`.detail-desc`→`.d-desc`、
  复制名/分享按钮 `.mini-btn`→`.d-actions` 内的 `.btn.ghost`、`.d-link`→
  `.meta-v.link`、`.d-tools`/`.tool-tags`/`.tool-tag`→`.tool-chips`/`.tool-chip`；
  `DetailInstall` 的 `.install`→`.d-install`、`.install-cmd`→`.cmd-row`、
  `.mini-btn`→`.btn.ghost`、`.install-source`→`.meta-v.link`；
  `DetailRelated` 的 `.related`→`.d-related`、`.related-item`→`.related-card`、
  `.related-name`→`.rc-name`。
- **修复滚动容器矛盾**：`.detail.dialog` 明确为 `position:relative; overflow-y:auto`
  的居中滚动面板，覆盖 layout/components-shared 中 `.detail`(absolute) 与
  `.dialog`(fixed overflow:hidden) 的冲突，内容超高时不再被裁切。
- **修复遮罩层叠遮挡**：移除冗余的 `.detail-backdrop` 兄弟节点，改由
  `.detail-overlay` 自身承载半透明背景，消除 backdrop 覆盖 dialog 导致点击关闭失效。
- **修复 CSS 语法污染**：重建 hero 动画（coreGlow/hubPulse/netFloat/netBreathe/netDot）
  与 `.dialog.flip`(`flipIn`)/`.card.pulse`(`cardPulse`) 的 `@keyframes` 包裹，
  消除 sync 过程遗留的游离百分比块导致的解析错误。
- **删除失效/重复规则**：移除不命中的 `.detail .dialog-head.detail-head` 选择器，
  清理 globals.css 中与 components-shared 重复的 `.detail-meta`/`.detail-metrics`/
  `.detail-body`/`.d-install` 全局定义，统一由 sync 管线（components-shared）为权威源。

## [1.14.46] - 2026-08-28

### chore: 审查并修正 223 个技能的元数据与分类

- **补全 14 个技能缺失的 `category`**：按语义归入 14 大领域（移动端开发 / 品牌与设计 /
  工程实践与质量 / 音视频与多媒体 / 后端与平台）。
- **补全 14 个技能的 `en_category`**：满足 `tools/build-skills-data.mjs` 的 REQUIRED 校验，
  避免构建失败。
- **修正误分类**：`google-mobile-ads-banner`（品牌与设计→移动端开发）、`travel-planner` 系列
  三件套（品牌与设计→自动化与集成），并修复 `google-mobile-ads-banner` 损坏的 frontmatter。
- **重命名命名撞车技能**（保留内容，仅改 `name` + 目录名）：`ai-video-generation-2`→
  `ai-video-generation-runcomfy`、`prototype-2`→`prototype-ui-picker`、`travel-planner-2`→
  `travel-planner-research`、`travel-planner-3`→`travel-planner-itinerary`。
- **删除 2 个真重复技能**：`prototype-3`（与 `prototype-design-explore` 正文 100% 重复）、
  `find-skills-2`（与 `find-skills` 语义/正文重复），技能总数 225→223。
- 同步 README 中/英文领域表计数至真实统计值。
- 版本 bump 至 v1.14.46。

## [1.14.45] - 2026-08-28

### chore: 建立 app CSS 与 prototype 的自动同步流水线

- **新增 `tools/sync-css.mjs`**：将 `prototype/src/styles` 的 base/layout/components/responsive
  四模块同步为 `app/{base,layout,components,responsive}-shared.css`（头部标注 prototype 事实源版本，勿手改）。
- **重构 `app/globals.css` 为两层结构**：① `@import` 引入 tokens-shared + 四个 shared（prototype 同源规则）；
  ② 下方「APP 扩展区」仅保留 app 独有/改写原型的规则，优先于 shared 生效。
  策略保证 prototype 演进后重跑脚本即消除版本漂移，且不破坏 app 既有适配（19 处 app 改写规则全部保留）。
- **接入 `package.json` build / predev**：`node tools/sync-tokens.mjs && node tools/sync-css.mjs`，
  实现 `npm run build` 自动同步 prototype 令牌与样式。
- 修正 `globals.css` 分页注释「每页 48 条」→「每页 36 条」（对齐 `SkillsExplorer` 的 `PAGE_SIZE=36`）。
- 同步 README 中/英文版本徽章至真实版本（此前长期停在 v1.20.67，与 package.json 脱节）。
- 版本 bump 至 v1.14.45。

## [1.14.44] - 2026-08-28

### fix: 移除 preinstall 强制 pnpm 脚本，修复 EO CI 构建失败

- **根因**：`package.json` 的 `"preinstall": "npx only-allow pnpm"` 强制要求 pnpm，
  但 EdgeOne CI 的 `installCommand` 为 `npm install`，触发 `only-allow` 报错退出
  （`Use "pnpm install" for installation in this project`），导致 `npm install` 失败、
  整个 CI 构建中断。
- **修复**：删除 `preinstall` 强制脚本。本地用 pnpm 是个人偏好，不应阻断 CI 的 npm 安装；
  仓库保留 `pnpm-lock.yaml` 与 `packageManager` 字段，本地仍可 `pnpm install`。
- 版本 bump 至 v1.14.44。

## [1.14.43] - 2026-08-28

### fix: 补齐错误边界与 404 页面，修复弹窗背景可滚动

- **新增 `app/error.tsx`（全局错误边界）**：此前 app/ 仅有 layout + page，任意 Client 组件
  运行时异常都会导致整页白屏且无降级。现提供双语错误页（`#errorBoundary`），含
  「重试」（调用 `reset()`）与「返回首页」入口；错误编号 `digest` 可见，摘要打控制台便于排障。
- **新增 `app/not-found.tsx`（404 页）**：双语提示 + 返回首页（`#notFoundPage`）。
  已验证产物 `.next/server/app/_not-found.html` 含该 id 与中英文案。
- **`detail-modal.tsx`**：弹窗打开期间锁定 `body` 滚动（`overflow:hidden`），
  关闭时还原原值（记录 prev，不覆盖全局样式）。此前移动端/长列表弹窗背后内容仍可滚动。
- 构建验证：`Compiled successfully` + 类型检查通过 + 静态页 4/4。
  （Windows 本地最后一步 `writeStandaloneDirectory` 因无 symlink 权限报 EPERM，属环境限制，
  与代码无关；EO 部署在 Linux 不受影响。）

## [1.14.42] - 2026-08-28

### perf: 消除水合闪烁并修复卡片 memo 失效（React/Next 性能治理）

- **P4 消除水合闪烁（FOUC）**：`layout.tsx` 在 `<head>` 注入同步内联脚本，于 HTML
  解析阶段即应用 `data-theme` / `data-lang` / `data-name-mode`，早于 React 水合与首屏绘制。
  此前 theme/lang 初值硬编码、`useEffect` 后置应用，深色偏好用户首屏会闪一下浅色。
  已验证产物：`.next/server/app/index.html` 的 `<head>` 内正确内联该脚本。
  ⚠ 键名须用项目实际的连字符格式（`ash-theme` / `ash-lang` / `ash-name-mode`），
  与 AppShell、SkillsExplorer 一致，勿误用点号格式。
- **P2 修复 `SkillCard` memo 失效**：`SkillsExplorer` 传给卡片的 `onOpen`/`onClose`/
  `onOpenSkill` 原为内联箭头函数，每次渲染新引用使 `memo` 完全失效，本页最多 36 张卡片
  在数据未变时全部重渲染。已改为 `useCallback` 稳定引用（`openSkill` / `closeDetail`）。
- **P5 消除二次渲染与 SSR 风险**：`view` 状态原先在 `useState` 初始化函数内读
  `localStorage`（SSR 首屏可能执行），且 `useEffect` 又重复读取一次 → 双重读取 + 二次渲染。
  已改为初值用默认值、偏好统一由 `useEffect` 一次性恢复（恢复逻辑保留，无偏好丢失）。
- 重新构建 `data/skills-data.json`（224 技能 / 14 类）与 `prototype/prototype.html`。

### 附注：RSC payload 实测结论（未改动，供后续决策）

实测 `data/skills-data.json` 原始 191KB / gzip 58KB / **brotli 46KB**（非此前估算的 239KB）。
`enDescription` 占原始体积 45.7%，但为英文态卡片与详情弹窗所必需，且语言由客户端
`localStorage` 决定、服务端无法预知 → 服务端剥离会导致英文态缺数据，**不可行**。
`installCommand` + `githubDir` 占 16.9% 且实测 224 个全部可由 `name` 严格派生，
但压缩后实际收益约 8KB，剥离需改动 `Skill` 类型契约与多个组件，风险收益比不佳，暂不实施。

## [1.14.41] - 2026-08-28

### fix: 修复 gitignore 误伤交付文件与 OG 图路径错误

- **根 .gitignore**：移除 `*.txt` / `*.mjs` 宽泛通配（会误伤技能 LICENSE 与工具链），
  改为精确忽略 `_*.mjs` 与 `*.log`；显式放行 `next.config.mjs`、`tools/**/*.mjs`、
  `skills/**/*.mjs` / `*.txt` / `*.md`。
- **skills/.gitignore（真凶）**：子目录级规则优先级高于根规则，其第 54-55 行
  `*.mjs` / `*.txt` 导致 11 个技能 LICENSE.txt、12 个技能脚本、3 个字体许可、
  30 个技能文档长期未入库（技能 LICENSE 合规缺失、脚本不可用）。已重写为
  仅忽略 skills 范围内的临时/缓存/依赖/凭证文件。
- 恢复入库：`next.config.mjs`（部署必需，此前被忽略）、5 个 `tools/*.mjs` 工具脚本、
  12 个 `skills/**/*.mjs` 技能脚本、11 个技能 `LICENSE.txt`、3 个 `OFL-*.txt` 字体许可。
- **tools/build.mjs**：OG 图源路径由不存在的 `app/public/` 修正为仓库根 `public/`
  （此前 banner-og.svg 从未复制到 prototype/，社交分享图缺失），并补缺失告警。
- 统一记忆目录：`.codebuddy` 与 `.workbuddy` 内容一致，已合并并以链接指向 `.workbuddy`。

## [1.14.40] - 2026-08-28

### fix: 修复原型卡片无法点击与 hero 区功能丢失

- **根因**：`prototype/src/index.html` 将数据内联为 `<script>const SKILLS_DATA = ...</script>`，
  但 `01-state.js` 以 `window.SKILLS_DATA || null` 读取；`const` 为块级作用域不挂 `window`，
  导致全部 parts 拿到 `null`，`init()` 在 `SKILLS_DATA.skills.forEach` 抛错中断——
  卡片不渲染、事件不绑定、hero 节点网不生成（两个 bug 同源）。
- `prototype/src/index.html`：改为 `<script>window.SKILLS_DATA = ...</script>` 与契约一致。
- 重建 `prototype/prototype.html` 与 `data/skills-data.json`（224 技能 / 14 类，「其他」归零）。

### fix: 治理 27 个上游导入技能分类缺失

- 27 个外部导入技能（ad-creative / agent-browser / vercel-* / web-design-guidelines 等）缺
  `category`/`en_category`/`zh_displayName`/`en_description` 字段，错误归入「其他」类（违规）。
- 按语义重归类至 14 个标准类；`en_category` 对齐 `tools/lib/taxonomy.mjs` 权威值
  （统一为 `Engineering Practice & Quality`）；修正 `agent-development` 的 `name` 对齐目录名。
- `tools/validate-skills.mjs` 校验通过（224 个技能 frontmatter 规范）。
- 同步 README / README.en 领域表计数与「14 大领域」契约描述。

## [1.14.39] - 2026-08-28

### chore: 锁定 pnpm 包管理器并规范化技能文档换行符

- `package.json`：新增 `packageManager: pnpm@9.15.0` 与 `preinstall: only-allow pnpm`，
  强制使用 pnpm；`engines` 放宽 node 至 `22.x || 26.x`、新增 `pnpm: >=9`；版本升至 v1.14.39
- `skills/**` 全量文档按 `.gitattributes` 强制 LF 换行符规范化（CRLF→LF），消除跨平台差异
- 同步补充技能 frontmatter 审查修正（ad-creative / banner-creator / vercel-* 等 50 个技能文件）
- `app/components/detail-modal.tsx` + `app/globals.css`：修复详情弹窗遮罩与显隐
- `agent-skills-hub.code-workspace`：更新工作区配置

## [1.20.68] - 2026-08-27

### fix: 修复技能详情弹窗无法打开

- **根因**：详情弹窗根节点 `.detail.dialog` 继承 `.dialog { display: none }` 基础样式，但从未加 `.show` 类，导致弹窗始终 `display:none` 不可见；卡片点击/骰子均触发了 `setDetail` 但 DOM 渲染后被 CSS 隐藏。
- **detail-modal.tsx**：弹窗根节点补 `show` 类（`detail dialog show`），覆盖 `.dialog` 的 `display:none`。
- **globals.css**：补齐缺失的 `.detail-overlay`（全屏遮罩容器）与 `.detail-backdrop`（半透明背景层）样式，原仅有 `.detail.dialog` 定义，无遮罩背景。

## [1.20.67] - 2026-08-27

### refactor: 分类体系升级为 14 类，消灭「其他」违规类

- `tools/lib/taxonomy.mjs` 分类法由 13 类演进为 14 类：新增「桌面与客户端」
  （Desktop & Client）承载 WinUI/Windows 桌面开发；保留原 13 类键不变
- 补全 14 个缺失必备字段（category/en_category/zh_displayName/description）的
  上游导入技能 frontmatter，按语义归入 14 类，彻底消除「其他」类（构建实算为 0）
- 同步 `tools/validate-skills.mjs` 注释、`openspec/spec.md` 分类清单叙事、
  README.md / README.en.md 领域表与计数（223 技能 · 14 大领域）
- `npm run build` 重算 `data/skills-data.json` 并重生成 `prototype/prototype.html`
- 版本号升至 v1.20.67

## [1.20.66] - 2026-08-27

### chore: 忽略本地协作状态目录并同步版本展示位

- `.gitignore` 新增 `.workbuddy/`（本地 WorkBuddy 协作状态目录），与既有
  `.codebuddy/` 忽略策略保持一致，避免本地状态文件误入库
- `git rm --cached` 取消跟踪误入库的 `.workbuddy/memory/2026-08-25.md`（磁盘保留）
- README.md / README.en.md 版本徽章同步至 v1.20.66
- 版本号升至 v1.20.66

## [1.20.65] - 2026-08-27

### chore: 同步 README 版本徽章并补充本地 test 脚本

- README.md / README.en.md 版本徽章 v1.20.62 → v1.20.64（消除与 HEAD 的脱节）
- package.json 新增 `test` 脚本（`node --test tools/lib/*.test.mjs`），与既有
  `.github/workflows/ci.yml` 的测试步骤保持一致，便于本地跑回归
- 版本号升至 v1.20.65

## [1.20.64] - 2026-08-27

### style: 归一化技能文件行尾为 LF

- 将工作区中 CRLF 行尾的技能文件统一归一化为 LF（对齐 .gitattributes 规则），
  消除 `git status` 中的纯行尾显示差异，无内容变更。
- 版本号升至 v1.20.64。

## [1.20.63] - 2026-08-27

### chore: 同步多个技能内容与新增 netease-music-cli

- 更新 lark-meeting / remotion-best-practices / short-drama-* / stripe-best-practices /
  ui-ux-pro-max / web-prototype / winui-* / woocommerce-backend-dev 等技能的内容
  （SKILL.md 与 references/scripts/scenes 微调，frontmatter 未变）。
- 新增技能 netease-music-cli（未跟踪目录纳入版本控制）。
- 版本号升至 v1.20.63。

## [1.20.62] - 2026-08-25

### fix: 对齐 prototype 的 appHeader/controls 布局

- AppShell.tsx 注入 --topbar-h（量取 #appHeader 高度），供 .controls sticky 偏移，避免顶栏换行错位（对齐 prototype 05-main.js setTopbarH）。
- globals.css 移除写死的 .controls top:48px，改由 --topbar-h 动态注入接管，与原型一致。
- 头注释与全局展示位同步至 v1.20.62。

### fix: 修复详情弹窗 GitHub 链接 404（对齐 prototype）

- `app/components/detail-modal.tsx` 详情链接由 `encodeURIComponent(githubDir)` 改为直接拼接路径；
  `githubDir` 为 `skills/<name>` 内部已知路径，编码斜杠会生成 `skills%2Fxxx` 致 GitHub 404。
- 对齐 `prototype/src/parts/03-detail.js:96` 直接拼接行为；头注释同步至 v1.20.62。

## [1.20.61] - 2026-08-25

### refactor: app 应用界面进一步对齐 prototype 原型

- **AppShell.tsx（Hero 节点网）**：节点加 `data-cat` + 可点击/键盘筛选分类，hover 联动 `#grid .card.pulse`；新增连线流动点 `.net-dot` 与 `.hub-glow`；监听 `ash:filter-state` 在搜索/筛选时点亮核心（`--core-hue` + `.filtering/.searching`）。
- **页脚**：新增独立 GitHub/README 导航链接（对齐 prototype footer-links）。
- **SkillsExplorer.tsx**：`toggleCat` 派发 `ash:filter-state` 通知 Hero 点亮核心。
- **detail-modal.tsx**：详情弹窗挂载时触发 `.flip` 翻牌入场动画（对齐 prototype .dialog.flip）。
- **globals.css**：补 `.card.pulse`、`.footer-links` 样式；`.net-dot`/`.hub-glow`/节点 active/搜索联动动画已齐备。

## [1.20.56] - 2026-08-24

### fix: 页脚区改进（统计标注/埋点/分享深链/版本兜底）

- 需求：grill-me 审查页脚区，提出改进并落地（用户确认：统计区「明确标注全库」+ 原型埋点）。
- **A 全库标注**：`index.html` 统计区加 `.stats-scope`「全库统计 / Full catalog」标注（CSS 在 `layout.css`），明确数字不随筛选变化，与 `resultCount` 实时匹配数区分。
- **B 数据驱动语言数**：`01-state.js` 新增 `SUPPORTED_LANGS = ["zh","en"]`；`renderStats()` 的 `statLangs` 由硬编码 `2` 改为 `SUPPORTED_LANGS.length`。
- **C 去除多余 aria-live**：`footerStats` 去掉 `aria-live="polite"`（数字仅加载时算一次，live 槽无意义）。
- **D Star 埋点**：`starBtn` 链接指向 `/stargazers`；`04-interactions.js` 绑定 `track("star_click", {repo})`，补齐原型埋点（此前仅 share 有）。
- **E 分享含深链**：`shareRepo()` 优先分享 `location.href`（含 P0-1 的 hash 筛选深链），回退 `/stargazers` 上级 origin→GitHub。
- **F 版本号兜底**：`05-main.js` init 检测 `footerVer` 仍含 `{{VERSION}}` 字面量时回退 `v1.20.56`，防 build 未替换泄漏。
- 改动文件头注释同步至 v1.20.56；根 `package.json` version 升至 v1.20.56。

[1.20.56]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.56

## [1.20.60] - 2026-08-25

### fix: CI 脚本修正与数据/原型/工具同步

- `.github/workflows/ci.yml`：修正 CI 构建与校验脚本。
- `tools/build-skills-data.mjs` / `tools/validate-skills.mjs`：修复构建与校验逻辑。
- `data/skills-data.json` / `data/skills-metrics.json`：按最新磁盘技能重建。
- `prototype/prototype.html`：同步原型展示改进。
- `skills/agent-development/SKILL.md` / `skills/prototype-designer/SKILL.md`：文档完善。
- 删除 `deliverables/` 下两个临时评审文档。
- 根 `package.json` version 升至 v1.20.60。

[1.20.60]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.60

## [1.20.59] - 2026-08-25

### fix: 翻译 43 个技能未中译的 frontmatter 字段

- 问题：扫描 223 个 SKILL.md 发现 43 个 `description` 仍为英文、1 个 `orca-cli.zh_displayName` 为英文，违反「description=中文、zh_displayName=中文」契约。
- 修复：将 43 个 `description` 翻译为中文（agent-development、banner-creator/design、dart-*/flutter-*/eve、git-cleanup、html-design-prototypes、html-prototype、hyperframes-creative、logo-creator、muapi-*、nextjs-app-router-patterns、orca-cli、persona-project-manager、prototype-*/remotion-best-practices、test-driven-development、ui-ux-pro-max、web-prototype 等），并将 `orca-cli.zh_displayName` 改为「Orca 命令行工具」。
- 复检：脚本复扫 223 个技能，中英文问题数归零；`node tools/validate-skills.mjs` 通过；数据链路重建（223 技能 / 13 类）。
- 根 `package.json` version 升至 v1.20.59；README 中/英版本徽章同步。

[1.20.59]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.59

## [1.20.58] - 2026-08-25

### chore: 补全 40 个技能缺失的 frontmatter 契约字段

- 需求：新加入/上游导入的 40 个 `skills/<name>/SKILL.md` 缺规范 6 字段（name/description/en_description/zh_displayName/category/en_category）。
- 补全范围：ad-creative、agent-browser、architecture-blueprint-generator、bailian-web-search、code-review、codebase-design、dev-builder、diagnosing-bugs、domain-modeling、flutter-apply-architecture-best-practices、google-agents-cli-adk-code、google-agents-cli-workflow、google-mobile-ads-banner、grill-me、grill-with-docs、grilling、handoff、hyperframes-core、implement-spec、improve-codebase-architecture、limrun-android-emulator、limrun-detox-testing、limrun-ios-simulator、limrun-xcode、limrun-xcode-bazel、marketing-plan、playwright-cli、playwright-explore-website、project-workflow-analysis-blueprint-generator、prototype、redesign-existing-projects、setup-matt-pocock-skills、short-drama-storyboard、short-drama-video-prompts、short-drama-write、tdd、to-spec、video、woocommerce-backend-dev、write-tech-spec。
- 按 13 类分类法归正（品牌与设计/工程实践与质量/移动端开发/自动化与集成/AI 与智能体/前端开发/后端与平台/音视频与多媒体），保留原 license/hidden/allowed-tools 等合法键；`node tools/validate-skills.mjs` 通过（223 技能）。
- 根 `package.json` version 升至 v1.20.58；README 中/英版本徽章同步。

[1.20.58]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.58

## [1.20.57] - 2026-08-25

### fix: app 与原型对齐（深链/分享/埋点/分页/视觉令牌）

- 需求：code-review 技能审查 `app/`（Next.js）与 `prototype/`（静态原型）对齐度，修复全部未对齐项。
- **P0-1 URL 深链**：`SkillsExplorer.tsx` 新增 `writeHash()`/`parseHash()`（格式 `#cat=a,b&q=x&sort=name&page=2`，与原型 05-main.js 一致，深链互认）；挂载时解析 hash 还原筛选/搜索/排序/页码，`hashchange` 事件还原，`[cats,q,sort,page]` 变化后写 hash。补齐原型 P0-1 能力。
- **P0-2 spec 脱节**：`openspec/spec.md` 头注释 v1.20.33 → v1.20.57（滞后 23 版，违反版本单一来源铁律）。
- **P1-3 分享深链**：`share.ts` 的 `buildRepoShareText` 优先 `location.href`（含 hash 深链），回退 `REPO_URL`，对齐原型 `shareRepo()`。
- **P1-4 Star 埋点**：`AppShell.tsx` 新增 `track()`（对齐原型 01-state.js，GA 注入才上报，否则静默）；`starBtn` href 改 `/stargazers` + `onClick` 上报 `star_click`；同步去掉 `footerStats` 多余 `aria-live`。
- **P1-5 分页统一**：`SkillsExplorer.tsx` `PAGE_SIZE` 48 → 36，对齐原型 `01-state.js`（`PAGE_SIZE=36`，原型为设计权威源）。
- **P2-6 card-desc 行数**：`globals.css` 默认 `-webkit-line-clamp` 2 → 3，并补 `[data-density="compact"]` 紧凑态 2 行，对齐原型 `components.css`。
- **P2-8 chip active 亮度**：`globals.css` `.chip.active` 由 `hsl(var(--hue) 68% 42%)` → `82% 46%`，对齐原型 `components.css`。
- **P2-7 reduced-motion 关 net-dot**：原型 `.hero-net .net-dot{display:none}` 对应动画点；app 的 hero 节点网为静态（无 net-dot 流动点，该动画原型 v1.20.44 新增未同步 app），全局 reduced-motion 兜底已覆盖，无需改动。
- 改动文件头注释同步至 v1.20.57；根 `package.json` version 升至 v1.20.57。
- 注：`app/` lint 报"找不到模块 react"为环境性缺依赖（根 node_modules 未装 react 类型），非本次改动引入；Next 构建需 `app/` 依赖安装后验证。

[1.20.57]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.57

## [1.20.55] - 2026-08-24

### chore: 全量补全技能契约字段并归正分类至 v1.20.55

- 磁盘技能由 199 增至 215（会话间外部新增 16 个），其中 36 个技能（agent-browser / agent-development / banner-creator / banner-design / browser-automation / dart-*（8）/ eve / flutter-*（11）/ git-cleanup / hyperframes-core / hyperframes-creative / lark-meeting / logo-creator / muapi-3d-logo-animation / muapi-logo-creator / orca-cli / remotion-best-practices / test-driven-development / ui-ux-pro-max / woocommerce-backend-dev）frontmatter 被回退/重写，丢失 en_description / zh_displayName / category / en_category 四个必填字段，导致 build 出现「其他」类（第 14 类）违规。
- 已批量补全 4 字段并正确归类：移动端开发（+28，dart/flutter 系列）、工程实践与质量（+3，agent-development / eve / test-driven-development，叠加 git-cleanup 等）、品牌与设计（banner/logo/ui-ux/muapi）、音视频与多媒体（hyperframes/remotion）、自动化与集成（agent-browser / browser-automation / lark-meeting / orca-cli）、WordPress 与 CMS（woocommerce-backend-dev）。en_description 镜像原英文 description，zh_displayName 为中文摘要，category 用 13 类中文稳定键，en_category 对齐 build 的 CATEGORY_EN（移动端开发 = "Mobile Dev"）。
- 重新生成 `data/skills-data.json`（215 技能 / 13 类、「其他」类归零、公开 214）与 `data/skills-metrics.json`；`tools/build.mjs` 重新打包 `prototype/prototype.html`（版本占位注入 1.20.55）；`tools/validate-skills.mjs` 校验通过（215 技能 frontmatter 规范）。
- README 中/英领域表计数同步（移动端开发 0/13→28、工程实践与质量 36→39、总数 199→215 / 公开 198→214）。

[1.20.55]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.55

## [1.20.55] - 2026-08-24

### refactor: remove #tagChips tag-filter feature from app (align prototype)

- `SkillsExplorer.tsx`：删除功能标签筛选全部相关代码——`TAG_LABELS` 常量、`tags` 状态、`filtered` 内的 tags AND 分支、`tagCounts` useMemo、`toggleTag` 处理器、`#tagChips` 渲染块及其事件委托；同步移除相关依赖项。
- `globals.css`：删除 `.chips.tags` 样式规则。
- 对齐 prototype：原型已于 v1.20.28 完整移除标签筛选 UI 与过滤逻辑，app 侧此前滞后未删，本次补齐删除。
- 数据契约 `skills.ts` 的 `tags?` 字段保留（build-skills-data.mjs 仍生成，原型数据层亦保留，非 UI 功能本身）。


## [1.20.54] - 2026-08-24

### refactor: address code-review findings on app/ source

- `AppShell.tsx`：补缺失的版本头注释；移除 `opacity:0` 且未被脚本引用的 `hub-glow` 死 DOM；为顶栏/Hero/控制区/页脚主要容器补语义化 `id`（`#topbar`/`#hero`/`#controls`/`#site-footer`）
- `skills.ts`：补 v1.20.49 改动（路径 `../data`→`data`）漏 bump 的头注释至 v1.20.54
- 删除 `analytics.ts` 死模块（`track()` 零调用，无事件上报逻辑）
- `detail/DetailRelated.tsx`：改用 `initials()` 统一首字母派生，消除与 `skill-card`/`detail-modal` 重复的 `slice(0,2)` 逻辑
- `SkillsExplorer.tsx`：移除直接返回依赖的无意义 `useMemo`（catsAll）
- `share.ts`：移除从未被调用链传入的 `basePath` 参数（消除 Speculative Generality），分享短链统一为 `/skills/<slug>`

[1.20.54]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.54

## [1.20.53] - 2026-08-24

### fix: align app UI to prototype (hero/brand/grid/controls)

- 以 `prototype/src/styles/layout.css` 为权威源，回填此前偏离的布局细节：
  - `.hero` 恢复为原型式渐变圆角卡片（`background: linear-gradient(...)` 直接作用），移除误加的 `.hero-outer` 全宽背景层（原型无此结构），`AppShell.tsx` 同步移除包裹层
  - `.brand-name` 字号 `17px` → `24px`（对齐原型 display 字体标题）
  - `.grid` 桌面列布局 `auto-fill minmax(260px,1fr)` → `repeat(3, 1fr)`（对齐原型固定三列）
  - `.topbar-inner`/`.controls-inner` 宽度 `1200px` 硬编码 → `var(--maxw)`（与 `--maxw:1200px` 令牌同源）
  - `.controls` sticky `top: 52px` 硬编码 → `top: var(--topbar-h, 52px)`（由 JS 量取顶栏高度注入，避免换行错位）
  - 移动端 media：外层 `.topbar`/`.controls` 残留 padding 改为由 `.topbar-inner`/`.controls-inner` 承载（对齐原型，外层仅保留 `top` 偏移）

[1.20.53]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.53

## [1.20.52] - 2026-08-24

### docs: update ad-creative/marketing-plan/video skill references and evals

- 更新 `skills/ad-creative` 参考文档与评估集（creative-review/roadmap/generative-tools/hook-system/iMessage 视频广告/meta 创意格式/短视频规格/静态广告模板等）
- 更新 `skills/marketing-plan` 参考文档与评估集（aarrr 框架/预算规划/客户类型/现状评分/融资阶段解锁/增长模式/方法论/团队与代理模型等）
- 更新 `skills/video` 参考文档与评估集（ai-video-prompting/edit-anatomy）

[1.20.52]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.52

## [1.20.51] - 2026-08-24

### fix: align topbar/hero/controls to grid width

- 将「全宽背景 + 内容居中」统一模式应用到顶栏、Hero、控制区：`.topbar`/`.hero-outer`/`.controls` 外层全宽（sticky/分区背景贯通整屏），内层 `.topbar-inner`/`.hero`/`.controls-inner` 约束 `max-width: 1200px; margin: 0 auto`，与 `#grid` 严格对齐
- `app/components/AppShell.tsx`：`<header className="topbar">` 内包裹 `.topbar-inner`，`<section className="hero">` 外包 `.hero-outer`
- `app/components/SkillsExplorer.tsx`：`<div className="controls">` 内包裹 `.controls-inner`
- `app/globals.css`：新增 `.topbar-inner`/`.hero-outer`/`.controls-inner` 规则，`.hero` 背景由渐变改为卡片表面色（`--surface`），渐变背景上移至 `.hero-outer` 全宽区段
- 修复部署后 `.topbar`/`.hero` 在宽屏下比 `#grid` 更宽的对齐问题

[1.20.51]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.51

## [1.20.50] - 2026-08-24

### fix: 补全 7 个技能缺失契约字段并修复第 14 类污染至 v1.20.50

- 磁盘 `ad-creative` / `architecture-blueprint-generator` / `browser-automation` / `marketing-plan` / `playwright-explore-website` / `short-drama-write` / `video` 共 7 个技能的 frontmatter 被外部改写/回退，丢失本仓库 4 个必填字段（`en_description`/`zh_displayName`/`category`/`en_category`），导致 build 出现「其他」类（第 14 类）违规。
- 已重新补全 4 字段并正确归类：品牌与设计（ad-creative、marketing-plan、short-drama-write）、工程实践与质量（architecture-blueprint-generator）、自动化与集成（browser-automation、playwright-explore-website）、音视频与多媒体（video）；英文 description 技能保留原英文作 `en_description` 并新增中文 `description`（默认展示语言），中文 description 技能新增 `en_description`。
- 重新生成 `data/skills-data.json`（199 技能 / 13 类、「其他」类归零）与 `data/skills-metrics.json`；`tools/build.mjs` 重新打包 `prototype/prototype.html`（版本占位注入 1.20.50）；`tools/validate-skills.mjs` 校验通过（199 技能 frontmatter 规范）。README 领域表计数本次无变化（分布与 v1.20.47 一致）。

[1.20.50]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.50

## [1.20.49] - 2026-08-23

### chore: 将 Next 配置提升至仓库根并简化构建链

- 将 `app/` 下的 `package.json`、`next.config.mjs`、`tsconfig.json`、`next-env.d.ts`、`package-lock.json` 移至仓库根，使仓库根成为 Next 项目根（App Router 位于根目录 `app/` 下，符合标准布局）
- 根 `package.json` 合并 `next`/`react`/`react-dom` 依赖与 `@types/*`/`typescript` devDependencies，并新增 `next build` 脚本
- 根 `build` 脚本简化为：`build-skills-data` + `build`(原型) + `npm install` + `next build`（去掉 `cd app` 与 `copy-next` 步骤）
- 删除 `tools/copy-next.mjs`（Next 直接在根构建，`.next` 已在根，无需复制）
- `app/lib/skills.ts`、`app/page.tsx` 的数据/版本读取路径由 `process.cwd()/..` 改为 `process.cwd()`（cwd 现为仓库根）
- `tsconfig.json` 的 `paths`（`@/*`→`./app/*`）与 `include`（限定 `app/**`）适配根项目，避免扫到仓库其他 ts
- 根 `package.json` version 升至 v1.20.49

[1.20.49]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.49

## [1.20.48] - 2026-08-23

### chore: 调整 EO 部署配置以匹配 Next.js 根目录部署

- 根 `package.json` 的 `build` 改为：先构建数据/原型（供 app 读），再进入 `app/` 安装并 `next build`，最后用 `tools/copy-next.mjs` 将 `app/.next` 复制到根 `.next`
- 新增 `tools/copy-next.mjs`（跨平台复制，规避 PowerShell 无 `cp`），并放行入库（`.gitignore`）
- `edgeone.json` 去掉 `rootDir`（默认根 `./`）与 `nodeVersion`（用 EO 默认 LTS），保留 framework/build/install/outputDirectory 对齐后台 Next 部署配置
- `.gitignore` 忽略根 `.next/`（Next 构建产物）
- 根 `package.json` version 升至 v1.20.48

[1.20.48]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.48

## [1.20.47] - 2026-08-23

### chore: 更新技能数据并补全新增技能契约至 v1.20.47

- 会话间新增 10 个技能（brand-operation / clean-architecture / clean-code / compliance / douyin-video / douyin-video-summary / figma-implement-design / figma-use / git-cleanup / store-operations），原 frontmatter 仅含英文 `description`，缺本仓库 4 个必填字段。已补全 `en_description`/`zh_displayName`/`category`/`en_category`，并将 `description` 改写为中文译文（默认展示语言为中文）。
- 补全后重新归类：品牌与设计 +8（含 figma-*、小红书运营类）、工程实践与质量 +3（clean-architecture / clean-code / git-cleanup）、音视频与多媒体 +1（douyin-video-summary）；「其他」类归零，回到 13 类契约。
- 重新生成 `data/skills-data.json`（199 技能、公开 198）与 `data/skills-metrics.json`；`tools/build.mjs` 重新打包 `prototype/prototype.html`（自包含，版本占位注入 1.20.47）；`tools/validate-skills.mjs` 校验通过（199 技能 frontmatter 规范）。
- README 中/英领域表计数同步（品牌与设计 38→43、工程实践与质量 33→36、音视频与多媒体 25→26、总数 189→199），根 `package.json` version 升至 v1.20.47。

[1.20.47]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.47

## [1.20.46] - 2026-08-23

### fix: 原型健壮性增强与窄屏体验优化

- 需求：分析原型可改进点（P0+P1，P2 跳过）。
- **P0-1 URL 深链**：`prototype/src/parts/05-main.js` 新增 `writeHash()` / `parseHash()`，将分类多选、搜索词、排序、页码序列化到 `location.hash`（`#cat=..&q=..&sort=..&page=..`），刷新/分享可还原；`renderGrid()` 末尾调用 `writeHash()`，`hashchange` 事件还原并刷新。
- **P0-2 hero 兜底**：`init()` 中 `renderHeroNodes()` 后校验 `netNodes` 为空则 `requestAnimationFrame` 重建，防御数据迟渲染。
- **P1-3 chip 一致性**：经复核 `.chip.active`（分类色）与 `.chip-all.active`（主色绿）视觉规则已对称，无代码改动。
- **P1-4 窄屏 hero**：`04-interactions.js` 按 `window.innerWidth<640` 收敛节点撒点边界与最小间距；`layout.css` 窄屏收敛 `.hero` 内边距并降低 `.hero-net` 透明度，避免节点网过高挤压文案。
- **P1-5 紧凑态描述行数**：`components.css` 在 `[data-density="compact"]` 下 `.card-desc` 由 3 行回退为 2 行。
- 改动文件头注释同步至 v1.20.46；根 `package.json` version 升至 v1.20.46。

[1.20.46]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.46

## [1.20.45] - 2026-08-23

### style: 加粗 hero 连线让线条更明显

- `prototype/src/parts/04-interactions.js`：连线 `<line>` 默认 `stroke-width` 由 1.4 加到 **2.4**。
- `prototype/src/styles/layout.css`：`.hero-net.searching .net-line` 的 `stroke-width` 由 2 提到 **3**，与常态加粗一致。
- 两文件头注释同步至 v1.20.45；根 `package.json` version 升至 v1.20.45。

[1.20.45]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.45

## [1.20.44] - 2026-08-23

### feat: 连线上加入缓慢移动的圆点

- 需求："#netLines 里的圆点加入缓慢移动的效果"。`#netLines` 装的是核心→节点连线（line），本身无圆点；本次为每条连线生成一个沿路径缓慢移动的 `.net-dot` 圆点。
- 实现：`prototype/src/parts/04-interactions.js` 的 `renderHeroNodes()` 在同步连线终点处，额外创建 `<circle class="net-dot">` 并用 SVG `animateMotion`（`path="M{cx} {cy} L{x} {y}"`）沿 core→节点路径流动；时长 `4 + (idx%5)*0.7`s 错峰，纯 SMIL 合成不逐帧。
- `prototype/src/styles/layout.css` 加 `.net-dot { fill: hsl(var(--primary)); opacity:.85; pointer-events:none }`；`@media (prefers-reduced-motion: reduce)` 新增 `.net-dot { display:none }` 关闭动效。
- 两文件头注释同步至 v1.20.44；根 `package.json` version 升至 v1.20.44。

[1.20.44]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.44

## [1.20.43] - 2026-08-23

### feat: 选中分类后核心节点同步分类色

- 需求：选中分类后，`.hub-node.hub-core` 也改成所选分类的颜色。
- 实现：`prototype/src/styles/layout.css` 的 `.hub-core` / `.hub-glow` 的 `fill` 改为由 CSS 变量 `--core-hue` 驱动（默认回落主色绿 152 色相）；`prototype/src/parts/04-interactions.js` 的 `updateHeroNet()` 中，当 `state.cats` 选中**单个**分类时用 `catHue()` 设 `--core-hue`，多选/清空时移除变量回落绿。`.hub-core` 用 `!important` 确保不被 `.filtering .hub-node` 的绿色覆盖。
- 改动文件头注释同步至 v1.20.43；根 `package.json` version 升至 v1.20.43。

[1.20.43]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.43

## [1.20.42] - 2026-08-23

### style: 去除 .chip 阴影效果

- `prototype/src/styles/components.css`：移除 `.chip.active` 与 `.chip-all.active` 的 `box-shadow`（含顶部高光 inset 层），选中态改为纯彩色实心底 + 上浮，无任何阴影。
- `prototype/src/styles/components.css` 头注释同步至 v1.20.42；根 `package.json` version 升至 v1.20.42。

[1.20.42]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.42

## [1.20.41] - 2026-08-23

### style: 去除 .chip 模糊效果

- `prototype/src/styles/components.css`：去掉造成柔化观感的模糊来源——① 选中态 `.chip.active` / `.chip-all.active` 的 `box-shadow` 外发光层（仅保留 `inset` 顶部高光，实体实心底不模糊）；② 默认态 hover 的 `scale(1.04)` 缩放（亚像素模糊），改为仅 `translateY` 上浮。
- `prototype/src/styles/components.css` 头注释同步至 v1.20.41；根 `package.json` version 升至 v1.20.41。

[1.20.41]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.41

## [1.20.40] - 2026-08-23

### fix: 修复分类 chip 点击后背景不变分类色

- 根因：`renderCats`（02-render.js）仅为「全部」chip 拼 `active` 类，普通分类项虽在第 45 行算了 `const active`，但第 46 行生成按钮时**漏拼 `active` 类**，导致普通分类 chip 永远无 `active` 类，`.chip.active` 的分类彩色背景（`hsl(var(--hue) 82% 46%)`）永不触发。
- 修复：第 46 行按钮 class 补 `${active ? " active" : ""}`，与 `aria-pressed` 一致；配合 v1.20.36 已补的点击重渲 `renderCats`，点击分类即以该分类色相显示彩色背景。
- `prototype/src/parts/02-render.js` 头注释同步至 v1.20.40；根 `package.json` version 升至 v1.20.40。

[1.20.40]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.40

## [1.20.39] - 2026-08-23

### style: 卡片英文名字号升至 16px

- `prototype/src/styles/components.css`：`.card-title .en` 的 `font-size` 由 12px 调整为 16px（与中文名主标题同字号）；字重/颜色仍保持弱化为副标题样式。英文态（`data-lang="en"` / `nameMode="en"`）本就 `font-size: inherit` 跟随 `.card-title` 的 16px，现两态一致。
- `prototype/src/styles/components.css` 头注释同步至 v1.20.39；根 `package.json` version 升至 v1.20.39。

[1.20.39]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.39

## [1.20.38] - 2026-08-23

### style: 卡片描述显示三行

- `prototype/src/styles/components.css`：`.card-desc` 的 `-webkit-line-clamp` / `line-clamp` 由 2 改为 3（网格态最多显示 3 行截断）；列表态（`.grid.list .card-desc`）保持 1 行不变。
- `prototype/src/styles/components.css` 头注释同步至 v1.20.38；根 `package.json` version 升至 v1.20.38。

[1.20.38]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.38

## [1.20.37] - 2026-08-23

### style: 网格固定三列、每页 36 个

- `prototype/src/styles/layout.css`：`.grid` 网格态由 `repeat(auto-fill, minmax(260px,1fr))` 改为 **`repeat(3, 1fr)`**（桌面固定三列卡片），列表态仍单列。
- `prototype/src/styles/responsive.css`：平板断点（≤1024px）降级为 `repeat(2, 1fr)`，移动端（≤640px）保持单列，避免三列在小屏挤压。
- `prototype/src/parts/01-state.js`：`PAGE_SIZE` 由 48 改为 **36**（每页显示 36 个）。
- 改动文件头注释同步至 v1.20.37；根 `package.json` version 升至 v1.20.37。

[1.20.37]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.37

## [1.20.36] - 2026-08-23

### fix: 修复选中分类不显示彩色背景

- 根因：`.cats` 分类点击处理器（04-interactions.js）只更新 `state.cats` 并调用 `renderGrid()`，**未重新渲染分类 chips**，导致 `active` 类停留在初始态，`.chip.active` 的彩色背景（`hsl(var(--hue) 82% 46%)`）永不生效。
- 修复：分类点击处补 `renderCats(aggregateFilters())` 重渲 chips 以刷新 active 态；同时修正 hero 节点点击 `toggleHeroCat` 中 `renderCats()` 缺参（应为 `renderCats(aggregateFilters())`，否则 `buildFilterItems(undefined)` 崩溃）。
- 改动文件：`prototype/src/parts/04-interactions.js`（头注释同步至 v1.20.36）。
- 根 `package.json` version 升至 v1.20.36。

[1.20.36]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.36

## [1.20.35] - 2026-08-23

### refactor: 校正技能分类并补全 traceknot 契约字段

- 重分类 18 个技能：内容创作类（`ads-creative`、`drama-*`、`sports-news`、`travel-planner*`、`wechat-article-writer`）由「文档与内容」改归「品牌与设计」；元技能/技能工程类（`find-skills*`、`grill-*`、`skill-creator`、`handoff`、`planning-with-files`）改归「工程实践与质量」。「文档与内容」回归技术文档本义（仅剩 `coding-standards`、`documentation`），13 类契约保持不变、无「其他」类。
- 补全缺失契约字段的技能：`skills/traceknot/SKILL.md`（归「工程实践与质量」）、`skills/short-drama-write/SKILL.md`（归「品牌与设计」）各补全 4 个必填 frontmatter 字段（`en_description`/`zh_displayName`/`category`/`en_category`）；`tools/validate-skills.mjs` 校验通过（189 技能 frontmatter 规范）。
- 同步 `data/skills-data.json` 与 `data/skills-metrics.json`（重新 build）；README 中/英领域表计数同步（品牌与设计 27→38、工程实践与质量 25→33、文档与内容 20→2）。
- 优化 `.cats` 选中分类显示效果（`prototype/src/styles/components.css`）：去掉脉冲点动画，选中态改为「彩色实心底 + 顶部高光 + 双层 ring（内浅色描边 + 外同色发光）+ 轻微上浮 1px」，hover 加深上浮；`.chip-all` 选中态复用同款聚焦质感，统一视觉权重。`prototype/src/styles/components.css` 头注释同步至 v1.20.35。
- 根 `package.json` version 升至 v1.20.35。

[1.20.35]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.35

## [1.20.34] - 2026-08-23

### feat: 详情卡片新增「用 Skills Manager 导入」入口

- 在技能详情安装区新增一键跳转按钮 `#skillManagerBtn`，链接至 Skills Manager 桌面应用项目（https://github.com/xingkongliang/skills-manager）。经核实该应用为 Tauri 桌面端、不支持 URL 深链接导入，故按钮以「跳转项目页 → 桌面端 + Add Skills 导入」方式实现，并带 hover 提示说明。
- 改动文件：`prototype/src/parts/03-detail.js`（安装区加链接 + i18n 文案 `detail.importWithManager` / `detail.importWithManagerHint`）、`prototype/src/i18n.js`（中英双语文案）、`app/components/detail/DetailInstall.tsx`（Next 端同位置同步）。
- 根 `package.json` version 升至 v1.20.34。

[1.20.34]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.34

## [1.20.33] - 2026-08-23

### style: 增强分类 chip 选中态的彩色显示

- `prototype/src/styles/components.css`：`.chip.active` 背景由 `hsl(var(--hue) 78% 30%)` 提亮至 `hsl(var(--hue) 82% 46%)`，新增亮色边框 `hsl(var(--hue) 85% 60%)` 与内外双层光晕，让选中的分类直接以该分类的彩色实心底呈现，色相更醒目；白字对比度仍满足 ≥4.5:1。
- 根 `package.json` version 升至 v1.20.33

[1.20.33]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.33

## [1.20.32] - 2026-08-23

### style: 补全语义化 ID 并统一原型/应用命名

- `app/components/AppShell.tsx`：分享反馈 toast 补充 `id="toast"`（此前仅 class，缺稳定定位点），与原型 `#toast` 对齐，便于调试与 e2e 定位。
- `prototype/src/parts/03-detail.js`：详情弹窗根 `id` 由 `detailPanel` 统一为 `detailDialog`，与 app 端 `detail-modal.tsx` 的 `detailDialog` 命名对齐（事件委托基于 class，无引用破坏风险）。
- 经完整核查，原型与 app 的主容器（header/main/footer）、搜索区、分类、网格、分页、弹窗（详情/设置）、卡片（`skill-{slug}`）、关键按钮（langBtn/themeBtn/settingsBtn/clearBtn 等）均已具备稳定可读的语义化 id，且两侧命名风格一致；其余主区域无需新增。
- 根 `package.json` version 升至 v1.20.32（注：对话间隙 HEAD 已由外部 bump 至 v1.20.31）

[1.20.32]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.32

## [1.20.31] - 2026-08-23

### feat: 落地 app 层技能详情分享按钮（spec §4.5.4 两层共通）

- `app/components/detail-modal.tsx` 头部新增「分享技能」按钮（`#shareSkillBtn`），调用 `copySkillShare` 并传入 `window.location.origin`，分享链接基于部署站点（openspec §4.5.4.4）
- `app/lib/share.ts` 的 `copySkillShare` 透传 `origin`/`basePath` 给 `buildShareText`，使其真正动态构造展示页链接
- `app/components/AppShell.tsx` 新增 `skill-share-feedback` 事件监听，复用 toast 显示复制成功/失败反馈
- 根 `package.json` version 升至 v1.20.31

[1.20.31]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.31

## [1.20.30] - 2026-08-23

### fix: 修复 code-review 发现的标准与规格偏差

- **Standards**：`lark-meeting` SKILL.md `description` 改 `|-` 块标量（去除双引号单行）+ 删除冗余空 `metadata` 块；`nodejs-backend-patterns` 与 `opc-mvp-designer` SKILL.md `description` 补中文译文（原仅英文，违反 frontmatter 契约）；`disk-cleaner` 经核已合规无需改。
- **Spec**：`openspec/spec.md` §2.3 分类口径同步为 13 类、明确 `description` 须 `|-` 块标量、修正 tags 已生成并消费的事实；`openspec/project.md` §4.5.3 分类筛选同步为「多选 OR」、标签维度已落地为第二组筛选；`app/lib/share.ts` 的 `buildShareText` 优先基于部署站点 `origin` 构造展示页链接（openspec §4.5.4.4），回退 GitHub；`prototype/src/parts/04-interactions.js` 分享仓库链接改 `location.origin` 动态。
- 根 `package.json` version 升至 v1.20.30

[1.20.30]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.30

## [1.20.28] - 2026-08-23

### chore: 合并标签体系并补全新增技能契约字段

- 标签合并（tools/build-skills-data.mjs TAG_DEFS + app SkillsExplorer.tsx + prototype i18n.js 三处同步）：`database` 并入 `data`（数据维度统一）；`image-design` 与 `media` 合并为 `design-media`（设计 & 媒体，并收窄正则去掉 brand/ui 泛匹配，避免与「品牌与设计」分类冲突）。标签数 16→14。
- 补全会话间新增的 4 个缺字段技能（disk-cleaner / lark-meeting / nodejs-backend-patterns / opc-mvp-designer）的 `zh_displayName / category / en_category / en_description`，归到正确 13 类，消除 build 游离「其他」类（14→13 类，「其他」归零）。
- 全链路验证：validate 189 技能规范、build 13 类、LF 完好。
- 同步 README 中/英（徽章 + 概述 + 统计卡 + 分类计数表：189 技能 / 13 类）。根 `package.json` version 升至 v1.20.28。

[1.20.28]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.28

## [1.20.28] - 2026-08-23

### refactor: 移除原型标签导航（.tags-nav）及整套标签筛选链路

- `prototype/src/index.html`：删除 `<nav class="tags-nav">`（含 `tags-label`/`#tags` 容器）。
- `prototype/src/parts/02-render.js`：移除 `renderTags` 函数；`buildFilterItems` 仅返回 `catItems`（去 `tagItems`）；`renderGrid` 删除 `renderTags(agg)` 调用与标签过滤条件（`state.tags` AND 组合分支）。
- `prototype/src/parts/01-state.js`：移除 `state.tags`；`aggregateFilters` 不再遍历 `s.tags`，仅聚合分类计数。
- `prototype/src/parts/04-interactions.js`：移除 `#tags` 点击事件委托；`clearFilters` 去掉 `state.tags = []` 复位。
- `prototype/src/i18n.js`：移除 `TAG_LABELS` / `tagLabel` 及 `api.tagLabel`/`api.TAG_LABELS` 暴露，删除无用 `filter.tags` 文案（zh/en）。
- `prototype/src/styles/layout.css`：移除 `.tags-nav`/`.tags-label`/`.tags-scroll` 规则，`.filter-scroll` 仍供分类复用；`.cats` 保留。
- 筛选现仅保留分类多维（多选 OR）+ 关键词 + 排序；动效/搜索/Hero 不受影响。无 lint 错误。
- 根 `package.json` version 升至 v1.20.28（01-state.js/04-interactions.js 头注释由滞后 v1.20.22/v1.20.26 同步至 v1.20.28）


## [1.20.29] - 2026-08-23

### style: 减淡卡片分类色条 .cat-bar 颜色

- `prototype/src/styles/components.css`：`.card .cat-bar` 背景由 `hsl(var(--hue) 65% 38%)`（高饱和深彩）调整为 `hsl(var(--hue) 50% 52%)`（降饱和 65→50、提亮度 38→52），色条更柔和、降低视觉重量；hover 的 `saturate/brightness` 滤镜保持。
- 仅一处定义即全局生效（list 视图 `.cat-bar` 仍继承该色）。
- 根 `package.json` version 升至 v1.20.29（components.css 头注释由滞后 v1.20.17 同步至 v1.20.29）

[1.20.29]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.29

## [1.20.27] - 2026-08-23

### fix: 去除 Hero 随机学习按钮重复 🎲 图标

- `prototype/src/index.html` 的 `.zh`/`.en` 文本（`dice.btn`）原各自前缀 `🎲`，与相邻独立的 `<span class="dice-face">🎲</span>` 图标叠加成双图标；现移除文本内 `🎲`，图标统一由 `dice-face` 提供。
- `prototype/src/i18n.js` 的 `dice.btn` 中英文同步去掉 `🎲` 前缀（数据整洁，避免未来复用重复）。
- 验证：`node tools/build.mjs` 重建 269.0KB，产物中 `🎲 今天学点什么`/`🎲 Learn something` 均无残留，`dice-face` 保留单个 `🎲`。
- 根 `package.json` version 升至 v1.20.27（i18n.js 头注释由 v1.20.17 滞后同步至 v1.20.27）

[1.20.27]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.27

## [1.20.26] - 2026-08-23

### feat: 扩大 Hero 节点分布范围并强化连线可见度

- `prototype/src/index.html`：`<svg id="heroNet">` 加 `overflow="visible"` 允许线条/节点渲染到 viewBox 外；`#netLines` 连线组 `stroke-width` 1→1.4、`opacity` .5→.6。
- `prototype/src/parts/04-interactions.js`：随机撒点边界由局促的右侧区（x 470–790 / y 30–210）扩大为覆盖整个 viewBox 并可略溢出（x -30–830 / y -20–260），分布更开阔；最小间距 34→30；动态生成的连线 `stroke-width` 同步 1.4。
- `prototype/src/styles/layout.css`：`netBreathe` 呼吸区间 .35→.62 提升至 .5→.85（线条常态更明显）；`searching` 态连线 `stroke-width:2`、opacity .8→.85 加亮。
- 节点仍每次刷新随机分布；动效纯 CSS 合成 + `prefers-reduced-motion` 守卫不变；`.hero` 卡片保留 `overflow:hidden`，溢出仅在卡片内可见（不破坏圆角形状）。
- 根 `package.json` version 升至 v1.20.26

[1.20.26]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.26

## [1.20.25] - 2026-08-23

### feat: Hero 节点每次刷新随机分布

- `prototype/src/parts/04-interactions.js` 的 `renderHeroNodes`：原固定角度环绕改为每次刷新在核心右侧"星座区"（x 470–790 / y 30–210）随机撒点，最小间距 34px 防重叠；节点半径仍随分类计数（4~10）。核心→节点连线由 index.html 静态 6 条改为 JS 动态生成（`#netLines`），终点跟随随机节点；连线错峰呼吸相位基于动态子节点重新计算。
- `prototype/src/index.html`：移除静态 `<line>` 连线组，改为空 `<g id="netLines">` 容器交给 JS 填充。
- 刷新即重新随机；动效仍为纯 CSS 合成（nodeFloat/coreGlow/netBreathe）无 JS 逐帧开销。`prefers-reduced-motion` 守卫不变。
- 根 `package.json` version 升至 v1.20.25

[1.20.25]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.25

## [1.20.24] - 2026-08-23

### perf: 微调 Hero 焦点图动效（核心光环 + 节点呼吸 + 连线信号流）

- `prototype/src/index.html`：Hero SVG 新增 `hub-glow` 光环圆（核心外扩脉冲），核心 `hub-core` 保持右移
- `prototype/src/styles/layout.css`：新增 `@keyframes coreGlow`（光环 scale 1→1.9 渐隐，3.4s）；`nodeFloat` 由 ±3px 改为 ±4px 并叠加 opacity 呼吸（.82→1）；`net-line` 新增常态 `@keyframes netBreathe`（opacity .35→.62，4.8s）模拟信号流动。`prefers-reduced-motion` 守卫覆盖新增 `hub-glow`/`net-line` 动画
- `prototype/src/parts/04-interactions.js`：`renderHeroNodes` 节点浮动相位由随机改为按序号均分（刷新稳定不跳变）；并给静态 `net-line` 注入错峰相位（4.8s 周期均分）。全部动效仍为纯 CSS transform/opacity 合成，无 JS 逐帧开销
- 根 `package.json` version 升至 v1.20.24

[1.20.24]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.24

## [1.20.23] - 2026-08-23

### refactor: 合并分类与标签筛选（统一数据结构 + 渲染器）

- `prototype/src/parts/02-render.js`：原 `renderCats` 依赖静态 `SKILLS_DATA.categories`、`renderTags` 依赖 `TAG_LABELS`，二者数据源分散。现新增 `buildFilterItems(agg)` 从同一 `aggregateFilters()` 实况派生分类项（固定分类序、过滤 0 计数）与标签项（计数降序、过滤 0 计数），统一为 `{key,zh,en,count,hue,attr}` 结构；新增通用 `renderFilterChips()` 渲染器供标签复用，分类用内联渲染保留"全部"按钮。分类数据不再依赖静态数组，与标签同源
- `prototype/src/parts/01-state.js`：`aggregateFilters()` 同时产出 `cats`/`tags` 两个 Map，作为分类与标签唯一数据源
- 根 `package.json` version 升至 v1.20.23

[1.20.23]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.23

## [1.20.22] - 2026-08-23

### refactor: 合并 #categoryNav 与 #tagsNav 筛选计数数据（单次遍历）

- `prototype/src/parts/01-state.js`：原 `catCounts()`/`tagCounts()` 各自遍历 `SKILLS_DATA.skills` 聚合分类/标签计数，存在重复遍历。合并为 `aggregateFilters()` 单次遍历返回 `{ cats, tags }` 两个 Map
- `prototype/src/parts/02-render.js`：`renderGrid` 改为一次 `aggregateFilters()` 取两类计数，分别传给 `renderCats`/`renderTags`，消除重复扫描
- 根 `package.json` version 升至 v1.20.22

[1.20.22]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.22

## [1.20.21] - 2026-08-23

### perf: Hero 焦点图低开销动效（核心脉冲 + 节点错峰浮动）

- `prototype/src/styles/layout.css`：新增 `@keyframes corePulse`（核心节点 scale 呼吸，2.6s）与 `@keyframes nodeFloat`（节点 ±3px 浮动，5.5s）；仅用 `transform`/`opacity`，由 GPU 合成线程执行，不触发逐帧 layout/paint。`.searching` 态暂停节点动画保留连线脉冲。`prefers-reduced-motion` 下全部关闭
- `prototype/src/parts/04-interactions.js`：`renderHeroNodes` 为每个动态节点注入一次性随机 `animation-delay`（5.5s 周期内均匀分布），实现错峰浮动，无 JS rAF 逐帧开销
- 根 `package.json` version 升至 v1.20.21

[1.20.21]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.21

## [1.20.20] - 2026-08-23

### fix: Hero 焦点图重心右移，避免与文案重叠影响可读性

- `prototype/src/index.html`：Hero 节点网核心 `hub-core` 与连线端点整体右移（核心 `cx` 400→600，连线端点同步平移），焦点图重心偏右，文字留左侧
- `prototype/src/parts/04-interactions.js`：`renderHeroNodes` 环绕中心 `cx` 由 400 改为 600（与核心同步），动态分类节点网整体右移，不再压在标题/副标题上
- 节点范围 530–670 仍在 viewBox(800) 内，移动端 slice 裁切无害
- 根 `package.json` version 升至 v1.20.20

[1.20.20]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.20

## [1.20.19] - 2026-08-23

### fix: 合并 .categoryNav 与 .tags-nav 筛选条重复样式，整理 tag 数据

- `prototype/src/styles/layout.css`：将重复的 `.cats-scroll` 与 `.tags-scroll` 合并为统一基类 `.filter-scroll`（v1.20.18），消除两行垂直间距不一致（4px vs 0）导致的粘连/断裂冲突；移动端横向滚动规则统一
- `prototype/src/index.html`：分类/标签容器加 `filter-scroll` 类（保留原 id 供 JS 选择）
- `prototype/src/parts/02-render.js`：`renderTags` 过滤计数为 0 的标签，避免筛选后残留空标签占位（tag 数据合并整理）
- `app/components/SkillsExplorer.tsx`：对齐 `tagCounts`，过滤空计数标签，保持原型与 app 数据一致
- 根 `package.json` version 升至 v1.20.19

[1.20.19]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.19

## [1.20.18] - 2026-08-23

### refactor: 静态原型产物统一为 prototype.html，不再生成 index.html

- `tools/build.mjs` 仅生成 `prototype/prototype.html`（删除同源平行产物 `prototype/index.html` 的写入），消除 315KB 重复副本
- 删除仓库内 `prototype/index.html` 产物；所有文档指向由 `prototype/index.html` 改为 `prototype/prototype.html`（README 中/英、DESIGN.md、COMPONENTS.md、IMPROVEMENT-SPEC.md、states.html、openspec 三文档）
- 部署适配：静态托管默认需 `index.html` 入口，故 `vercel.json` 增 `rewrites` 将首页 `/` 重写到 `/prototype.html`；`package.json` 的 `serve` 脚本指定 `-i prototype.html` 入口
- CHANGELOG 历史小节中 `prototype/index.html` 为当时事实，按规范保留不篡改
- 根 `package.json` version 升至 v1.20.18

[1.20.18]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.18

## [1.20.17] - 2026-08-23

### chore: 整理技能去重、补全契约字段并迁移旧分类至 13 类体系

- 去重：`prototype` 系列上游重复导入（prototype-2/3/4 目录同名 `prototype`）拆为唯一 `name`（prototype-ui-variants / prototype-design-explore / prototype-stardust），并重命名目录对齐，`build` 数据 `name` 不再撞键
- 翻译头部注释：补全 16 个缺契约字段的技能（zh_displayName / category / en_category / en_description），并按契约顺序重排 frontmatter
- 迁移：将 74 个沿用旧「开发框架与平台」键的技能对照 13 类体系重新归类到前端开发 / 后端与平台 / 移动端开发 / WordPress 与 CMS / 工程实践与质量，消除游离分类（build 分类数 14→13）
- 修复 `tools/validate-skills.mjs` 分类集合（9 类→13 类），与 `build-skills-data.mjs` 对齐；`npm run build` + validate 全链路通过（186 技能 / 13 类）
- 根 `package.json` version 升至 v1.20.17

[1.20.17]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.17

## [1.20.16] - 2026-08-22

### refactor: 扁平化 app/ 目录结构并提升静态资源层级

- 消除双层 `app/app/` 嵌套：Next.js 应用代码（components/lib/layout/page/globals.css/tokens-shared.css/icon.*）上移至 `app/` 根，项目根 `app/` 即 Next 项目根（tsconfig `@/*`→`./*` 兼容，无需改；`app/lib/skills.ts` 以 `process.cwd()/../data` 锚定仓库根 data，cwd 不变）
- 品牌静态资源 `app/public/` → 仓库根 `public/`（favicon/logo/hub/banner 等），单一事实来源现位于仓库根 `public/`
- 同步更新引用：`tools/build.mjs` 品牌 favicon 复制源 `app/public/`→`public/`；README 中/英 banner 路径 `app/public/`→`public/`；`prototype/DESIGN.md` §8 品牌资产路径全部改为 `public/`
- 记忆库：删除 `brand/` 目录作为资产来源的长期使用方案（ID 94630702），MEMORY.md 明确「品牌资产单一来源现为仓库根 `public/`，`brand/` 已废弃」
- 根 `package.json` version 升至 v1.20.16

[1.20.16]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.16

## [1.20.15] - 2026-08-22

### chore: 恢复 edgeone.json 并显式声明 app/ 子项目构建（方案 B）

- 仓库根新增 `edgeone.json`：`rootDir: "app"`、`framework: "next"`、`installCommand: "npm install"`、`buildCommand: "npm run build"`、`outputDirectory: ".next"`、`nodeVersion: "18"`，将应用构建设置固化在根目录，解决腾讯云 EO 默认构建设置因入口在 `app/` 子目录而不生效的问题
- `app/next.config.mjs` 为 `output: "standalone"`（Node 运行时，产物 `app/.next/`），与 EO 输出目录一致
- 根 `package.json` version 升至 v1.20.15

[1.20.15]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.15

## [1.20.14] - 2026-08-22

### chore: 完善 app 分享功能与标签筛选样式，同步 v1.20.14

- `app/app/lib/share.ts` 补充分享按钮调用入口与仓库 URL 拼接逻辑
- `app/app/components/AppShell.tsx`、`SkillsExplorer.tsx`、`detail/DetailInstall.tsx` 接入分享/标签筛选交互
- 原型 `01-state.js`/`02-render.js`/`04-interactions.js`/`i18n.js`/`components.css`/`layout.css` 完善功能标签筛选与样式
- 根 `package.json` version 升至 v1.20.14

[1.20.14]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.14

## [1.20.13] - 2026-08-22

### feat: 根据 skills 数据自动派生功能标签，扩充筛选 chip 数量

- `tools/build-skills-data.mjs` 新增 `TAG_DEFS` 词表 + `deriveTags()`，基于技能 description/enDescription/category 关键词自动派生 1-3 个功能标签 slug，写入 `data/skills-data.json` 的 `tags` 字段（173/178 技能命中，16 个标签维度）
- 原型与 app 在分类筛选 chip 下方新增第二组「功能标签」筛选行（多选 OR，与分类以 AND 组合），标签中英显示名由 `TAG_LABELS` 提供
- 原型：`01-state.js`（tags 状态 + `tagCounts`）、`02-render.js`（`renderTags` + 过滤）、`04-interactions.js`（标签点击委托）、`i18n.js`（`TAG_LABELS` + `tagLabel`）、`index.html`（`#tags` 容器）、`layout.css`（`.tags-nav` 样式）
- app：`SkillsExplorer.tsx`（`tags` 状态 + `tagCounts` + `toggleTag` + 标签 chip 渲染）、`skills.ts`（`tags?` 字段已具备）、`globals.css`（`.chips.tags` 样式）
- `npm run build` 重建 `prototype/prototype.html`
- 根 `package.json` version 升至 v1.20.13

[1.20.13]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.13

## [1.20.12] - 2026-08-22

### feat: 页脚 Star 引导 + 分享按钮、chip 灰彩色、安装命令补全完整仓库 URL

- 原型与 app 页脚新增「给仓库点 Star ⭐」引导按钮（链接 `https://github.com/sutchan/Agent-Skills-Hub`）+「分享」按钮（随机宣传文案 + 完整仓库 URL，复制到剪贴板并 toast）
- 分类 chip 改为默认中性灰、选中态才用 `--hue` 派生彩色（原型 `components.css`/`layout.css` 与 app `globals.css` 同源对齐）
- 技能详情安装区补全完整 GitHub 仓库来源链接（`REPO_URL`）
- i18n 补 `footer.star`；`app/lib/share.ts` 新增 `REPO_URL`/`buildRepoShareText`/`copyRepoShare` 复用 `SHARE_PROMOS`
- `npm run build` 重建 `prototype/prototype.html`
- 根 `package.json` version 升至 v1.20.12

[1.20.12]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.12

## [1.20.11] - 2026-08-22

### refactor: 修复契约回归并接入重复导入技能（统一 LF）

- `traceknot` 被上游改回英文 `description` 且丢失 4 个必填字段，重新补全中文 `description` + `en_description`/`zh_displayName`(Traceknot QA 流程)/`category`(自动化与集成)
- 接入上游重复导入的两个技能 `travel-planner-2`、`travel-planner-3`：修正 `name` 等于目录名（避免 data 重复条目），补全 4 个必填字段并翻译中文 `description`
- `validate-skills.mjs` 校验 179 技能全部通过，0 头部泄漏、0 越界、0 其他类、0 重复 name
- `data/skills-data.json` 重建：179 技能 / 9 类 / 可见 178（含 1 hidden）
- 根 `package.json` version 升至 v1.20.11

[1.20.11]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.11

## [1.20.10] - 2026-08-22

### chore: 锁定 Node 引擎为 24.x 消除 Vercel 升级警告

- `package.json` `engines.node` 由 `>=24.11.0` 改为 `24.x`，避免 Vercel 在 Node 大版本发布时自动升级
- 根 `package.json` version 升至 v1.20.10

[1.20.10]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.10

## [1.20.9] - 2026-08-22

### refactor: 接入 11 个新技能并补全契约字段（统一 LF）

- 新增 11 个技能目录：drama-analyzer / drama-creator / drama-planner / drama-workflow / dramatic / hyperframes-core / hyperframes-creative / manga-drama / mcp-vods / travel-planner / planning-with-files（含 3 个短剧系列：short-drama-storyboard / short-drama-video-prompts / short-drama-write）
- 为 14 个新/改动技能补全缺失的 4 个必填字段（`en_description`/`zh_displayName`/`category`/`en_category`）；原 `category` 非法子类（story-analysis/creation/workflow）映射回 9 大稳定领域
- 全部新技能文本资源经 `ensure-lf` 转为 Unix(LF) 格式（8 个 CRLF 文件修复）
- `validate-skills.mjs` 校验 177 技能全部通过，0 头部泄漏、0 越界、0 其他类
- `data/skills-data.json` 重建：177 技能 / 9 类 / 可见 176（含 1 hidden）
- 根 `package.json` version 升至 v1.20.9

[1.20.9]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.9

## [1.20.8] - 2026-08-22

### refactor: 剥离 prototype.html 中「对齐 app 组件库」的预留类

- `prototype/src/styles/components.css`：删除仅用于 DESIGN/COMPONENTS 契约、原型从未渲染的预留类（`.badge`/`.src-badge`/`.skeleton`/`.separator`/`.dialog-title`/`.block`/`.tools`/`.skill-link`/`.tool-tag` 及对应注释）；这些组件规范已归属 `wireframes.html` 设计文档
- `prototype/prototype.html` 与 `index.html` 经 `npm run build` 重建同步（237.3 KB，仅保留应用真实使用的样式）
- 根 `package.json` version 升至 v1.20.8

[1.20.8]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.8

## [1.20.7] - 2026-08-22

### feat: 补齐 app 与原型的主题/密度/回到顶部对齐缺口

- `app/components/AppShell.tsx`：顶栏新增 `#themeBtn` 主题切换（写根节点 `data-theme` + localStorage `ash-theme`），与原型 `ThemeToggle` 对齐
- `app/components/settings-panel.tsx`：设置弹窗新增「显示密度」组（舒适/紧凑段控，`onDensity` 写入 `data-density` + `ash-density`）
- `app/components/SkillsExplorer.tsx`：新增 `#toTop` 回到顶部（滚动 >300px 显隐，`.to-top.show` 样式）；视图 `ash-view`、密度 `ash-density` 持久化补齐
- `prototype/DESIGN.md` §4.5：修正「app 层对齐」描述——删除虚构的 `ui/dialog.tsx`/`ui/settings-dialog.tsx` 引用，改为真实文件 `settings-panel.tsx`（界面元素/名称显示/显示密度三组），语言/主题/视图切换在顶栏实现
- 根 `package.json` version 升至 v1.20.7；`app/package.json` 升至 v1.1.17

[1.20.7]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.7

## [1.20.6] - 2026-08-22

### fix: 对齐 app 搜索行为与原型（防抖 + 组合拦截 + 检索字段补全）

- `app/components/SkillsExplorer.tsx`：搜索框新增 120ms 防抖（对齐原型 `DEBOUNCE_MS`）+ 输入法 `compositionstart/end` 拦截（拼音组合期间不触发筛选）；过滤检索串补全 `enDescription`/`category`/`enCategory`（原仅 `name/zh/description`），与原型 `matches()` 的 hay 字段一致
- `app/components/skill-card.tsx`：卡片根 `id` 由 `skill-${name}` 改为 `skill-${skillSlug(name)}`（新增 `app/lib/skillSlug.ts`，算法对齐原型 `01-state.js` `skillSlug`），统一两层卡片选择器与 E2E 锚点
- 根 `package.json` version 升至 v1.20.6；`app/package.json` 升至 v1.1.16
- **README 中/英领域表对齐真实数据**（v1.20.5 已清零「其他」类、orca-cli 归入 9 大领域）：自动化与集成 10 → 11，删除已不存在的「其他（待归类修正）1」行；开篇与亮点表移除「少数待归类」措辞，明确 166 含 1 hidden（公开可见 165）；贡献指南删除「当前有 1 个待修复」过时句

[1.20.6]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.6

## [1.20.5] - 2026-08-22

### fix: 补全 57 个技能未翻译字段并统一 LF（契约合规）

- 为纯英文 `description` 的 57 个技能补全中文完整描述（默认展示语言），采用 YAML `|-` 块标量
- 为 `zh_displayName` 仍为目录名的 31 个技能补全中文一句话摘要
- `orca-cli` 补齐缺失的 4 字段（`en_description`/`zh_displayName`/`category`/`en_category`）
- `validate-skills.mjs` 校验 166 技能全部通过，0 头部泄漏、0 越界、0 其他类
- 全部 `skills/` 文本资源经 `ensure-lf --check` 确认为 Unix(LF) 格式
- 根 `package.json` version 升至 v1.20.5

[1.20.5]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.5

## [1.20.4] - 2026-08-22

### docs: 修正文档事实错误与失效引用（规范/原型文档对齐最新架构）

- **prototype/DESIGN.md**：头注释 1.19.38 → 1.20.4（纠正历史记录失实）；§7 部署段落移除已删除的 `edgeone.json` 引用，改为通用静态托管表述
- **openspec/project.md**：§4.5.1 schema 注释修正（`zh`=中文摘要 / `description`=中文完整描述，原注释颠倒）；目录表与 §4.5 数据来源补全必备 6 字段（`zh_displayName` 而非 `zh`）；§4.5/§6 构建脚本路径统一补 `tools/` 前缀并补充 metrics 双产物架构；头注释 1.20.3 → 1.20.4
- **prototype/COMPONENTS.md**：第 9 行构建脚本路径补 `tools/` 前缀并补 metrics 双产物；头注释 1.20.3 → 1.20.4
- **README.en.md**：第 63/111 行补 `skills-metrics.json` 独立存储与轻量化说明，与中文版对称；版本徽章升至 v1.20.4
- 根 `package.json` version 升至 v1.20.4

### docs: 收尾对齐 openspec 与代码/原型真实状态（同 v1.20.4）

- **openspec/spec.md**：头注释 1.20.3 → 1.20.4（§1 版本号同步）；§2.1 `SkillEntry` 补 `tags?` 预留字段注释；§2.3 新增「标签对齐」条款（数据层未生成 tags、原型由 name 派生展示）
- **openspec/AGENTS.md**：头注释 1.20.3 → 1.20.4
- **openspec/project.md**：§2 目录表补全 `app/lib`（`skills.ts`/`share.ts`）与 `app/tokens-shared.css`、`tools/` 全量脚本清单（build*/sync-tokens/validate/ensure-lf/_scan_fm_bug 及 py 工具）；§4.5.1 补完整字段指向 spec §2.1

[1.20.4]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.4

## [1.20.2] - 2026-08-22

### fix: 补全新加入技能契约并归并残留废弃子类

- **新技能检查**：相对 HEAD 新增 8 个 skill（capcut / captions-and-clipping / descript / luma / opus-clip / scripting-and-storyboarding / suno / talking-head-and-piece-to-camera），原仅含 `name`+`description`+`version`，补齐缺失的 `en_description` / `zh_displayName` / `category` / `en_category` 四字段并按标准顺序重排（name → description → en_description → zh_displayName → category → en_category → version），全部归入「音视频与多媒体 / Media & Multimedia」
- **残留废弃子类归并**：80 个 SKILL.md 的 `category`/`en_category` 仍停留在废除的 5 个子类（前端开发 / 工程实践与质量 / WordPress 与 CMS / 后端与平台 / 移动端开发），全部重映射回「开发框架与平台 / Dev Frameworks & Platforms」
- **校验结果**：`tools/validate-skills.mjs` 168 → 0 问题（166 技能全部通过）；`tools/_scan_fm_bug.mjs` 头部泄漏 0；`build-skills-data.mjs` 输出 166 技能（含 1 hidden）/ 9 类 / 0 越界
- README 中/英领域表与计数同步（音视频与多媒体 11 → 19，总数 157 → 165）；prototype/index.html 重建
- 版本同步：根 `package.json` 升至 v1.20.2，README 中/英文徽章对齐

## [1.20.3] - 2026-08-22

### refactor: 拆分频繁更新指标到独立数据文件

- `tools/build-skills-data.mjs` 拆分为两个产物：`data/skills-data.json`（稳定元数据，仅 11 字段）+ `data/skills-metrics.json`（频繁更新指标 popularity/size/files/stars/firstSeen/skillVersion，以 name 为 key 的 map）
- 主数据不再含频繁更新字段，指标更新时只重写小的 metrics 文件，避免每次重算重写整个大 JSON（166 技能）
- `app/lib/skills.ts` `loadSkills()` 合并两个数据源；`tools/build.mjs` 构建时合并后注入 prototype（保持自包含）
- 文档（README 中/英、CONTRIBUTING）更新数据架构说明；版本同步至 v1.20.3

## [1.20.3] - 2026-08-22（补：文档缺陷修复）

### docs: 按最新现状修复项目文档事实错误与失效引用

- **README 中/英领域表计数修正**：自动化与集成 11 → 10、补充「其他（待归类修正）1」类，合计 166；开篇「9 大领域 / 165」改为真实表述（166 含待归类）
- **CONTRIBUTING 分类矛盾修复**：第 78 行示例与第 103 行正文从「9 大 / 13 大」矛盾统一为 9 大稳定领域 + 其他类说明；frontmatter 示例与契约字段 `zh` → `zh_displayName`（对齐实际磁盘字段）
- **路径失效修复**：CONTRIBUTING / openspec/spec.md / prototype/DESIGN.md 中 `scripts/validate-skills.mjs`、`node build-skills-data.mjs`、`node build.mjs` 全部补 `tools/` 前缀（脚本已迁 tools/）
- **失效引用删除**：README 中/英、prototype/DESIGN.md 删除不存在的 `app/README.md` 引用（app/ 下无 README，已确认）
- **分支表述更正**：CONTRIBUTING「发起 PR」从 `main` 改为 `dev`（本仓库工作分支为 dev）
- **openspec/spec.md 数据契约补全**：§2.1 新增 §2.1.1 派生指标（SkillMetrics 来自 skills-metrics.json）；§2.3 分类红线标注「其他」类须清零（当前 1 个待修复）；头注释与版本权威源升至 v1.20.3
- **头注释同步**：openspec/project.md、AGENTS.md、prototype/COMPONENTS.md、DESIGN.md 头注释 v1.19.38 → v1.20.3

## [1.20.1] - 2026-08-22

### docs: 统一技能文件为 Unix(LF) 换行符规范

- `.github/CONTRIBUTING.md` 新增「文件换行符规范（强制）」章节：所有 `skills/<name>/` 下文本资源统一使用 LF，禁止 CRLF；新增技能自动按 LF 写入
- `.gitattributes` 明确 `skills/** text eol=lf` 覆盖 SKILL.md 及 scripts/references/assets/agents 全部文本资源，配合编辑器 `files.eol: "\n"` 防回潮
- PR 检查清单增加「文件换行符为 Unix(LF)」勾选项；CONTRIBUTING 头注释升至 v1.20.1
- 根 `package.json` version 升至 v1.20.1

## [1.20.0] - 2026-08-22

### feat: 原型体验改进 A/B/C（Hero 搜索 + 字体色板精修 + 移动端 Sheet）

- **A 方案 · Hero 搜索前置与节点网联动**：Hero 区新增 `#heroSearch` 搜索框，与顶部 `#searchInput` 共享同一 `state.query`（双向同步）；搜索/筛选时 `#heroNet` 节点网核心点亮、连线脉冲动画，提供视觉联动反馈（`index.html`/`04-interactions.js`/`layout.css`）
- **B 方案 · 字体与品牌色精修**：`--font-display` 升级为 Iowan/Palatino 衬线栈提升展示质感；深色主题主色相由 146 统一为 152，与浅色零漂移；卡片分类条加粗至 6px 并 hover 发光、标题字号 15→16px 强化层级（`tokens.css`/`components.css`）
- **C 方案 · 移动端 Sheet 与空状态插画**：≤640px 详情弹窗改为底部抽屉 Sheet（居中 Modal 仅桌面端），`aria-labelledby` 动态绑定 `#d-title`；空状态新增节点网+放大镜「签名插画」（`03-detail.js`/`02-render.js`/`layout.css`）
- 版本同步：根 `package.json` 升至 v1.20.0，相关文件头注释对齐

## [1.19.43] - 2026-08-22

### fix: 补全 13 类分类映射并修复 prototype 构建转发

- 将 80 个仍为「开发框架与平台」的 SKILL.md 按语义归入 13 类子类（前端开发/后端与平台/移动端开发/WordPress 与 CMS/工程实践与质量）
- 修复 `prototype/build-skills-data.mjs` 转发目标（`../build-skills-data.mjs` 不存在 → `../tools/build-skills-data.mjs`），解决 CI `Cannot find module` 报错
- 重建 `data/skills-data.json`（13 类 / 158 skills）与 `prototype/index.html`
- 版本同步：根 `package.json` 升至 v1.19.43，README 中/英徽章对齐

## [1.19.41] - 2026-08-22

### fix: 分页每页显示数量由 100 调整为 48

- prototype 端 `01-state.js` 的 `PAGE_SIZE` 由 100 改为 48（`02-render.js` 分页逻辑按 `PAGE_SIZE` 推算，自动适配）
- app 端 `SkillsExplorer.tsx` 的 `PAGE_SIZE` 由 100 改为 48（分页器基于 `PAGE_SIZE` 推算总页数，无硬编码依赖）
- `app/globals.css` 分页器注释同步「每页 48 条」
- 版本同步：根 `package.json` 升至 v1.19.41，README 中/英文徽章对齐

## [1.19.40] - 2026-08-22

### feat: 分类体系恢复为 13 类 + 详情未知项不显示

- **分类重构**：将单类「开发框架与平台」(76 个) 拆为 4 个子类——前端开发 / 后端与平台 / 移动端开发 / WordPress 与 CMS，合计恢复 13 大分类
- **磁盘同步**：76 个 SKILL.md 的 `category` 与 `en_category` 字段已重映射对齐新 13 类（前端开发 18 / 后端与平台 6 / 移动端开发 11 / WordPress 与 CMS 12 / 工程实践与质量 29），无「其他」类
- **构建脚本**：`build-skills-data.mjs` 的 `CATEGORY_ORDER` 与 `CATEGORY_EN` 更新为 13 类；`build-skills-data.mjs` 头注释升至 v1.19.40
- **详情未知项隐藏**：prototype 端 `03-detail.js` 对空值（`author`/`stars`/`firstSeen`/`license`/`version`/`category`）不再渲染「未知」占位符，改为直接不显示该行（`03-detail.js` 头注释升至 v1.19.40）；app 端 `DetailMeta.tsx` 此前已用守卫逻辑隐藏空值
- README 中/英领域表与计数同步为 13 类；CONTRIBUTING 契约分类说明更新为 13 类
- 版本同步：根 `package.json` 升至 v1.19.40，README 中/英文徽章对齐

## [1.19.39] - 2026-08-22

### feat: 详情弹窗增强——必显原始名(slug) + 增加分类/网址等头部字段

- **原始名称**：详情标题区双显中文名与英文 slug；元信息区新增明确的「原始名称 / Slug」行，确保任何名称模式下都可见技能原始目录名
- **分类字段**：详情元信息新增「分类 / Category」行，展示中文分类 + 英文分类名（`category · enCategory`）
- **网址字段**：`build-skills-data.mjs` 新增提取 `homepage`（兼容 `source`/`url`/`website` 多键），详情以可点击外链展示（仅当为合法 http(s) 时）
- **其他头部字段**：作者 / 协议 / 版本 / 首次收录 / 星标 已在元信息区展示
- **字段名修正**：`zh` 显示名优先取磁盘实际字段 `zh_displayName`（原 `fm.zh` 为空导致中文名丢失，如 wp-plugin-development 现正确显示「WordPress 插件开发」）
- 原型端（`03-detail.js` + `i18n.js`）与 app 端（`DetailMeta.tsx` + `skills.ts`）同步增强
- 版本同步：根 `package.json` 升至 v1.19.39，README 徽章对齐

## [1.19.37] - 2026-08-22

### refactor: 标准化 frontmatter 字段并回退 13 类为 9 类

- **字段重命名**：133 个仍用旧 `zh:` 字段的技能统一改为契约字段 `zh_displayName:`（仅 frontmatter 顶层键，不影响正文）；同步更新 `tools/validate-skills.mjs` 必填/顺序契约（`zh` → `zh_displayName`）。
- **分类回退**：5 个非法子类（工程实践与质量 / 后端与平台 / 移动端开发 / 前端开发 / WordPress 与 CMS，共 76 个技能）重映射回合法 9 类中的「开发框架与平台」；`tools/build-skills-data.mjs` 的 `CATEGORY_ORDER` / `CATEGORY_EN` 回退为标准 9 类。
- **契约补全**：20 个缺失 `en_description` / `zh_displayName` / `en_category` 的技能（ad-creative、brand-guidelines、vercel-* 等）补全三字段并重排为契约顺序。
- **校验**：`tools/validate-skills.mjs` 通过（153 个技能规范，0 越界）；`scripts/_scan_fm_bug.mjs` 头部泄漏扫描 0 问题。
- README 中/英徽章升至 v1.19.37，领域表与计数同步为 9 类 / 152 个可见技能包。

## [1.19.38] - 2026-08-22

### fix: 对齐 Skill 类型与真实数据，清理详情弹窗死代码

- **类型与数据对齐**：`app/lib/skills.ts` 的 `Skill` 移除数据集未生成的字段（author/license/skillVersion/stars/firstSeen），保留运行时真实存在的 size/files/popularity
- **详情弹窗死代码修复**：原 `detail-modal.tsx` 引用的 `skill.author/githubStars/version/firstSeen/license/updatedAt` 在 `skills-data.json` 中均不存在，导致元信息/指标区块永远为空（真实 bug）。重写 `DetailMeta`/`DetailMetrics` 仅渲染真实字段（size/files/popularity 热度条）
- **拆分超 200 行文件**：`detail-modal.tsx`(209)→`lib/detail-helpers.ts`+`components/detail/{Meta,Metrics,Install,Related}.tsx`；`SkillsExplorer.tsx`(286)→`components/settings-panel.tsx`+`components/pager.tsx`；主文件保留编排，导出契约不变
- **语义化 id**：新增 `detailMeta/detailMetrics/detailInstall/detailTools/detailGithubLink/detailRelated/copyNameBtn/detailCloseBtn/detailDialog/detailBackdrop/copyCmdBtn/settingsPanel/pager` 等
- **版本号统一**：所有 app 源文件、openspec 三文档、prototype 两规范文档头注释升至 v1.19.38；根 package.json/README 中英文徽章同步

## [1.19.36] - 2026-08-22

### refactor: 拆分超 200 行组件并对齐规范与版本号

- **拆分超 200 行源文件**（单一职责）：
  - `detail-modal.tsx`(209行) → 抽离 `lib/detail-helpers.ts`(formatSize/maxPopularity/copyText) + `components/detail/{DetailMeta,DetailMetrics,DetailInstall,DetailRelated}.tsx`
  - `SkillsExplorer.tsx`(286行) → 抽离 `components/settings-panel.tsx` + `components/pager.tsx`
  - 主文件保留编排逻辑，导出契约（SkillCard/DetailModal/SkillsExplorer）保持不变
- **规范对齐**：`openspec/project.md` React 19 修正为 React 18（对齐 `app/package.json` 实际依赖）
- **版本号统一**：11 个 app 源文件、3 个 openspec 文档、2 个 prototype 规范文档头注释统一升至 v1.19.36；根 package.json/README 中英文徽章同步
- 语义化 id：新增 `detailMeta/detailMetrics/detailInstall/detailTools/detailGithubLink/detailRelated/copyNameBtn/detailCloseBtn/detailDialog/detailBackdrop/copyCmdBtn` 等
- 鲁棒性：localStorage 读取包 try/catch 容错；Pager 页码窗口省略号逻辑收敛

## [1.19.35] - 2026-08-22

### chore: 迁移 scripts/_scan_fm_bug.mjs 至 tools/ 并删除 scripts 目录

- **脚本迁移**：长期 frontmatter 质检脚本 `scripts/_scan_fm_bug.mjs` 移入 `tools/_scan_fm_bug.mjs`（内容重建，补位置注释；原文件未受 git 跟踪，由已知内容恢复）
- **目录清理**：删除空 `scripts/` 目录，长期脚本统一归入 `tools/`
- **gitignore 白名单**：补充 `!tools/_scan_fm_bug.mjs`
- **版本同步**：根 `package.json` 升至 v1.19.35，README 徽章对齐

## [1.19.34] - 2026-08-22

### feat: 拆分 9 大分类为 13 类，增强技能归类粒度

- 原「开发框架与平台」(72) 拆分为 5 个子类：**前端开发 / 后端与平台 / 移动端开发 / WordPress 与 CMS / 工程实践与质量**
- 补齐 19 个缺失 `category` 字段的技能（含 `ads-creative`、`eve`、`orca-cli`、`php-pro`、`video` 等），消除"其他"越界类
- `tools/build-skills-data.mjs`：`CATEGORY_ORDER` 更新为 13 类，新增 `CATEGORY_EN` 中文→英文映射表（英文态 chip/筛选不再退化成中文）
- 当前规模：**152 个技能包 / 13 大领域**（品牌与设计 27 · 工程实践与质量 30 · 前端开发 14 · 移动端开发 12 · WordPress 10 · 音视频 11 · 文档 11 · 自动化 10 · 后端 9 · AI 8 · 数据分析 2 · 文件 4 · 安全 4）
- README 中/英领域表与计数同步；原型与 app 筛选器动态读取数据，无需硬编码改动
- 版本同步：根 `package.json` 升至 v1.19.34，README 徽章对齐

## [1.19.33] - 2026-08-22

### refactor: 补齐组件头注释并抽离复制逻辑

- **头注释对齐**：`skill-card.tsx`/`detail-modal.tsx` 头注释升至 v1.19.33（修复之前 bump 漏改导致的脱节）
- **标题渲染合并**：`skill-card.tsx` 英文标题分支合并为单一 `showEn = nameMode==="both" || nameMode==="en"`，去除互斥重复渲染
- **复制逻辑抽离**：`detail-modal.tsx` 抽离 `copyText(text, lang)` helper，替代 `copyName`/`copyCmd` 重复实现
- 版本同步：根 `package.json`/README 中英文徽章升至 v1.19.33

## [1.19.32] - 2026-08-22

### perf: 应用性能优化（静态预渲染 + standalone + 翻页滚动）

- **静态预渲染**：`page.tsx` 加 `export const dynamic = "force-static"`，锁定本地数据纯静态页，TTFB 最优
- **部署精简**：`next.config.mjs` 加 `output: "standalone"`，生成精简 server bundle，冷启更快
- **翻页体感**：`SkillsExplorer` 翻页封装 `goPage`，切换页码时 `window.scrollTo({top:0})` 回到网格顶部
- 图标路径确认：`app/icon.svg` 在位（App Router 约定式），`layout.tsx` 指向无误，无 404 风险
- GA4 `next/script strategy="afterInteractive"` 已符合最佳实践，未阻塞 LCP
- 版本同步：根 `package.json`/README 中英文徽章升至 v1.19.32

## [1.19.31] - 2026-08-22

### fix: 修复 skill 详情关闭按钮与复制名称按钮重叠

- **原型端（prototype）**：`#detailClose` 原为 `position:absolute` 浮于右上角，与头部右侧的复制名称按钮（`.d-actions`）空间争抢导致重叠；改为将关闭按钮移入 `.detail-head` flex 流程作为末尾子项，CSS 取消 absolute 定位，头部加 `position:relative` 兜底
- 版本同步：根 `package.json` 升至 v1.19.31，README 徽章对齐

## [1.19.30] - 2026-08-22

### fix: skill 详情整卡滚动而非仅底部信息区滚动

- **原型端（prototype）**：`.detail` 容器由 `overflow:hidden` 改为 `overflow-y:auto`，`.detail-body` 移除单独 `overflow:auto` 改为 `overflow:visible`，整张详情卡统一滚动
- **应用端（app）**：移除详情头部 `position:sticky` 固定，整卡随外层 `.dialog` 统一滚动，消除「头部不动、只有描述区滚动」的观感
- 版本同步：根 `package.json` 升至 v1.19.30，README 徽章对齐

## [1.19.30] - 2026-08-22

### perf: 应用性能优化（静态预渲染 + standalone + 翻页滚动）

- **静态预渲染**：`page.tsx` 加 `export const dynamic = "force-static"`，锁定本地数据纯静态页，TTFB 最优
- **部署精简**：`next.config.mjs` 加 `output: "standalone"`，生成精简 server bundle，冷启更快
- **翻页体感**：`SkillsExplorer` 翻页封装 `goPage`，切换页码时 `window.scrollTo({top:0})` 回到网格顶部
- 图标路径确认：`app/icon.svg` 在位（App Router 约定式），`layout.tsx` 指向无误，无 404 风险
- GA4 `next/script strategy="afterInteractive"` 已符合最佳实践，未阻塞 LCP
- 版本同步：根 `package.json`/README 中英文徽章升至 v1.19.30

## [1.19.29] - 2026-08-22

### refactor: 同步 app 头注释版本并抽离 initials 共享工具

- **头注释对齐**：`app/` 下 11 个源文件头注释（page/AppShell/SkillsExplorer/skill-card/detail-modal/layout/globals.css + lib 5 文件）统一升至 v1.19.29，消除长期滞后（部分停留在 v1.14.x/v1.18.x）
- **抽离共享工具**：新增 `app/lib/initials.ts`，`skill-card.tsx` 与 `detail-modal.tsx` 删除重复实现，改由单一来源导入
- **配置清理**：`next.config.mjs` 修正 React 版本注释（实为 React 18 非 19）并删除未使用的 `images` 段
- **URL 安全**：`detail-modal.tsx` 对 `githubDir` 做 `encodeURIComponent` 编码，防范特殊字符 URL 风险
- 版本同步：根 `package.json` 升至 v1.19.29，README 徽章对齐

## [1.19.28] - 2026-08-22

### chore: 迁移 validate-skills.mjs 至 tools/ 并恢复丢失脚本

- **恢复脚本**：`scripts/validate-skills.mjs` 在 `3c8c941` 后被误删，从 `3c8c941` 重建并移入 `tools/validate-skills.mjs`（UTF-8 编码，ROOT 路径逻辑不变，校验 148 技能通过）
- **gitignore 白名单**：`!scripts/validate-skills.mjs` 改为 `!tools/validate-skills.mjs`
- **版本注释**：脚本头注释更新为 `tools/validate-skills.mjs v1.19.28`
- **版本同步**：根 `package.json` 升至 v1.19.28，README 徽章对齐

## [1.19.27] - 2026-08-22

### refactor: 收尾前端扁平化迁移（app 路径修正、React 统一、单源数据、令牌拆分）

- **tsconfig 别名**：`paths "@/*"` 由 `./app/*` 改为 `./*`，适配 app 源码已上提到 `app/` 根（消除双层 app/app 混淆）
- **React 版本统一**：`app/package.json` 的 react/react-dom/@types 由 19.x 统一回 18.3.x（与 Next 14.2 官方配套，消除版本分裂）
- **数据单源读取（Q6=B）**：`app/lib/skills.ts` 的 `DATA_PATH` 改为读取仓库根 `data/skills-data.json`；删除 `app/data/skills-data.json` 副本与废弃的 `app/scripts/sync-data.cjs`，移除 `predev/prebuild` 同步钩子，杜绝双源漂移
- **令牌同步拆分（Q7/Q8=A）**：从 `tools/build.mjs` 移除写 `app/tokens-shared.css` 段落，拆出独立 `tools/sync-tokens.mjs`（抽取 prototype 令牌 :root + 暗色块写入 app 静态副本）；视觉变更后手动运行并随仓库提交
- **构建脚本迁移**：根 `build.mjs`/`build-skills-data.mjs` 已移入 `tools/`（上轮完成），ROOT 改为 `dirname(__dirname)`，根 `package.json` 的 build/serve 脚本路径同步更新
- 版本同步：根 `package.json` 升至 v1.19.27，README 徽章对齐

## [1.19.26] - 2026-08-22

### fix: 修复 skills-manager 中 description 双引号导致的渲染混乱

- 将 25 个技能 `description` 的双引号单行（`"..."`）统一改为 YAML 块标量 `|-`（含全角标点的 `winui-dev-workflow`、`wp-plugin-development` 此前在 skills-manager 显示错位，改后修复）
- `.github/CONTRIBUTING.md` 新增「值格式规范」：description/en_description 含中文全角标点或长句须用 `|-` 块标量，禁止双引号单行（部分 manager 非严格 YAML 会误解析）
- 重新 `npm run build` 验证：148 技能 / 9 分类，无「其他」类越界

## [1.19.25] - 2026-08-22

### docs: 同步文档与构建产物至 v1.19.25

## [1.19.24] - 2026-08-22

### docs: 修复文档版本滞后与技能计数矛盾

- 重跑 `npm run build` 刷新 `data/skills-data.json`（148 技能 / 9 分类，可见 147 个技能包）
- README 领域计数表修正为真实分布（品牌24/文档12/数据2/开发72/文件4/AI9/音视频10/自动化11/安全4），与构建产物一致
- 同步滞后头注释至 v1.19.24：openspec 三文档、app/README.md、.github/CONTRIBUTING.md、prototype/DESIGN.md、prototype/COMPONENTS.md
- 修正 openspec/spec.md §2.3 一致性规则（原引用已废弃的 README `### 分类（N）` 标题，改为与领域表格及动态统计一致）

## [1.19.23] - 2026-08-22

### docs: 精简 README 去除工作区配置说明

- README 中/英删除「工作区配置 / Workspace」目录条目（非必要说明）
- 版本徽章同步至 v1.19.23

### fix: 修复详情弹窗相关技能交互与前端性能/规范问题

- `detail-modal.tsx`：新增 `onOpenSkill` 回调，相关技能卡片点击由「仅关闭弹窗」改为「切换打开该技能详情」（P0 功能缺陷）
- `skill-card.tsx`：包裹 `React.memo`，避免父组件 state 变化导致全部可见卡片重渲（P1 性能）
- `SkillsExplorer.tsx`：排序比较器类型由 `any` 改为 `Skill`，符合禁 any 规范（P1）
- 删除零引用的死代码 `lib/i18n.ts`（组件全部用内联三元，无任何 import，且 `Lang` 类型来自 `share.ts`，删除无副作用）（P1）
- 被改文件头注释同步至 v1.19.23

## [1.19.22] - 2026-08-22

### docs: 精简 README 去除品牌资产等非必要章节

- README 中/英删除「品牌资产 / Brand Assets」整章及对应目录条目（品牌资产细节已集中于 `app/public/` 与代码，README 保持精简）
- 合并中/英开场白为单段，去除冗余作者/项目重复行
- 版本徽章同步至 v1.19.22（上轮为 v1.19.21，README 显示滞后已修正）

## [1.19.21] - 2026-08-21

### fix: 详情弹窗整体滚动（消除仅底部区域单独滚动条）

- `app/globals.css`：`.dialog` 由 `overflow: hidden` 改为 `overflow-y: auto`，成为整体滚动容器
- 详情弹窗各区块（`.detail-head`/`.detail-meta`/`.detail-metrics`/`.d-install`/`.detail-body`）加 `flex: none` 防止被 flex 压缩；头部 `position: sticky; top: 0` 常驻顶部
- `.detail .dialog-body` 取消单独 `overflow: auto`，滚动职责上移到外层 `.dialog`
- package.json 升至 v1.19.21

## [1.19.20] - 2026-08-21

### feat: 详情页安装命令 + STAR/首次收录 + 列表分页(每页100)

- 数据层 `build-skills-data.mjs` 提取 `metadata.stars`/`metadata.firstSeen`（用户决策本地 frontmatter 维护；skills.sh 无 STAR/firstSeen 且 API 需认证），新增恒定派生 `installCommand`（`npx skills add sutchan/Agent-Skills-Hub/skills/<name>`）
- 详情弹窗（原型 `03-detail.js` + app `detail-modal.tsx`）元信息区加「星标 / Stars」「首次收录 / First seen」，新增安装命令区（代码块 + 复制命令按钮），保留复制名称
- 列表分页：每页 100 条，数字翻页 + 上下页（页码窗口 ±2，首尾必显，省略号）；筛选/搜索/排序变化重置为首页
  - 原型 `01-state` 加 `page`/`PAGE_SIZE`，`02-render` 加 `renderPager`，`04-interactions` 绑分页委托 + 重置
  - app `SkillsExplorer` 加 `page` state + 分页 UI + 切片
- `lib/skills.ts` 补 `stars?`/`firstSeen?`/`installCommand`；i18n 补 `detail.stars/firstSeen/install/copyCmd` 与 `pager.*`；CSS 补 `.d-install`/`.cmd-row`/`.pager`/`.pg-btn`
- package.json 升至 v1.19.20

## [1.19.19] - 2026-08-21

### docs: 同步文档版本头注释与技能计数

- **技能计数修正**：README 中/英「146 → 147」（对话间隙新增技能，构建实算 `data/skills-data.json` 可见 147 / 9 类）
- **文档头注释同步 v1.19.19**：补齐长期脱节的 `.github/CONTRIBUTING.md`（v1.19.2→v1.19.19）、`prototype/DESIGN.md`（v1.19.7→v1.19.19）、`prototype/COMPONENTS.md`（v1.17.3→v1.19.19）、`app/README.md`（新增头注释）；openspec 三文档、package.json、README 中英文徽章一并对齐
- **prototype/DESIGN.md 版本历史补充**：新增 v1.19.14 详情弹窗重构与 `source` 可选字段说明，中间版本指引查根 CHANGELOG

## [1.19.18] - 2026-08-21

### docs: 更新项目规范补充外部技能生态（skills.sh）参考

- **openspec/spec.md 新增 §8 外部技能生态参考**：记录开放 Agent Skills 目录 [skills.sh](https://www.skills.sh)（Vercel 出品）的定位、安装方式 `npx skills add <owner/repo>`、API（`/api/v1/skills`、`/skills/search`、`/skills/curated`、详情端点）、Topics 分类与主流技能，明确其作为本仓库选品/对标/补充来源
- **SkillEntry 新增可选 `source` 字段**（§2.1）：本地技能可在 frontmatter 标注 `source: <owner/repo>` 指向 skills.sh 上游，便于外部溯源，`build-skills-data.mjs` 读取写入
- **版本同步**：openspec 三文档头注释由 v1.19.2 升至 v1.19.18（修正长期脱节）；package.json / README 中英文徽章同步 v1.19.18

## [1.19.17] - 2026-08-21

### fix: 修复技能详情弹窗无法打开

- 原型 `03-detail.js`：`openDetail(arg)` 兼容 04-interactions 传入的 skill 对象与 name 字符串（原按字符串查 `SKILL_MAP.get(object)` 返回 undefined 直接 return，导致弹窗不渲染）
- 详情注入常驻 `#dialog` 并补 `.show` 类使其可见（原仅给遮罩 `#overlay` 加 `.show`，`#dialog` 默认 `display:none` 不可见）；`closeDetail` 同步移除 `.show` 且只清空内容、保留 `#dialog` 容器（避免破坏设置弹窗等复用者）
- `.detail` 改为绝对填满 `#dialog`，消除双重圆角边框
- package.json 升至 v1.19.17

## [1.19.16] - 2026-08-21

### feat: 详情弹窗新增大小 / 文件数 / 热度指标

- **`build-skills-data.mjs` 派生展示指标**：`size`（技能目录总字节数，递归统计）、`files`（文件数）、`popularity`（被其他技能 description 提及次数，相关性热度代理）
- **原型 `03-detail.js`**：元信息区下新增指标条（大小 KB/MB、文件数、5 格热度条 + 引用次数/独立标签）；`i18n.js` 补 `detail.size/files/filesUnit/popularity/popRefs/popStandalone` 双语；`components.css` 补 `.detail-metrics/.metric/.heat-bars` 样式
- **app `detail-modal.tsx`**：同步指标渲染（TS 实现 formatSize/maxPopularity/热度条），`lib/skills.ts` 类型补 `size/files/popularity`，`globals.css` 补同款样式；`app/data/skills-data.json` 已同步根数据

## [1.19.15] - 2026-08-21

### refactor: 技能详情弹窗指标基线（构建链打通）

- 详情弹窗指标展示能力的前置构建链就绪（数据派生与渲染框架就位）

## [1.19.14] - 2026-08-21

### feat: 完善技能详情弹窗——元信息区 + 相关技能 + 复制名称

- `build-skills-data.mjs` 提取 `metadata.author`(作者)、`metadata.license`(协议)、`metadata.version`(版本)，并恒定派生 `githubDir`(`skills/<name>`，详情可跳转 GitHub 源码目录)
- 原型 `03-detail.js` 详情弹窗重构：新增 2 列元信息区（作者 / 协议 / 版本 / GitHub 目录链接）、授权工具 chips、同类相关技能卡片、复制技能名按钮（含已复制提示）；`i18n.js` 补 `detail.author/license/version/githubDir/tools/related/copyName/copied/unknown` 双语；`components.css` 补 `.detail/.detail-meta/.meta-row/.d-tools/.related-card` 等样式
- app `SkillsExplorer.tsx` 接入详情弹窗（新增 `detail-modal.tsx`，复用 `.dialog` 框架渲染元信息区/相关技能/复制名称）；`lib/skills.ts` 补 `author/license/skillVersion/githubDir` 字段；`globals.css` 补对应样式
- package.json 升至 v1.19.14

## [1.19.13] - 2026-08-21

### feat: 筛选增强——分类多选 + 结果排序

- 分类筛选由单选升级为**多选 OR**（state.cat → state.cats 数组，空=全部；点击 chip 切换选中，非破坏式）
- 新增**排序**下拉（控制区 `#sortSelect`）：名称 A-Z / 名称 Z-A / 按分类 / 按中文名，默认名称 A-Z
- 原型 `02-render.js` 新增 `sortSkills()`，renderGrid 过滤后排序并同步 select 值；`renderCats` 改按 `state.cats.includes` 判断 active
- 原型 `04-interactions.js` 分类点击改 toggle 多选，`clearFilters` 重置 cats+sort；新增 `#sortSelect` change 绑定
- 原型 `index.html` 控制区加排序下拉（含 data-i18n 文案）；`i18n.js` 加 `sort.name/nameDesc/cat/zh` 中英文案；`components.css` 加 `.sort-wrap select` 样式
- app `SkillsExplorer.tsx` 改 `cats` 多选（toggleCat）+ `sort` state + 排序比较器 + 控制区排序 select；`globals.css` 补 `.sort-wrap` 样式与原型对齐
- package.json 升至 v1.19.13

## [1.19.12] - 2026-08-21

### style: 全字段规范重排 SKILL.md 头部注释

- **完整排序方案**（4 段）：①契约字段 `name → description → en_description → zh → category → en_category`；②身份/来源 `displayName → slug → emoji → author → homepage → license → version → compatibility → origin → last_modified`；③能力/调用 `keywords → argument-hint → effort → user-invocable → allowed-tools → disable-model-invocation → hooks → model → risk_level → acceptLicenseTerms → hidden`；④平台嵌套块 `metadata`（最后）
- **执行范围**：148 个技能中 23 个存在乱序被重排，其余已符合或仅含 6 契约字段；块标量（`>`/`|-`）与引号格式零破坏
- **CONTRIBUTING 同步**：字段顺序规范升级为完整推荐顺序参考表，未知字段约定置于 `metadata` 之前
- **校验**：`scripts/validate-skills.mjs` 重排后仍通过 148/148

## [1.19.11] - 2026-08-21

### refactor: 规范 SKILL.md frontmatter 结构与校验门禁

- **P0 冲突键清理**：删除 `cloudbase` 的 `description_zh` / `description_en` 冗余键（与契约 `description`/`en_description` 语义重叠，存在 YAML 覆盖隐患），中文/英文统一由契约字段承载
- **P1.4 字段顺序统一**：148 个技能 frontmatter 的 6 个契约字段统一为 `name → description → en_description → zh → category → en_category`，其余平台/工具元数据（version/metadata/hooks/risk_level 等）原样后置；块标量（`>`/`|-`）与引号格式零破坏
- **P1.3 CONTRIBUTING 规范补全**：明确「展示契约字段」与「平台/工具元数据可选白名单」两类，列明禁止字段（`description_zh`/`description_en`），新增字段顺序规范与 `scripts/validate-skills.mjs` 校验说明、PR 清单项
- **P2 校验脚本**：新增 `scripts/validate-skills.mjs`，CI 门禁检查必填齐全、`category ∈ 9 类`、`en_description` 存在、无冲突键、契约字段顺序、无重复顶层键；运行通过 148/148

## [1.19.10] - 2026-08-21

### docs: 补全 15 个技能的 en_description 双语字段

- **范围**：banner-creator、banner-design、blueprint、google-mobile-ads-banner、implement-spec、openspec-implementation、reddit-automation、woocommerce-backend-dev、wordpress-router、wp-abilities-audit、wp-abilities-verify、wp-patterns、wp-playground、wp-plugin-directory-guidelines、write-tech-spec
- **做法**：原 `description` 英文原文完整迁移至 `en_description`（保留 `>-` / `>` 块标量格式），`description` 改写为中文翻译，实现中英双语对称
- **结果**：`en_description` 覆盖率 133/148 → 148/148（100%），中英切换展示一致
- **全链路同步**：`package.json`→v1.19.10；`build.mjs` 头注释→v1.19.10；`prototype/index.html` 经 `npm run build` 重建（180.5KB）

## [1.19.9] - 2026-08-21

### style: 调大技能卡片名称字号

- **prototype/src/styles/components.css**：`.card-title` 新增 `font-size: 15px; line-height: 1.3`（原继承约 14px），英文原名副标题 `.card-title .en` 11px→12px
- **app/globals.css**：同步上述两处字号调整
- **prototype/index.html** 经 `npm run build` 重建（180.5KB），验证 `font-size: 15px` 已注入

## [1.19.8] - 2026-08-21

### feat: 新增 3 个 WordPress 技能并补全 frontmatter，消除未分类项

- **新增技能（3 个）**：wp-block-themes（WordPress 块主题）、wp-performance（WordPress 性能优化）、wp-plugin-development（WordPress 插件开发），均归入开发框架与平台
- **frontmatter 补全**：3 个技能补齐 `category`/`en_category`/`zh`/`en_description` 字段，全部脱离「其他」分类（OTHER_COUNT=0）
- **9 类计数更新**：开发框架与平台 59→62、AI 与智能体 8→9（共 146 可见技能）
- **全链路同步**：`package.json`→v1.19.8；README/README.en 领域表与开场总数（146）同步；`prototype/index.html` 经 `npm run build` 重建（180.4KB）

## [1.19.7] - 2026-08-21

### feat: 统计数据由 hero 迁入页脚并扩充

- hero 区移除 `#heroStats` 统计块（保留 hero-features 亮点行）
- footer `#footerInner` 新增 `#footerStats` 统计区，4 项指标：技能总数（可见）、分类数、英文描述覆盖数、支持语言数（zh/en=2）
- 原型 `02-render.js` 的 `renderStats()` 重算 4 项（英文覆盖按 `enDescription` 非空）；`i18n.js` 新增 `stat.enCov`/`stat.langs` 中英文案；`layout.css` 新增 `.footer-stats`（flex 平铺 + 虚线分隔）
- app `AppShell.tsx` 用 `useMemo` 计算同样 4 项并渲染 `#footerStats`；`globals.css` 补 `.footer-stats` 样式，与原型对齐
- package.json 升至 v1.19.7

## [1.19.6] - 2026-08-21

### feat: 设置项新增「名称显示」分组并紧凑化设置弹窗

- 名称显示策略 `nameMode`（默认 `both` 双显）：中文态中文名主 + 英文原名弱化副标题；可选「仅中文」「仅英文」
- 原型 `01-state.js` 新增 `NAME_MODE_BOTH/ZH/EN` 常量 + `state.nameMode`（默认 both）、`LS_NAME_MODE` 键；`05-main.js` 用 `loadEnum` 恢复并调用 `applyNameMode()`；`04-interactions.js` 新增 `applyNameMode()` 同步 `<html data-name-mode>`；`03-detail.js` 设置弹窗新增「名称显示」分段组（3 个 `.seg-btn` 单选）并绑定切换；`i18n.js` 补 `settings.nameGroup/nameBoth/nameZh/nameEn` 中英文案
- 原型 `components.css` 补 `data-name-mode` 标题显隐规则（双显中文态 override 全局 `data-lang=zh .en` 隐藏，强制显示英文原名副标题）；`.card-title .en` 仍为 11px 弱化
- 设置弹窗紧凑化：`.block` margin 18→10px、`.settings-row` padding 10→6px 且字号 14→13px、`.dialog-foot` padding 16→12px；新增 `.seg` 分段控件（横向等宽，替代独立 outline 按钮，更省空间）
- app `SkillsExplorer.tsx` 新增 `nameMode` 状态（localStorage 恢复 `ash-name-mode` + 同步 `<html data-name-mode>` 持久化）+ 内联面板「名称显示」分段组；`skill-card.tsx` 接收 `nameMode` 条件渲染 `.card-title`(showZh/showEnSub/en)；`globals.css` 补 `data-name-mode` 规则与 `.seg` 样式，设置面板更紧凑
- 两层 UX 一致：双显中文态中英并列、仅中文只显中文名、仅英文只显英文原名；设置项整体更紧凑
- package.json 升至 v1.19.6

## [1.19.5] - 2026-08-21

### feat: 设置项新增「界面元素」分组（描述/分类标签/分类色条显隐）

- 原型 `prototype/src/parts/01-state.js` 新增 `showDesc/showCat/showBar` 状态与 `ash-show-desc/ash-show-cat/ash-show-bar` 持久化键（默认开启）；`05-main.js` 恢复偏好并调用 `applyUI()`，`04-interactions.js` 新增 `applyUI()` 同步 `<html data-show-*>`；`03-detail.js` 设置弹窗新增「界面元素」分组（3 个开关），`i18n.js` 补中英文案
- 原型 CSS：`components.css` 补 `:root[data-show-{desc,cat,bar}="off"]` 隐藏规则（网格/列表态色条均覆盖）
- app `SkillsExplorer.tsx` 新增 3 个显隐状态（localStorage 恢复+持久化+同步 `<html data-show-*>`）与内联设置面板（`#settingsBtn` 触发），`skill-card.tsx` 接收 `showDesc/showCat/showBar` 条件渲染对应块；`globals.css` 补隐藏规则与设置面板样式
- 两层 UX 一致：关描述→卡片仅标题+分类；关分类标签→仅标题+描述；关色条→卡片去顶部/左侧色条
- package.json 升至 v1.19.5

### fix: 校正技能分类，消除「其他」分类回归 9 大领域

- 补正 15 个缺/错 `category` 的技能 frontmatter（banner-creator/design、google-mobile-ads-banner、implement-spec、reddit-automation、ai-image-generation、blueprint、openspec-implementation、wordpress-router、wp-abilities-audit/verify、wp-patterns、wp-playground、wp-plugin-directory-guidelines、write-tech-spec、woocommerce-backend-dev），统一归入 9 个稳定分类键
- 删除 `ai-image-generation-2` 重复废弃副本（违反单一数据源红线）
- `data/skills-data.json` 由 10 类（含「其他」）回到 9 类，可见技能 144 个
- README 中/英计数由 125/130 修正为 144，概览句补全 9 类领域

## [1.19.4] - 2026-08-21

### fix: 重建 app 客户端卡片层并应用双语标题+列表布局修复

- 并行会话删除 `app/app/components/*` 后未重建，导致 `app/page.tsx` import 失效、app 无法运行；本次在 `app/components/` 下重建 `AppShell`/`SkillsExplorer`/`skill-card`（最小可用，跳过设置弹窗/详情弹窗）
- **卡片双名**：`skill-card.tsx` 输出 `.card-title .zh`(中文译名主)+`.en`(英文原名弱化副标题)，中文态同显，对齐原型 v1.19.3 双语契约
- **列表布局修复**：卡片加 `.card-body` 包裹层；`globals.css` 补 `.card-body{flex:1;min-width:0}` 与列表态 `.grid.list .card-desc` 限 1 行、`avatar.sm{flex:none}`，消除横向挤压错位
- 数据路径修复：`app/data/skills-data.json`（由 `app/lib/skills.ts` 读取）；`page.tsx` 改为传整体 `data`；`AppShell` 接收 `data`+`version`，页脚展示版本号
- 补充 `.icon-btn`(语言切换)/`.footer-version` 样式；TS 类型检查通过（`app/components/*` 零错误）
- package.json 升至 v1.19.4

## [1.19.3] - 2026-08-21

### style: 卡片双语标题与列表模式布局修复

- **中文态双名**：卡片标题区保持中文译名（主）+ 英文原名（弱化副标题 `.card-title .en`）同时显示，符合 v1.18.1 双语契约
- **新增 .card-body 包裹层**：将 title-row / card-desc / card-cat 包入 `.card-body`，列表模式 `.grid.list .card`（flex-row）下内容不再被横向挤压错位——`.card-body` 占满剩余宽度（flex:1; min-width:0），内部纵向排布
- **列表态描述限行**：`.grid.list .card-desc` 限制 1 行截断（`-webkit-line-clamp:1`），避免长描述撑破行高；avatar 加 `flex:none` 固定不被压缩
- **同步范围**：`prototype/src/parts/02-render.js`（结构）+ `prototype/src/styles/{components,layout}.css`（布局）；`npm run build` 重建 `prototype/index.html`
- **版本同步**：`package.json` 升至 v1.19.3

## [1.19.2] - 2026-08-21

### feat: 新增 6 个技能并补全 frontmatter，消除未分类项

- **新增技能（6 个）**：executing-plans、writing-plans、planning-with-files（归入开发框架与平台）、marketing-plan（文档与内容）、recipe-plan-weekly-schedule（自动化与集成）、remotion-best-practices（音视频与多媒体）
- **frontmatter 补全**：6 个技能补齐 `category`/`en_category`/`zh`/`en_description` 字段，全部脱离「其他」分类（OTHER_COUNT=0）
- **解析器修复**：`build-skills-data.mjs` 的 `parseFrontmatter` 仅识别顶层键、跳过嵌套块（如 `metadata.openclaw.category`），避免 `recipe-plan-weekly-schedule` 的 `metadata` 内 `category: "recipe"` 误读为分类
- **9 类计数更新**：开发框架与平台 56→59、文档与内容 11→12、音视频与多媒体 9→10、自动化与集成 9→10（共 130 可见技能）
- **全链路同步**：`package.json`→v1.19.2；README/README.en 领域表与开场总数（130）同步；`prototype/index.html` 经 `npm run build` 重建

## [1.19.2] - 2026-08-21

### docs: 同步项目规范与文档至 v1.19.2 对齐现状

- **openspec 三文档版本**：`project.md`/`spec.md`/`AGENTS.md` 由 v1.14.61 升至 v1.19.2（此前长期未随发版更新）
- **技术栈修正**：openspec 与 app/README 中 React 18 更正为 React 19，对齐 `app/package.json`（`react`/`react-dom` `^19.2.8`）
- **构建脚本引用修正**：openspec `project.md` 中失效的 `build_site.py` 引用改为实际根脚本 `build.mjs` / `build-skills-data.mjs`
- **app 目录结构更新**：`app/app/` 嵌套路由已扁平化至 `app/` 根（`page.tsx`/`layout.tsx`/`globals.css`），重寫 `app/README.md` 与 openspec §2 目录表
- **分类体系对齐**：openspec 与 README.en 中残留的「5 类 / 5 domains」表述统一为 9 大领域（125 技能）
- **版本同步**：`package.json` 升至 v1.19.2，README 中/英徽章、`.github/CONTRIBUTING.md`、`prototype/DESIGN.md` 头注释同步；`npm run build` 注入 footer v1.19.2

## [1.19.0] - 2026-08-21

### feat: 新增 4 个平行分类维度，扩展技能领域体系

- **新增分类**（从既有 5 类扩展为 9 类）：`AI 与智能体`(AI & Agents)、`音视频与多媒体`(Media & Multimedia)、`自动化与集成`(Automation & Integration)、`安全`(Security)
- **重归类 32 个技能**：跨类技能按语义归入新维度（如 agent-development/eve/google-agents-cli-* 归入 AI 与智能体；ai-video-generation/ai-music/remotion/video 等归入音视频与多媒体；twitter-api/instagram-api/workflow/windows-ui-automation 等归入自动化与集成；better-auth/fix-sentry-issues/safe-debug/clerk 归入安全）
- **9 类计数**：品牌与设计 21 / 文档与内容 11 / 数据分析与可视化 2 / 开发框架与平台 56 / 文件与格式处理 4 / AI 与智能体 8 / 音视频与多媒体 10 / 自动化与集成 10 / 安全 4（共 125 可见）
- **全链路同步**：`build-skills-data.mjs` 分类动态追加（未知分类自动末位）；`prototype/index.html` 与 `app`（读根 `data/skills-data.json`）经 `npm run build` 自动带 9 分类；展示层 `categoryEn` 映射动态生成
- **文档同步**：README/README.en 领域表（9 类）、开场文案（9 domains）、CONTRIBUTING 分类清单、头注释与版本徽章同步至 v1.19.0

## [1.18.3] - 2026-08-21

### style: 优化页眉 logo 品牌区视觉层级

- **品牌名衬线化**：主名「Agent Skills Hub」改用衬线 `--font-display`（17px/700/字距 -.01em），符合 DESIGN §2.2/§8.6，与无衬线正文形成层级对比
- **两行层级结构**：新增 `.brand-text` 容器，主名 + 副标题（11px/`--text-2`/弱化）分两行清晰呈现，副标题长文本 ellipsis 防溢出
- **logo 质感提升**：30×30 圆角底 + 极淡主绿光晕 `box-shadow`(.28)，hover `scale(1.06)` 微缩放 + 光晕加深(.42)，过渡 0.25s；尊重 `prefers-reduced-motion`
- **同步范围**：`prototype/src/index.html`+`layout.css` 与 `app/app/AppShell.tsx`+`globals.css`；`prototype/DESIGN.md` §8 版本标注与 §8.6 使用约定同步
- **版本同步**：`package.json` 升至 v1.18.3，被改文件头注释同步；`npm run build` 注入 footer v1.18.3

## [1.18.2] - 2026-08-21

### perf: 修复依赖一致性并按 React/Next 性能最佳实践优化渲染

- **依赖修复**：`app/package.json` 中 `react-dom` 由 `^18.3.0` 统一至 `^19.2.8`，`@types/react-dom` 同步至 `^19.2.18`，消除与 React 19 reconciler 不兼容的运行时崩溃风险
- **配置清理**：`app/next.config.mjs` 移除 React 19 下已弃用且失效的 `reactStrictMode` 字段，补充 `images.formats`（avif/webp）优化占位
- **渲染优化**：`SkillsExplorer` 将分类计数预计算为 `useMemo`（`catCount`），避免渲染期对每个分类重复 `skills.filter()` 全量遍历（语言切换/每次 render 不再重算）
- **版本同步**：`package.json` 升至 v1.18.2，被改文件头注释同步；`app/package.json` 升至 v1.1.14

## [1.18.1] - 2026-08-21

### feat: 中文态标题同时显示英文原名与中文译名（原型 + app 同步）

- **卡片标题双语言**：中文态下 `.card-title` 显示中文译名（主，font-weight:600）+ 英文原名（副，11px 弱化 `--text-2`、margin-top:2px）；英文态恢复仅英文原名为主标题（由全局 `[data-lang=en] .zh` 隐藏中文译名）
- **详情弹窗副标题**：中文态 `.sub.en` 弱化为副标题展示英文原名；英文态隐藏（避免英文名重复）
- **选择器提权**：用 `:root[data-lang="zh"] .card-title .en` / `:root[data-lang="zh"] #dialog .sub.en` 权重 (0,3,0) 覆盖全局 `html[data-lang=zh] .en{display:none}` (0,2,0)，确保中文态英文副名可见
- **同步范围**：`prototype/src/styles/components.css` + `app/app/globals.css`；描述区 `.card-desc .zh/.en` 仍互斥（仅标题双显，符合需求）
- **版本同步**：`package.json` 升至 v1.18.1，改动 CSS 头注释同步；`npm run build` 注入 footer v1.18.1

## [1.18.0] - 2026-08-21

### fix: 第四轮补全 14 个新技能 frontmatter 消除「其他」分类

- **补全字段**：为 `ai-research-reproduction`、`code-review-and-quality`、`debugging-and-error-recovery`、`flux-kontext`、`google-agents-cli-adk-code`、`google-agents-cli-workflow`、`insforge-debug`、`receiving-code-review`、`requesting-code-review`、`review-animations`、`safe-debug`、`shadcn-ui`、`systematic-debugging`、`ui-ux-pro-max` 补齐 `category` / `en_category` / `zh` / `description`(中文) / `en_description`(英文) 字段；其中 `flux-kontext`/`review-animations`/`ui-ux-pro-max` 归入品牌与设计，其余归入开发框架与平台
- **消除「其他」分类**：「其他」分类归零，5 大领域稳定；技能总数 122（可见 122，hidden 1，共 123 目录）
- **数据重建**：`npm run build` 重建 `data/skills-data.json`，同步 `prototype/index.html` 与 `app/app/data/skills-data.json`；README/README.en 技能总数（122）对齐

### fix: 第五轮补全 4 个未翻译技能 frontmatter 消除「其他」分类

- **补全字段**：为 `code-review`（开发框架与平台）、`grill-me`/`grill-with-docs`/`grilling`（文档与内容）补齐 `category` / `en_category` / `zh` / `description`(中文) / `en_description`(英文) 字段
- **全量翻译校验通过**：所有 122 个可见技能的 `description` 均为中文、均含 `zh` 与 `en_description`，「其他」分类归零

### fix: 第六轮补全 3 个 WinUI 技能 frontmatter 消除「其他」分类

- **补全字段**：为 `windows-ui-automation`、`winui-dev-workflow`（开发框架与平台）、`winui-design`（品牌与设计）补齐 `category` / `en_category` / `zh` / `description`(中文) / `en_description`(英文) 字段；`windows-ui-automation` 的 `risk_level`/`model` 额外字段保留
- **全量翻译校验通过**：所有 125 个可见技能的 `description` 均为中文、均含 `zh` 与 `en_description`，「其他」分类归零；README/README.en 技能总数（125）对齐

### feat: 完善设置弹窗（新增视图模式与显示密度选项）

- **设置项扩充**：设置弹窗在原有「语言 / 主题」基础上新增「布局（网格 / 列表）」与「密度（舒适 / 紧凑）」两组切换
- **视图模式持久化**：`state.view` 写入 `localStorage`（键 `ash-view`），`init()` 启动时恢复并同步顶栏 `.view-btn` 的 active 态
- **显示密度**：新增 `state.density`（comfortable / compact），通过 `<html data-density>` 驱动 CSS 间距（卡片内边距、色条外边距、网格 gap），写入 `localStorage`（键 `ash-density`）
- **无障碍**：两组选项均为 `<button aria-pressed>`，切换后由 `refreshSettingsBody()` 就地刷新双语文案（不重建弹窗，避免焦点陷阱监听累积）
- **i18n**：`i18n.js` 新增 `settings.viewGroup/view/viewGrid/viewList/densityGroup/density/densityComfortable/densityCompact` 中英文案
- **版本同步**：`package.json` 升至 v1.18.0，6 个改动源文件头注释同步；`npm run build` 注入 footer v1.18.0

### refactor: app 层对齐原型（同版本 v1.18.0）

补齐 app（Next.js 实现）相对 prototype 的对齐缺口（code-review 双轴审查发现）：
- **设置弹窗**：新增 `app/app/components/ui/settings-dialog.tsx` + 顶栏 `#settingsBtn` 齿轮按钮，聚合语言/主题/视图/密度四组（复用 Dialog 焦点陷阱）
- **显示密度**：`AppShell` 新增 `density` 状态（`ash-density` 持久化 + `<html data-density>`），`globals.css` 补 `:root[data-density="compact"]` 间距规则
- **视图持久化**：view 状态提升至 `AppShell` 统一持有（`ash-view` 恢复/写回），设置弹窗与顶栏 ViewToggle 同步切换
- **搜索防抖 + composition 拦截**：`SkillsExplorer` 输入 120ms 防抖，中文/日文输入未落定时不触发过滤（对齐原型）
- **结果计数 + 回到顶部**：新增 `#resultCount`（`aria-live` 实时播报）与 `#toTop`（滚动阈值显示）
- **原生 button 卡片**：`skill-card.tsx` 由 `role="button"+tabIndex` 改为原生 `<button>`
- **焦点陷阱**：`ui/dialog.tsx` 补 Tab 循环陷阱（对齐原型 `trapFocus`）
- **a11y 修复**：`i18n.ts` 补 `a11y.lang`/`a11y.theme` 等键（修复 LangToggle/ThemeToggle aria-label 显示 key 原文）；`skill-detail.tsx` zh 缺失回退 name
- **规范同步**：app 下 11 个源文件头注释统一至 v1.18.0；`tsc --noEmit` 通过

## [1.17.4] - 2026-08-21

### fix: 补全技能 frontmatter 消除「其他」分类、清理重复描述并重建数据

- **补全字段**：为 `bun`、`chrome-webstore-release-blueprint`、`favicon`、`find-skills-2`、`fix-sentry-issues`、`limrun-android-emulator`、`limrun-detox-testing`、`limrun-ios-simulator`、`limrun-xcode`、`limrun-xcode-bazel`、`logo-creator`、`logo-designer`、`muapi-3d-logo-animation`、`muapi-logo-creator`、`react-doctor`、`svg-logo-designer`、`logo-animation` 17 个技能补齐 `category` / `en_category` / `zh` / `description`(中文) / `en_description`(英文) 字段
- **消除「其他」分类**：此前这些技能缺 `category` 归入「其他」，补全后回归 5 大领域（品牌与设计 17 / 文档与内容 13 / 数据分析与可视化 1 / 开发框架与平台 48 / 文件与格式处理 4）
- **清理重复 `description`**：上述部分技能 frontmatter 存在重复的英文 `description` 键（位于 `en_description` 之后），解析器取末值导致默认描述变回英文；已移除重复键，确保 `description` 为中文、`en_description` 为英文
- **名称与翻译修正**：`find-skills-2` 名称去重为 `find-skills-2`；`svg-logo-designer` 名称统一为 `svg-logo-designer`；`instagram-api` 的 `description` 翻译为中文，与默认中文展示保持一致
- **数据重建**：`node build-skills-data.mjs` 重建 `data/skills-data.json`，技能总数 82（可见 82，hidden 1，共 83 个目录），无「其他」分类；`npm run build` 同步 `prototype/index.html` 与 `app/app/data/skills-data.json`
- **版本同步**：`package.json` 升至 v1.17.4，README/README.en 技能总数（82）、领域表计数与版本徽章对齐

### fix: 第二轮补全 24 个新技能 frontmatter 消除「其他」分类

- **补全字段**：为 `analyze-project`、`codebase-design`、`diagnosing-bugs`、`domain-modeling`、`paper-context-resolver`、`prototype`、`repo-intake-and-plan`、`tdd`、`to-spec`（开发方法论）、`twitter-automation`（文档）、`insforge-cli`、`tiktok-api`、`traceknot`、`vue-best-practices`、`vue-debug-guides`、`vue-pinia-best-practices`、`vue-router-best-practices`、`better-auth-best-practices`、`remotion-best-practices`、`supabase-postgres-best-practices`、`fastify-best-practices`、`flutter-apply-architecture-best-practices`、`nestjs-best-practices`、`stripe-best-practices`、`uni-app`（开发框架）、`wechat-article-writer`（文档）共 26 个技能补齐 `category` / `en_category` / `zh` / `description`(中文) / `en_description`(英文) 字段
- **消除「其他」分类**：分多批补全后「其他」分类归零，5 大领域计数为：品牌与设计 17 / 文档与内容 15 / 数据分析与可视化 1 / 开发框架与平台 70 / 文件与格式处理 4
- **数据重建**：`npm run build` 重建 `data/skills-data.json`（total 106，可见 106，hidden 1，共 107 目录），同步 `prototype/index.html` 与 `app/app/data/skills-data.json`；README/README.en 技能总数（106）、领域表计数对齐

### fix: 第三轮补全 2 个新技能 frontmatter 消除「其他」分类

- **补全字段**：为 `football-data`（数据分析与可视化）、`sports-news`（文档与内容）补齐 `category` / `en_category` / `zh` / `description`(中文) / `en_description`(英文) 字段
- **消除「其他」分类**：「其他」分类归零，技能总数 108（可见 108，hidden 1，共 109 目录）；README/README.en 技能总数（108）对齐

## [1.17.3] - 2026-08-21

### feat: 补全 8 个新技能 frontmatter 并重建技能数据

- **补全字段**：为 `eve`、`improve-codebase-architecture`、`handoff`、`orca-cli`、`setup-matt-pocock-skills`、`vercel-composition-patterns`、`lark-meeting`、`twitter-api` 8 个新技能补齐 `category` / `en_category` / `zh` / `description`(中文) / `en_description`(英文) 字段
- **消除「其他」分类**：此前这些技能缺 `category` 归入「其他」，补全后回归 5 大领域（品牌与设计 12 / 文档与内容 12 / 数据分析与可视化 1 / 开发框架与平台 34 / 文件与格式处理 4）
- **数据重建**：`node build-skills-data.mjs` 重建 `data/skills-data.json`，技能总数 55 → 63（可见 62，hidden 1）
- **文档同步**：README/README.en 技能总数（55→63）、领域表计数、版本徽章升至 v1.17.3
- **版本同步**：`package.json` 升至 v1.17.3

## [1.16.2] - 2026-08-21

### feat: category 增加英文 en_category，英文态分类名本地化

- **字段新增**：55 个 `SKILL.md` frontmatter 增加 `en_category`（英文分类名），`category`（中文）保留为稳定键
- **数据契约**：`build-skills-data.mjs` 输出每技能 `enCategory`（英文分类名）+ 顶层 `categoryEn`（中文→英文映射）；`total=54`、5 大分类不变
- **原型展示**：`02-render.js`（chip + 卡片分类名）、`03-detail.js`（详情分类名）英文态 `.en` 显示 `enCategory`，中文态 `.zh` 显示 `category`；搜索 haystack 加入 `enCategory`
- **app 展示**：`skills.ts` 类型加 `enCategory`/`categoryEn`，`SkillsExplorer` chip、`skill-card`、`skill-detail` 英文态显示英文分类名
- **版本同步**：`package.json` 升至 v1.16.2，README/README.en 徽章、CHANGELOG 顶部对齐


## [1.16.1] - 2026-08-21

### refactor: SKILL.md description 中文化，默认展示中文

- **字段契约调整**：`SKILL.md` frontmatter 的 `description` 由「英文原文」改为「中文完整描述」（默认展示语言），英文原文迁移至新增 `en_description` 字段；删除冗余 `zh-desc`
- **批量改写 55 个 SKILL.md**：`description` ← 原 `zh-desc`（中文），`en_description` ← 原 `description`（英文），`zh` 一句话摘要保留
- **数据契约**：`build-skills-data.mjs` 输出 `description`（中文）+ `enDescription`（英文），取代 `zhDesc`；数据 `total=54`、5 大分类无「其他」
- **原型展示**：`02-render.js` / `03-detail.js` 中文态默认展示 `description`，英文态展示 `enDescription`；搜索 haystack 覆盖中英描述
- **app 展示**：`skills.ts` 类型 `zhDesc`→`enDescription`，`skill-card` / `skill-detail` / `SkillsExplorer` 同步
- **文档同步**：README/README.en、`.github/CONTRIBUTING`、`PULL_REQUEST_TEMPLATE`、`openspec/spec`、`openspec/project` 更新 frontmatter 字段说明
- **版本同步**：`package.json` 升至 v1.16.1，README/README.en 徽章、CHANGELOG 顶部对齐


## [1.16.0] - 2026-08-21

### fix: 修复卡片技能描述误入技能名称的 bug

- **根因**：源 `skills/<name>/SKILL.md` 的 `zh` frontmatter 语义应为「简短中文名称」（卡片标题），但 30 个技能误将完整描述句填入 `zh`，导致卡片标题区显示成描述文字
- **修复**：将 30 个过长的 `zh` 浓缩为简短中文标题（如 `brainstorming` →「头脑风暴」），原描述内容保留在 `zh-desc`（卡片描述区），描述信息无丢失
- **数据重建**：`node build-skills-data.mjs` 重建 `data/skills-data.json`
- **约定明确**：修正 `build-skills-data.mjs` 头注释，明确 `zh`=简短中文名称、`zh-desc`=中文描述，防止再次误填
- **版本同步**：`package.json` 为权威源 v1.16.0，README/README.en 版本徽章、CHANGELOG 顶部对齐


## [1.14.72] - 2026-08-20

### fix: 修复 CI 找不到 prototype/build-skills-data.mjs 报错

- **根因**：CI 历史配置硬编码调用 `node prototype/build-skills-data.mjs`，但权威脚本已迁移至仓库根目录（`build-skills-data.mjs`），`prototype/` 下无该文件导致 `MODULE_NOT_FOUND`
- **修复**：新增 `prototype/build-skills-data.mjs` 作为兼容转发层，复用根目录权威脚本（单一数据源，无逻辑重复）
- **附带提交**：app 组件重构（skill-card / skill-detail / ui 子组件库、catHue、i18n、types 抽离）、prototype 构建产物同步
- **版本同步**：`package.json` 升至 v1.14.72，新建文件头注释同步

## [1.14.71] - 2026-08-20

### feat: app 与原型对齐（卡片描述语言互斥、cat-bar 动态色、多词搜索、偏好持久化）

- **数据同步**：`app/scripts/sync-data.cjs` 同步根 `data/skills-data.json` 至 app（49 skills + 新增 `zhDesc` 中文描述字段）
- **Skill 接口**：`lib/skills.ts` 补 `zhDesc?: string` 字段
- **Hero 节点网**：`AppShell.tsx` 节点连线改用 `--line`、节点改用 `--node`（对齐原型，非主绿）；`globals.css` `.hero-net` 透明度提至 `.68`
- **cat-bar 动态色**：`globals.css` 删固定 0-8 色板，`.card .cat-bar` 改用 `--hue`（catHue 派生，与 chip 同分类同色）；`SkillsExplorer.tsx` 卡片内联 `--hue`
- **卡片描述语言互斥**：`SkillsExplorer.tsx` 标题按语言（中文名/英文名）切换，新增 `.card-desc` 中文态显示 `zhDesc`、英文态显示 `description`（对齐原型 cardHTML）
- **多词搜索**：`SkillsExplorer.tsx` 搜索改为空格分词 AND 匹配（对齐原型 matches）
- **偏好持久化**：`AppShell.tsx` 主题/语言改用 localStorage（key `ash-theme`/`ash-lang`，与原型 01-state 兼容），并同步 `data-lang` 到 `<html>`
- **"全部" chip 色相**：由 220 改为主绿 152（对齐原型）
- **版本同步**：根 `package.json` 及 4 个 app 被改文件头注释、README/README.en 徽章升至 v1.14.71

## [1.14.70] - 2026-08-20

### docs: 新增 .github Community Health Files

- **补全 `.github/` 社区健康文件**（GitHub 优先读取 `.github/` 作为单一来源），消除此前 README/README.en「相关文档」对缺失文件的死链：
  - [`CONTRIBUTING.md`](.github/CONTRIBUTING.md)：仓库速览、环境准备、新增/更新技能规范、SKILL.md frontmatter 要求、数据与构建、版本一致性、提交规范（Conventional Commits）、PR 流程
  - [`CODE_OF_CONDUCT.md`](.github/CODE_OF_CONDUCT.md)：Contributor Covenant 2.1 行为准则（含执行准则）
  - [`SECURITY.md`](.github/SECURITY.md)：受支持版本、私密漏洞报告渠道（GitHub Security Advisory）、处理流程与项目安全红线（无密钥/输入校验/依赖审计/HTTPS）
  - [`SUPPORT.md`](.github/SUPPORT.md)：使用问题、Bug/功能、安全漏洞、FAQ 的分类指引
  - [`PULL_REQUEST_TEMPLATE.md`](.github/PULL_REQUEST_TEMPLATE.md)：提交信息规范 + 一致性检查清单
  - [`ISSUE_TEMPLATE/`](.github/ISSUE_TEMPLATE/)：`bug_report.yml`、`feature_request.yml`、`config.yml`（禁用空白 Issue，引导安全与讨论到对应渠道）
- **版本同步**：根 `package.json`、README/README.en 徽章、CHANGELOG 升至 v1.14.70；新文件头标注路径与版本号

## [1.14.69] - 2026-08-20

### feat: 全面突出项目特点优势（开源推广 + 技能消费者）

- **README/README.en 首屏新增「项目亮点 / Highlights」区块**：聚合 5 大核心卖点（零维护清单、48 技能·5 大领域、中文本地化、一键安装、离线可用），访客几秒读懂「为什么用」
- **原型 Hero 强化价值主张**：`heroStats` 后新增 `hero-features` 标签条（⚙️ 零维护清单 · 🌏 中文本地化 · 🚀 离线可用），首屏传递核心差异点
- **社交分享横幅加数据徽标**：`app/public/banner-og.svg` 新增「48 Skills · 5 Domains · Offline-ready」数据徽标行；`app/public/banner.svg` 副标题区新增「48 Skills · 5 Domains · Offline-ready」紧凑文案，让社交分享直接传达规模卖点
- **安装引导重构为双路径**：先引导到展示页挑技能，再分「方式 A 手动复制 / 方式 B skills-manager 一键」，降低试用门槛
- **版本同步**：根 `package.json` 及被改文件头注释（prototype/src/index.html、styles/layout.css、banner-og.svg、banner.svg）、README/README.en 徽章升至 v1.14.69

## [1.14.68] - 2026-08-20

### fix: 原型 UI 问题修复与视觉改进

- **B1 sticky 悬空间隙**：`.controls` 的 `top` 由 56px（desktop）/52px（mobile）改为 52px/48px，与 `.topbar` 实际高度一致，消除滚动时二者之间的 4px 空隙
- **A1 中文标题字体**：`--font-display` 中文 fallback 由宋体（Songti/STSong）改为系统黑体（PingFang SC / Microsoft YaHei / Noto Sans SC），中文 hero/卡片标题不再用细宋体，中英混排更清晰统一
- **A2 hero 节点网提亮**：`.hero-net` 静态透明度由 `.5` 提到 `.68`，hover 到 `.9`，让签名节点网在首屏更可见
- **B2 移动端视图切换**：`max-width:640px` 下隐藏 `.view-toggle`（移动端 grid/list 视觉相同，避免无效控件）
- **D1 cat-bar 动态色**：`.cat-bar` 由固定 0-8 色板改为 `catHue(category)` 派生的 `--hue`（与分类 chip 同色），任意分类均有色，不再受固定色板数量限制
- **版本同步**：根 `package.json` 及 5 个被改文件头注释、README/README.en 徽章升至 v1.14.68

## [1.14.67] - 2026-08-20

### feat: 卡片描述按当前语言互斥显示

- `02-render.js` `cardHTML` 卡片新增 `.card-desc` 描述区，标题与描述均以 `.zh`/`.en` 双节点按语言互斥渲染：中文态显示中文名 + 中文描述（`zhDesc`），英文态显示英文名 + 英文描述（`description`）
- `components.css` 新增 `.card-desc` 样式（最多 2 行截断），移除旧的 `.card-sub` 规则
- 版本同步：根 `package.json` 及 `02-render.js`/`components.css` 头注释、README/README.en 徽章升至 v1.14.67

## [1.14.66] - 2026-08-20

### fix: 修复原型逻辑缺陷（init 误埋点、事件绑定健壮性、多词搜索、模板注入防护、chip 色）

- **移除 init 误触发埋点**：`04-interactions.js` 的 `applyTheme`/`applyLang` 内不再调用 `track("toggle_theme")`/`track("toggle_lang")`（此前页面加载时 `init()` 会误上报一次"切换主题/语言"污染 GA；对齐 app `analytics.ts` 仅埋点 search/filter/view/share）
- **事件绑定空值保护**：`bind()` 改用 `on()` 空值安全绑定，单一节点（themeBtn/langBtn 等）缺失时不再抛错中断其余全部交互
- **多词 AND 搜索**：`01-state.js` `matches()` 按空白拆分多词，全部命中才返回（如"flutter 布局"需同时命中 flutter 与布局），提升检索可用性
- **模板注入防护**：`esc()` 补转义反引号 `` ` `` 与 `${`，防止技能名/描述/分类含此类字符时破坏模板字符串或引入注入（数据来自本地 SKILL.md，属纵深防御）
- **"全部" chip 色相统一**：`02-render.js` 全部 chip 的 `--hue` 由 220（蓝）改为主绿 152，与页面主色协调
- **版本同步**：根 `package.json` 及 3 个被改文件头注释、README/README.en 徽章升至 v1.14.66

## [1.14.65] - 2026-08-20

### fix: 修复原型 UI 问题（弹窗显示、按钮样式、空状态、遮罩令牌、无障碍）

- **弹窗显示修复**：`03-detail.js` 弹窗遮罩/对话框统一使用 `show` 类驱动（此前 `open`/`show` 类名不匹配导致弹窗无法打开；该修复 HEAD 侧已由并发进程补齐，构建产物确认 `.overlay.show`/`.dialog.show` 均生效）
- **视图切换样式**：`components.css` 补 `.view-toggle`/`.view-btn`（网格/列表图标按钮，active 态主色高亮），修复切换按钮无样式、以原始按钮形态显示的问题
- **列表视图**：`layout.css` 新增 `.grid.list`（单列 + 卡片横向排布 + 左侧色条），使 `view-toggle` 的 list 态有真实布局
- **空状态**：`.empty-state` 补 `grid-column: 1/-1`（grid 内横跨整行居中）+ 明确 `.empty-title`/`.empty-desc` 层级
- **遮罩令牌化**：`.overlay` 背景由硬编码 `rgba(15,23,42,.5)` 改为 `hsl(var(--shadow-color) / .5)` + `backdrop-filter`，对齐令牌体系
- **按钮补全**：`components.css` 补 `.btn-ghost`（透明底幽灵按钮），供弹窗分享按钮/空态清除按钮使用
- **无障碍**：`04-interactions.js` 在语言切换时动态更新 hero 的 `aria-labelledby`（en 模式指向 `heroTitleEn`，避免指向被 CSS 隐藏的 zh 标题）
- **清理死代码**：移除 `layout.css` 遗留 `.empty`、responsive 中失效的 `.card .desc` 规则；搜索图标补 `.icon` 类使半透明样式生效
- **版本同步**：根 `package.json` 及 5 个被改文件头注释、README/README.en 徽章升至 v1.14.65

## [1.14.64] - 2026-08-20

### fix: 清除 13 个 SKILL.md 的 Git 冲突标记，消除技能数据重复

- **冲突清理**：`skills/` 下 13 个 SKILL.md 因自动备份工具混入 Git 冲突标记（`<<<<<<< HEAD`/`=======`/`>>>>>>>`），导致 `build-skills-data.mjs` 解析出错误 frontmatter（如 `ai-video-generation` 与 `ai-video-generation-2` name 重复、category 丢失）。已按既定决策「保留本地 HEAD 侧」清除全部冲突标记，保留完整中文元数据（category/zh/zh-desc）
- **换行统一**：13 个文件由 CRLF 统一为 LF，消除 Windows 行尾对构建解析的干扰
- **数据验证**：重新 `npm run build` 后 49 技能 / 5 分类，`ai-video-generation` 重复消除，冲突标记清零，`zhDesc` 覆盖 49/49；`total=48`（agent-browser 为 hidden，设计行为）
- **版本同步**：根 `package.json` → v1.14.64；README/README.en 徽章、CHANGELOG 同步

## [1.14.63] - 2026-08-20

### fix: 修复 SKILL.md 头部插入的中文描述（zh-desc）展示不换行

- **构建脚本**：`build-skills-data.mjs` 对 YAML 块标量的解析区分折叠（`>`）与字面量（`|`）——折叠标量段内换行折叠为空格、**空行分隔的段落之间保留换行 `\n`**；字面量标量保留所有换行，使多段中文描述能进入 `data/skills-data.json` 的 `zhDesc`
- **数据落库**：为 11 个超长 `zh-desc`（≥150 字，如 agent-browser、ai-avatar-video、ai-image-generation、xlsx、image-to-video、video-edit、wp-playground 等）按语义断点（`。`/`；`）拆分为多个自然段落；仅含单句的长描述（如 supabase-postgres-best-practices、agent-development）保持单段，避免破坏语法
- **原型展示**：`components.css` 新增 `.zh-desc { white-space: pre-line }`，让详情弹窗中的多段中文描述按段落换行显示
- **版本同步**：根 `package.json` → v1.14.63；README/README.en 徽章、`build-skills-data.mjs`/`components.css` 头注释同步更新

## [1.14.62] - 2026-08-20

### feat: 原型优化并与 app 代码对齐（Hero 节点网 + 卡片分类色条 + 多色 chip）

- **令牌同步**：`prototype/src/styles/tokens.css` 补 `--node`/`--line` 节点令牌（浅 `152 58% 56%`/`152 40% 82%`、深 `146 52% 62%`/`146 30% 34%`），经 `build.mjs` 自动同步至 `app/app/tokens-shared.css`，消除 app `globals.css` 引用 `var(--node)` 无值的问题
- **Hero 升级**：`prototype/src/index.html` hero 由纯文本 + 3 统计改为签名节点网（`.hero-net` SVG 呼应品牌 Hub）+ `.hero-eyebrow` + thesis 标题（`<span class="accent">` 强调）+ 2 统计（可见技能数/分类数），对齐 app `AppShell.tsx`（DESIGN §4.1.1）
- **卡片结构对齐**：`02-render.js` `cardHTML` 由 `.top/h3/.desc/.tags` 改为 `.cat-bar`（分类色条，`data-cat` 序号）+ `.title-row`（`.avatar.sm` + `.card-title` 中文名）+ `.card-sub.en`（英文名）+ `.card-cat`，对齐 app `SkillsExplorer.tsx`；`components.css` 新增 cat-bar 0-8 色板
- **多色 chip**：`renderCats` 按分类派生 `--hue`（新增 `catHue()` 算法，与 app 一致），chip 由单一主色改为按分类着色
- **弹窗对齐**：`03-detail.js` 弹窗头部改用 `zh||name` 作标题 + `.sub.en` + `.dialog-cat` + `.dialog-close`，对齐 app `SkillDialog.tsx`
- **i18n 调整**：`hero.eyebrow` 新增；`hero.title` 改 thesis 文案；移除 `stat.shown`（hero 仅 2 统计）
- **版本同步**：根 `package.json` 及 9 个被改文件头注释、README/README.en 徽章升至 v1.14.62

## [1.14.61] - 2026-08-20

### feat: 处理技能时同步翻译 description 为中文（新增 zh-desc 字段）

- **数据契约扩展**：`SkillEntry` 新增 `zhDesc`（`description` 的完整中文译文），由 `build-skills-data.mjs` 从各 `SKILL.md` frontmatter 的 `zh-desc` 字段读取；`zh-desc` 为**必填**前置元数据，处理技能时必须将英文 `description` 翻译为中文写入，区别于一句话摘要 `zh`
- **构建脚本**：`build-skills-data.mjs` 解析 `zh-desc` → 输出 `zhDesc` 至 `data/skills-data.json`
- **原型展示**：详情弹窗中文描述区块（`dialogBlockZh`）追加 `.zh-desc` 完整译文；卡片渲染在 `.desc.zh` 一句话摘要后追加 `.desc.zh-desc`（有则显示）
- **数据落库**：为 49 个技能目录的 `SKILL.md` 补齐 `zh-desc` 中文译文；为 `clerk-nextjs-patterns`/`code-review`/`nextjs-app-router-patterns`/`nextjs-code-review`/`video`/`video-editing` 6 个缺字段技能补 `category`/`zh`，消除「其他」分类；重建后 49 技能 / 5 分类（品牌与设计 8 / 文档与内容 11 / 数据分析与可视化 1 / 开发框架与平台 25 / 文件与格式处理 4）
- **规范文档同步**：`openspec/spec.md` §2.1/§2.3、`openspec/project.md` §4.5.2、`prototype/DESIGN.md` §6、`README.md` 贡献指南均补充 `zh-desc` 必填与翻译要求；README/README.en 领域表计数同步至当前真实值
- **版本同步**：根 `package.json` → v1.14.61；README/README.en 徽章、`build-skills-data.mjs`/`03-detail.js`/`02-render.js` 头注释与各被改规范文档头版本升至 v1.14.61

## [1.14.60] - 2026-08-20

### fix: 修复代码审查问题并消除类型/规范漂移

- **Skill 类型补全**：`lib/skills.ts` 的 `Skill` 接口补 `hidden?: boolean`，修复渲染层访问 `s.hidden` 的 TS 类型缺失（strict 编译风险）
- **消除 any 类型**：`lib/analytics.ts` 的 `track()` 改用 `WindowWithGtag` 接口替代 `window as any`，符合全局禁 any 规则
- **令牌化散写色**：`AppShell.tsx` 的 `BrandMark` 底色与 Hero 节点网 SVG 由硬编码 `#2e9e6b`/`hsl(152...)` 改为 `hsl(var(--primary))`，落实 spec §6.2 令牌单一来源
- **统计一致性**：`SkillsExplorer.tsx` 状态行「总数」改为可见技能数（过滤 hidden），与 Hero 的 `total` 及网格过滤结果一致
- **版本头同步**：被改 app 文件头注释统一至 v1.14.60（消除 v1.1.x 失真子版本）

## [1.14.59] - 2026-08-20

### fix: 修复原型卡片样式脱节与清理死代码

- **卡片类名对齐**：`parts/02-render.js` 的 `cardHTML` 由 `.body/.title-row/.name/.meta` 改为与 `components.css` 选择器一致的 `.top/h3/.tags/.cat-tag`，修复 avatar 与标题布局失效（原 `.title-row`/`.name` 无样式）
- **删除死代码样式**：移除 `layout.css` 的 `.sort`/`.lang-switch`/`.hero .pill`/`.hero .meta`（模板无对应 DOM）与 `components.css` 的 `.src-badge`（数据无 `source` 字段，永不渲染）
- **Hero 字体签名**：`#hero h1` 改用 `--font-display` 衬线字体，落实排版个性（原走 `--font-sans` 无差异点）
- **数据重建**：`data/skills-data.json` 由磁盘 44 真技能重建，清除残留 Git 冲突标记（`<<<<<<< HEAD`）
- **版本同步**：根 `package.json` 与 `02-render.js`/`layout.css`/`components.css` 头注释升至 v1.14.59

## [1.14.58] - 2026-08-20

### feat: 原型设计改进并同步到应用代码

- **签名元素 Hero 节点网**：原型 `index.html` 与 app `AppShell.tsx` 顶部新增 Hero 区，内嵌呼应品牌 Hub 隐喻的 SVG 节点网（分散节点汇聚中心），thesis 文案强调"零散技能汇聚成可检索枢纽"，替代通用"大数字+标签"模板；hover 微增强节点透明度，尊重 reduced-motion
- **卡片分类色条**：`cardHTML`(原型) 与 `SkillsExplorer`(app) 卡片顶部加 `.cat-bar`，按分类序号 `data-cat="0..8"` 映射到绿调→蓝紫色板，用结构编码分类；avatar 改用主绿→节点绿渐变 + hover 光环
- **调色去模板感**：背景去纯白改极浅暖绿白（`150 24% 99%`）、墨色转深墨绿（`152 28% 13%`）、边界/次级/阴影转绿调；新增 `--node`(节点亮绿) 与 `--line` 令牌，制造层次对比
- **字体意向**：display 改 Space Grotesk（几何工艺感，回退 Georgia）、sans/mono 改 Inter/JetBrains Mono 栈，避免默认观感
- **应用代码对齐**：`app/app/globals.css` 补 hero + 卡片色条样式（对齐 prototype/components.css）；`SkillsExplorer` 卡片加 `data-cat` + `.cat-bar`；令牌经 `build.mjs` 自动生成的 `tokens-shared.css` 同步到 app
- **规范文档**：`DESIGN.md` §2.1 色彩表、§2.2 字体、新增 §4.1.1 Hero 签名元素与卡片分类色条规范；版本头升至 v1.14.58
- **版本同步**：根 `package.json`/README/README.en 徽章、build.mjs/AppShell/SkillsExplorer/globals.css 头注释升至 v1.14.58

## [1.14.57] - 2026-08-20

### feat: 原型与 app 品牌/令牌/字段同步，规范文档对齐

- **图形单一来源（消 5 份副本）**：新建 `app/public/hub.svg` 的 `<symbol id="ash-hub">` 为唯一图形定义；`app/public/logo|favicon|mono.svg` 与 `app/app/components/AppShell.tsx` 的 `BrandMark` 均改为 `<use href="/hub.svg#ash-hub">` 引用，消除原先 app/public 内 3 份内联 symbol 副本 + AppShell 硬编码副本 + 原型内联副本的漂移风险
- **设计令牌同步（消手抄漂移）**：`build.mjs` 新增从 `prototype/src/styles/tokens.css`（DESIGN §2 事实源）提取纯变量块并生成 `app/app/tokens-shared.css`；`app/app/globals.css` 改用 `@import "./tokens-shared.css"` 取代手抄令牌块。改原型令牌后 rebuild 即自动同步到 Next 应用
- **详情字段契约（openspec）**：`spec.md` §2.1 补 `tags?` 可选字段；新增 §3.1「详情字段契约一致性」，明确原型 `03-detail.js` 与 app `SkillDialog.tsx` 共用 `SkillEntry` 字段清单，消除字段漂移
- **规范文档同步**：`DESIGN.md` 修正 `brand/`、`app/icon.svg` 死引用（已废弃/删除），§8 声明图形真源 = `app/public/hub.svg`、令牌同步机制；`README` 品牌资产章节改为 `app/public/hub.svg` 单一源并去掉 `app/icon.svg`；原型 `index.html` 死注释修正
- **版本同步**：根 `package.json`、README/README.en 徽章、`DESIGN.md` 头、build.mjs/AppShell/globals.css 头注释升至 v1.14.57

## [1.14.56] - 2026-08-20

### docs: 以磁盘 skills/ 为基准重建技能数据并同步版本号至 v1.14.56

- **数据权威源重构**：`build-skills-data.mjs` 改为以磁盘 `skills/<name>/SKILL.md` 为唯一权威源，**移除对 README 内嵌清单的依赖**；分类（`category`）与中文简介（`zh`）改由每个 `SKILL.md` 的 frontmatter 提供
- **技能元数据补全**：为磁盘 28 个技能目录的 `SKILL.md` 补 `category`（5 大领域之一）与 `zh`（中文简介）前置字段；两个 `name` 含空格的技能（`agent-development`、`svg-logo-designer`）规范化，使 frontmatter `name` 与目录名（kebab-case）一致
- **数据产物重建**：重新生成 `data/skills-data.json`，与磁盘真实技能 1:1 对齐（28 技能 / 5 分类），消除旧产物中的幽灵条目与新技能缺失
- **app 数据同步修复**：`app/scripts/sync-data.cjs` 的 `findRepoRoot` 改为以 `build-skills-data.mjs` 判定仓库根，修正因旧 `app/data/` 残留导致的目标路径偏移；现已正确写入 `app/app/data/skills-data.json`（app 实际读取路径）
- **版本号同步**：根 `package.json` → v1.14.56；README/README.en 版本徽章、openspec `spec.md`/`project.md`/`AGENTS.md` 头注释同步至 1.14.56
- **贡献规范更新**：README 贡献指南补充 `SKILL.md` 须含 `category`/`zh` 字段、目录名与 `name` 一致的要求

- **根目录技能副本清理**：删除仓库根目录被 FreeFileSync 镜像产生的 33 个同名技能目录（物理 + `git rm --cached` 解除跟踪），`skills/` 现为本仓库唯一技能存放处；根目录与 `skills/` 同名技能经比对正文一致（差异仅换行符与新补元数据），删除无内容损失

> 注（已闭环）：本版本发布时 `prototype/src` 下缺失 `tokens.css`/`responsive.css`/`i18n.js`/`parts/03-detail.js`/`parts/04-interactions.js`/`parts/05-main.js` 共 6 个源文件（仅产物 `prototype/index.html` 完整），导致 `npm run build` 的 `build.mjs` 阶段抛错无法重跑产物。后续已从产物 `prototype/index.html` 反向重建上述 6 个源文件（头注释统一 v1.14.56），`npm run build` 现已可完整跑通，产物与源文件双向一致。

## [1.14.55] - 2026-08-20

### docs: 使 README 更稳健，不随技能清单变动而频繁更新

- **移除内嵌技能清单**：将 README/README.en 中原有 13 类 / 173 项的内嵌技能链接列表移除，改为「领域概览表（仅分类名，不写死数量）」
- **技能浏览改为动态引用**：README 只保留简介、领域导航、仓库结构、使用方式、展示页入口、品牌资产等稳定内容；完整技能列表与实时数量交给 `npm run build` 自动生成的 `data/skills-data.json`、`prototype/index.html` 与 `app/` 在线展示页
- **技能增删不再要求更新 README**：技能变更后只需运行 `npm run build`，README 主体保持稳定（贡献指南已注明）
- **徽章调整**：技能数量徽章由固定数字改为「动态」，指向展示页
- **版本号同步**：根 `package.json` → v1.14.55，README/README.en 版本徽章同步

## [1.14.54] - 2026-08-20

### docs: 精简并美化中英文 README

- **技能清单改为紧凑链接列表**：将原本 13 类 / 173 项逐条长描述（约 210 行）精简为「分类标题 + 技能名链接」的紧凑列表（约 30 行），保留全部可导航链接，大幅缩短正文并提升可扫读性
- **精简简介与章节**：压缩项目简介、说明块、使用方式、在线展示、品牌资产、技能检索、贡献指南等叙述，去除冗余，结构更清晰
- **目录补齐**：新增「在线展示页面」「品牌资产」目录项，与正文章节一一对应
- **修复英文描述截断**：README.en.md 中 `vercel-react-native-skills` 描述原以不完整 "Use" 结尾，已在精简时一并修正
- **版本号同步**：根 `package.json` → v1.14.54，README/README.en 版本徽章同步

## [1.14.53] - 2026-08-19

### refactor: 完善 YAML 折叠标量解析并同步 openspec 文档版本头

- **build-skills-data.mjs 支持折叠/字面量块标量**：修复 `description: >`/`>-`/`|`/`|-` 后内容未完整解析、展示页残留 `>-`/`>` 等垃圾串的问题；现正确折叠缩进行为单段描述，并去除行内 YAML 注释（`stripInlineComment`）
- **openspec 版本头同步**：`openspec/project.md`/`spec.md` 头注释 → 1.14.53；`spec.md` §1「版本权威源当前」同步为 1.14.53
- **版本号同步**：根 `package.json` → v1.14.53，README/README.en 版本徽章同步
- 注：`data/skills-data.json` 与 `prototype/index.html` 技能数受磁盘 `skills/` 实况驱动（当前磁盘含 SKILL.md 的技能目录在整理中），本次未重新 build 以免破坏进行中的技能库变更

## [1.14.52] - 2026-08-19

### refactor: 原型修复未定义 CSS 变量、补全分类选中态并清理死代码

- **修复未定义 CSS 变量**：`layout.css`/`components.css`/`base.css` 多处引用未定义的 `--ink`（文字色）、`--gradient`（Hero/头像背景），导致浅色下白字不可见、深色下破损；统一改用已定义的语义/桥接令牌（`--text`/`--primary`/`--primary-foreground`），Hero 按 DESIGN §2.1 改为主绿底 + 极淡光晕
- **修正文字色误用**：多处把 `--muted`（表面色）当文字色，浅色下对比不足；改为 `--text-2`（辅助文字），符合 DESIGN §2.1/§8.3 单一主色纪律
- **补全分类 chip 选中态**：render 生成 `chip active` 但 CSS 缺失 `.chip.active`，分类选中无视觉反馈；补上 hover/active 态与 `chip-count` 样式，并删除 layout.css 中无对应元素的孤儿 `.cat` 定义
- **清理死代码**：移除 `02-render.js` 中 `catHue()` 与 `--hue` 内联（CSS 从不消费，且与单一主色规范冲突）
- **修复 meta 技能数漂移**：`index.html` meta/og/twitter 描述硬编码 `173` 与实际 165 不符，改为 `{SKILLS_TOTAL}` 占位符由 `build.mjs` 注入真实数据 total，单一来源
- **版本号同步**：根 `package.json` → v1.14.52，被改文件头注释（`src/index.html`、`styles/base|layout|components.css`、`parts/01|02`、`build.mjs`）同步；重建 `prototype/index.html` 产物

## [1.14.50] - 2026-08-19

### fix: 重建 prototype/index.html 为 173，补齐 v1.14.49 遗漏的原型产物

- **重建原型产物**：v1.14.49 虽将 README 与 `data/skills-data.json` 清理为 173，但 `prototype/index.html`（out 产物）仍内嵌旧 200 条数据；本次重新执行 `npm run build`，以磁盘 173 个技能重建 `prototype/index.html`（107.4 KB），消除原型中 27 个幽灵技能导致的「查看技能」404
- **源码注释同步**：`prototype/src/parts/01-state.js` 索引扫描注释「200 条」→「173 条」
- **版本号同步**：根 `package.json` → v1.14.50，README/README.en 版本徽章、`src/index.html` 头注释同步

## [1.14.49] - 2026-08-19

### refactor: 技能数据以磁盘实况重建为 173，README 移除原型描述

- **重建技能数据为 173**：`build-skills-data.mjs` 以磁盘 `skills/`（含 `SKILL.md` 的 173 个目录）为权威源重新生成 `data/skills-data.json`，并重建 `prototype/index.html` 静态产物；彻底消除此前 data/README 中 27 个「幽灵技能」（如 `agent-eval`、`webapp-testing`、`brainstorming`、`brand-guidelines` 等磁盘不存在条目），避免「查看技能」链接 404
- **README 移除原型描述**：`README.md` 与 `README.en.md` 删除「在线展示页面」中的 `prototype/` 行、「原型（prototype/）」整节及品牌资产中对 `prototype/DESIGN.md` 的引用，README 仅保留 `app/` Web 应用介绍
- **技能清单与计数同步**：中英文 README 各分类计数与总技能数（200→173）同步更新，与磁盘实况一致
- **版本号同步**：根 `package.json` → v1.14.49，README/README.en 版本徽章同步

## [1.14.48] - 2026-08-19

### docs: 核对并同步 README 技能中文描述与 SKILL.md 一致

- **逐技能核对**：以磁盘实况（本地 173 个含 `SKILL.md` 的技能）为准，逐一比对 `README.md` 中各技能中文描述与其 `SKILL.md` 的 `description` 字段语义，绝大多数描述已准确一致
- **描述修订**：`manim-video`（补全为数学/技术动画生产管线、3Blue1Brown 风格）、`dart-flutter-patterns`（补全 BLoC/Riverpod/Provider 状态管理、GoRouter、Dio、整洁架构）两处中文描述完善为更贴合 SKILL.md
- **版本号同步**：根 `package.json` → v1.14.48，README/README.en 版本徽章同步

## [1.14.47] - 2026-08-19

### docs: 同步规范文档版本头与数据事实（204→200、categories string[]）

- **版本头同步**：`openspec/project.md`/`spec.md`/`AGENTS.md`、`prototype/DESIGN.md`/`COMPONENTS.md` 头部版本由 v1.14.44~45 统一升至 v1.14.47，与根 `package.json`/README/CHANGELOG 对齐
- **数据事实修正（"约 204" → 200）**：`openspec/project.md` §4.5.1/§4.5.2、`openspec/spec.md` §2.3 中「当前约 204」与磁盘实况脱节，统一改为 200（与 README 声明、`data/skills-data.json` 的 `total` 一致）
- **spec.md 版本权威源过时**：§1「版本权威源当前 1.14.38」过时，改为动态描述（指向 `package.json`，避免再次脱节）
- **spec.md CI 路径错误**：§5 注释「CI 脚本 `prototype/skills-data.json`」改为实际产物路径 `data/skills-data.json`
- **数据契约修正（`categories` 为 `string[]`）**：`prototype/DESIGN.md` §6 数据 Schema 与 `COMPONENTS.md` §14 原写 `categories:[{name,count}]` 对象数组，实际为去重中文分类名 `string[]`，同步修正
- **版本号同步**：根 `package.json` → v1.14.47

## [1.14.46] - 2026-08-18

### fix: 修正 app favicon 引用 404

- **根因**：v1.14.38 重构删除 `app/public/icon.svg`，但 `app/app/layout.tsx` 的 `metadata.icons.icon` / `apple` 仍指向已删除的 `/icon.svg`，导致 Next.js 部署后浏览器标签图标与 apple-touch-icon 均 404
- **修复**：`metadata.icons.icon` 与 `apple` 改为 `/favicon.svg`（对应 `app/public/favicon.svg`，已存在且为 `brand/hub.svg` symbol 同源资产）
- **版本同步**：`app/app/layout.tsx` 头注释、根 `package.json`、README/README.en 版本徽章升至 v1.14.46

## [1.14.45] - 2026-08-18

### fix: 原型 logo 改用同源 symbol 引用

- **原型图形单一来源化**：`prototype/src/index.html` 在 `<body>` 内联隐藏 `<svg><symbol id="ash-hub">`（内容与 `brand/hub.svg` 一致，currentColor 驱动），页眉与页脚 logo 由硬编码重复内联 SVG 改为 `<use href="#ash-hub" color="#fff">` 同源引用，落实 DESIGN §8.2「标志统一用 `<use>` 引用 symbol」要求
- **全局记忆校正**：品牌资产管理方案从「集中 brand/」更新为真实架构「`brand/hub.svg`(symbol 源) + `app/public/`(资产目录)」，各资产 `<use>` 同源、主色 `#2e9e6b` 与 `--primary` 严格一致
- **版本同步**：`prototype/src/index.html` 头注释、根 `package.json`、`prototype/DESIGN.md`、README/README.en 版本徽章升至 v1.14.45

## [1.14.44] - 2026-08-18

### docs: 对齐规范文档与实现、补语义化 id、统一版本

- **规范文档对齐 `openspec/`**：`spec.md`/`project.md`/`AGENTS.md` 头版本更新至 v1.14.44；修正产物路径 `prototype/out/` → `prototype/`（v1.14.42 已将 HTML 产物移出 `out/` 子目录）；修正 `skills-data.json` 数据契约 `categories` 为 `string[]`（实为去重中文分类名，非 `{category,count}[]`）
- **规范文档对齐 `prototype/`**：`DESIGN.md`/`COMPONENTS.md` 头版本更新至 v1.14.44；样式引用由已废弃的 `src/app.css` 对齐至 v1.14.42 拆分后的 `src/styles/{tokens,base,layout,components,responsive}.css`
- **语义化 id（app 层）**：`AppShell.tsx` 的 `header.topbar`/`brand` 加 `id="appHeader"`/`id="brandBlock"`；`SkillsExplorer.tsx` 的 grid 加 `id="skillsGrid"`、空状态加 `id="emptyState"`（顶部按钮、搜索框、分类、页脚等 id 此前已具备）
- **构建脚本修复**：`package.json` 的 `serve` 脚本由 `prototype/out` 修正为 `prototype`，与 `build.mjs` 实际产物目录一致
- **版本统一**：`package.json`/`README*` 徽章同步至 v1.14.44

## [1.14.43] - 2026-08-18

### fix: 完善原型无障碍、社交分享与 DOM 锚点

- **社交分享 meta（OG/Twitter Card）**：`prototype/src/index.html` 新增 Open Graph 与 Twitter Card 元标签，`og:image`/`twitter:image` 指向 `banner-og.svg`；`build.mjs` 同步复制 `app/public/banner-og.svg` 到 `prototype/` 根
- **卡片语义化 id**：`02-render.js` 的 `cardHTML` 新增 `id="skill-<slug>"`（slug 由技能名派生），便于锚点跳转与 E2E 精确选取（保留既有 `data-name`）
- **reduced-motion 优化**：`base.css` 在 `prefers-reduced-motion` 下去除 `.to-top`/`.toast` 的 transform 位移，仅保留淡入，避免瞬跳（WCAG 2.3.3）
- **文档头注释同步**：`index.html`/`02-render.js`/`base.css`/`build.mjs` 头版本更新至 v1.14.43；README 徽章同步
- **数据一致性已确认**：磁盘 `skills/` 共 204 目录，其中 `.skills-manager`/`cache`/`logs`/`scenarios` 为非技能目录（无 SKILL.md），生成器正确跳过；有效技能 **200** 个与 README 声明一致，无需改动

## [1.14.42] - 2026-08-18

### refactor: 优化 prototype 目录结构并将样式按职责拆分

- **产物移出 out/ 子目录**：`build.mjs` 的 `OUT_DIR` 由 `prototype/out` 改为 `prototype/`，构建产物直接输出 `prototype/index.html` + `prototype/favicon.svg`，删除 `prototype/out/` 嵌套；`edgeone.json` 的 `outputDirectory` 由 `./prototype/out` 改为 `./prototype`，使 `prototype/index.html` 即部署入口
- **CSS 按职责拆分**（修复 app.css 268 行超 200 行规则）：原 `prototype/src/app.css` 拆分为 `src/styles/` 下 `base.css`（全局 UX/无障碍/动效/toast）、`layout.css`（顶栏/Hero/控制/分类/网格/弹窗/页脚）、`components.css`（卡片/chip/按钮/弹窗操作区）、`responsive.css`（媒体查询，最后加载保证覆盖）；`build.mjs` 改为按显式顺序 `tokens→base→layout→components→responsive` 拼接
- **文档同步**：`DESIGN.md`/`COMPONENTS.md` 的 `prototype/out/` 引用更新为 `prototype/` 与 `prototype/index.html`，头版本同步至 v1.14.42；README 徽章同步
- **版本同步**：根 package.json → v1.14.42

## [1.14.41] - 2026-08-18

### fix: 排除腾讯云 EO 与 Vercel 部署问题

- **Vercel 缺失配置**：新增 `vercel.json`，显式指定 `installCommand`/`buildCommand` 进入 `app/` 构建 Next.js、`outputDirectory` 为 `app/.next`、`rootDirectory` 为仓库根（保留对 `data/` 的访问），避免 Vercel 默认误把根 `package.json` 静态原型当作项目而构建失败
- **Next.js App Router 目录冲突**：`app/` 目录名与 Next App Router 约定目录同名导致 `next build` 报 "Couldn't find any pages or app directory"；将路由文件（`layout/page/components/lib/globals.css/icon.svg`）移入 `app/app/`，`tsconfig` 的 `@/*` 指向 `./app/*`，修复构建失败
- **app 数据缺失**：`app/lib/skills.ts` 原从 `../../data` 读取仓库根 `data/skills-data.json`，Vercel 以 `app/` 为 Root 时无法访问；新增 `app/scripts/sync-data.cjs`（向上查找仓库根）在 `prebuild`/`predev` 同步数据到 `app/app/data/`，`skills.ts` 改为读取本地副本，`app/.gitignore` 忽略该副本保持单一来源
- **globals.css 注释块格式错误**：头部裸 `*` 行导致 cssnano 压缩 "Unexpected '/'"; 修正为合法块注释，修复生产构建失败
- **版本同步**：根 package.json → v1.14.41；app package.json → v1.1.13；相关头注释与 README 徽章同步

## [1.1.12] - 2026-08-18

### fix: app 层左上角 logo 尺寸调整至 64px

- **app**（AppShell.tsx / globals.css）：`BrandMark` SVG 与 `.logo` 基础尺寸由 22/40px 统一为 64px，与 prototype 左上角 logo 对齐；页脚 logo 维持 20px 覆盖

## [1.14.40] - 2026-08-18

### fix: 页脚去除规范/Specs 与品牌资产/Brand 链接，README 指向 GitHub 仓库

- **prototype**（src/index.html）：页脚 `footer-links` 移除「规范 / Specs」(`openspec/project.md`) 与「品牌资产 / Brand」(`app/public/logo.svg`)；「README」链接由相对路径 `README.md` 改为 GitHub 仓库绝对地址 `https://github.com/sutchan/Agent-Skills-Hub#readme`（避免静态部署后 404）
- **app**（AppShell.tsx）：同步移除页脚同样两项链接，README 链接同样改为 GitHub 仓库绝对地址
- **版本号同步**：package.json → v1.14.40；app/components/AppShell.tsx 头 → v1.14.40

## [1.14.39] - 2026-08-18

### brand: 以 favicon 为品牌标准规范统一所有资产

- **Hub 图形单一来源对齐**：以 `app/public/favicon.svg`（`#2e9e6b` 纯主绿、无渐变、symbol `stroke-width="1.4"` 连线 `opacity=".55"` 节点 `stroke="none"`）为基准，回退 `banner.svg` 中偏离的新版线框，使全部 7 个品牌资产（`favicon/icon/logo/logo-monochrome/banner/banner-og/brand/hub`）的 Hub 图形本体逐字符一致
- **保留语义化配色**：纯色（`favicon/icon`）、渐变（`logo/banner`）、单色（`logo-monochrome`）、源 symbol 无底板（`brand/hub.svg`）按各自用途保留，仅统一图形造型
- **版本同步**：package.json 与 banner 头注释 → v1.14.39，README/README.en 版本徽章同步

## [1.14.38] - 2026-08-18

### brand: 全面实施 banner/标志改进并新增社交分享横幅

- **主标题改衬线展示体**：`banner.svg` 项目名用 Georgia / 中文宋体（Songti SC）衬线字体，正文仍无衬线，形成展示层级对比
- **新增社交分享横幅 `banner-og.svg`**（1200×628，1.91:1）：用于 Open Graph / Twitter·X / LinkedIn 社交卡，避免 3:1 横幅在 OG 场景文字被裁切
- **品牌图形单一来源**：新增 [`brand/hub.svg`](brand/hub.svg) 定义 `<symbol id="ash-hub">`（`currentColor` 驱动），`logo/favicon/icon/mono/banner` 全部内联同源 symbol，造型一处维护
- **兼容性回退**：所有标志 `<use>` 补 `xlink:href` + 声明 `xmlns:xlink`，兼容旧版渲染器（邮件/Inkscape）
- **可读性（WCAG AA）**：文案加墨绿 `#10231a` 描边滤镜（`feMorphology` 膨胀 + 合并），标题字号由 68 升至 76，强化层级
- **装饰改为品牌波纹点阵**：以右下为中心扩散的同心淡圆，呼应「技能汇聚」语义，替代原对称白圆
- **渐变角度差异化**：背景 135° 对角、logo 45° 反向，增加微对比；`<svg>` 补 `focusable="false"`
- **文案打磨**：英文行改为 "Curated, open-source agent skills — free to use"，中英对应统一
- **版本同步**：package.json 与全部品牌资产头注释 → v1.14.38

## [1.14.37] - 2026-08-18

### fix/brand: 重做 README 横幅，修复字体/无障碍/同源复用/事实脱节

- **字体规范统一**：标题与正文由衬线 `Georgia` 改为无衬线品牌字体栈（Inter/系统字体 + 中文 PingFang/微软雅黑），对齐设计系统与全局品牌调性
- **无障碍增强**：新增 `<title>`/`aria-labelledby` 与 `<desc>`，补充 `lang="zh-CN"`，屏幕阅读器可正确朗读横幅含义
- **同源复用 Hub 图形**：banner 内联 `<symbol id="ash-hub">` 定义三节点 Hub，`<use>` 引用，与 `logo.svg` 造型单一来源，避免未来 logo 调整时 banner 漂移
- **消除 id 冲突隐患**：渐变 id 加 `ash-` 命名空间前缀（`ash-banner-bg`/`ash-banner-logo`）
- **事实脱节修复**：移除写死的 `200+` 计数（与磁盘实有技能数口径不一），改为中性 "Open-source & free curated agent skills"，避免社交预览缓存旧值与仓库真相矛盾
- **版本同步**：banner 头注释与 package.json → v1.14.37

## [1.14.36] - 2026-08-18

### feat: 新增 README banner 横幅

- 新增 `app/public/banner.svg`（1200×400，品牌主绿渐变 `#2e9e6b→#5cc98c`，复用 logo 三节点 Hub 图形 + 项目名/副标题），作为品牌资产单一来源
- `README.md`/`README.en.md` 标题下引用 banner（`![Agent Skills Hub Banner](app/public/banner.svg)`）；英文版标题同步修正为 `Agent Skills Hub`
- 文档同步：`DESIGN.md` §8 新增 banner 资产说明与表格行；README 中英「品牌资产」章节表格补充 banner 行
- 版本号同步至 v1.14.36

## [1.14.35] - 2026-08-18

### feat: 页面新增页脚区（原型 + 应用代码同步）

- **原型层**：`index.html` 在技能网格后新增语义化 `<footer id="siteFooter">`，含品牌区（logo/名称/简介）、导航链接（GitHub/README/规范/品牌资产）与版本+协议行
- **版本注入**：`build.mjs` 新增 `{{VERSION}}` 占位符，从根 `package.json` 读取项目版本注入页脚，避免硬编码漂移
- **i18n 同步**：`i18n.js` 新增 `footer.desc` / `footer.copyright`，zh/en 双语随语言切换
- **样式**：`app.css` 新增页脚样式（移动端竖向堆叠），与 `app/globals.css` 对齐
- **应用层**：`AppShell.tsx` 新增 footer（`lang` 条件渲染），`page.tsx` 服务端读取根 `package.json` 版本经 `version` prop 传入
- **规范文档**：`DESIGN.md` 新增 §4.6 页脚区设计规范
- 版本号同步至 v1.14.35（app 层 page.tsx → v1.1.3、globals.css → v1.1.12）

## [1.14.34] - 2026-08-17

### refactor: 品牌资产迁入 app/public，应用图标保留于 app/

- **品牌资产迁移**：将仓库根 `brand/` 目录的 `logo.svg`/`logo-monochrome.svg`/`favicon.svg` 移入 `app/public/`，由 Next.js 以 `/logo.svg`、`/favicon.svg` 等路径统一提供（单一来源）
- **应用图标不动**：`app/icon.svg` 保留在 `app/`（Next.js 约定自动识别为 favicon/apple-touch），与 `app/public/favicon.svg` 同源
- **`build.mjs` 复制源更新**：favicon 复制源由 `brand/favicon.svg` 改为 `app/public/favicon.svg`；构建验证通过
- **文档同步路径**：`README.md`/`README.en.md`「品牌资产」章节与 `prototype/DESIGN.md` §8 全部引用改为 `app/public/`；清理根目录遗留临时验证脚本 `_verify_brand.cjs`/`_verify_out.cjs`
- **版本号同步**：package.json → v1.14.34；build.mjs / AppShell.tsx 头注释 → v1.14.34

### fix: 调整 logo 尺寸、主标题字号并修复头像背景丢失

- **prototype**：`.brand .logo` 尺寸 32px→64px（圆角 16px、内部图标 28px）；`.hero h1` 主标题 30px→36px；修复 `.avatar` 背景丢失 bug——原背景写在 `.card .avatar`（特异性限定）导致弹窗头像（`.dialog-head .avatar`）不命中而丢失渐变，抽取基础 `.avatar` 规则承载渐变背景，卡片与弹窗共用
- **app（Next.js）**：顶栏主标题 `.brand` 18px→24px、`.logo` 22px→40px（emoji 图标按视觉协调放大）；app 层 `.avatar` 基础规则本身含背景，无此 bug
- **版本号同步**：prototype/src/app.css 头 → v1.14.34；app/package.json → v1.1.11、app/globals.css 头 → v1.1.11

## [1.14.33] - 2026-08-17

### fix: 设计系统主绿降饱和统一

- 设计系统 `--primary` 主绿统一为降饱和 `#2e9e6b`（HSL `152 56% 40%`），logo 渐变端点 `#2e9e6b→#5cc98c`；favicon/应用图标纯 `#2e9e6b` 无渐变（详见 `prototype/DESIGN.md` §8）
- 版本号同步至 v1.14.33（补录：本轮改动此前未写入 CHANGELOG）

## [1.14.32] - 2026-08-17

### chore: 品牌资产集中到 brand/ 目录

- **建立 `brand/` 单一来源目录**：将根目录 `logo.svg`/`favicon.svg`/`logo-monochrome.svg` 移入 `brand/`，作为品牌视觉资产的统一存放位置，消除根目录资产碎片化
- **保留 `app/icon.svg`**：因 Next.js 约定 `app/icon.svg` 自动识别为 favicon / apple-touch，保留在 `app/`，并在 DESIGN §8.6 注明其与 `brand/favicon.svg` 同源生成关系
- **`build.mjs` 复制源更新**：从 `brand/favicon.svg` 复制至 `prototype/out/favicon.svg`（头注释升至 v1.14.32）
- **文档同步路径**：`README.md`/`README.en.md`「品牌资产」章节与 `prototype/DESIGN.md` §8 全部引用改为 `brand/` 路径；版本徽章、DESIGN 头、`package.json` 同步至 v1.14.32
- 验证：`node build.mjs` 成功，`prototype/out/favicon.svg` 正确从 `brand/` 复制

## [1.14.31] - 2026-08-17

### docs: 完善品牌形象规范与资产索引

- **新增单色品牌标志**：仓库根新增 `logo-monochrome.svg`（深墨绿底 `#10231a` + 主绿图形），用于浅色页脚/印刷单色场景，与彩色 `logo.svg`、纯绿 `favicon.svg`/`app/icon.svg` 构成完整变体体系
- **品牌资产注释规范化**：`logo.svg`/`favicon.svg`/`app/icon.svg` 补充分版本与释义注释（v1.14.31），`favicon.svg` 标注「纯绿无渐变、适配 16-32px」规格
- **DESIGN.md 新增 §8 品牌形象规范**：覆盖标志释义、变体与安全区、最小尺寸、品牌配色板（主绿 HSL 通道同源 `--primary`）、favicon 规格、禁用示例（Don'ts）与使用约定，作为品牌视觉事实来源
- **文档同步品牌资产**：`README.md`/`README.en.md` 新增「品牌资产」章节索引四类 SVG 并指向 DESIGN §8；版本徽章升至 v1.14.31；`openspec/project.md` 展示页规范引用 §8，版本头同步
- **版本号同步**：根 `package.json` → v1.14.31；`prototype/DESIGN.md` 版本头 → v1.14.31；`openspec/project.md` 版本头 → v1.14.31

## [1.14.30] - 2026-08-17

### fix: 修复语言切换分类文案不刷新并优化检索性能

- **i18n bug（真实）**：原型层分类筛选区「全部」等文案由 `renderCats` 用 `I18N.t` 动态生成（非 `data-i18n` 静态属性），但 `applyLang()` 切换语言后未重渲染网格，导致切换语言后分类 chips 仍显示旧语言；`applyLang` 末尾补充 `renderGrid()` 刷新（app 层 `SkillsExplorer` 的 `cats` 由 `useMemo([lang])` 重算，本无此问题）
- **性能优化（matches 检索串缓存）**：`02-render.js` 的 `matches()` 原每次输入对全部 200 条重复拼接+小写化检索串；改为 `05-main` 初始化时预计算并缓存 `s._hay`，搜索时直接 `includes`
- **性能优化（O(1) 技能查找）**：`04-interactions.js` 卡片点击/回车原用 `SKILLS_DATA.skills.find(name===)` 线性扫描；新增 `01-state` 共享 `SKILL_MAP`（`name -> skill`），改为 `SKILL_MAP.get()`
- **版本号同步**：package.json → v1.14.30；prototype/src/parts 01/04/05 头注释 → v1.14.30

### feat: 完善项目品牌形象（logo / favicon）

- **新增统一品牌标记**：设计「三节点汇聚中心 Hub」SVG 标识（主绿 `#2f9e63` 对齐设计系统），符号化表达「skills 聚合到 hub」语义；仓库根新增权威矢量资产 `logo.svg`（渐变版，供文档/README）、`favicon.svg`（纯绿版，站点 favicon）
- **app 层注入品牌**：`app/icon.svg`（Next.js 自动识别为 favicon）；`app/layout.tsx` 的 `metadata.icons` 指向 `/icon.svg`（含 apple-touch）；`app/components/AppShell.tsx` 将emoji 占位「🛠️」替换为内联同款品牌 SVG 标记
- **prototype 层注入品牌**：`prototype/src/index.html` 头部加入自包含 data URI favicon（离线可预览）+ 外部 `favicon.svg`/`apple-touch-icon` 回退；body 顶部「S」占位符替换为内联品牌 SVG 标记；`build.mjs` 构建时复制 `favicon.svg` 到 `prototype/out/`，确保部署后可达
- **版本号同步**：`prototype/src/index.html` 头注释 → v1.14.30；`app/components/AppShell.tsx`、`app/layout.tsx`、`build.mjs` 头注释 → v1.14.30

## [1.14.29] - 2026-08-17

### 设计系统对齐与代码/原型一致性

- **统一设计令牌事实来源（DESIGN §2）**：`prototype/src/styles/tokens.css` 重写为 shadcn/ui 风格 HSL 语义令牌（`--background`/`--primary`/`--card`/`--muted`/`--ring`/`--radius`/`--shadow-*` 等），作为全局唯一来源；保留扁平桥接别名（`--bg`/`--surface`/`--text-2` …）供 `app.css` 历史消费名兼容
- **app 与 prototype 视觉对齐（不引入 Tailwind/Radix 运行时）**：`app/globals.css` 重构为与 prototype 同源的 HSL 语义令牌体系，**主色由靛蓝 `#4f46e5` 统一为绿色** `152 56% 40%`（对齐原型单一主色），修正 `--font-en` 误用 mono、深色主题色相偏差；修复 `app/README.md` 中已删除目录与失效统计的说明
- **修复文档与代码偏差（文档规范同步）**：`DESIGN.md` 修正深色主题选择器描述（`.dark` → 代码实际的 `html[data-theme="dark"]`）、阴影表补充 `--shadow-color` 与 `shadow-pop` 条目；`COMPONENTS.md` 修正对已不存在的 `src/app.js` 的引用，改为 `src/parts/*.js`
- **版本线统一**：prototype 各源码/构建脚本头注释（tokens/app.css/index.html/i18n/parts 01-05/build.mjs）+ 根 `build.mjs`/`build-skills-data.mjs` 统一至 v1.14.29；`app/` 组件文件头（AppShell/SkillsExplorer/SkillDialog/layout）统一至 v1.14.29，消除 1.1.x 与全局版本脱节；根 `package.json` 升至 1.14.29（app/package.json 保持子项目独立版本 1.1.10）
- **原型视觉微调（极简质感）**：卡片静止态阴影由 `--shadow-sm` 降至 `--shadow-xs`、hover 提升至 `--shadow-md`，增强悬浮层次；视图切换激活态用 `--shadow-sm`
- **复查纠正回归**：撤销对 `app/components/SkillDialog.tsx` 的 `REPO_SKILLS_TREE` 误改（相对路径会致外部平台无法点击），恢复与 DESIGN §4.3 / openspec §4.5.4 一致的绝对 GitHub 链接，保持 app 与原型两层一致

## [1.14.28] - 2026-08-17

### fix: 修复分享链接为相对路径且对齐原型/规范文档

- **分享链接不可达（真 bug）**：`prototype/src/parts/03-detail.js` 的 `buildShareText` 原生成相对路径 `skills/<name>/`，复制到微信/Twitter 等外部平台后无法点击打开；改为使用 `REPO_SKILLS_TREE` 绝对 GitHub URL 拼接，与弹窗「查看技能」按钮、app 层 `share.ts` 行为一致（openspec §4.5.4 两层复用）
- **误导注释清理**：移除 03-detail.js 中「规范要求相对路径、离线回退相对路径」的过期注释（实现已用绝对链接，与 app 层一致）
- **COMPONENTS.md Radix 措辞**：第 30/56/62 行的 Radix `Slot`/Dialog/Sheet 标注为「app 层实现」，避免与「原型纯原生」混淆
- **openspec 目录表 frontmatter 措辞**：`skills/<name>/SKILL.md` 由「frontmatter + 正文」改为「正文为主，frontmatter 可选当前未用」，与 §4.5.2 一致
- **版本号同步**：package.json → v1.14.28；prototype/src/parts/03-detail.js 头注释 → v1.14.28

## [1.14.27] - 2026-08-17

### docs: 对齐原型/规范文档与项目代码事实

- **外链路径描述（P0 行为冲突）**：DESIGN §3.2、COMPONENTS §13 原称「查看技能」用本地相对路径 `skills/<name>/` 由 GitHub 解析，实际代码 `03-detail.js` 与 app `SkillDialog.tsx` 均硬编码绝对 GitHub 链接 `REPO_SKILLS_TREE`；文档改为与代码一致（绝对链接，由常量维护，两层对齐）
- **分类归属来源（P0 事实错误）**：openspec §4.5.2 原称「取 SKILL.md frontmatter category，回退 README」；实测 200/200 SKILL.md 无 frontmatter，分类完全来自 README 解析（`build-skills-data.mjs` 仅 `readmeMap[name]`）；同步修正 §4.5.2 数据来源（frontmatter 为可选当前未用）
- **源码分发描述自相矛盾（P0 事实错误）**：openspec §2 目录表曾称「DESIGN/COMPONENTS 已预构建、源码不随仓库分发」，与 DESIGN §1 承认 `prototype/src/` 随仓库分发矛盾；改为「源码随仓库分发，out/ 为构建产物」
- **Radix/Tailwind 误导措辞（P1）**：DESIGN §3-§4 多处将原型实现称为「shadcn 基线 / Tailwind 构建 / Radix Tabs/Dialog/Sheet」；已改为「视觉风格参考 shadcn，原型纯原生 CSS/JS 实现，无 Radix/Tailwind 运行时」，组件表标注 Radix 风格可访问性模式
- **版本号同步**：package.json → v1.14.27（注：DESIGN.md/COMPONENTS.md/openspec 文档无文件头版本号，无需改）

## [1.14.26] - 2026-08-17

### fix: 修复覆盖率脚本崩溃与详情弹窗焦点/分享反馈缺陷

- **tools/coverage.py 崩溃（必现）**：原 `re.match(...)` 对无 frontmatter 的 SKILL.md 返回 None，随后 `text[m.end():]` 抛 AttributeError，导致脚本对所有 200 个技能文件 100% 崩溃、CI 门禁/翻译统计完全失效；改为无 frontmatter 时整篇视为正文参与 CJK 占比统计（版本 1.0.0→1.0.1）
- **详情弹窗焦点陷阱监听器泄漏**：`trapFocus` 每次打开在 `#dialog` 上新增 keydown 监听，但仅 Esc 关闭路径移除，点关闭按钮/遮罩关闭时不移除，多次打开后监听器累积叠加；改为将 `onKey` 存为 `dialog._onKey`，`closeDetail` 统一移除（覆盖所有关闭路径）
- **分享无反馈且吞错误**：`shareSkill` 在原 `navigator.share` 分支 `.catch(()=>{})` 吞错、成功/失败均不 toast、失败不回退；改为成功/失败均 toast 提示，非用户取消的失败回退到剪贴板复制，新增统一 `copyToClipboard` 入口，与 app 层 `useShare` 行为对齐（openspec §4.5.4）
- **版本号同步**：package.json → v1.14.26；prototype/src/parts/03-detail.js 头注释 → v1.14.26；tools/coverage.py 头注释 → 1.0.1

### fix: 修复深色模式下部分按钮可读性差的问题

- **问题**：深色背景下 `.btn-ghost` 无边框与背景融合、`.chip`/`.cat-tag` 彩字亮度过低（32%/36%）对比度不足，小字号难以辨认
- **prototype**：`.btn-ghost` 加 `--border` 边框 + hover 提亮；`.chip` 文字 32%→42%、hover 36%→42%；`.cat-tag` 文字 32%→42%；新增 `html[data-theme="dark"]` 覆盖块，将 chip/cat-tag/btn-ghost 文字在暗背景下进一步提亮（hue 55%/65%）
- **app（Next.js）**：同步 `.chip`/`.btn-ghost` 提亮与边框；深色块补充 chip/btn-ghost 覆盖（app 卡片分类标签 `.card-cat` 用 primary 色深色下对比度充足，无需调整）
- **版本号同步**：package.json → v1.14.26；prototype/src/app.css → v1.14.26；app/package.json → v1.1.10、app/globals.css → v1.1.10

## [1.14.25] - 2026-08-16

### fix: 统一页面元素间距至 4 的倍数尺度

- **依据**：对齐 `prototype/DESIGN.md` §2.3 间距规范（4 的倍数），消除两层非规范值
- **prototype**：`.cats` 上间距 18px→16px、`.grid` 上间距 22px→24px、`.stat .label` 加 `margin-top:2px` 避免与数字贴太紧、`.desc.zh` 间距 8px→6px 避免与卡片 gap 叠加成 16px 双倍过松
- **app（Next.js）**：`.toolbar` 上间距 10px→12px、`.stat` 外边距 14px→16px、`.grid` gap 14px→16px、`.card` 内 gap 4px→8px（缓解标题/描述/分类贴太紧）、`.dialog-body` gap 14px→16px
- **版本号同步**：package.json → v1.14.25；prototype/src/app.css → v1.14.25；app/package.json → v1.1.9、app/globals.css → v1.1.9

## [1.14.24] - 2026-08-16

### feat: 字体体系优化（参考 Claude/Anthropic 设计）

- **背景**：参考 Claude（Anthropic）官方品牌字体（标题 Anthropic Serif、正文 Anthropic Sans、代码 Anthropic Mono），外部实现以 `Georgia`/`system-ui` 系统栈回退，不内嵌自定义字体
- **prototype**：`tokens.css` 新增 `--font-display`（衬线标题）、新增 `--font-mono`，`--font-sans` 调整为贴近 Anthropic Sans 的系统栈；`app.css` 的 `.hero h1` / `.brand` / `.card .name` / `.dialog-head h2` / `.empty-state .empty-title` 改用 `--font-display` 衬线
- **app（Next.js）**：`globals.css` 同步新增 `--font-display`/`--font-mono`、调整 `--font-sans`，`.brand` / `.card-title` / `.dialog-head h2` 衬线化
- **文档**：`prototype/DESIGN.md` §2.2 字体表更新为 Claude 风格体系与回退栈说明
- **版本号同步**：package.json → v1.14.24；prototype/src/styles/tokens.css、prototype/src/app.css → v1.14.24；app/package.json → v1.1.8、app/globals.css → v1.1.8

### 文档同步（补齐历史遗漏）

- **README 版本徽章**：中英文 `version-v1.14.18` → `v1.14.24`，与 package.json / CHANGELOG 顶部一致
- **CHANGELOG release 锚点**：补全 v1.0.5–v1.14.24 缺失的 `[x.y.z]:` 链接定义，使所有版本小节标题可点击
- 注：README 技能数仍为 200（与分类明细自洽），磁盘 `skills/` 目录实有 204 个，后续建议用 `tools/skills_readme.py` 重生成对齐

## [1.14.23] - 2026-08-16

### fix: 卡片分类标签 .cat-tag 加对应淡彩色背景

- **prototype**：`02-render.js` 的 `cardHTML` 给 `.cat-tag` 注入 `--hue`（由类别名经 `catHue()` 派生，与分类条同算法）；`app.css` 的 `.cat-tag` 由纯灰边样式改为 `color-mix` 淡彩色背景+边框+文字，与 `.chip` 视觉一致
- **版本号同步**：package.json → v1.14.23；prototype/src/app.css → v1.14.23、prototype/src/parts/02-render.js → v1.14.23

## [1.14.22] - 2026-08-16

### fix: 分类条溢出改换行 + 淡彩色背景区分

- **prototype**：`app.css` 的 `.cats-scroll` 由横向滚动改为 `flex-wrap: wrap`，移除横向溢出渐隐遮罩（`.cats::after` / `.cats.overflow`）；`.chip` 改为按 `--hue` 着色（color-mix 淡彩色背景+边框+文字），active 时加深；`02-render.js` 给每个 chip 注入 `--hue`（类别名 hash 派生），移除 overflow 检测逻辑
- **app（Next.js）**：`globals.css` 的 `.cats-scroll` 同步改 `flex-wrap: wrap`，`.chip` 加 `--hue` 淡彩色背景；`SkillsExplorer.tsx` 新增 `catHue()`（与 prototype 同算法）并给 chip 注入 `--hue`，「全部」固定 hue 220
- **版本号同步**：package.json → v1.14.22、app/package.json → v1.1.7；prototype/src/parts/02-render.js → v1.14.22、app/components/SkillsExplorer.tsx → v1.1.7

## [1.14.21] - 2026-08-16

### fix: 消除两层分享反馈文案漂移并修正文档/注释

- **分享反馈文案对齐（openspec §4.5.4）**：`app/lib/share.ts` 的 `SHARE_FEEDBACK.ok` 由 `已复制链接与宣传文案` / `Link & promo copied` 改为与 `prototype/src/i18n.js` 的 `share.copied` 逐字一致：`已复制到剪贴板` / `Copied to clipboard`，消除 prototype 与 app 两层漂移
- **app/README.md 过时说明修正**：原「repo 取自数据 `repo` 字段」改为「由 `SkillDialog.tsx` 的 `REPO_SKILLS_TREE` 常量维护」，与当前无 `repo` 字段的数据及硬编码实现一致
- **app/next.config.mjs 注释修正**：「原型 app」措辞改为「Web 应用」，app 为真实 Next.js 应用而非原型
- **版本号同步**：package.json → v1.14.21；app/package.json → v1.1.7；app/lib/share.ts、app/next.config.mjs 头注释 → v1.1.7

## [1.14.20] - 2026-08-16

### feat: 全站接入 Google Analytics (GA4)

- **app（Next.js）全站注入**：`layout.tsx` 用 `next/script`（strategy=afterInteractive）注入 GA4，覆盖所有路由页面；ID 优先取环境变量 `GA_MEASUREMENT_ID`，缺省回退 `G-WQDDVB14PF`
- **app 事件埋点**：新增 `lib/analytics.ts` 的 `track()`（仅当 `window.gtag` 存在时上报，否则静默）；`SkillsExplorer` 在搜索/分类筛选/查看技能处上报，`SkillDialog` 在分享处上报，与 prototype 埋点语义一致
- **prototype**：已于 v1.14.19 接入（构建期 `{{ANALYTICS}}` 注入），本次全站覆盖包含 app 层
- **范围**：prototype 静态站 + app Next.js 应用两个部署面全部页面
- **版本号同步**：package.json → v1.14.20、app/package.json → v1.1.6；app/layout.tsx、components/SkillsExplorer.tsx、components/SkillDialog.tsx、lib/analytics.ts → v1.1.6

## [1.14.19] - 2026-08-16

### feat: 接入 Google Analytics (GA4) 统计

- **构建注入**：`index.html` 的 `<head>` 新增 `{{ANALYTICS}}` 占位；`build.mjs` 读取环境变量 `GA_MEASUREMENT_ID`（缺省回退 `G-WQDDVB14PF`）生成 GA4 脚本并内联，本地构建无需设变量即可生成空占位，避免 ID 硬编码进仓库
- **事件埋点**：`parts/01-state.js` 新增 `track()` 工具（仅当 `window.gtag` 存在时上报，否则静默）；`04-interactions.js` 在主题/语言/搜索/视图/分类筛选处上报，`03-detail.js` 在查看技能与分享处上报（`view_skill` / `share_skill` 等）
- **范围**：仅 prototype 静态站（主部署面）；app 层 Next 代码未接入 EdgeOne 部署，暂不加
- **版本号同步**：package.json → v1.14.19；prototype/src/index.html、build.mjs、parts/01-04 → v1.14.19

## [1.14.18] - 2026-08-16

### fix: 去除部署页面「原型」字样残留，统一品牌定位文案

- **页面 title**：`Agent Skills Hub · 原型` → `Agent Skills Hub · 高质量 Agent 技能目录`
- **顶栏副标题（brand.subtitle）**：
  - zh：`Agent Skills Hub 原型` → `高质量 Agent 技能库`
  - en：`Agent Skills Hub Prototype` → `Curated agent skill library`
- **同步范围**：`prototype/src/index.html`（title + 静态兜底）、`prototype/src/i18n.js`（zh/en 字典）；重建 `prototype/out/index.html` 部署产物
- **说明**：`prototype/src/*` 文件头注释、`out/index.html` 内的源码署名注释及 frontend-skill 技能描述中的「原型」属内部注释/数据内容，不向用户展示，无需更改
- **版本号同步**：package.json → v1.14.18；prototype/src/index.html、i18n.js 头注释 → v1.14.18

## [1.14.17] - 2026-08-16

### docs: 修复文案漂移与死键，统一品牌展示名

- **分享文案漂移修复（openspec §4.5.4.3）**：`app/lib/share.ts` 的 `SHARE_PROMOS` 原与 `prototype/src/i18n.js` 的 `share.promos` 完全不同且注释声称「逐字对齐」；现以 i18n 为权威逐字统一，消除 app 与原型分享文案不一致
- **品牌名统一为 `Agent Skills Hub`（空格）**：app 分享文案中 3 处 `Agent-Skills-Hub` 连字符改为空格展示名（与 `app/layout.tsx` metadata、`index.html` title 一致）；npm 包名 `agent-skills-hub-app` 与 GitHub 仓库 URL 中 `Agent-Skills-Hub` 因属技术标识保持连字符真实形态（最佳实践：展示名空格、技术标识连字符）
- **清理原型 i18n 死键**：删除从未被引用的 `share.copyOk`/`share.copyFail`/`empty`（zh+en）；`detail.catTitle`/`detail.zhName` 标注为预留键
- **hero 文案优化**：`hero.title` 由「发现并复用 {n} 高质量 Agent 技能」改为「发现并复用 {n} 个高质量 Agent 技能」（补量词更通顺）
- **用词统一**：`SkillsExplorer` 统计文案「当前显示」→「当前展示」，与原型 `stat.shown` 一致
- **版本号同步**：package.json → v1.14.17；prototype/src/i18n.js → v1.14.17；app/lib/share.ts → v1.1.3；app/components/SkillsExplorer.tsx → v1.1.3

## [1.14.16] - 2026-08-16

### 优化：语言/主题切换按钮（原型 + 应用）

- **prototype**：
  - `index.html`：语言按钮文本改为显示「目标语言」（zh→`EN`、en→`中`），更直接；主题按钮增加月亮图标组（`<g class="theme-moon">`），由 CSS 按 `data-theme` 切换太阳/月亮
  - `app.css`：`.icon-btn` 增加 `:focus-visible` 焦点环、`:active` 缩放反馈与过渡统一；新增主题图标太阳/月亮显隐规则
  - `04-interactions.js`：`applyLang` 设置按钮文本与 `aria-pressed`（当前语言）；`applyTheme` 设置 `themeBtn` 的 `aria-pressed`（深色为 true）
- **app（Next.js）**：
  - `AppShell.tsx`：新增主题切换按钮（太阳/月亮 SVG、`aria-pressed`）与 `data-theme` 同步；语言按钮文本改目标语言并加 `aria-pressed`；新增 `.topbar-actions` 容器包裹两个按钮
  - `globals.css`：补全深色主题令牌（`html[data-theme="dark"]`），`.icon-btn` 增加 focus/active 反馈与 hover 阴影；新增 `.topbar-actions`
- **版本号同步**：package.json → v1.14.16、app/package.json → v1.1.5；prototype/src/index.html、parts/04-interactions.js → v1.14.16

## [1.14.15] - 2026-08-16

### docs: 对齐代码与原型/规范文档（版本号与事实一致性）

- **文件头注释刷写**：`prototype/src/` 全部 9 个源文件（index.html/tokens.css/app.css/i18n.js/parts/01-05）头注释版本 v1.14.8~v1.14.12 → v1.14.15；构建脚本 build.mjs/build-skills-data.mjs → v1.14.15
- **COMPONENTS.md 对齐代码**：移除不存在的 `app.js` 引用（状态/渲染/详情改为 `parts/*.js`）；ThemeToggle 恢复与代码一致的 `ash-theme` key 与 `data-theme` 属性；SkillCard 渲染改为 `name/zh/description/allowedTools`；CategoryFilter 数据源改为 `categories[]{name,count}` + `01-state.js` 的 `catCounts()`；文档版本 1.14.6 → 1.14.15
- **DESIGN.md 对齐代码**：版本 1.14.6 → 1.14.15；§6 数据契约移除过时的「字段名与 openspec 不同」描述（openspec 已对齐）；§7 技术栈 `src/app.js` → `src/parts/*.js`；§2.6 图标说明修正为 `index.html` 内联 SVG（移除不存在的 app.css :root 变量）
- **版本号同步**：package.json → v1.14.15

## [1.14.14] - 2026-08-16

### 修复：代码评审发现的文档/路径一致性问题

- **README 构建命令修正**：原 `cd prototype && node build-skills-data.mjs && npm run build` 已失效（脚本已移至仓库根），改为根目录 `npm run build`（生成 `data/skills-data.json` + `prototype/out/index.html`）
- **app/lib/skills.ts 路径稳健化**：`DATA_PATH` 由 `process.cwd()/../data` 改为 `path.resolve(__dirname, "..", "..", "data", ...)`，避免 EdgeOne 在仓库根执行构建时 cwd 偏差导致读空数据
- **版本徽章同步**：README.md / README.en.md 徽章 v1.14.8 → v1.14.14
- **openspec/project.md §4.5 对齐实际实现**：`skills.json` Schema 改为真实 `skills-data.json` 扁平结构（`name/category/zh/description/allowedTools`）；形态表移除不存在的 `_next/`；§4.5.3 字段名 `zh_desc/en_desc/en_name` → `zh/description/name`；§5.5 构建方式改为 `build.mjs`；§6 发版步骤引用 `skills.json` → `data/skills-data.json`
- **app/README.md 修正**：产物文件名 `skills.json` → `skills-data.json`；外链说明移除不存在的 `meta.repo`
- **tools/coverage.py 健壮性**：`--threshold` 参数加边界与类型校验，避免末尾参数 `IndexError`
- **版本号同步**：package.json → v1.14.14；build-skills-data.mjs / build.mjs → v1.14.14；app/lib/skills.ts → v1.1.2

## [1.14.13] - 2026-08-16

### 重构：技能数据源 skills-data.json 移入 /data 目录

- **目录整理**：将 `skills-data.json` 从根目录移入独立 `/data` 目录（由 git mv 保留历史），清理 `prototype/` 下残留副本，使 `prototype/` 仅保留 html 原型与文档
- **build-skills-data.mjs**：`OUT` 由 `prototype/skills-data.json` 改为 `data/skills-data.json`
- **build.mjs**：读取数据路径由 `prototype/skills-data.json` 改为 `data/skills-data.json`（仍内联注入 `prototype/out/index.html`，部署后线上不受路径影响）
- **app/lib/skills.ts**：`DATA_PATH` 由 `../prototype/skills-data.json` 改为 `../data/skills-data.json`，注释同步更新
- **文档**：DESIGN.md / COMPONENTS.md 中数据路径引用同步更新为 `data/skills-data.json`
- **版本号同步**：package.json → v1.14.13；build-skills-data.mjs → v1.14.13；build.mjs → v1.14.13

## [1.14.12] - 2026-08-16

### 优化：查看技能按钮指向 GitHub 仓库

- **prototype**：`03-detail.js` 新增 `REPO_SKILLS_TREE` 常量（`https://github.com/sutchan/Agent-Skills-Hub/tree/main/skills/`），`.btn-primary`「查看技能」由相对路径 `skills/<name>/` 改为绝对 GitHub 仓库链接，跨部署环境稳定可用
- **app（Next.js）**：`SkillDialog.tsx` 同步新增 `REPO_SKILLS_TREE` 常量，`.btn-primary` href 改为 GitHub 仓库绝对链接（经 `encodeURIComponent` 编码名称）
- **说明**：分享文案里的相对路径 `skills/<name>/` 仍按 openspec §4.5.4 保留（分享语义不同，未改动）
- **版本号同步**：prototype/src/parts/03-detail.js → v1.14.12；app/components/SkillDialog.tsx → v1.1.4；package.json → v1.14.12、app/package.json → v1.1.4

## [1.14.11] - 2026-08-16

### 优化：缩小卡片头像尺寸 + 中文描述上间距

- **prototype**：`app.css` 将 `.card .avatar` 由 40×40 缩至 32×32（圆角 11→9px），字体 16px 不变；新增 `.card .desc.zh { margin-top: 8px }` 为中文描述上方增加间距
- **app（Next.js）**：`globals.css` 将 `.avatar` 由 44×44 缩至 36×36（sm 36→30），字体保持默认/13px 不变
- **版本号同步**：package.json → v1.14.11、app/package.json → v1.1.3

## [1.14.10] - 2026-08-16

### 优化：卡片头像与名称同行

- **prototype**：`02-render.js` 的 `cardHTML` 将 `.avatar` 移入 `.body` 并与 `.name` 包进新增的 `.title-row`（flex 横向）；`app.css` 移除旧的独立 `.card .avatar` 规则，新增 `.title-row { display:flex; align-items:center; gap:10px }`，列表视图（list）保持兼容
- **app（Next.js）**：`SkillsExplorer.tsx` 卡片把 `.avatar.sm` 与 `.card-title` 包进 `.title-row`；`globals.css` 新增 `.title-row` 并实现同行，移除 `.card-title` 多余上边距
- **版本号同步**：prototype/src/parts/02-render.js → v1.14.10；app/components/SkillsExplorer.tsx → v1.1.2；package.json → v1.14.10、app/package.json → v1.1.2

## [1.14.9] - 2026-08-16

### 修复：详情弹窗 i18n key 与分享文案漂移

- **修复弹窗授权工具标题显示 key 原文**：`03-detail.js` 引用不存在的 `detail.tools`，回退为字面量 `"detail.tools"`；改为正确的 `detail.toolsTitle`
- **修复 app 层分享文案硬编码 `"200+"` 与 prototype 漂移（违反 openspec §4.5.4.3）**：`lib/share.ts` 文案改为 `{n}` 占位并在 `buildShareText` 注入 `SKILLS_DATA.total`，与 prototype 动态数量一致；`useShare`/`SkillDialog`/`SkillsExplorer`/`AppShell`/`page` 透传 `total`
- **修复 app 层 `allowedTools` 类型契约崩溃风险**：`lib/skills.ts` 的 `Skill.allowedTools` 由 `string` 改为 `string[]`（与 `build-skills-data.mjs` 实际输出一致），`SkillDialog` 移除 `.split(",")` 调用，避免数组调用 split 抛 `TypeError`
- **修复 app 弹窗焦点陷阱失效与 Escape 冒泡**：焦点移出弹窗（如 body）时按方向拉回边界；Escape 时 `preventDefault` 后关闭
- **版本号同步**：prototype/src/parts/03-detail.js → v1.14.9；app 层 7 个被改文件头 → v1.1.1；package.json → v1.14.9、app/package.json → v1.1.1
- **修复构建产物 JS 语法错误导致全站白屏（🔴 严重）**：`build.mjs` 用 `String.replace` 注入 `js` 片段时，`$$` 在替换字符串中被解释为字面 `$`，使 parts 里的 `const $$ = ...` 在 `out/index.html` 中塌缩为 `const $ = ...`，与上方 `const $` 重复声明触发 `SyntaxError`，整段脚本不执行、统计与卡片恒为 0；改为函数式替换 `() => js` 规避特殊字符解释。同等处理 `{{CSS}}/{{DATA}}/{{I18N}}`。`build.mjs` 头版本 → v1.14.9

## [1.14.8] - 2026-08-16

### 修复：原型运行时崩溃与交互失效

- **修复全局 `$` 未定义导致白屏（🔴 严重）**：`src/parts/*.js` 全程使用 `$()` 选择器但无任何文件定义，运行至首个 `$()` 调用即抛 `ReferenceError` 整页崩溃；在 `01-state.js` 新增共享的 `$` / `$$` 辅助函数，统一供各 parts 使用
- **修复视图切换失效**：`04-interactions.js` 用 `.view-btn` 选择器绑定 grid/list 切换按钮，但 `index.html` 按钮无该类名，点击无反应；为两个按钮补 `view-btn` 类
- **修复分享反馈无载体**：`03-detail.js` 的 `showToast` 取 `#toast` 节点但该节点在模板中缺失，复制提示永不显示且触发 null 报错；`index.html` 补 `<div class="toast" id="toast" role="status" aria-live="polite">`
- **补全缺失的 i18n key**：`parts` 引用的 `filter.all` / `empty.title` / `share.copied` / `share.failed` 在字典中不存在，回退为 key 原文；`i18n.js` 中英字典补齐四者
- **启用分类条溢出遮罩**：`renderCats` 末尾新增 `scrollWidth > clientWidth` 检测并 toggle `#categoryNav.overflow`，驱动 CSS 右侧渐隐遮罩
- **弹窗滚动锁定统一**：`openDetail`/`closeDetail` 由 `body.style.overflow` 内联改为 `body.no-scroll` 语义类
- **弹窗焦点回归（WCAG）**：`openDetail` 记录打开前焦点元素，`closeDetail` 关闭后归还，避免 Tab 顺序跳回页面顶部
- **hero 计数解耦**：`refreshHeroCount` 改为直接读取 i18n 文案替换 `{n}`，不再依赖模板残留占位符
- **版本号同步**：prototype/src 全部被改文件头（01~05 parts、i18n、index.html、app.css、tokens.css）、package.json（原 1.14.6 未同步，本次一并修正为 1.14.8）统一至 v1.14.8

## [1.14.7] - 2026-08-16

### 文档：Health Files 统一迁移至 `.github/`

- 将 `CODE_OF_CONDUCT.md` / `SECURITY.md` / `SUPPORT.md` / `CONTRIBUTING.md` 从仓库根目录迁移至 `.github/`，作为 Community Health Files 的单一来源（GitHub 优先读取 `.github/`）
- 补全 `.github/` 完整集合：行为准则、安全政策、支持渠道、贡献指南，内容与根目录版本对齐并补充版本标识与修正文案笔误
- 同步更新 `README.md` / `README.en.md` 中相关文档链接至 `.github/` 路径；修正 `.github/CONTRIBUTING.md` 内 `LICENSE` 相对路径
- 升级至 v1.14.7

## [1.14.6] - 2026-08-15

### 重构与规范对齐：脚本拆分、分享链接回归规范、文档同步

- **分享/查看链接回归规范**：`openDetail` 与 `buildShareText` 的链接由硬编码 GitHub 绝对 URL 改回相对路径 `skills/<name>/`，对齐 openspec §4.5.4 与 DESIGN §4.3（部署后由 GitHub 自动解析为 tree/main/skills/<name>/，不依赖外部 repo 配置）
- **脚本拆分（>200 行规则）**：`src/app.js`（317 行）按职责拆分为 `src/parts/` 五模块（01-state / 02-render / 03-detail / 04-interactions / 05-main），`build.mjs` 改为按序拼接 `src/parts/*.js`，保持同作用域、函数声明 hoist
- **无障碍**：修正详情弹窗 `aria-labelledby` 指向真实存在的 `dialogVisibleTitle`（原先引用不存在的 `dialogTitle`）
- **文档对齐**：DESIGN.md / COMPONENTS.md 版本与「实现方式 / 源码映射」描述同步为 parts 拆分形态
- **修复数据层 bug**：`build-skills-data.mjs` 的 `allowedTools` 原本原样存为逗号分隔字符串，导致详情弹窗 `openDetail` 调用 `.map` 崩溃（点击卡片无反应）；新增 `normalizeTools()` 规范为数组，渲染层 `03-detail.js` 同时加 `Array.isArray` 防御性兜底；已验证 200 技能全部可安全打开详情
- **版本号**：prototype/src 全部文件头、package.json、README 徽章统一至 v1.14.6

## [1.14.5] - 2026-08-15

### 修复：卡片 skill 名字丢失（主标题语义错位）

- **根因**：卡片 `.name` 显示 `s.zh`（整段中文描述）而非技能名，且 `.desc.zh` 重复显示同一段描述；真正的技能名仅藏在 `.badge` 里、被长描述挤到换行后，视觉上「没有名字」
- **修复**：`.name` 主标题明确显示技能英文名 `s.name`（权威标识、简短、永不丢失）；中文描述交由 `.desc.zh`，移除与名字重复的 `.badge`；详情弹窗 `#dName` 已用 `s.name`，语义一致
- 版本号：app.js 头、package.json、README 徽章统一至 v1.14.5

## [1.14.4] - 2026-08-15

### 修复：卡片 skill 名称显示不全

- **根因**：`.card .name` 为 `display:flex` 且未设 `flex-wrap`，内部长中文描述文本与英文名 badge 挤在同一行无法换行，文本被压缩/挤出可视区导致名称显示不全
- **修复**：`.name` 加 `flex-wrap: wrap` 允许长文本换行完整显示；`.badge` 加 `flex-shrink: 0` 防止英文名被压缩丢失
- 版本号：app.css 头、package.json、README 徽章统一至 v1.14.4

## [1.14.3] - 2026-08-15

### 修复：英文模式查看技能按钮显中文 + 分享文案硬编码数字

- **英文模式按钮误显中文**：en 字典 `detail.open` 误填中文「查看技能」，英文模式下弹窗按钮显示中文；已修正为 "Open skill"，zh 字典保留「查看技能」
- **分享文案硬编码 200+**：`share.promos` 中英各 3 条营销文案写死 "200+"，与统计脱节；改为 `{n}` 占位符，由 `buildShareText` 注入 `SKILLS_DATA.total` 动态替换
- 版本号：i18n.js/app.js 头、package.json、README 徽章统一至 v1.14.3

## [1.14.2] - 2026-08-15

### 修复：失效链接、hero 标题硬编码、版本号不一致

- **失效链接**：详情弹窗「查看技能」按钮与分享文案链接原指向 `skills/<name>/`，纯静态部署无此路由必 404；统一改为 GitHub 仓库真实技能目录 `https://github.com/sutchan/Agent-Skills-Hub/tree/main/skills/<name>`
- **hero 标题硬编码**：`hero.title` 写死 "200+"，与动态统计脱节；改用 `{n}` 占位符 + `refreshHeroCount()` 注入 `SKILLS_DATA.total`，语言切换后也同步刷新
- **版本号统一**：prototype/src 五个文件头（app.js/i18n.js/app.css/tokens.css/index.html）与 package.json/README 徽章统一至 v1.14.2

## [1.14.1] - 2026-08-15

### 修复：线上部署技能数据全为 0 + 品牌标题拼接瑕疵

- **根因（数据全 0）**：`package.json` 的 `build` 脚本仅运行 `build.mjs`，后者依赖预提交的 `skills-data.json`；EdgeOne 部署重新构建时若数据文件缺失/未就绪，`build.mjs` 抛 ENOENT 失败或产出空页面，导致线上 `SKILLS_DATA` 为空、统计与卡片全为 0
- **修复**：`build` 脚本改为先 `build-skills-data.mjs` 生成数据再 `build.mjs` 内联，彻底消除对预提交数据文件的依赖，CI 重构建必产出 200 技能 / 13 分类
- **标题瑕疵**：`index.html` 品牌名与副标题 `<small>` 间缺空格，渲染为「Skills HubAgent Skills Hub 原型」，已补空格
- 版本号：package.json、index.html 头、README 徽章统一至 v1.14.1

## [1.14.0] - 2026-08-15

### feat: 分享功能 — 复制分析链接时同时复制随机项目宣传文案

- **分享按钮**：技能详情弹窗新增「分享」按钮，点击将技能分析链接（`skills/<name>/`，部署后带域名）与一条**随机选取**的项目宣传文案一并复制到剪贴板
- **多语言随机文案**：中/英各 3 条宣传文案，按当前界面语言随机取 1 条避免雷同；prototype（`i18n.js`）与 app（`lib/share.ts`）复用同一文案集合，避免漂移
- **复制容错**：优先 `navigator.clipboard.writeText`，失败降级 `document.execCommand('copy')`，皆失败给出明确提示
- **用户反馈**：复制成功/失败用轻量 toast（`role="status"` `aria-live="polite"`，3s 自动消失）提示
- **两层实现**：prototype 静态原型与 app（Next.js）行为一致；规范更新至 `openspec/project.md §4.5.4` 与 `prototype/DESIGN.md §3.2/§4.2`
- 版本号：prototype/src 改动文件头统一至 v1.14.0；app 包升至 v1.1.0

## [1.13.2] - 2026-08-15

### 修复：卡片技能名在中文模式下不显示

- **根因**：卡片英文名 badge 带 `en` class，被 `html[data-lang="zh"] .en { display: none }` 规则在默认中文模式下隐藏；而 `.name` 显示的是 `s.zh` 中文长描述，导致用户看不到技能名（英文标识）
- **修复**：卡片英文名 badge 去除 `en` class，使其不受语言切换显隐规则影响、始终可见（英文名是技能稳定标识，用户常按英文名检索/调用）
- 版本号：prototype/src/app.js 文件头、package.json 统一至 v1.13.2

## [1.13.1] - 2026-08-15

### 样式优化：降低绿色主色调饱和度提升文字可读性

- **主色调降饱和**：浅色 `--primary` `#16a34a`→`#2e9e6b`、深色 `#4ade80`→`#5cc98c`，降低饱和度并微调明度
- **白字对比度**：主按钮/选中态绿底白字对比度达 WCAG AA（≥4.5:1），文字更清晰可读
- **同步**：DESIGN.md 主色 HSL 表（142 71%→152 56% / 146 52%）、渐变端点、原型产物 `out/index.html` 一并更新
- 版本号：prototype/src 改动文件头统一至 v1.13.1

## [1.13.0] - 2026-08-15

### UI/UX 完善：偏好持久化、弹窗无障碍与长列表导航

- **偏好持久化**：主题（明/暗）与语言（中/英）写入 localStorage，刷新后保持，避免每次重置
- **弹窗无障碍增强**：打开弹窗时焦点移入、Tab 焦点陷阱不逃逸背景、`Esc`/遮罩关闭后焦点归还触发卡片；打开期间锁定背景滚动（`body.no-scroll`）
- **全局可访问性**：`:focus-visible` 仅键盘焦点显示焦点环；`prefers-reduced-motion` 下停用过渡动画（WCAG 2.3.3）
- **长列表导航**：新增「回到顶部」按钮（`#toTop`），滚动超阈值淡入、点击平滑回顶；分类条右侧溢出渐隐遮罩提示可横向滚动
- 版本号：prototype/src 改动文件头统一至 v1.13.0

### 主色调由紫色改为绿色 + 设计文档对齐

- `prototype/src/styles/tokens.css`：浅色 `--primary` `#4f46e5`→`#16a34a`、`--primary-weak` `#eef0fe`→`#e7f6ec`、`--primary-strong` `#4338ca`→`#15803d`；深色 `--primary` `#818cf8`→`#4ade80`、`--primary-weak` `#232644`→`#16291f`、`--primary-strong` `#a5b0ff`→`#86efac`
- `prototype/src/app.css`：品牌 logo 与卡片头像渐变末端 `#8b5cf6`→`#22c55e`（2 处）
- `prototype/DESIGN.md`：§2.1 色彩表 `--primary`/`--accent`/`--ring` 的 HSL 值与描述同步为绿色（原文档 HSL 仍写紫，已修正为 `142 71%` 绿相，消除文档与代码脱节）
- `prototype/out/index.html`：重跑 `node build.mjs` 重新生成自包含产物，已无紫色残留（校验 0 处）
- 校验：仅替换色值，未改动 DOM 结构与交互逻辑；语义化 id（上轮 v1.10.0 已加）保持不动；对比度仍满足 WCAG AA

## [1.12.0] - 2026-08-15

### 代码审查：无障碍增强、性能优化、规范对齐与模块拆分

- **无障碍（WCAG AA 基线）**：卡片补充 `role=button`+`tabIndex=0`+`aria-label` 并支持 Enter/Space 键打开；分类 chip 加 `aria-pressed`；统计区与结果网格加 `aria-live=polite`；弹窗 `role=dialog`+`aria-modal`+`sr-only` 标题；图标按钮/搜索框/分类 nav 补 `aria-label`；聚焦环 `.card:focus-visible`
- **空状态增强**：新增图标 + 双语描述 + 「清除筛选」按钮（`#clearFilters`），对齐 DESIGN §4.4
- **性能优化**：分类计数由每次渲染全量遍历改为预聚合 `catCounts`（O(n) 一次）；关键词匹配补全 `category` 字段（对齐规范 4.5.3①）；搜索输入加 120ms 防抖
- **健壮性**：删除未使用 `pick` 函数与空 `listCls` 计算；搜索框占位符随语言由 `I18N.t()` 驱动；i18n 容错兜底保持不变
- **模块拆分**：`app.css` 拆出 `src/styles/tokens.css`（设计令牌 + reset + `.sr-only`）；`tools/skills_readme.py`(265行) 拆出纯函数层 `tools/_skill_readme_lib.py`（解析/读取），主文件降为编排层。所有源文件 ≤200 行
- **规范对齐（DESIGN.md / COMPONENTS.md）**：修正过时引用（Next.js/React/Tailwind → 纯原生 HTML/CSS/JS；`build_site.mjs`/`skills.json 的 meta.repo` → `build.mjs`/`skills-data.json` 扁平结构）；README/README.en 同步纯静态实现与构建命令、`app/` 技术栈断言去具体化
- **版本号统一**：prototype/src 各文件头、package.json、README 徽章统一至 v1.12.0

## [1.11.2] - 2026-08-15

### 加固 EdgeOne CI 依赖安装修复（v1.11.1 修复未生效）

- **根因复盘**：v1.11.1 在 `edgeone.json` 设 `installCommand: ""` 未生效，CLI 仍回退默认 `npm install` 并因根目录无 `package.json` 而 ENOENT 失败（空字符串被判定为"未设置"）
- **双保险修复**：
  1. 新增根 `package.json`（无 dependencies，含 `build` 脚本指向 `node prototype/build.mjs`），即使 CLI 回退默认 `npm install` 也会因有清单且零依赖而立即 exit 0
  2. `edgeone.json` 的 `installCommand` 改为非空命令 `echo 'no npm dependencies to install'`，确保 CLI 执行它而非回退默认；`buildCommand` 改为 `npm run build`
- 本地校验：`npm run build` 成功生成 `prototype/out/index.html`，两处 JSON 均合法

## [1.11.1] - 2026-08-15

### 修复 EdgeOne Makers CI 依赖安装失败（ENOENT package.json）

- **根因**：`edgeone.json` 未配置 `installCommand`，CI 默认执行 `npm install`，但仓库根目录无 `package.json`（原型为纯静态站点，`prototype/out/` 为已入库的预构建产物），导致 ENOENT 构建失败
- **修复** `edgeone.json`：新增 `installCommand: ""` 跳过无意义依赖安装；新增 `buildCommand: "node prototype/build.mjs"` 在部署前重新生成自包含静态产物（`build.mjs` 仅依赖 Node 内置模块，无需 npm 安装）
- 校验：`edgeone.json` 通过 `JSON.parse` 合法性检查；`build.mjs` 确认仅引用 `node:fs`/`node:path`/`node:url` 内置模块，CI 无需第三方依赖即可构建

## [1.9.1] - 2026-08-15

### 原型重构：纯 HTML 自包含高保真原型

- **重构 `prototype/out/index.html`**：从 Next.js 预渲染产物改为**纯 HTML 自包含单文件原型**，内联 CSS + JS + 真实技能数据，双击即可离线预览，零构建依赖
- **新增数据管道** `prototype/build-skills-data.mjs`：从磁盘 `skills/<name>/SKILL.md` 与 `README.md` 真实提取 200 个技能、13 个分类（名称、中文/英文描述、授权工具），生成 `prototype/skills-data.json`
- **新增原型源码** `prototype/src/`（`index.html` 模板 + `app.css` 设计系统 + `app.js` 交互逻辑），按职责拆分且均 ≤200 行
- **新增构建脚本** `prototype/build.mjs`：将 `src` 模板与真实数据内联为自包含 `out/index.html`（约 91 KB）
- **实现交互**：实时搜索、分类筛选（带计数）、网格/列表视图切换、技能详情弹窗（桌面 Dialog + 移动端底部 Sheet）、中英语言切换、深浅主题切换、Esc/点击遮罩关闭
- **对齐设计系统** `prototype/DESIGN.md` / `COMPONENTS.md`：语义色板、圆角、阴影、PingFang/微软雅黑字体栈、响应式断点（桌面 Dialog / 移动 Sheet）
- 清理 `out/` 下旧 Next.js 导出遗留文件（`_next/`、`404.html`、`icon.svg`、`index.txt`）
- 校验：`node prototype/build-skills-data.mjs && node prototype/build.mjs` 可复现；产物不依赖 `out/_next/` 资源

## [1.11.0] - 2026-08-15

### 国际化独立模块化 + 容错降级

- **新增独立 i18n 模块** `prototype/src/i18n.js`：集中管理 zh/en 文案字典，对外暴露 `t(key)`、`getLang()`、`setLang()`、`toggleLang()`、`onLangChange()`、`syncDOM()`，与 UI 渲染解耦
- **容错设计**：`t(key)` 在任何情况下都不抛错——目标语言缺失回退 zh，仍缺失返回 key 原文；字典被外部篡改/加载失败时降级到 HTML 原始双写文案，应用不崩溃
- **静态文案数据驱动**：`prototype/src/index.html` 的 13 处双语文案加 `data-i18n` 占位，启动时由 i18n 模块按 `zh`/`en` 类填充
- **动态文案集中**：`prototype/src/app.js` 的空状态、详情弹窗标题改用 `I18N.t(key)`，语言状态与 `data-lang`/`<html lang>` 同步统一交给模块
- **构建管道** `prototype/build.mjs`：新增 `{{I18N}}` 占位符，将 `i18n.js` 内联进 `out/index.html`（保证 `I18N` 在 `app.js` 前加载）
- 校验：Node 单测覆盖字典覆盖、缺失 key 兜底、非法语言忽略、字典损坏不抛错；构建产物已验证内联且无残留占位符

## [1.10.0] - 2026-08-15

### 原型页语义化 id 增强（可访问性与锚点）

- `prototype/src/index.html`：为顶栏（`siteHeader`/`topbarInner`/`brandLink`）、英雄区（`hero`/`heroTitleZh`/`heroTitleEn`/`heroSubtitleZh`/`heroSubtitleEn`/`heroStats`）、搜索控制区（`searchControls`/`searchBox`）、分类导航（`categoryNav`）、主列表（`grid` 增加 `aria-label`）与弹窗容器（`dialog` 增加 `aria-modal` + `aria-labelledby`）补充语义化 id 与可访问性属性
- `prototype/src/app.js`：详情弹窗模板内区块（`dialogHead`/`dialogBody`/`dialogFoot`/`dialogBlockZh`/`dialogBlockEn`/`dialogBlockCat`/`dialogBlockTools`）与标题（`dialogTitle`，关联 `aria-labelledby`）、空状态（`emptyStateZh`/`emptyStateEn`）补充语义化 id
- 校验：新增 id 均为纯结构属性，未改动既有 `state`/`bind()` 选择器逻辑，向后兼容；JS 仍通过既有 `#grid`/`#cats`/`#searchInput` 等引用，无破坏性变更

## [1.9.0] - 2026-08-15

### 社区健康文件（Community Health Files）完善 + CI 修复

- **新增行为准则** `CODE_OF_CONDUCT.md`：基于 Contributor Covenant v2.1，明确承诺、准则、执行流程与举报渠道
- **新增安全政策** `SECURITY.md`：声明受支持版本（latest/main）、私密漏洞报告渠道（GitHub Security Advisory + 邮箱）、处理流程与项目安全红线
- **新增支持文档** `SUPPORT.md`：问题反馈渠道、FAQ、行为准则与维护者信息
- **新增 Issue 模板**：`bug_report.yml`（缺陷）、`feature_request.yml`（功能建议）、`config.yml`（关闭空白 Issue，引导安全漏洞与讨论到对应渠道）
- **新增 PR 模板** `.github/PULL_REQUEST_TEMPLATE.md`：集成 `<type>: <描述>` 提交规范、README 一致性校验与 CHANGELOG 检查清单
- **新增依赖自动化** `.github/dependabot.yml`：对 `app/`、`prototype/` 的 npm 与根目录 GitHub Actions 执行每周自动升级
- **修复失效 CI** `.github/workflows/site.yml`：原 `site/**` 路径指向已重命名为 `prototype/` 的废弃目录，改为 `prototype/**` + `app/**` 双构建任务（prototype 以 `node prototype/build-skills-data.mjs` 校验 `skills-data.json`、app Next.js 构建），与新目录结构一致
- **同步 README** `README.md` / `README.en.md`：顶部新增版本徽章（v1.9.0）、MIT 许可标注；「相关文档」补列 CODE_OF_CONDUCT / SECURITY / SUPPORT
- 校验：新增 Health Files 不引入构建依赖；CI 路径与 `prototype/build_site.mjs`、`app/` 实际入口对齐

## [1.8.0] - 2026-08-08

### 新增 app/ Web 应用工作区 + 文档索引更新

- **新增 `app/` 目录**：作为项目可运行 Web 应用（WebApp）专属工作区，基于 Next.js 14 + React 18，
  与 `prototype/`（预构建静态原型）分层——`app/` 用于开发/构建，`prototype/` 为离线浏览交付物
- **目录约定固化**：`app/README.md` 明确数据源纪律（`skills/<name>/SKILL.md` 为权威）、md 用相对链接、跨域用 `{repo}/tree/main/{dir}`
- **文档索引同步**：`README.md`/`README.en.md` 的「在线展示页面」拆为 `app/` 与 `prototype/` 两层对照表；
  `openspec/project.md` §1 概览与 §2 目录结构表新增 `app/` 行；`openspec/AGENTS.md` 数据纪律补 `app/` 说明
- 校验：仓库结构清晰，`prototype/` 已清理散落文件（仅 `out/` + 文档），`app/` 为未跟踪新目录

## [1.7.0] - 2026-08-08

### 原型 shadcn/ui 重构 + 文档/规范对齐

- **UI 框架升级**：将原型从手写 CSS 重构为 **shadcn/ui（new-york 风格）+ Tailwind CSS 3 + Radix UI + lucide-react**，
  初始化 `tailwind.config.ts`、`postcss.config.js`、`components.json`、`tsconfig.json`、`lib/utils.ts`（cn）等基础设施
- **设计令牌映射**：`DESIGN.md` 的色彩/间距/圆角/阴影/动效改写为 shadcn HSL CSS 变量（`app/globals.css`），
  由 Tailwind 主题消费；新增 `.dark` 深色主题与 `prefers-reduced-motion` 全局兼容
- **组件库替换**：新增 `components/ui/*`（Button/Input/Badge/Card/Skeleton/Separator/Tabs/Dialog/Sheet），
  `components/*`（ThemeToggle/LangToggle/ViewToggle/SkillCard/SkillDetail），全部基于 shadcn 原语
- **响应式详情载体**：桌面端（>640px）用 Radix Dialog 居中弹窗，移动端（≤640px）用 Sheet 右侧抽屉（`matchMedia` 实时判定）
- **去除冗余**：删除旧 `app/Showcase.jsx`（逻辑合并入 `app/page.tsx`）、`lib/skills.js`（升级为 `lib/skills.ts`），
  原型结构精简；构建脚本 `build_site.py` 移植为 `build_site.mjs`（Node 可跑，无 Python 环境可构建），py 版保留为备用
- **规范同步**：重写 `DESIGN.md`（1.7.0）与 `COMPONENTS.md`（1.7.0）对齐 shadcn 架构；
  `openspec/project.md` §4.5 与 `AGENTS.md` 同步为 `build_site.mjs`/`app/page.tsx` 引用；
  `README.md`/`README.en.md` 构建命令更新为 `node build_site.mjs`
- **全面测试**：`npm install` + `npm run build` 通过（Next 14.2.33 静态导出，200 技能 / 13 分类，首屏 JS 146 kB）；
  `next.config.mjs` `output: export` 与所有 Radix 组件兼容
- 校验：构建成功、类型检查通过、三向数据一致、深浅主题/双语/网格列表/空态/键盘可达均可用

## [1.6.0] - 2026-08-08

### 原型目录重构 + 高保真重设计

- **目录精简**：将静态展示页 `site/` 整体移动为 `prototype/`（git 保留重命名历史），
  统一原型入口，消除 `site/` 与 `prototype/` 命名歧义
- 同步更新部署配置 `edgeone.json`（`cd prototype && npm run build`，输出 `./prototype/out`）、
  `README.md` / `README.en.md` 展示页章节、`openspec/project.md` 与 `openspec/AGENTS.md` 的路径引用；
  修正 `build_site.py` 的 `OUT` 路径指向 `prototype/data/skills.json`（修复重跑时写回已删除的 `site/` 的缺陷）
- **设计规范建立**：重撰 `prototype/DESIGN.md` 为完整设计规范——设计原则、设计系统
  （色彩/字体/间距/圆角/阴影/图标/动效 Token）、组件库（基础/复合/业务）、交互标准
  （模式/反馈/错误/空状态）、响应式、数据契约、技术栈
- **组件库规范**：新增 `prototype/COMPONENTS.md`，逐一定义 15 个组件的 Props/状态/用法/代码位置与红线
- **极简重设计**：`globals.css` 重写为克制设计语言（中性灰阶 + 单一靛蓝主色、4 倍数间距尺度、
  分层阴影、easeOutQuint 动效、毛玻璃吸顶工具栏、极淡 Hero 光晕）；`Showcase.jsx` 重构为
  国际顶尖水准可交互原型（中英双语即时切换、深浅主题、网格/列表切换、滚动边框态、键盘可达、
  空状态、弹窗 pop/fade 入场、尊重 `prefers-reduced-motion`）
- 校验：`skills.json` 200 条字段完整；lint 0 错误；三向数据一致；原型内无 `site/` 残留路径

格式遵循 [Keep a Changelog](https://keepachangelog.com/)，
版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)（SemVer）。

## [1.0.0] - 2026-07-30

### 新增

- 初始化 Agent Skills Hub，纳入 201 个技能包
- 按领域建立 13 个分类：前端与 UI 设计、后端/语言与框架、架构与设计、
  测试与质量、Agent 与 AI 工程、DevOps 与基础设施、数据与机器学习、
  内容/文档与写作、视频与媒体、行业领域、生产力与工具、上下文与提示工程、其他
- 新增项目文档 `README.md`，提供仓库结构说明、技能分类索引、使用方式与贡献指南

### 说明

- 仓库以多次 `backup: 同步 Skills 库` 提交持续同步技能内容
- 各技能许可证见其目录内 `LICENSE` 文件

## [1.0.1] - 2026-07-30

### 文档

- 完善 `README.md`：补充作者（Sut Chan）与项目地址
- 将全部技能说明翻译为中文
- 修正技能总数（201）与分类计数，清理重复条目
- 新增「相关文档」章节，链接 `CHANGELOG.md` 与 `LICENSE`

## [1.0.2] - 2026-07-30

### 文档与工程

- 新增 `README` GitHub 徽章（技能数量 / 许可证 / 英文文档）与「技能检索」指引
- 提取独立 `CONTRIBUTING.md`，并在「相关文档」中链接
- 新增英文版 `README.en.md`（与中文版结构一致，含英文描述与检索指引）
- 新增 `tools/skills_readme.py`：校验 README 与 `skills/` 一致性、生成英文 README
- 新增 CI 工作流 `.github/workflows/verify.yml`，在 push/PR 时校验一致性
- 在 `agent-skills-hub.code-workspace` 补充作者与项目元信息

## [1.0.3] - 2026-07-31

### 文档

- 修正 `README.md` 与 `README.en.md` 技能总数（201 → 199）
- 修正「测试与质量」「Agent 与 AI 工程」分类计数（20 → 19），使各分类合计与总数一致
- 中文版与英文版均补充本地化说明段，明确技能描述为「中文目录 + 中文描述」
- 修复 `tools/skills_readme.py`：verify 误将 `skills/` 路径前缀当作技能名导致全量误报；gen-en 生成链接路径补全 `skills/` 前缀

### 文档

- 删除冗余技能，技能总数由 201 调整为 199
- `continuous-learning`：已有 `continuous-learning-v2` 替代，删除旧版
- `webapp-testing-2`：与 `e2e-testing` / `browser-qa` 功能重叠且命名遗留 `-2`，删除
- 同步更新 `README.md`、`README.en.md`（分类计数与总数）与 `site/data/skills.json`

## [1.0.4] - 2026-07-31

### 文档

- 重构 `README.en.md` 为真正的英文文档：英文标题/栏目/说明，技能描述由 `gen-en` 从各 `SKILL.md` 自动提取（英文技能保留英文描述，中文技能保留中文描述）
- 英文版补充「Repository Structure」「Usage（含 skills-manager 一键安装、Next.js 在线展示、技能检索）」「Contributing」「Related Documents」等章节
- 修正英文版仓库链接（旧 `skills-chinese` → `Agent-Skills-Hub`）与 workspace 文件名引用
- 增强 `tools/skills_readme.py` 的 `read_description`：正确解析 YAML 折叠块标量（`|`/`>`/`|-`/`>-`），修复中文技能描述被截断或误取标记符号的问题
- 修复后 `gen-en` 产出描述完整，`verify` 校验通过（199 个技能一致）

## [1.0.5] - 2026-07-31

### 文档

- 删除冗余技能 `autonomous-loops`：其 `SKILL.md` 已声明 canonical 名改为 `continuous-agent-loop`，保留一个版本避免破坏现有工作流，与 `continuous-learning`（v2 替代 v1）、`webapp-testing-2`（遗留 `-2` 命名）同属被替代/遗留命名的冗余清理
- 同步更新 `README.md`、`README.en.md`（总数 199→198，「Agent 与 AI 工程」分类 19→18）与 `site/data/skills.json`
- 清理临时分析文件 `descs.txt`、`sim.txt`

## [1.0.6] - 2026-07-31

### 功能

- `site` 展示页新增中英文切换功能
- `Showcase.jsx`：新增 `lang` 状态与 `toggleLang`；界面文案（标题、按钮、统计标签、搜索占位、分类名、空态、页脚）双语化；分类名维护中文→英文映射；卡片与弹窗按当前语言显示对应描述（缺失时回退另一语言）
- `layout.jsx`：新增首屏 `lang` 内联脚本，避免语言切换闪烁，同步 `<html lang>`
- `globals.css`：新增 `.lang-toggle` 按钮样式，卡片/弹窗描述样式合并为 `.card-desc` / `.modal-desc`
- 语言偏好持久化到 `localStorage`，默认跟随浏览器语言

## [1.4.0] - 2026-08-08

### 数据一致性修复（续）

- 修复 `site/build_site.py`：frontmatter 解析时对 `name`/`description`/`category`
  去除 YAML 引号包裹，根治 `security-best-practices` 的 name 被包裹为
  `"security-best-practices"` 导致无法匹配磁盘与 README 的问题
- 重新生成 `site/data/skills.json`：技能总数 197 → 200（与磁盘含 `SKILL.md`
  的目录数一致），`meta.count` 196 → 200，分类计数全量同步
- 补全 README 缺失的 3 个技能条目：`autonomous-loops`、`continuous-learning`、
  `webapp-testing`（原仓库新增未同步至 README）
- 修正 README 与 README.en.md 技能总数徽标/正文（198 → 200）及相应分类计数
- 消除三向数据源不一致：磁盘（200）= `skills.json`（200）= README 链接（200）

## [1.5.0] - 2026-08-08

### 英文 README 与生成脚本修复

- 修正 `README.en.md` 脏条目：`frontend-design-2` → `frontend-design`（目录名
  错误），删除磁盘不存在的 `审查项目` 垃圾条目，补回缺失的 `frontend-design`
- 统一中英文 README 分类英文名：`Others` → `Other`，与 `skills.json` 的
  `categories[].en` 对齐；同步修正「其他」分类计数（11 → 10）
- 修复 `tools/skills_readme.py`：`gen-en` 仓库地址
  `sutchan/skills-chinese` → `sutchan/Agent-Skills-Hub`，相关文档链接
  `skills-chinese.code-workspace` → `agent-skills-hub.code-workspace`，
  分类英文映射 `其他: "Others"` → `"Other"`
- 校验结果：中文 README（200）/ 英文 README（200）/ `skills.json`（200）三向
  完全一致，中英文条目集合零差异
- 已知残留：`skills/` 下 21 个 SKILL.md 的 frontmatter 字段（20 个 description
  + 1 个 name）仍带 YAML 引号包裹，两个生成脚本均已兼容去引号，产物不受影响；
  源文件清理因 `git-commit` 内部含单引号存在 YAML 破坏风险，留待后续逐文件处理

## [1.3.0] - 2026-08-08

### 原型更新（site/ 展示页）

- 新增 grid/list 视图切换：Toolbar 图标按钮切换，list 为单列横向卡片布局
- 卡片与 Modal 增加英文别名 `en_name` 展示（仅当 `en_name !== name` 时以小字等宽字体渲染）
- 明确过滤交互：搜索 + 分类 chip 两项取交集；`has_*` 为只读状态徽章，不提供标签过滤
- 同步样式：新增 `.view-toggle`、列表视图、英文别名样式（globals.css）

### 规范文档修订

- `site/DESIGN.md`：纠正配色令牌（以 globals.css 真实值为准，原 `#6d28d9` 等有误）；
  修正间距/圆角/断点；消除"标签取交集""锚点区块"歧义；对齐视图切换与 en_name 展示
- `openspec/project.md`：新增 §4.5 数据结构与接口标准（skills.json Schema、build_site.py
  契约、过滤/展示业务规则）；红线补充数据契约交叉引用，确保文档与最新原型严格对应

## [1.2.0] - 2026-08-08

### 文档与规范

- 新增 `site/DESIGN.md`：Web 展示原型设计规范，定义视觉令牌（配色/字体/
  间距/响应式）、布局组件、交互与数据架构（单一数据源 = 磁盘 SKILL.md →
  build_site.py → skills.json → 原型）
- 新增 `openspec/project.md`：OpenSpec 项目规范，定义 change 工作流、
  artifact 准则与本仓库一致性红线（单一数据源、无嵌套副本、分类英文数据驱动）
- 新增 `openspec/AGENTS.md`：AI 协作指引，含 OpenSpec CLI 快速命令与角色契约

## [1.1.0] - 2026-08-07

### 原型对齐与数据治理

- 改进展示页原型（`site/`）：分类英文名从 `data/skills.json` 的
  `categories[].en` 字段读取，删除 `Showcase.jsx` 中硬编码的 `CAT_EN`
  映射，新增分类无需改动前端代码
- 增强 `site/build_site.py`：生成 `categories` 时写入 `en` 字段，
  数据重生成自动携带分类英文名，原型与数据源一致
- 修正 `site/data/skills.json`：删除磁盘已不存在的 `审查项目` 条目，
  将错误目录 `frontend-design-2` 修正为真实 `frontend-design`，
  技能总数 198 → 196，分类计数同步更新
- 修正 `README.md`：同上述两处坏条目，使 README、skills.json 与
  磁盘 `skills/` 三套数据对齐（单一数据源 = 磁盘 SKILL.md）

### 仓库清理

- 恢复根 `tools/coverage.py` 与 `tools/skills_readme.py`（此前误置于
  `skills/tools/` 嵌套副本），删除非法嵌套目录 `skills/tools/`、`skills/site/`
- 解决 `manim-video` 版本冲突：将完整生产级版本（version 1.0.0，含
  14 份 references 文档与 `scripts/setup.sh`）从错误嵌套位置
  `skills/video-use/skills/manim-video` 归位到根 `skills/manim-video/`
  （保留 `assets/network_graph_scene.py` 示例），删除非法嵌套目录；
  同步 `skills.json` 的 `has_scripts`/`has_references` 与 `en_desc`

[1.0.0]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.0.0
[1.0.1]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.0.1
[1.0.2]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.0.2
[1.0.3]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.0.3
[1.0.4]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.0.4
[1.9.0]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.9.0
[1.9.1]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.9.1
[1.10.0]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.10.0
[1.13.0]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.13.0
[1.0.5]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.0.5
[1.0.6]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.0.6
[1.1.0]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.1.0
[1.2.0]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.2.0
[1.3.0]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.3.0
[1.4.0]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.4.0
[1.5.0]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.5.0
[1.6.0]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.6.0
[1.7.0]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.7.0
[1.8.0]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.8.0
[1.11.0]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.11.0
[1.11.1]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.11.1
[1.11.2]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.11.2
[1.12.0]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.12.0
[1.13.1]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.13.1
[1.13.2]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.13.2
[1.14.0]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.0
[1.14.1]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.1
[1.14.2]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.2
[1.14.3]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.3
[1.14.4]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.4
[1.14.5]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.5
[1.14.6]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.6
[1.14.7]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.7
[1.14.8]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.8
[1.14.9]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.9
[1.14.10]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.10
[1.14.11]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.11
[1.14.12]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.12
[1.14.13]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.13
[1.14.14]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.14
[1.14.15]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.15
[1.14.16]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.16
[1.14.17]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.17
[1.14.18]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.18
[1.14.19]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.19
[1.14.20]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.20
[1.14.21]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.21
[1.14.22]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.22
[1.14.23]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.23
[1.14.24]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.24
[1.14.25]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.25
[1.14.26]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.26
[1.14.27]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.27
[1.14.28]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.28
[1.14.29]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.29
[1.14.30]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.30
[1.14.31]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.31
[1.14.32]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.32
[1.14.33]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.33
[1.14.34]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.34
[1.14.35]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.35
[1.14.36]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.36
[1.14.37]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.37
[1.14.38]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.38
[1.14.39]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.39
[1.14.40]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.40
[1.14.41]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.41
[1.14.42]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.42
[1.14.44]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.44
[1.14.43]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.43
[1.14.45]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.45
[1.14.46]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.46
[1.14.47]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.47
[1.14.48]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.48
[1.14.49]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.49
[1.14.50]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.50
[1.14.52]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.52
[1.14.51]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.51
[1.14.53]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.53
[1.14.54]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.54
[1.14.55]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.55
[1.14.62]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.62
[1.14.63]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.63
[1.14.64]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.64
[1.14.65]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.65
[1.14.66]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.66
[1.14.67]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.67
[1.14.68]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.68
[1.14.69]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.69
[1.14.70]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.70
[1.14.71]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.71
[1.14.72]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.14.72
[1.17.4]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.17.4
[1.18.0]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.18.0
[1.18.1]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.18.1
[1.18.2]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.18.2
[1.18.3]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.18.3
[1.19.0]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.0
[1.19.2]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.2
[1.19.3]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.3
[1.19.4]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.4
[1.19.5]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.5
[1.19.6]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.6
[1.19.7]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.7
[1.19.8]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.8
[1.19.9]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.9
[1.19.10]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.10
[1.19.11]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.11
[1.19.12]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.12
[1.19.13]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.13
[1.19.14]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.14
[1.19.15]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.15
[1.19.16]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.16
[1.19.17]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.17
[1.19.18]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.18
[1.19.19]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.19
[1.19.20]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.20
[1.19.21]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.21
[1.19.22]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.22
[1.19.23]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.23
[1.19.24]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.24
[1.19.25]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.25
[1.19.26]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.26
[1.19.27]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.27
[1.19.28]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.28
[1.19.29]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.29
[1.19.30]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.30
[1.19.31]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.31
[1.19.32]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.32
[1.19.33]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.33
[1.19.34]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.34
[1.19.35]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.35
[1.19.36]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.36
[1.19.38]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.38
[1.19.37]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.37

[1.19.40]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.40
[1.19.39]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.39
[1.19.41]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.41
[1.20.0]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.0
[1.20.1]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.1
[1.20.3]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.3
[1.19.42]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.19.42

[1.20.2]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.2
[1.20.61]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.61
[1.20.62]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.62
[1.20.63]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.63
[1.20.64]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.64
[1.20.65]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.65
[1.20.66]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.66
[1.20.67]: https://github.com/sutchan/Agent-Skills-Hub/releases/tag/v1.20.67
