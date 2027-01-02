// tools/lib/fs-util.test.mjs — 回归防护：JSON 落盘工具在「文件损坏」时不得抛错拖垮服务。
// 背景：readJsonFile 的解析失败分支此前无测试（94.29%），一旦数据文件被写坏，
// 服务应在 warn 日志后回退 fallback，而不是在导入阶段崩溃。运行：npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const { readJsonFile, writeJsonAtomic } = await import("../../server/fs-util.js");

test("readJsonFile：文件不存在返回 fallback，不抛错", () => {
  const dir = mkdtempSync(join(tmpdir(), "fsu-missing-"));
  try {
    assert.deepEqual(readJsonFile(join(dir, "nope.json"), { ok: 1 }), { ok: 1 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("readJsonFile：内容非法 JSON 时 warn 并回退 fallback", () => {
  const dir = mkdtempSync(join(tmpdir(), "fsu-broken-"));
  const file = join(dir, "broken.json");
  try {
    writeFileSync(file, '{"a":1,,}', "utf8");
    assert.equal(readJsonFile(file, null), null, "解析失败须回退 fallback");
    assert.equal(readJsonFile(file, []).length, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("writeJsonAtomic：自动建目录、写入末行换行、可原样读回", () => {
  const dir = mkdtempSync(join(tmpdir(), "fsu-write-"));
  const file = join(dir, "nested", "deep", "data.json");
  try {
    writeJsonAtomic(file, { a: 1, b: ["x"] });
    assert.ok(existsSync(file));
    const text = readFileSync(file, "utf8");
    assert.ok(text.endsWith("\n"), "落盘须以换行结尾，避免无谓 diff");
    assert.ok(!text.endsWith("\n\n"), "只允许一个尾随换行");
    assert.deepEqual(JSON.parse(text), { a: 1, b: ["x"] });
    assert.ok(!existsSync(file + ".tmp"), "临时文件必须被 rename 掉");
    writeJsonAtomic(file, { a: 2 }, 0);
    assert.equal(readFileSync(file, "utf8"), '{"a":2}\n', "indent=0 输出紧凑形式");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
