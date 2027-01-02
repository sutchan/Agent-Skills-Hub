// tools/lib/ratelimit.test.mjs — 回归防护：限流表有界（防无界增长导致内存/磁盘膨胀）。
// 背景：rateLimitMap 此前从不清理过期条目，攻击者伪造 X-Forwarded-For 可无限扩充映射，
// 并持续把整表写入 ratelimit.json；现加入周期清理 + 上限淘汰。运行：npm test
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { join as pathJoin } from "node:path";
import { readFileSync, existsSync, rmSync } from "node:fs";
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

// Windows 不支持 POSIX 信号：process.kill(pid,'SIGTERM') 会直接终止进程而不触发处理器，
// 故本地 Windows 跳过（CI 是 ubuntu-latest，正常覆盖 54-61 两段）。
test("SIGTERM / SIGINT：进程退出前强制落盘（用子进程验证，不污染当前进程）", { skip: process.platform === "win32" }, () => {
  const modUrl = toUrl(join(root, "server", "ratelimit.js")).href;
  for (const signal of ["SIGTERM", "SIGINT"]) {
    const file = pathJoin(tmpdir(), `ratelimit-signal-${signal}-${process.pid}.json`);
    rmSync(file, { force: true });
    const script = `import { checkRateLimit } from ${JSON.stringify(modUrl)}; checkRateLimit('signal-ip'); process.kill(process.pid, '${signal}');`;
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
