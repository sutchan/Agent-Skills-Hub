// tools/lib/edge-worker-harness.mjs — EdgeOne worker 测试夹具（v1.21.57 拆出，供两套用例共用）
// worker 是「读全局 ASH_KV + 注册 fetch 监听」的边缘脚本，故必须先装全局再 import。
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** 模拟 EdgeOne KV：list() 返回 { keys: [{ key }] }（官方契约），get/put/delete 同步内存态 */
export function makeKv(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    async list({ prefix }) {
      const keys = [...store.keys()]
        .filter((k) => k.startsWith(prefix))
        .map((k) => ({ key: k }));
      return { complete: true, cursor: null, keys };
    },
    async get(key, opts) {
      const v = store.get(key);
      if (v == null) return null;
      return opts && opts.type === "json" ? JSON.parse(v) : v;
    },
    async put(key, value) {
      store.set(key, String(value));
    },
    async delete(key) {
      store.delete(key);
    },
  };
}

/** @type {Record<string, Function>} */
const listeners = {};

/** 装全局并加载 worker；返回可直接调用的 callWorker / post */
export async function installWorker(kv) {
  globalThis.addEventListener = (type, fn) => {
    listeners[type] = fn;
  };
  /** @type {any} */ (globalThis).ASH_KV = kv;
  await import(pathToFileURL(join(root, "edge-worker.js")).href);
  return { callWorker, post };
}

/** 调用 worker 的 fetch 处理器并取回响应 Promise */
export function callWorker(request) {
  let respPromise;
  listeners.fetch({ request, respondWith: (p) => { respPromise = p; } });
  return /** @type {Response} */ (/** @type {unknown} */ (respPromise));
}

/** 以指定客户端 IP 发一次写请求，避免不同用例共用限流桶导致 429 */
export function post(path, body, ip, extraHeaders = {}) {
  return callWorker(
    new Request("http://localhost" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", "eo-client-ip": ip, ...extraHeaders },
      body: typeof body === "string" ? body : JSON.stringify(body),
    })
  );
}
