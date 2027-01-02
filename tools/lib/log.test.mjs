// tools/lib/log.test.mjs — 结构化日志契约（v1.21.21）
// 覆盖：单行 JSON、必填字段、敏感字段脱敏、超长截断、requestId 生成、LOG_FILE 落盘（v1.21.34）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { safeFields, logEvent, newRequestId, errorFields, requestLogger } from '../../server/log.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

test('logEvent 输出单行合法 JSON，含 time/level/event', () => {
  const line = logEvent('info', 'test.event', { requestId: 'abc123' });
  assert.equal(line.includes('\n'), false, '日志必须是单行');
  const parsed = JSON.parse(line);
  assert.equal(parsed.level, 'info');
  assert.equal(parsed.event, 'test.event');
  assert.equal(typeof parsed.time, 'string');
  assert.ok(!Number.isNaN(Date.parse(parsed.time)), 'time 应为 ISO 时间');
  assert.equal(parsed.requestId, 'abc123');
});

test('敏感字段一律脱敏，不落原文', () => {
  const out = safeFields({
    token: 'sk-live-1',
    Authorization: 'Bearer abc',
    cookie: 'ash=1',
    BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_x',
    api_key: 'k',
    name: 'pdf',
  });
  assert.equal(out.token, '[redacted]');
  assert.equal(out.Authorization, '[redacted]');
  assert.equal(out.cookie, '[redacted]');
  assert.equal(out.BLOB_READ_WRITE_TOKEN, '[redacted]');
  assert.equal(out.api_key, '[redacted]');
  assert.equal(out.name, 'pdf');
});

test('超长字符串截断到 300 字符以内', () => {
  const out = safeFields({ path: 'x'.repeat(900) });
  const p = /** @type {string} */ (out.path);
  assert.equal(typeof p, 'string');
  assert.ok(p.length <= 301, `实际 ${p.length}`);
  assert.ok(p.endsWith('…'));
});

test('undefined / null 字段被丢弃，数值与布尔保留类型', () => {
  const out = safeFields({ a: undefined, b: null, c: 3, d: false, e: {} });
  assert.equal('a' in out, false);
  assert.equal('b' in out, false);
  assert.equal(out.c, 3);
  assert.equal(out.d, false);
  assert.equal(typeof out.e, 'string');
});

test('newRequestId 为 16 位十六进制且不重复', () => {
  const a = newRequestId();
  const b = newRequestId();
  assert.match(a, /^[0-9a-f]{16}$/);
  assert.notEqual(a, b);
});

test('errorFields 只暴露错误类型与消息', () => {
  const fields = errorFields(new TypeError('boom'));
  assert.deepEqual(fields, { errorName: 'TypeError', errorMessage: 'boom' });
  assert.deepEqual(errorFields('plain'), { errorMessage: 'plain' });
});

test("LOG_FILE：落地为单行 NDJSON 且同样脱敏", async () => {
  const file = join(tmpdir(), `ash-log-sink-${process.pid}.ndjson`);
  process.env.LOG_FILE = file;
  // v1.21.43 起 sinkPath() 在调用时读取 LOG_FILE，无需再用带 query 的动态 import 重新求值；
  // 带 query 的实例会被覆盖率报告按错误偏移归并（log.js 曾被报成 71.88%），是真实的测量噪声
  logEvent("info", "sink.test", { token: "abc", ok: "yes" });
  const lines = readFileSync(file, "utf8").trim().split("\n");
  assert.equal(lines.length, 1);
  const rec = JSON.parse(lines[0]);
  assert.equal(rec.event, "sink.test");
  assert.equal(rec.token, "[redacted]");
  assert.equal(rec.ok, "yes");
  delete process.env.LOG_FILE;
  rmSync(file, { force: true });
});
test("requestLogger：仅记录 /api 路径或 ≥400 响应，并注入 X-Request-Id", () => {
  const calls = [];
  const originalLog = console.log;
  const originalError = console.error;
  console.log = (line) => calls.push(line);
  console.error = (line) => calls.push(line);
  try {
    const handler = requestLogger();

    const staticReq = { path: "/assets/app.css", method: "GET" };
    const staticRes = /** @type {any} */ (new EventEmitter());
    staticRes.statusCode = 200;
    staticRes.setHeader = () => {};
    handler(staticReq, staticRes, () => {});
    staticRes.emit("finish");
    assert.equal(calls.length, 0, "静态资源 200 不刷日志");
    assert.match(/** @type {any} */ (staticReq).requestId, /^[0-9a-f]{16}$/);

    const apiReq = { path: "/api/votes", method: "POST" };
    const apiRes = /** @type {any} */ (new EventEmitter());
    apiRes.statusCode = 200;
    apiRes.setHeader = (key, value) => { apiRes.header = [key, value]; };
    handler(apiReq, apiRes, () => {});
    apiRes.emit("finish");
    assert.deepEqual(apiRes.header[0], "X-Request-Id");
    assert.equal(apiRes.header[1], /** @type {any} */ (apiReq).requestId);
    const rec = JSON.parse(calls.at(-1));
    assert.equal(rec.event, "http.request");
    assert.equal(rec.status, 200);
    assert.equal(rec.path, "/api/votes");

    const errReq = { path: "/other", method: "GET" };
    const errRes = /** @type {any} */ (new EventEmitter());
    errRes.statusCode = 502;
    errRes.setHeader = () => {};
    handler(errReq, errRes, () => {});
    errRes.emit("finish");
    const errRec = JSON.parse(calls.at(-1));
    assert.equal(errRec.level, "error", "≥500 记为 error");
  } finally {
    console.log = originalLog;
    console.error = originalError;
  }
});

test("LOG_FILE 不可写时不抛错，仅在 stderr 提示一次", async () => {
  const before = process.env.LOG_FILE;
  process.env.LOG_FILE = tmpdir(); // 目录路径 → appendFileSync 必然失败
  
  const written = [];
  const originalWrite = process.stderr.write;
  process.stderr.write = (chunk) => { written.push(String(chunk)); return true; };
  try {
    const quietLog = console.log;
    console.log = () => {};
    try {
      logEvent("info", "sink.fail.one");
      logEvent("info", "sink.fail.two");
    } finally {
      console.log = quietLog;
    }
  } finally {
    process.stderr.write = originalWrite;
    if (before === undefined) delete process.env.LOG_FILE;
    else process.env.LOG_FILE = before;
  }
  assert.equal(written.length, 1, "落盘失败只告警一次，不刷屏");
  assert.equal(JSON.parse(written[0]).event, "log.sink_failed");
});
