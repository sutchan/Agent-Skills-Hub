// tools/lib/edge-worker.test.mjs — 回归防护：边缘 worker 须按 EdgeOne KV 契约处理键。
// 背景：EdgeOne KV list() 返回 keys: Array<ListKey>（ListKey 为含 key 属性的对象，而非字符串），
// 此前代码对元素直接调用 .replace()，导致 GET /api/votes、GET /api/favorites 在生产环境恒 500
// （云同步完全失效）。运行：npm test（node --test tools/lib/*.test.mjs）
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeKv, installWorker } from "./edge-worker-harness.mjs";

const { callWorker, post } = await installWorker(
  makeKv({
    "vote:ad-creative": JSON.stringify({ up: 3 }),
    "fav:ad-creative": "1",
  })
);

test("GET /api/votes 按 EdgeOne KV 契约（ListKey 为对象）返回投票，而非 500", async () => {
  const resp = await callWorker(new Request("http://localhost/api/votes"));
  assert.equal(resp.status, 200);
  assert.deepEqual(await resp.json(), { "ad-creative": { up: 3 } });
});

test("GET /api/favorites 按 EdgeOne KV 契约返回收藏，而非 500", async () => {
  const resp = await callWorker(new Request("http://localhost/api/favorites"));
  assert.equal(resp.status, 200);
  assert.deepEqual(await resp.json(), { "ad-creative": true });
});

test("POST /api/votes 累加并持久化到 KV", async () => {
  const resp = await callWorker(
    new Request("http://localhost/api/votes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "ad-creative", action: "up" }),
    })
  );
  assert.equal(resp.status, 200);
  assert.deepEqual(await resp.json(), { name: "ad-creative", up: 4 });
  const val = await /** @type {any} */ (globalThis).ASH_KV.get("vote:ad-creative", { type: "json" });
  assert.equal(val.up, 4);
});

test("POST /api/votes 拒绝非法技能名（防 KV key 注入）", async () => {
  const resp = await callWorker(
    new Request("http://localhost/api/votes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "../../evil", action: "up" }),
    })
  );
  assert.equal(resp.status, 400);
});

test("ASH_KV 未绑定时 POST 写接口返回 503 STORE_UNAVAILABLE（不返回假成功）", async () => {
  const saved = /** @type {any} */ (globalThis).ASH_KV;
  /** @type {any} */ (globalThis).ASH_KV = null;
  try {
    for (const path of ["/api/votes", "/api/favorites"]) {
      const resp = await callWorker(
        new Request("http://localhost" + path, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: "ad-creative", action: "up" }),
        })
      );
      assert.equal(resp.status, 503, `${path} 在 KV 缺失时应返回 503`);
      assert.deepEqual(await resp.json(), {
        error: "STORE_UNAVAILABLE",
        message: "存储不可用，写接口已暂停",
      });
    }
  } finally {
    /** @type {any} */ (globalThis).ASH_KV = saved;
  }
});

test("伪造 X-Forwarded-For 无法绕过边缘写接口限流", async () => {
  const headers = { "Content-Type": "application/json", "eo-client-ip": "198.51.100.7" };
  let denied = 0;
  for (let i = 0; i < 31; i++) {
    const resp = await callWorker(
      new Request("http://localhost/api/votes", {
        method: "POST",
        headers: {
          ...headers,
          "x-forwarded-for": `203.0.113.${i + 1}`,
          "x-real-ip": `203.0.113.${i + 1}`,
        },
        body: JSON.stringify({ name: "ad-creative", action: "up" }),
      })
    );
    if (resp.status === 429) denied++;
    else assert.equal(resp.status, 200, `第 ${i + 1} 次请求应正常放行`);
  }
  assert.equal(denied, 1, "第 31 次请求应命中 429，伪造头不产生新限流桶");
});

test("非法 JSON 请求体返回 400 Invalid JSON body（不抛出、不动 KV）", async () => {
  const resp = await post("/api/votes", "{oops", "198.51.100.11");
  assert.equal(resp.status, 400);
  assert.deepEqual(await resp.json(), { error: "Invalid JSON body" });
});

test("POST /api/votes undo 清零并删除键", async () => {
  /** @type {any} */ (globalThis).ASH_KV = makeKv({ "vote:code-review": JSON.stringify({ up: 9 }) });
  const resp = await post("/api/votes", { name: "code-review", action: "undo" }, "198.51.100.12");
  assert.equal(resp.status, 200);
  assert.deepEqual(await resp.json(), { name: "code-review", up: 0 });
  assert.equal(await /** @type {any} */ (globalThis).ASH_KV.get("vote:code-review"), null, "undo 应删除键而非写 0");
});
