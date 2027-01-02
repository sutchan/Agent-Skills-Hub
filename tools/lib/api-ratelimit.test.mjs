// tools/lib/api-ratelimit.test.mjs — Serverless 侧轻量限流（v1.21.57）
// 覆盖：时钟推进后的过期回收、固定窗口边界、以及「平台头仅在可信环境生效」的 IP 解析。
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { clientIp, allowRequest } from "../../server/api-ratelimit.js";

const WINDOW_MS = 60_000;
const MAX_REQUESTS = Number(process.env.API_RATE_LIMIT) || 30;

test("固定窗口：同 IP 前 N 次放行，第 N+1 次拒绝；窗口过期后重新放行", () => {
  for (let i = 0; i < MAX_REQUESTS; i++) {
    assert.equal(allowRequest("198.51.100.21"), true, `第 ${i + 1} 次应放行`);
  }
  assert.equal(allowRequest("198.51.100.21"), false, "超限应拒绝");

  const now = Date.now();
  mock.timers.enable({ apis: ["Date"], now: now + WINDOW_MS + 1_000 });
  try {
    assert.equal(allowRequest("198.51.100.21"), true, "窗口过期后应重新计数并放行");
  } finally {
    mock.timers.reset();
  }
});

test("周期清理：超过一个窗口未访问时回收过期桶，避免唯一 IP 无界增长", () => {
  const base = Date.now();
  allowRequest("203.0.113.31");
  mock.timers.enable({ apis: ["Date"], now: base + WINDOW_MS + 1_000 });
  try {
    assert.equal(allowRequest("203.0.113.32"), true);
  } finally {
    mock.timers.reset();
  }
  // 回收后旧 IP 的计数不残留：再请求应视为窗口重置（count=1）
  assert.equal(allowRequest("203.0.113.31"), true);
});

test("clientIp：可信环境采信平台头且忽略 x-forwarded-for；不可信环境只用直连 socket", () => {
  const saved = { ...process.env };
  try {
    process.env.VERCEL = "1";
    delete process.env.EDGEONE;
    assert.equal(
      clientIp({ headers: { "x-real-ip": "192.0.2.10", "x-forwarded-for": "203.0.113.7" }, socket: { remoteAddress: "10.0.0.1" } }),
      "192.0.2.10",
      "可信环境应取平台头，而非可伪造的 XFF"
    );
    assert.equal(clientIp({ headers: { "x-real-ip": "not-an-ip" }, socket: { remoteAddress: "10.0.0.2" } }), "10.0.0.2", "非法平台头回退直连地址");

    delete process.env.VERCEL;
    delete process.env.VERCEL_ENV;
    assert.equal(
      clientIp({ headers: { "x-real-ip": "192.0.2.10" }, socket: { remoteAddress: "10.0.0.3" } }),
      "10.0.0.3",
      "本地裸跑不信任任何头，防止伪造绕过"
    );
    assert.equal(clientIp({ headers: {} }), "unknown", "无任何来源时回退 unknown");
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
  }
});
