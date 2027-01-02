// tools/lib/ratelimit.test.mjs — 回归防护：限流表有界（防无界增长导致内存/磁盘膨胀）。
// 背景：rateLimitMap 此前从不清理过期条目，攻击者伪造 X-Forwarded-For 可无限扩充映射，
// 并持续把整表写入 ratelimit.json；现加入周期清理 + 上限淘汰。运行：npm test
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { join as pathJoin } from "node:path";
import { readFileSync, existsSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { pathToFileURL as toUrl } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..", "..");

// 把限流落盘重定向到临时文件，避免测试污染仓库 data/ratelimit.json（须在 import 前设置）
process.env.RATELIMIT_FILE = pathJoin(tmpdir(), `ratelimit-test-${process.pid}.json`);

const { rateLimitMap, checkRateLimit, flushRatelimit, rateLimitMiddleware } = await import(
  pathToFileURL(join(root, "server", "ratelimit.js")).href
);

const MAX_ENTRIES = 50_000; // 与 server/ratelimit.js 中 MAX_RATELIMIT_ENTRIES 一致
const WINDOW_MS = 60_000; // 与 server/ratelimit.js 中 WINDOW_MS 一致

test("海量唯一 IP 下限流表保持有界（上限淘汰生效）", () => {
  for (let i = 0; i < MAX_ENTRIES + 2_000; i++) {
    checkRateLimit("spoof-ip-" + i);
  }
  assert.ok(
    rateLimitMap.size <= MAX_ENTRIES,
    `限流表 size=${rateLimitMap.size} 应不超过 ${MAX_ENTRIES}`
  );
});

test("表满插入时先清理过期条目（过期窗口可回收）", () => {
  rateLimitMap.clear();
  // 填满：MAX_ENTRIES-1 个新鲜条目 + 1 个已过期条目
  for (let i = 0; i < MAX_ENTRIES - 1; i++) {
    rateLimitMap.set("fresh-" + i, { start: Date.now(), count: 1 });
  }
  rateLimitMap.set("expired", {
    start: Date.now() - 2 * WINDOW_MS,
    count: 1,
  });
  checkRateLimit("new-ip");
  assert.ok(!rateLimitMap.has("expired"), "过期条目应被清理而非淘汰新条目");
  assert.ok(rateLimitMap.has("new-ip"), "新条目应正常记录");
  assert.ok(rateLimitMap.size <= MAX_ENTRIES, "插入后仍应保持有界");
});

test("同一 IP 在窗口内计数递增，超过上限后拒绝（429 语义的判定源）", () => {
  rateLimitMap.clear();
  const MAX_REQUESTS = 120; // 与 server/ratelimit.js 一致
  for (let i = 0; i < MAX_REQUESTS; i++) {
    assert.equal(checkRateLimit("same-ip"), true, `第 ${i + 1} 次应放行`);
  }
  assert.equal(checkRateLimit("same-ip"), false, "第 121 次应被拒");
  assert.equal(rateLimitMap.get("same-ip").count, MAX_REQUESTS + 1);
});

test("checkRateLimit 内的周期清理：超过一个窗口后回收过期条目", () => {
  rateLimitMap.clear();
  const base = Date.now();
  rateLimitMap.set("stale", { start: base - 2 * WINDOW_MS, count: 3 });
  rateLimitMap.set("fresh", { start: base, count: 1 });

  mock.timers.enable({ apis: ["Date"], now: base + WINDOW_MS + 1_000 });
  try {
    checkRateLimit("another-ip");
  } finally {
    mock.timers.reset();
  }
  assert.equal(rateLimitMap.has("stale"), false, "过期条目应在周期清理中删除");
  assert.equal(rateLimitMap.has("another-ip"), true);
  rateLimitMap.clear();
});

test("flushRatelimit 把当前表强制落盘（进程退出前的兜底）", () => {
  rateLimitMap.clear();
  rateLimitMap.set("flush-ip", { start: Date.now(), count: 2 });
  const file = String(process.env.RATELIMIT_FILE || "");
  flushRatelimit();
  assert.equal(existsSync(file), true, "落盘文件应存在");
  const saved = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(saved, [["flush-ip", { start: rateLimitMap.get("flush-ip").start, count: 2 }]]);
  rateLimitMap.clear();
});

test("rateLimitMiddleware：未超限直接 next，超限返回 429 且带 Retry-After", () => {
  rateLimitMap.clear();
  const req = { headers: {}, socket: { remoteAddress: "203.0.113.9" } };

  let nexted = 0;
  const passRes = { setHeader: () => {}, status: () => assert.fail("未超限不应设置状态码") };
  rateLimitMiddleware(req, passRes, () => { nexted += 1; });
  assert.equal(nexted, 1);

  for (let i = 0; i < 120; i++) checkRateLimit("203.0.113.9");
  /** @type {Record<string, string>} */
  const headers = {};
  let status = 0;
  /** @type {any} */
  let body;
  const failRes = {
    setHeader: (k, v) => { headers[k] = v; },
    status: (code) => { status = code; return failRes; },
    json: (payload) => { body = payload; return failRes; },
  };
  rateLimitMiddleware(req, failRes, () => assert.fail("超限不应继续处理"));
  assert.equal(status, 429);
  assert.equal(headers["Retry-After"], String(headers["Retry-After"]));
  assert.ok(headers["Retry-After"], "应带 Retry-After");
  assert.equal(body.error, "RATE_LIMITED");
  rateLimitMap.clear();
});

// Windows 不支持 POSIX 信号：process.kill(pid,'SIGTERM') 会直接终止进程而不触发处理器。
// 改为在子进程里用 EventEmitter 派发同名事件（process.emit('SIGTERM')），语义等价且跨平台，
// 这样 54-61 两段退出落盘逻辑在 Windows 本地也能真实跑到，不再依赖 CI 的 ubuntu 覆盖。
test("SIGTERM / SIGINT：进程退出前强制落盘（用子进程验证，不污染当前进程）", () => {
  const modUrl = toUrl(join(root, "server", "ratelimit.js")).href;
  for (const signal of ["SIGTERM", "SIGINT"]) {
    const file = pathJoin(tmpdir(), `ratelimit-signal-${signal}-${process.pid}.json`);
    rmSync(file, { force: true });
    const script = `import { checkRateLimit } from ${JSON.stringify(modUrl)}; checkRateLimit('signal-ip'); process.emit('${signal}');`;
    const r = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
      env: { ...process.env, RATELIMIT_FILE: file },
      encoding: "utf8",
    });
    assert.equal(r.status, 0, `${signal} 处理应正常退出：${r.stderr}`);
    const saved = JSON.parse(readFileSync(file, "utf8"));
    assert.deepEqual(saved.map(([ip]) => ip), ["signal-ip"], `${signal} 退出前应落盘当前表`);
    rmSync(file, { force: true });
  }
});

