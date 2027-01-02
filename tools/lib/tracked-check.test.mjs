// tools/lib/tracked-check.test.mjs — 入库完整性判定的反例（v1.21.54 收口）
// 背景：旧版门禁只扫已跟踪文件，未入库的新文件与其 import 目标都看不见——这里把两种盲区固化成用例。
import { test } from "node:test";
import assert from "node:assert/strict";
import { isSourceFile, findIgnoredSources, checkImports } from "./tracked-check.mjs";

test("isSourceFile：只认真源码，跳过依赖与构建产物", () => {
  assert.equal(isSourceFile("server/api.js"), true);
  assert.equal(isSourceFile("tools/lib/x.mjs"), true);
  assert.equal(isSourceFile("node_modules/foo/index.js"), false);
  assert.equal(isSourceFile("out/index.js"), false);
  assert.equal(isSourceFile("docs/README.md"), false);
});

test("findIgnoredSources：源码根下被忽略的文件报出，临时目录与数据目录不报", () => {
  const ignored = [
    "scripts/_main.mjs", // v1.21.52 事故本体
    ".tmp/bump-version.mjs", // 临时脚本：不算事故
    "prototype/scratch.js", // 原型目录：不算源码根
    "data/cache.json",
    "tools/lib/generated.mjs",
  ];
  assert.deepEqual(findIgnoredSources(ignored), ["scripts/_main.mjs", "tools/lib/generated.mjs"]);
});

test("checkImports：已跟踪文件引用未入库目标 → 报问题；引用已入库目标 → 不报", () => {
  const tracked = new Set(["server/a.js", "tools/lib/ok.mjs"]);
  const specs = {
    "server/a.js": ["./b.js", "./lib/ok.mjs"],
    "tools/lib/ok.mjs": ["../../server/a.js"],
  };
  const resolve = (_file, spec) => {
    if (spec === "./b.js") return "server/b.js";
    if (spec === "./lib/ok.mjs") return "tools/lib/ok.mjs";
    if (spec === "../../server/a.js") return "server/a.js";
    return null;
  };
  const problems = checkImports(Object.keys(specs), tracked, resolve, (f) => specs[f]);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /server\/a\.js → \.\/b\.js（解析为 server\/b\.js，但未被 git 跟踪）/);
});

test("checkImports：未跟踪的新文件作为扫描源同样受检（旧版盲区 2）", () => {
  const tracked = new Set();
  const resolve = () => "tools/lib/new-dep.mjs";
  const problems = checkImports(["tools/lib/new-file.mjs"], tracked, resolve, () => ["./new-dep.mjs"]);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /未被 git 跟踪/);
});

test("checkImports：解析不到的目标不报（交给 lint / 测试）", () => {
  assert.deepEqual(checkImports(["a.mjs"], new Set(), () => null, () => ["./missing.mjs"]), []);
});
