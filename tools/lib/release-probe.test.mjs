// tools/lib/release-probe.test.mjs — 发布复测纯逻辑契约（v1.21.45）
// 覆盖：版本元信息提取、版本比对四种结论、产物齐备性自检、仓库版本读取
// 注意：不依赖仓库根 out/ 是否已构建（CI 的 test 步骤早于 build），产物场景用临时目录构造。
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractVersion, extractBuildMeta, compareVersion, repoVersion, checkArtifacts } from "./release-probe.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const HTML = '<meta name="app-version" content="1.21.45" />\n<meta name="app-build" content="2701012030" />';

/** 造一个最小「产物目录」：package.json + out/ 下若干文件（htmlVersion 默认为仓库版本） */
function makeFixture(version, files = ["out/index.html", "out/llms.txt"], htmlVersion = version) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ash-release-"));
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ version }));
  for (const rel of files) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, rel.endsWith(".html") ? `<meta name="app-version" content="${htmlVersion}" />` : "x");
  }
  return dir;
}

test("extractVersion / extractBuildMeta：取到版本与构建号，缺失返回空串", () => {
  assert.equal(extractVersion(HTML), "1.21.45");
  assert.deepEqual(extractBuildMeta(HTML), { version: "1.21.45", build: "2701012030" });
  assert.equal(extractVersion("<html></html>"), "");
  assert.deepEqual(extractBuildMeta(""), { version: "", build: "" });
});

test("compareVersion：一致通过，落后/缺失/无期望值均判失败并给出原因", () => {
  assert.deepEqual(compareVersion(HTML, "1.21.45"), { ok: true, actual: "1.21.45", expected: "1.21.45", reason: "一致" });
  assert.equal(compareVersion(HTML, "1.21.46").ok, false);
  assert.match(compareVersion(HTML, "1.21.46").reason, /落后或超前/);
  assert.equal(compareVersion("<html></html>", "1.21.45").reason, "HTML 中未找到 app-version 元信息");
  assert.equal(compareVersion(HTML, "").reason, "未提供期望版本");
});

test("repoVersion：读取 package.json 版本，路径不存在时返回空串", () => {
  assert.match(repoVersion(root), /^\d+\.\d+\.\d+$/);
  assert.equal(repoVersion(path.join(root, "no-such-dir")), "");
});

test("checkArtifacts：产物齐备且版本与 package.json 一致时通过", () => {
  const dir = makeFixture("1.2.3");
  const result = checkArtifacts(dir, ["out/index.html", "out/llms.txt"]);
  assert.ok(result.files.every((f) => f.ok));
  assert.deepEqual(result.version, { ok: true, actual: "1.2.3", expected: "1.2.3", reason: "一致" });
});

test("checkArtifacts：文件缺失逐项标记；产物版本与仓库不一致即失败", () => {
  const missing = checkArtifacts(makeFixture("1.2.3", ["out/index.html"]), ["out/index.html", "out/llms.txt"]);
  assert.deepEqual(missing.files.map((f) => f.ok), [true, false]);

  const drifted = checkArtifacts(makeFixture("1.2.3", ["out/index.html"], "1.2.2"), ["out/index.html"]);
  assert.equal(drifted.version.ok, false);
  assert.equal(drifted.version.actual, "1.2.2", "产物仍是上一版");
  assert.equal(drifted.version.expected, "1.2.3", "期望值取仓库版本");
});
