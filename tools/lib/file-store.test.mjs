// tools/lib/file-store.test.mjs — 通用文件服务核心契约（本地文件后端路径，v1.21.42）
// 覆盖：上传→列表→读取→删除全链、容量/类型/魔数校验、错误统一映射（含 Blob 限流 503 归因）
// 说明：CI 与本地均无 BLOB_READ_WRITE_TOKEN，isBlobEnabled() 为 false，走 data/uploads/ 本地回退路径；
//      Blob 分支的 SDK 调用不在此模拟，其协议契约由 docs/spec.md §4 与 api/upload.js 集成验证。
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  uploadFile, listFiles, readFile, deleteFile, errorResponse, FILE_STORE_CONFIG,
} from "../../server/file-store.js";
import { FileStoreError, safePathname, assertUpload, MAX_FILE_BYTES } from "../../server/file-validation.js";

// checkJs：assert.throws / rejects 的 err 是 unknown，取 status/code 前先收窄
const errOf = (e) => /** @type {any} */ (e);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

// 存储根隔离：与其他测试文件并行跑时不共享 data/uploads（v1.21.54）
const STORE_DIR = path.join(root, "data", "uploads-tests", `file-store-${process.pid}`);
process.env.FILE_STORE_DIR = STORE_DIR;

const NAME = "files/tests/v1-21-42-probe.txt";
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 1]);

function cleanup() {
  if (fs.existsSync(STORE_DIR)) fs.rmSync(STORE_DIR, { recursive: true, force: true });
}

/** listFiles 断言用的独立目录（pid 已隔离，再加固定子目录便于断言） */
const LIST_DIR = "tests/list/";

test("safePathname：自动补 files/ 前缀，拒绝空值、控制字符、目录穿越与非法字符", () => {
  assert.equal(safePathname("a.txt"), "files/a.txt");
  assert.equal(safePathname("/files/a.txt"), "files/a.txt");
  assert.throws(() => safePathname(""), FileStoreError);
  assert.throws(() => safePathname("a\nb"), /INVALID_PATH|pathname 无效/);
  assert.throws(() => safePathname("../secret.txt"), /目录穿越/);
  assert.throws(() => safePathname("dir/"), /目录穿越/);
  assert.throws(() => safePathname("a b.txt"), /仅允许/);
  assert.throws(() => safePathname("x".repeat(201)), /pathname 无效/);
});

test("assertUpload：空文件 / 超限 / 类型不在白名单 / 魔数不符 / 文本含二进制 全部拒绝", () => {
  assert.equal(assertUpload(Buffer.from("hello"), "text/plain"), "text/plain");
  assert.equal(assertUpload(Buffer.from("a,b\n1,2"), "text/csv; charset=utf-8"), "text/csv");
  assert.equal(assertUpload(PNG, "image/png"), "image/png");
  assert.throws(() => assertUpload(Buffer.alloc(0), "text/plain"), (e) => errOf(e).code === "EMPTY_FILE" && errOf(e).status === 400);
  assert.throws(() => assertUpload(Buffer.alloc(MAX_FILE_BYTES + 1), "text/plain"), (e) => errOf(e).code === "FILE_TOO_LARGE" && errOf(e).status === 413);
  assert.throws(() => assertUpload(Buffer.from("x"), "image/svg+xml"), (e) => errOf(e).code === "TYPE_NOT_ALLOWED" && errOf(e).status === 415);
  assert.throws(() => assertUpload(Buffer.from("not png"), "image/png"), (e) => errOf(e).code === "MIME_MISMATCH");
  assert.throws(() => assertUpload(Buffer.from([0x61, 0x00]), "text/plain"), (e) => errOf(e).code === "MIME_MISMATCH");
});

test("本地后端：上传 → 列表可见 → 读取内容一致 → 删除后 404", async () => {
  cleanup();
  const meta = await uploadFile({ pathname: NAME, body: Buffer.from("probe"), contentType: "text/plain", access: "public" });
  assert.equal(meta.pathname, NAME);
  assert.equal(meta.size, 5);
  assert.equal(meta.access, "public");
  assert.equal(meta.storage, "local");

  const listed = await listFiles({ prefix: "tests/", limit: 50 });
  assert.ok(listed.some((f) => f.pathname === NAME), "列表应包含刚上传的文件");
  assert.ok(listed.every((f) => f.pathname.startsWith("files/")), "列表只返回 files/ 前缀对象");

  const read = await readFile(NAME);
  assert.equal(read.body.toString(), "probe");
  assert.equal(read.cacheControl, "private, no-store", "本地回退一律不缓存");

  const removed = await deleteFile(NAME);
  assert.equal(removed.deleted, true);
  assert.throws(() => fs.readFileSync(path.join(STORE_DIR, "tests", "v1-21-42-probe.txt")), /ENOENT/);
  await assert.rejects(() => readFile(NAME), (e) => errOf(e).status === 404 && errOf(e).code === "NOT_FOUND");
  await assert.rejects(() => deleteFile(NAME), (e) => errOf(e).status === 404);
});

test("listFiles：limit 下限 1、上限 1000，非法值回退默认 100", async () => {
  cleanup();
  const scoped = `files/${LIST_DIR}v1-21-42-limit.txt`;
  await uploadFile({ pathname: scoped, body: Buffer.from("probe"), contentType: "text/plain" });
  assert.equal((await listFiles({ prefix: LIST_DIR, limit: 0 })).length, 1, "0 归一为 1");
  assert.equal((await listFiles({ prefix: LIST_DIR, limit: "abc" })).length, 1, "非数字回退 100，但本地只有 1 个文件");
  await deleteFile(scoped);
  cleanup();
});

test("uploadFile：access 仅在 public/private 时生效，其余走默认值；空内容被拒", async () => {
  cleanup();
  const meta = await uploadFile({ pathname: NAME, body: Buffer.from("x"), contentType: "text/plain", access: "weird" });
  assert.equal(meta.access, FILE_STORE_CONFIG.defaultAccess);
  await assert.rejects(() => uploadFile({ pathname: "files/tests/empty.txt", body: Buffer.alloc(0), contentType: "text/plain" }), (e) => errOf(e).status === 400);
  cleanup();
});

test("errorResponse：FileStoreError 透传、Blob 限流 503、超限 413、凭据 503、未找到 404、兜底 500", () => {
  assert.deepEqual(errorResponse(new FileStoreError(400, "INVALID_PATH", "坏路径")), { status: 400, body: { error: "INVALID_PATH", message: "坏路径" } });

  class BlobRateLimitedError extends Error {}
  assert.equal(errorResponse(new BlobRateLimitedError("slow down")).status, 503);
  assert.equal(errorResponse(new BlobRateLimitedError("")).body.error, "STORE_UNAVAILABLE");

  class FileTooLargeError extends Error {}
  assert.equal(errorResponse(new FileTooLargeError("big")).status, 413);

  class BlobAccessError extends Error {}
  assert.equal(errorResponse(new BlobAccessError("token")).status, 503);
  class TokenMismatchError extends Error {}
  assert.equal(errorResponse(new TokenMismatchError("")).status, 503);

  class BlobNotFoundError extends Error {}
  assert.equal(errorResponse(new BlobNotFoundError("")).status, 404);

  assert.equal(errorResponse(new Error("boom")).status, 500);
  assert.equal(errorResponse(new Error("boom")).body.error, "STORAGE_ERROR");
});
