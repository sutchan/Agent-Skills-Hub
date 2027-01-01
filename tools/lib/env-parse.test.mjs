// tools/lib/env-parse.test.mjs — .env 解析契约（v1.21.42）
// 覆盖：注释/非法行跳过、成对引号剥除、空值不覆盖、别名键展开、同键先到先得
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseEnvText } from "../../server/env.js";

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
