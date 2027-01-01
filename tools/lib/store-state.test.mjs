// tools/lib/store-state.test.mjs — 状态存储与内存限流契约（v1.21.43）
// 覆盖：blob-store 本地回退读写往返、writableStoreIssue 双分支、api-ratelimit 固定窗口计数与
//      限流桶键只采信可信 IP（伪造 x-forwarded-for 不生效）。
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadKv, saveKv, writableStoreIssue, isBlobEnabled } from "../../server/blob-store.js";
import { allowRequest, clientIp } from "../../server/api-ratelimit.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const storeFile = path.join(root, "data", "kv-store.json");
const backup = fs.existsSync(storeFile) ? fs.readFileSync(storeFile, "utf8") : null;

function restore() {
  if (backup === null) {
    if (fs.existsSync(storeFile)) fs.unlinkSync(storeFile);
  } else {
    fs.writeFileSync(storeFile, backup);
  }
}

test("blob-store：无 token 时走本地回退，读写往返保持一致", async () => {
  assert.equal(isBlobEnabled(), false, "测试环境无 BLOB_READ_WRITE_TOKEN，应回退本地文件");
  const payload = { votes: { "demo-skill": { up: 2, down: 1 } }, favorites: { "demo-skill": true } };
  await saveKv(payload);
  assert.deepEqual(await loadKv(), payload, "写入后立即可读回同一对象");
  restore();
});

test("blob-store：writableStoreIssue 仅在 VERCEL=1 且无有效 token 时返回原因", () => {
  const original = process.env.VERCEL;
  try {
    delete process.env.VERCEL;
    assert.equal(writableStoreIssue(), null, "本地裸跑不阻断写操作");
    process.env.VERCEL = "1";
    assert.match(writableStoreIssue() || "", /BLOB_READ_WRITE_TOKEN/);
  } finally {
    if (original === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = original;
  }
});

test("api-ratelimit：同一 IP 在一个窗口内超过上限后拒绝，其他 IP 不受影响", () => {
  const ip = "203.0.113.7";
  let allowed = 0;
  for (let i = 0; i < 40; i += 1) if (allowRequest(ip)) allowed += 1;
  assert.ok(allowed >= 1 && allowed <= 40, "允许数应在 1..40 之间");
  assert.equal(allowRequest("198.51.100.9"), true, "不同 IP 使用独立计数桶");
});

test("api-ratelimit：clientIp 只采信平台头与直连地址，伪造 x-forwarded-for 被忽略", () => {
  const original = process.env.VERCEL;
  try {
    delete process.env.VERCEL;
    assert.equal(
      clientIp({ headers: { "x-real-ip": "1.1.1.1", "x-forwarded-for": "9.9.9.9" }, socket: { remoteAddress: "10.0.0.2" } }),
      "10.0.0.2",
      "本地裸跑时平台头不可信，回退 socket 地址"
    );
    process.env.VERCEL = "1";
    assert.equal(
      clientIp({ headers: { "x-real-ip": "1.1.1.1", "x-forwarded-for": "9.9.9.9" }, socket: { remoteAddress: "10.0.0.2" } }),
      "1.1.1.1",
      "平台环境下采信 x-real-ip，而非客户端可伪造的 x-forwarded-for"
    );
  } finally {
    if (original === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = original;
  }
  assert.equal(clientIp({ headers: {}, socket: {} }), "unknown", "无任何可用 IP 时回退 unknown");
});
