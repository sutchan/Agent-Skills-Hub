// tools/lib/file-api.test.mjs — 本地 Express 文件服务路由契约（v1.21.42）
// 覆盖：原始流上传（含硬性上限 413）、读取响应头（Content-Type / Cache-Control / nosniff / Content-Length）、
//      列举、删除缺参 400、错误映射。用最小 req/res 桩，不启动 HTTP 服务。
import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { uploadRoute, mountFileApi } from "../../server/file-api.js";
import { FILE_STORE_CONFIG } from "../../server/file-store.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
// 存储根隔离：与其他测试文件并行跑时不共享 data/uploads（v1.21.54）
const STORE_DIR = path.join(root, "data", "uploads-tests", `file-api-${process.pid}`);
process.env.FILE_STORE_DIR = STORE_DIR;

const NAME = "files/tests/v1-21-42-api.txt";

function cleanup() {
  if (fs.existsSync(STORE_DIR)) fs.rmSync(STORE_DIR, { recursive: true, force: true });
}

/** 构造可 emit 的原始请求流 */
function rawReq({ query = {}, headers = {}, chunks = /** @type {Buffer[]} */ ([]) }) {
  const req = /** @type {any} */ (new EventEmitter());
  req.query = query;
  req.headers = headers;
  process.nextTick(() => {
    for (const c of chunks) req.emit("data", c);
    req.emit("end");
  });
  return req;
}

/** 构造 Express 风格响应桩，记录状态/头/体 */
function fakeRes() {
  const res = /** @type {any} */ ({
    statusCode: 200,
    headers: {},
    body: undefined,
    status(code) { this.statusCode = code; return this; },
    set(key, value) { this.headers[key] = value; return this; },
    json(payload) { this.body = payload; return this; },
    end(payload) { this.body = payload; return this; },
    redirect(code, url) { this.statusCode = code; this.redirectTo = url; return this; },
  });
  return res;
}

/** 收集 mountFileApi 注册的路由 */
function collectRoutes() {
  const routes = {};
  const app = { get: (p, h) => { routes[`GET ${p}`] = h; }, delete: (p, h) => { routes[`DELETE ${p}`] = h; } };
  mountFileApi(app);
  return routes;
}

test("uploadRoute：流式上传成功，返回元数据", async () => {
  cleanup();
  const res = fakeRes();
  await uploadRoute(rawReq({
    query: { name: NAME },
    headers: { "x-file-content-type": "text/plain", "x-file-access": "public" },
    chunks: [Buffer.from("he"), Buffer.from("llo")],
  }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.pathname, NAME);
  assert.equal(res.body.size, 5);
  assert.equal(res.body.storage, "local");
  cleanup();
});

test("uploadRoute：请求体超过硬性上限（2×单文件上限）返回 413", async () => {
  cleanup();
  const res = fakeRes();
  const big = Buffer.alloc(FILE_STORE_CONFIG.maxFileBytes * 2 + 1, 0x61);
  await uploadRoute(rawReq({ query: { name: NAME }, headers: { "x-file-content-type": "text/plain" }, chunks: [big] }), res);
  assert.equal(res.statusCode, 413);
  assert.equal(res.body.error, "FILE_TOO_LARGE");
});

test("uploadRoute：非法 pathname 交由 errorResponse 映射为 400", async () => {
  cleanup();
  const res = fakeRes();
  await uploadRoute(rawReq({ query: { name: "../escape.txt" }, headers: { "x-file-content-type": "text/plain" }, chunks: [Buffer.from("x")] }), res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.error, "INVALID_PATH");
});

test("GET /api/files?name=：返回内容与三个安全/缓存头", async () => {
  cleanup();
  const routes = collectRoutes();
  const up = fakeRes();
  await uploadRoute(rawReq({ query: { name: NAME }, headers: { "x-file-content-type": "text/plain" }, chunks: [Buffer.from("body")] }), up);

  const res = fakeRes();
  await routes["GET /api/files"]({ query: { name: NAME }, headers: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers["Cache-Control"], "private, no-store");
  assert.equal(res.headers["X-Content-Type-Options"], "nosniff");
  assert.equal(res.headers["Content-Length"], "4");
  assert.equal(res.body.toString(), "body");
  cleanup();
});

test("GET /api/files?name=缺失文件：404 NOT_FOUND", async () => {
  const routes = collectRoutes();
  const res = fakeRes();
  await routes["GET /api/files"]({ query: { name: "files/tests/none.txt" }, headers: {} }, res);
  assert.equal(res.statusCode, 404);
  assert.equal(res.body.error, "NOT_FOUND");
});

test("GET /api/files：列举返回 files + count，limit 透传", async () => {
  cleanup();
  const routes = collectRoutes();
  await uploadRoute(rawReq({ query: { name: NAME }, headers: { "x-file-content-type": "text/plain" }, chunks: [Buffer.from("x")] }), fakeRes());
  const res = fakeRes();
  await routes["GET /api/files"]({ query: { prefix: "tests/", limit: "1" }, headers: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.count, res.body.files.length);
  assert.ok(res.body.files.some((f) => f.pathname === NAME));
  cleanup();
});

test("DELETE /api/files：缺 name 返回 400，带 name 返回 deleted", async () => {
  cleanup();
  const routes = collectRoutes();
  await uploadRoute(rawReq({ query: { name: NAME }, headers: { "x-file-content-type": "text/plain" }, chunks: [Buffer.from("x")] }), fakeRes());

  const bad = fakeRes();
  await routes["DELETE /api/files"]({ query: {}, headers: {} }, bad);
  assert.equal(bad.statusCode, 400);
  assert.equal(bad.body.error, "INVALID_PATH");

  const okRes = fakeRes();
  await routes["DELETE /api/files"]({ query: { name: NAME }, headers: { "if-match": "etag-1" } }, okRes);
  assert.equal(okRes.statusCode, 200);
  assert.equal(okRes.body.deleted, true);
});
