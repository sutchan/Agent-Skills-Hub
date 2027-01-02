// tools/lib/log-alert.test.mjs — 日志阈值判定与告警载荷（v1.21.54）
import { test } from "node:test";
import assert from "node:assert/strict";
import { detect, classifyHost, buildWebhookPayload, sendAlert, DEFAULT_THRESHOLDS } from "./log-alert.mjs";
import { summarize } from "./log-stats.mjs";

const clean = { errorRate: 0, serverErrors: 0, rateLimited: 0, latencyP95: 20 };

test("detect：与阈值相等不触发，超出才触发（避免边界抖动）", () => {
  assert.equal(detect(clean).tripped, false);

  assert.equal(detect({ ...clean, errorRate: DEFAULT_THRESHOLDS.errorRate }).tripped, false, "等于阈值不告警");
  const tripped = detect({ ...clean, errorRate: 0.0101 });
  assert.equal(tripped.tripped, true);
  assert.equal(tripped.alerts[0].metric, "5xx 比率");

  assert.equal(detect({ ...clean, serverErrors: 5 }).tripped, false);
  assert.equal(detect({ ...clean, serverErrors: 6 }).alerts.length, 1);

  assert.equal(detect({ ...clean, rateLimited: 51 }).alerts[0].metric, "429 次数");
  assert.equal(detect({ ...clean, latencyP95: 301 }).alerts[0].metric, "p95");
});

test("detect：自定义阈值覆盖默认值，多项越界全部列出", () => {
  const r = detect({ errorRate: 0.05, serverErrors: 9, rateLimited: 100, latencyP95: 900 }, { errorRate: 0.1, serverErrors: 20 });
  assert.equal(r.tripped, true);
  assert.equal(r.alerts.length, 2, "errorRate/serverErrors 被放宽后只剩 429 与 p95");
  assert.deepEqual(r.alerts.map((a) => a.metric), ["429 次数", "p95"]);
});

test("classifyHost：四类通道识别，未知域名回落到通用 JSON", () => {
  assert.equal(classifyHost("https://hooks.slack.com/services/T/B/X"), "slack");
  assert.equal(classifyHost("https://open.feishu.cn/open-apis/bot/v2/hook/xxx"), "feishu");
  assert.equal(classifyHost("https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=k"), "wecom");
  assert.equal(classifyHost("https://alert.example.com/hook"), "generic");
  assert.equal(classifyHost("不是 URL"), "generic", "非法 URL 不抛错");
});

test("buildWebhookPayload：各通道字段形状正确，且不携带日志原文", () => {
  const result = detect({ ...clean, serverErrors: 7 });
  const stats = summarize([
    { level: "error", event: "http.request", status: 503, durationMs: 12, requestId: "abcdef0123456789", path: "/api/votes" },
    { level: "error", event: "api.votes.write", token: "secret-token" },
  ]);

  const slack = buildWebhookPayload("https://hooks.slack.com/x", result, stats);
  assert.equal(slack.channel, "slack");
  assert.match(String(slack.body.text), /5xx 次数 7/);

  const feishu = buildWebhookPayload("https://open.feishu.cn/x", result, stats);
  assert.equal(feishu.body.msg_type, "text");

  const wecom = buildWebhookPayload("https://qyapi.weixin.qq.com/x", result, stats);
  assert.equal(wecom.body.msgtype, "text");

  const generic = buildWebhookPayload("https://alert.example.com/x", result, stats);
  const genericAlerts = /** @type {Array<{ metric: string }>} */ (generic.body.alerts);
  assert.equal(genericAlerts.length, 1);
  assert.equal(JSON.stringify(generic.body).includes("secret-token"), false, "载荷不得带原始日志字段值");
  assert.match(JSON.stringify(generic.body), /abcdef0123456789/, "失败 requestId 供按链路追查");
});

test("sendAlert：注入 fetch 时不打真网络，失败与超时都返回 ok=false", async () => {
  const seen = [];
  const ok = await sendAlert("https://alert.example.com", { channel: "generic", body: { text: "x" } }, {
    fetchImpl: async (url, init) => {
      seen.push([url, init.method, init.headers["Content-Type"]]);
      return { ok: true, status: 200 };
    },
  });
  assert.deepEqual(ok, { ok: true, status: 200 });
  assert.deepEqual(seen, [["https://alert.example.com", "POST", "application/json"]]);

  const rejected = await sendAlert("https://alert.example.com", { channel: "generic", body: {} }, {
    fetchImpl: async () => {
      throw new Error("ECONNRESET");
    },
  });
  assert.deepEqual(rejected, { ok: false, status: 0 });

  const timedOut = await sendAlert("https://alert.example.com", { channel: "generic", body: {} }, {
    timeoutMs: 5,
    fetchImpl: (url, init) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener("abort", () => reject(new Error("aborted")));
      }),
  });
  assert.deepEqual(timedOut, { ok: false, status: 0 });
});