// 覆盖 ratelimit.js 40-41 / 50-51 两个「写盘失败」catch：此前登记为本地不可注入。
// 手法：让 RATELIMIT_FILE 落到一个「同名的普通文件」下面，mkdir 必失败 → writeJsonAtomic 抛错，
// 于是 1s 节流定时器与 flushRatelimit 的兜底分支都能真实走到，且进程不得崩溃。
test("写盘失败：节流定时器与 flush 抛错都被吞掉并只记 warn，进程存活", () => {
  const modUrl = toUrl(join(root, "server", "ratelimit.js")).href;
  const blocker = pathJoin(tmpdir(), `ratelimit-blocker-${process.pid}`);
  rmSync(blocker, { force: true });
  writeFileSync(blocker, "not a directory", "utf8");
  const badPath = pathJoin(blocker, "ratelimit.json");
  const script = [
    `import { checkRateLimit, flushRatelimit } from ${JSON.stringify(modUrl)};`,
    "checkRateLimit('blocked-ip');",
    "flushRatelimit();",
    "setTimeout(() => { console.log('alive'); process.exit(0); }, 1300);",
  ].join("\n");
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
    env: { ...process.env, RATELIMIT_FILE: badPath },
    encoding: "utf8",
  });
  rmSync(blocker, { force: true });
  assert.equal(r.status, 0, `写盘失败不得拖垮进程：${r.stderr}`);
  assert.match(r.stderr, /"event":"ratelimit\.save_failed"/, "定时器写盘失败应记 warn（warn 走 stderr）");
  assert.match(r.stdout, /alive/, "进程应继续存活到定时器触发后");
});
