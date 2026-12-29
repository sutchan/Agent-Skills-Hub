// tools/lib/kv-store.test.mjs — 校验 data/kv-store.json 合法性与 Blob 读写契约（回归防护）
// 对应任务：迭代六 #8、迭代四十三（Vercel Blob 投票/收藏读写缺陷修复）。运行：npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { parseKvResponse } from "../../server/blob-store.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..", "..");
const file = join(root, "data", "kv-store.json");
const blobStoreSrc = readFileSync(join(root, "server", "blob-store.js"), "utf8");

test("kv-store.json 存在时为合法 JSON 对象", () => {
  if (!existsSync(file)) return; // 首次运行可能尚未生成
  const kv = JSON.parse(readFileSync(file, "utf8"));
  assert.ok(typeof kv === "object" && kv !== null, "kv-store 应为对象");
});

test("parseKvResponse：按 SDK get() 返回的 stream 解析对象（返回值无 .json 方法）", async () => {
  const payload = { votes: { "ad-creative": { up: 3 } }, favorites: { "ad-creative": true } };
  const webStream = new Response(JSON.stringify(payload)).body;
  // 模拟 @vercel/blob get() 的真实返回结构：{ statusCode, stream, headers, blob }，不提供 .json()
  const res = { statusCode: 200, stream: webStream, headers: new Headers(), blob: {} };
  assert.equal(typeof res.json, "undefined");
  assert.deepEqual(await parseKvResponse(res), payload);
});

test("parseKvResponse：404 / 空响应 / 非法 JSON / 数组均回退空表", async () => {
  const empty = { votes: {}, favorites: {} };
  assert.deepEqual(await parseKvResponse(null), empty);
  assert.deepEqual(await parseKvResponse({ statusCode: 404, stream: null }), empty);
  assert.deepEqual(
    await parseKvResponse({ statusCode: 200, stream: new Response("{oops").body }),
    empty
  );
  assert.deepEqual(
    await parseKvResponse({ statusCode: 200, stream: new Response("[]").body }),
    empty
  );
});

test("blob-store：私有对象读取显式传 access/useCache，写入显式 allowOverwrite", () => {
  assert.match(
    blobStoreSrc,
    /get\(hit\.url,\s*\{[^}]*access:\s*['"]private['"][^}]*useCache:\s*false[^}]*\}\)/,
    "get() 必须传 access: 'private' 且绕过缓存读取最新计数"
  );
  assert.match(
    blobStoreSrc,
    /put\(BLOB_PATH,[\s\S]*?allowOverwrite:\s*true/,
    "put() 必须传 allowOverwrite: true，否则同名 kv-store.json 覆盖写报错"
  );
  assert.doesNotMatch(blobStoreSrc, /\bres\.json\(\)/, "SDK get() 返回值无 .json()，不得直接调用");
});
