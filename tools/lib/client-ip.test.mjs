// tools/lib/client-ip.test.mjs — 回归防护：限流 IP 解析不得采信客户端伪造的 X-Forwarded-For。
// 背景：server/api-ratelimit.js 与 server/ratelimit.js 此前直接取 XFF 首段 / 裸 trust proxy 1，
// 攻击者每次请求更换 XFF 即可无限绕过限流。运行：npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..", "..");
const apiRateLimitUrl = pathToFileURL(join(root, "server", "api-ratelimit.js")).href;
const { resolveClientIp, normalizeIp } = await import("../../server/client-ip.js");

/** 在指定平台环境的隔离子进程中调用 api-ratelimit.clientIp */
function callClientIp(req, env = {}) {
  const script = `
    const { clientIp } = await import(${JSON.stringify(apiRateLimitUrl)});
    console.log(clientIp(${JSON.stringify(req)}));
  `;
  const out = execFileSync(process.execPath, ["--input-type=module", "-e", script], {
    cwd: root,
    env: { ...process.env, VERCEL: "", VERCEL_ENV: "", EDGEONE: "", ...env },
    encoding: "utf8",
  });
  return out.trim();
}

const socket = { remoteAddress: "127.0.0.1" };

test("本地模式：伪造 XFF 与平台头均不生效，回退直连 socket IP", () => {
  const req = {
    headers: {
      "x-forwarded-for": "203.0.113.9, 10.0.0.1",
      "x-real-ip": "203.0.113.10",
      "eo-client-ip": "203.0.113.11",
    },
    socket,
  };
  assert.equal(callClientIp(req), "127.0.0.1");
});

test("Vercel 模式：优先 x-real-ip / x-vercel-forwarded-for，忽略伪造 XFF", () => {
  const env = { VERCEL: "1" };
  assert.equal(
    callClientIp({ headers: { "x-real-ip": "203.0.113.5", "x-forwarded-for": "198.51.100.9" }, socket }, env),
    "203.0.113.5"
  );
  assert.equal(
    callClientIp({ headers: { "x-vercel-forwarded-for": "203.0.113.6, 10.0.0.1", "x-forwarded-for": "198.51.100.9" }, socket }, env),
    "203.0.113.6"
  );
  assert.equal(
    callClientIp({ headers: { "x-real-ip": "not-an-ip", "x-forwarded-for": "198.51.100.9" }, socket }, env),
    "127.0.0.1",
    "非法平台头不得回退采信伪造 XFF"
  );
  assert.equal(
    callClientIp({ headers: { "x-forwarded-for": "198.51.100.9" }, socket }, env),
    "127.0.0.1",
    "仅存在伪造 XFF 时不得采信"
  );
});

test("EdgeOne 模式：eo-client-ip 优先于 x-real-ip，与 edge-worker.js 一致", () => {
  const saved = {
    EDGEONE: process.env.EDGEONE,
    VERCEL: process.env.VERCEL,
    VERCEL_ENV: process.env.VERCEL_ENV,
  };
  process.env.EDGEONE = "1";
  process.env.VERCEL = "";
  process.env.VERCEL_ENV = "";
  try {
    const opts = { trustPlatformHeaders: true };
    assert.equal(
      resolveClientIp(
        { "eo-client-ip": "203.0.113.20", "x-real-ip": "198.51.100.9", "x-forwarded-for": "192.0.2.9" },
        socket,
        opts
      ),
      "203.0.113.20",
      "EdgeOne 平台头须优先于客户端可能自带的 x-real-ip"
    );
    assert.equal(
      resolveClientIp({ "eo-client-ip": "not-an-ip", "x-real-ip": "203.0.113.21" }, socket, opts),
      "203.0.113.21",
      "eo-client-ip 非法时回退到 x-real-ip，不得采信伪造 XFF"
    );
    assert.equal(
      resolveClientIp({ "x-real-ip": "198.51.100.9", "x-forwarded-for": "192.0.2.9" }, socket, opts),
      "198.51.100.9",
      "仅存在 x-real-ip 时正常采信"
    );
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("Express 限流中间件：更换伪造 XFF 无法绕过同一 IP 配额", async () => {
  process.env.RATELIMIT_FILE = join(tmpdir(), `ratelimit-ip-test-${process.pid}.json`);
  const { rateLimitMiddleware } = await import(
    pathToFileURL(join(root, "server", "ratelimit.js")).href
  );
  const makeRes = () => ({
    statusCode: 200,
    headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    status(code) { this.statusCode = code; return this; },
    json() { return this; },
  });
  let denied = 0;
  // server/ratelimit.js 每 IP 每窗口上限 120
  for (let i = 0; i < 121; i++) {
    const res = makeRes();
    rateLimitMiddleware(
      { headers: { "x-forwarded-for": `203.0.113.${i % 250}` }, socket },
      res,
      () => {}
    );
    if (res.statusCode === 429) {
      denied++;
      assert.equal(res.headers["Retry-After"], "60", "429 须带 Retry-After");
    }
  }
  assert.ok(denied >= 1, "伪造 XFF 应共用直连 IP 的限流桶并触发 429");
});

test("server.js 关闭裸 trust proxy 1，edge-worker.js 不采信 XFF", () => {
  assert.match(readFileSync(join(root, "server.js"), "utf8"), /app\.set\(['"]trust proxy['"],\s*false\)/);
  assert.doesNotMatch(
    readFileSync(join(root, "edge-worker.js"), "utf8"),
    /headers\.get\(["']x-forwarded-for["']\)/,
    "edge-worker.js 不得读取伪造的 x-forwarded-for 头"
  );
});

test("normalizeIp：IPv4-mapped IPv6 归一为 IPv4，非法映射保留原值", () => {
  // Node 双栈 socket 报 ::ffff:127.0.0.1，若不归一，同一个客户端会分裂成两个限流桶
  assert.equal(normalizeIp("::ffff:127.0.0.1"), "127.0.0.1");
  assert.equal(normalizeIp("::FFFF:203.0.113.7"), "203.0.113.7");
  assert.equal(normalizeIp("::ffff:not-an-ip"), "", "非 IPv6 文本 isIP 前置拦截，返回空串");
  assert.equal(normalizeIp("2001:db8::1"), "2001:db8::1", "纯 IPv6 原样返回");
  assert.equal(normalizeIp(["198.51.100.4", "10.0.0.1"]), "198.51.100.4", "数组取首项");
  assert.equal(normalizeIp(undefined), "");
});
