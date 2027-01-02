// tools/lib/hash-parse.test.mjs — 回归防护：URL hash 解析不得因二次 decodeURIComponent 崩溃。
// 背景：URLSearchParams 已解码，#q=100% 再经 decodeURIComponent 会抛 URIError 中断 init()，
// 导致整站不渲染。运行：npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..", "..");
const html = readFileSync(join(root, "src", "index.html"), "utf8");

const sortDecl = html.match(/const SORT_OPTIONS = new Set\(\[[^\]]+\]\);/);
const parseHashSrc = html.match(/function parseHash\(\) \{[\s\S]*?\n\}/);
assert.ok(sortDecl, "src/index.html 应定义 SORT_OPTIONS 白名单");
assert.ok(parseHashSrc, "src/index.html 应定义 parseHash");
// checkJs：assert.ok 不收窄类型，取 [0] 前显式断言
const sortSrc = /** @type {RegExpMatchArray} */ (sortDecl);
const parseSrc = /** @type {RegExpMatchArray} */ (parseHashSrc);

/** 在隔离上下文中执行真实的 parseHash 源码，返回可控的桩环境与解析函数 */
function makeHarness() {
  const ctx = {
    location: { hash: "" },
    state: { cats: "", query: "", sort: "name", page: 0 },
    URLSearchParams,
    $: () => null,
  };
  const exported = vm.runInNewContext(
    `${sortSrc[0]}\nlet pendingSkill = null;\n${parseSrc[0]}\n({ parseHash, getPendingSkill: () => pendingSkill })`,
    ctx
  );
  return {
    ctx,
    parse: (hash) => {
      ctx.location.hash = hash;
      return exported.parseHash();
    },
    pendingSkill: () => exported.getPendingSkill(),
  };
}

test("parseHash：#q=100% 不抛 URIError，保留字面量", () => {
  const h = makeHarness();
  assert.doesNotThrow(() => h.parse("#q=100%"));
  assert.equal(h.ctx.state.query, "100%");
});

test("parseHash：#skill=100% 不抛 URIError 并写入 pendingSkill", () => {
  const h = makeHarness();
  assert.doesNotThrow(() => h.parse("#skill=100%"));
  assert.equal(h.pendingSkill(), "100%");
});

test("parseHash：sort 仅接受白名单枚举值", () => {
  const h = makeHarness();
  h.parse("#sort=evil");
  assert.equal(h.ctx.state.sort, "name");
  h.parse("#sort=votes");
  assert.equal(h.ctx.state.sort, "votes");
  const selectOptions = [...html.matchAll(/<option value="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((v) => ["name", "name-desc", "votes", "cat", "zh"].includes(v));
  const allowed = [...sortSrc[0].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(allowed.sort(), selectOptions.sort(), "SORT_OPTIONS 应与排序下拉框选项一致");
});

test("parseHash：page 钳制为非负整数", () => {
  const h = makeHarness();
  for (const bad of ["-3", "abc", "2.5", ""]) {
    h.parse("#page=" + bad);
    assert.equal(h.ctx.state.page, 0, `#page=${bad} 应回退 0`);
  }
  h.parse("#page=3");
  assert.equal(h.ctx.state.page, 3);
  h.parse("#page=9007199254740991"); // Number.MAX_SAFE_INTEGER
  assert.equal(h.ctx.state.page, 9007199254740991);
});

test("parseHash：超长数字串 page 钳制为 0（避免非安全整数导致空网格）", () => {
  const h = makeHarness();
  assert.doesNotThrow(() => h.parse("#page=99999999999999999999999999999999"));
  assert.equal(h.ctx.state.page, 0);
  assert.ok(Number.isSafeInteger(h.ctx.state.page));
});

test("parseHash 无二次 decodeURIComponent，init() 调用处有 try/catch 兜底", () => {
  assert.doesNotMatch(parseHashSrc[0], /decodeURIComponent/);
  assert.match(html, /try \{ parseHash\(\); \} catch/);
});
