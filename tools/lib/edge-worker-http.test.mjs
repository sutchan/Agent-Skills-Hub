// tools/lib/edge-worker-http.test.mjs — 边缘 worker 的 HTTP 层与异常路径（v1.21.57）
// 与 edge-worker.test.mjs 分文件：worker 靠全局状态加载，一套进程一份实例；这里只测
// 「非 KV 契约」的部分：收藏三态、KV 故障 500、IP 回退、回源、预检。运行：npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeKv, installWorker } from "./edge-worker-harness.mjs";

const { callWorker, post } = await installWorker(makeKv({}));

test("POST /api/favorites add / remove / toggle 三态与回读列表", async () => {
  const added = await post("/api/favorites", { name: "pdf", action: "add" }, "198.51.100.13");
  assert.deepEqual(await added.json(), { name: "pdf", bookmarked: true, favorites: ["pdf"] });

  const toggledOff = await post("/api/favorites", { name: "pdf", action: "toggle" }, "198.51.100.13");
  assert.deepEqual(await toggledOff.json(), { name: "pdf", bookmarked: false, favorites: [] }, "已收藏时 toggle 应取消");

  const toggledOn = await post("/api/favorites", { name: "pdf", action: "toggle" }, "198.51.100.13");
  assert.deepEqual(await toggledOn.json(), { name: "pdf", bookmarked: true, favorites: ["pdf"] });

  const removed = await post("/api/favorites", { name: "pdf", action: "remove" }, "198.51.100.13");
  assert.deepEqual(await removed.json(), { name: "pdf", bookmarked: false, favorites: [] });
});

test("KV 抛异常（如上游故障）时返回 500，而非未捕获 rejection", async () => {
  const saved = /** @type {any} */ (globalThis).ASH_KV;
  /** @type {any} */ (globalThis).ASH_KV = {
    list: async () => { throw new Error("kv down"); },
    get: async () => { throw new Error("kv down"); },
    put: async () => { throw new Error("kv down"); },
    delete: async () => { throw new Error("kv down"); },
  };
  try {
    const resp = await callWorker(new Request("http://localhost/api/favorites"));
    assert.equal(resp.status, 500);
    assert.deepEqual(await resp.json(), { error: "Internal server error" });
  } finally {
    /** @type {any} */ (globalThis).ASH_KV = saved;
  }
});

test("客户端 IP 非法（含坏 IPv6）时回退下一个可信头，不误用伪造 XFF", async () => {
  /** @type {any} */ (globalThis).ASH_KV = makeKv({ "vote:eve": JSON.stringify({ up: 1 }) });
  const resp = await callWorker(
    new Request("http://localhost/api/votes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "eo-client-ip": "::zz", // 坏 IPv6：URL 解析失败
        "x-real-ip": "192.0.2.5", // 应回退到这个合法值
        "x-forwarded-for": "203.0.113.99", // 永远不采信
      },
      body: JSON.stringify({ name: "eve", action: "up" }),
    })
  );
  assert.equal(resp.status, 200, "合法回退 IP 应放行");
  assert.deepEqual(await resp.json(), { name: "eve", up: 2 });
});

test("KV list 返回混合形态（字符串 / {name} / 无键对象 / 数字）时按契约取键名", async () => {
  /** @type {any} */ (globalThis).ASH_KV = {
    list: async () => ({ keys: ["fav:a", { name: "fav:b" }, { key: "fav:c" }, { nope: 1 }, 42] }),
    get: async () => "1",
    put: async () => {},
    delete: async () => {},
  };
  const resp = await callWorker(new Request("http://localhost/api/favorites"));
  assert.equal(resp.status, 200);
  assert.deepEqual(await resp.json(), { a: true, b: true, c: true }, "无键名 / 非对象条目不应产生空字符串键");
});

test("非 /api 路径回源 fetch，不吞请求（页面与静态资源仍由边缘回源）", async () => {
  const saved = globalThis.fetch;
  /** @type {string[]} */
  const seen = [];
  /** @type {any} */ (globalThis).fetch = async (req) => {
    seen.push(req.url);
    return new Response("origin", { status: 200, headers: { "Content-Type": "text/plain" } });
  };
  try {
    const resp = await callWorker(new Request("http://localhost/assets/app.css"));
    assert.equal(resp.status, 200);
    assert.equal(await resp.text(), "origin");
    assert.deepEqual(seen, ["http://localhost/assets/app.css"]);
  } finally {
    globalThis.fetch = saved;
  }
});

test("OPTIONS 预检返回 204 空响应并带安全头", async () => {
  const resp = await callWorker(new Request("http://localhost/api/votes", { method: "OPTIONS" }));
  assert.equal(resp.status, 204);
  assert.equal(resp.headers.get("X-Content-Type-Options"), "nosniff");
});
