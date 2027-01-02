// tools/lib/env-parse.test.mjs — .env 解析契约（v1.21.42）
// 覆盖：注释/非法行跳过、成对引号剥除、空值不覆盖、别名键展开、同键先到先得
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { writeFileSync, rmSync } from "node:fs";
import { parseEnvText, loadLocalEnv } from "../../server/env.js";

test("parseEnvText：注释、空行、非法行一律跳过", () => {
  const out = parseEnvText([
    "# 注释行",
    "",
    "   ",
    "1BAD=1",
    "NOEQUALS",
    "GOOD=1",
  ].join("\n"));
  assert.deepEqual(out, { GOOD: "1" });
});

test("parseEnvText：成对引号剥除，空值丢弃（保留代码内回退）", () => {
  const out = parseEnvText(`A="带 空格"\nB='单引号'\nC=\nD=""\nE= "内 容" \n`);
  assert.deepEqual(out, { A: "带 空格", B: "单引号", E: "内 容" });
});

test("parseEnvText：BLOB_SKILLS_* 别名展开为 BLOB_*，同键先到先得", () => {
  const out = parseEnvText("BLOB_SKILLS_READ_WRITE_TOKEN=vercel_blob_rw_x\nBLOB_READ_WRITE_TOKEN=已在文件后声明\nBLOB_READ_WRITE_TOKEN=重复声明");
  assert.equal(out.BLOB_SKILLS_READ_WRITE_TOKEN, "vercel_blob_rw_x");
  assert.equal(out.BLOB_READ_WRITE_TOKEN, "vercel_blob_rw_x", "别名先出现即占用目标键");
});

test("parseEnvText：非字符串入参按空处理，不抛错", () => {
  assert.deepEqual(parseEnvText(undefined), {});
  assert.deepEqual(parseEnvText(null), {});
});

test("loadLocalEnv：文件不存在时静默跳过，不抛错也不写 env", () => {
  process.env.DOTENV_PATH = join(tmpdir(), `ash-missing-${process.pid}.env`);
  try {
    delete process.env.ASH_TEST_ABSENT;
    loadLocalEnv();
    assert.equal(process.env.ASH_TEST_ABSENT, undefined);
  } finally {
    delete process.env.DOTENV_PATH;
  }
});

test("loadLocalEnv：只注入缺失键，已有值不被 .env.local 覆盖", () => {
  const file = join(tmpdir(), `ash-load-${process.pid}.env`);
  writeFileSync(
    file,
    ["ASH_TEST_NEW=from-file", "ASH_TEST_KEEP=file-value", "BLOB_SKILLS_READ_WRITE_TOKEN=tok-1", ""].join("\n")
  );
  process.env.DOTENV_PATH = file;
  process.env.ASH_TEST_KEEP = "system-value"; // 系统/CI 环境变量优先
  delete process.env.ASH_TEST_NEW;
  delete process.env.BLOB_READ_WRITE_TOKEN;
  try {
    loadLocalEnv();
    assert.equal(process.env.ASH_TEST_NEW, "from-file", "缺失键应被补齐");
    assert.equal(process.env.ASH_TEST_KEEP, "system-value", "已有键不得被文件覆盖");
    assert.equal(process.env.BLOB_READ_WRITE_TOKEN, "tok-1", "别名键应展开为代码侧命名");
  } finally {
    rmSync(file, { force: true });
    delete process.env.DOTENV_PATH;
    delete process.env.ASH_TEST_NEW;
    delete process.env.ASH_TEST_KEEP;
    delete process.env.BLOB_READ_WRITE_TOKEN;
  }
});
