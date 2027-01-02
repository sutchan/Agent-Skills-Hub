// tools/lib/blob-path.test.mjs — Vercel Blob 生产路径契约（v1.21.49）
// 无凭据无法真连 Blob，改用「注入假 SDK」覆盖 SDK 调用形态：
// 上传时 access/allowOverwrite/cacheControlMaxAge 是否传对、public 读取是否 302、private 是否服务端代读、
// head 失败是否 404、delete 是否带 ifMatch、kv 读写是否绕缓存并覆盖同名对象。
import { test } from "node:test";
import assert from "node:assert/strict";
import { uploadFile, readFile, listFiles, deleteFile } from "../../server/file-store.js";
import { loadKv, saveKv, isBlobEnabled } from "../../server/blob-store.js";

const TOKEN_ENV = "BLOB_READ_WRITE_TOKEN";
const FAKE_TOKEN = "vercel_blob_rw_test_token_1234567890";

// checkJs：assert.rejects 的 err 是 unknown，取 status/code 前先收窄
const errOf = (e) => /** @type {any} */ (e);

/** 打开 Blob 模式（token + USE_BLOB=1），返回还原函数 */
function useBlobMode() {
  const before = { token: process.env[TOKEN_ENV], useBlob: process.env.USE_BLOB, vercel: process.env.VERCEL };
  process.env[TOKEN_ENV] = FAKE_TOKEN;
  process.env.USE_BLOB = "1";
  delete process.env.VERCEL;
  return () => {
    if (before.token === undefined) delete process.env[TOKEN_ENV];
    else process.env[TOKEN_ENV] = before.token;
    if (before.useBlob === undefined) delete process.env.USE_BLOB;
    else process.env.USE_BLOB = before.useBlob;
    if (before.vercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = before.vercel;
  };
}

test("isBlobEnabled：token + USE_BLOB=1 才启用，token 非法/缺省回退本地", () => {
  const restore = useBlobMode();
  try {
    assert.equal(isBlobEnabled(), true);
    process.env[TOKEN_ENV] = "your-token-here"; // 占位符
    assert.equal(isBlobEnabled(), false, "占位符 token 视为未配置");
    process.env[TOKEN_ENV] = "short";
    assert.equal(isBlobEnabled(), false, "过短 token 视为无效");
  } finally {
    restore();
  }
});

test("uploadFile：Blob 模式下传 access/allowOverwrite/cacheControlMaxAge 并回传元数据", async () => {
  const restore = useBlobMode();
  const calls = [];
  const sdk = {
    put: async (path, body, opts) => {
      calls.push({ path, size: body.length, opts });
      return { pathname: path, url: "https://blob.example/x", downloadUrl: "https://blob.example/x?download=1", contentType: "text/plain", etag: "etag-1" };
    },
  };
  try {
    const meta = await uploadFile({ pathname: "tests/blob-a.txt", body: Buffer.from("abc"), contentType: "text/plain", access: "public" }, sdk);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].path, "files/tests/blob-a.txt", "自动补 files/ 前缀");
    assert.equal(calls[0].opts.access, "public");
    assert.equal(calls[0].opts.allowOverwrite, true, "同名覆盖必须显式开启");
    assert.ok(calls[0].opts.cacheControlMaxAge > 1, "public 对象走长期缓存");
    assert.equal(meta.storage, "vercel-blob");
    assert.equal(meta.etag, "etag-1");
    assert.equal(meta.size, 3);

    const priv = await uploadFile({ pathname: "tests/blob-b.txt", body: Buffer.from("x"), contentType: "text/plain", access: "private" }, sdk);
    assert.equal(calls[1].opts.cacheControlMaxAge, 1, "private 对象不缓存");
    assert.equal(priv.access, "private");
  } finally {
    restore();
  }
});

