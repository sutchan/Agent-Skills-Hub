// tools/lib/log-stats.test.mjs — 日志聚合口径（§4.3 错误率排除 429、p95 计算）
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseLines, summarize } from "./log-stats.mjs";

const rec = (o) => JSON.stringify(o);

test("parseLines：丢弃空行与损坏行", () => {
  const text = [rec({ level: "info", event: "server.start" }), "", "{坏行", rec({ level: "error", event: "http.request", status: 500 })].join("\n");
  const out = parseLines(text);
  assert.equal(out.length, 2);
  assert.equal(out[1].status, 500);
});

test("summarize：429 不计入错误率分母", () => {
  const records = [
    { level: "info", event: "http.request", status: 200, durationMs: 10, path: "/api/votes" },
    { level: "info", event: "http.request", status: 429, durationMs: 5, path: "/api/votes" },
    { level: "warn", event: "http.request", status: 400, durationMs: 6, path: "/api/votes" },
  ];
  const s = summarize(records);
  assert.equal(s.requests, 3);
  assert.equal(s.rateLimited, 1);
  assert.equal(s.serverErrors, 0);
  assert.equal(s.errorRate, 0);
  assert.deepEqual(s.statusCounts, { "2xx": 1, "4xx": 2 });
});

test("summarize：5xx 计入错误率并采样 requestId", () => {
  const records = [
    { level: "error", event: "http.request", status: 500, requestId: "aaa111", durationMs: 40 },
    { level: "error", event: "http.request", status: 503, requestId: "bbb222", durationMs: 60 },
    { level: "info", event: "http.request", status: 200, requestId: "ccc333", durationMs: 20 },
    { level: "error", event: "api.votes.unexpected", requestId: "ddd444", errorMessage: "boom" },
  ];
  const s = summarize(records);
  assert.equal(s.serverErrors, 2);
  assert.equal(s.errorRate, 2 / 3);
  assert.deepEqual(s.sampleRequestIds, ["aaa111", "bbb222", "ddd444"]);
});

test("summarize：p50/p95 取排序后分位，空输入为 0", () => {
  const records = Array.from({ length: 100 }, (_, i) => ({ level: "info", event: "http.request", status: 200, durationMs: i + 1 }));
  const s = summarize(records);
  assert.equal(s.latencyP50, 51);
  assert.equal(s.latencyP95, 96);
  const empty = summarize([]);
  assert.equal(empty.total, 0);
  assert.equal(empty.latencyP95, 0);
  assert.equal(empty.errorRate, 0);
});

test("summarize：热门事件与路径按次数降序取前 5", () => {
  const records = [];
  for (let i = 0; i < 7; i += 1) records.push({ level: "info", event: `evt.${i}`, status: 200, path: `/api/p${i}` });
  for (let i = 0; i < 3; i += 1) records.push({ level: "info", event: "http.request", status: 200, path: "/api/hot", durationMs: 1 });
  const s = summarize(records);
  assert.equal(s.topEvents.length, 5);
  assert.deepEqual(s.topEvents[0], ["http.request", 3]);
  assert.deepEqual(s.topPaths[0], ["/api/hot", 3]);
});
