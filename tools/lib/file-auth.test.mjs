// tools/lib/file-auth.test.mjs — 回归防护：本地 Express 文件 API 的 GET 读取与列举必须一致鉴权。
// 背景：server/file-api.js 的 GET /api/files?name= 分支曾绕过 requireFileApiAccess，
// 配置 FILE_API_TOKEN 后仍可未授权读取任意已知文件名，与 api/files.js 契约不一致。
// 运行：npm test（node --test tools/lib/*.test.mjs）
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..", "..");
const fileApiUrl = pathToFileURL(join(root, "server", "file-api.js")).href;

/**
 * 在隔离子进程中加载 server/file-api.js（env 在模块加载前注入，避免 ESM 缓存串扰），
 * 调用 GET /api/files 路由并返回结构化响应。
 * @param {Record<string, string>} env 环境变量覆盖
 * @param {{ query: Record<string, string>, headers?: Record<string, string> }} req 伪造请求
 */
function callGetFileApi(env, req) {
  const script = `
    const { mountFileApi } = await import(${JSON.stringify(fileApiUrl)});
    let handler;
    const app = {
      get: (_path, fn) => { handler = fn; },
      delete: () => {},
    };
    mountFileApi(app);
    const res = {
      statusCode: 200,
      body: undefined,
      status(code) { this.statusCode = code; return this; },
      set() { return this; },
      json(body) { this.body = body; return this; },
      end(body) { this.body = body; return this; },
      redirect(code, location) { this.statusCode = code; this.body = { location }; return this; },
    };
    await handler(${JSON.stringify(req)}, res);
    console.log(JSON.stringify({ status: res.statusCode, body: res.body }));
  `;
  const out = execFileSync(process.execPath, ["--input-type=module", "-e", script], {
    cwd: root,
    env: { ...process.env, FILE_API_TOKEN: "", VERCEL: "", ...env },
    encoding: "utf8",
  });
  return JSON.parse(out.trim());
}

const readReq = (headers = {}) => ({
  query: { name: "files/nonexistent-regression-check.txt" },
  headers,
});

test("GET /api/files?name= 配置 token 时未授权返回 401", () => {
  const res = callGetFileApi({ FILE_API_TOKEN: "s3cret" }, readReq());
  assert.equal(res.status, 401);
  assert.equal(res.body.error, "UNAUTHORIZED");
});

test("GET /api/files?name= 持有正确 Bearer token 时通过鉴权", () => {
  const res = callGetFileApi({ FILE_API_TOKEN: "s3cret" }, readReq({ authorization: "Bearer s3cret" }));
  assert.notEqual(res.status, 401, "鉴权通过后可进入读取逻辑（文件不存在应返回 404）");
  assert.equal(res.status, 404);
  assert.equal(res.body.error, "NOT_FOUND");
});

test("GET /api/files 列举配置 token 时未授权仍返回 401", () => {
  const res = callGetFileApi({ FILE_API_TOKEN: "s3cret" }, { query: {}, headers: {} });
  assert.equal(res.status, 401);
  assert.equal(res.body.error, "UNAUTHORIZED");
});

test("GET /api/files?name= 生产环境缺失 token 配置返回 503", () => {
  const res = callGetFileApi({ VERCEL: "1" }, readReq());
  assert.equal(res.status, 503);
  assert.equal(res.body.error, "FILE_API_NOT_CONFIGURED");
});

test("GET /api/files?name= 无 token 且非 VERCEL 时保持零门槛行为", () => {
  const res = callGetFileApi({}, readReq());
  assert.equal(res.status, 404);
  assert.equal(res.body.error, "NOT_FOUND");
});