test("readFile：public 对象返回 302 目标；asAttachment 改服务端代读并给下载链接", async () => {
  const restore = useBlobMode();
  const meta = { url: "https://blob.example/pub", contentType: "text/plain", size: 2, etag: "e", cacheControl: "public, max-age=2592000" };
  const sdk = {
    head: async () => meta,
    get: async () => ({ statusCode: 200, stream: new Response("hi").body }),
    getDownloadUrl: (path) => `https://blob.example/${path}?download=1`,
  };
  try {
    const res = await readFile("files/pub.txt", {}, sdk);
    assert.equal(res.redirect, meta.url);
    assert.equal(res.cacheControl, "public, max-age=2592000");
    assert.equal(res.body, undefined, "可直连 CDN 时不代理正文");

    const asFile = await readFile("files/pub.txt", { asAttachment: true }, sdk);
    assert.equal(asFile.redirect, undefined, "下载语义不走 302");
    assert.equal(asFile.url, "https://blob.example/files/pub.txt?download=1");
    assert.equal(asFile.cacheControl, "private, no-store", "代读响应不允许缓存");
    assert.ok(asFile.body, "附件走服务端流式代读");
  } finally {
    restore();
  }
});

test("readFile：private 对象服务端代读并强制 no-store；head 失败与非 200 一律 404", async () => {
  const restore = useBlobMode();
  const privateMeta = { url: "https://blob.example/priv", contentType: "text/plain", size: 2, etag: "e", cacheControl: "private, max-age=1" };
  const sdk = {
    head: async () => privateMeta,
    get: async () => ({ statusCode: 200, stream: null }),
    getDownloadUrl: () => "",
  };
  try {
    const res = await readFile("files/priv.txt", {}, sdk);
    assert.equal(res.cacheControl, "private, no-store");
    assert.equal(res.size, 2);

    await assert.rejects(
      () => readFile("files/priv.txt", {}, { head: async () => { throw new Error("NotFound"); }, get: async () => null }),
      (e) => errOf(e).status === 404 && errOf(e).code === "NOT_FOUND",
    );
    await assert.rejects(
      () => readFile("files/priv.txt", {}, { head: async () => privateMeta, get: async () => ({ statusCode: 403 }) }),
      (e) => errOf(e).status === 404,
    );
  } finally {
    restore();
  }
});

test("listFiles / deleteFile：Blob 模式按 files/ 前缀列举，删除带 ifMatch 且未命中 404", async () => {
  const restore = useBlobMode();
  const deleted = [];
  const sdk = {
    list: async ({ prefix, limit }) => ({
      blobs: prefix.startsWith("files/") && prefix !== "files/ghost"
        ? [{ pathname: "files/a.txt", url: "https://blob.example/a", size: 1, uploadedAt: "2027-01-01T00:00:00Z", etag: "e" }].slice(0, limit)
        : [],
    }),
    del: async (url, opts) => { deleted.push({ url, opts }); },
  };
  try {
    const files = await listFiles({ prefix: "tests/", limit: 10 }, sdk);
    assert.equal(files[0].storage, "vercel-blob");

    const ok = await deleteFile("files/a.txt", { ifMatch: "e" }, sdk);
    assert.equal(ok.deleted, true);
    assert.deepEqual(deleted[0].opts, { ifMatch: "e" });

    await assert.rejects(() => deleteFile("files/ghost.txt", {}, sdk), (e) => errOf(e).status === 404);
  } finally {
    restore();
  }
});

test("loadKv / saveKv：Blob 模式绕缓存读取、以私有 access 覆盖同 pathname", async () => {
  const restore = useBlobMode();
  const payload = { votes: { "a-skill": { up: 5 } }, favorites: {} };
  /** @type {{ get: any[], put: any[] }} */
  const seen = { get: [], put: [] };
  const sdk = {
    list: async () => ({ blobs: [{ pathname: "kv-store.json", url: "https://blob.example/kv", etag: "e" }] }),
    get: async (url, opts) => {
      seen.get.push({ url, opts });
      return { statusCode: 200, stream: new Response(JSON.stringify(payload)).body };
    },
    put: async (path, body, opts) => { seen.put.push({ path, opts }); return {}; },
  };
  try {
    assert.deepEqual(await loadKv(sdk), payload);
    assert.equal(seen.get[0].opts.access, "private");
    assert.equal(seen.get[0].opts.useCache, false, "必须绕 CDN 缓存读最新计数");

    await saveKv(payload, sdk);
    assert.equal(seen.put[0].opts.access, "private");
    assert.equal(seen.put[0].opts.allowOverwrite, true);

    const empty = await loadKv({ list: async () => ({ blobs: [] }) });
    assert.deepEqual(empty, { votes: {}, favorites: {} }, "对象不存在时返回空表");
  } finally {
    restore();
  }
});
