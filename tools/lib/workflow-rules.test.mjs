// tools/lib/workflow-rules.test.mjs — workflow 结构门禁规则（含反例，确保规则真的会拦）
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { checkWorkflowSource } from "./workflow-rules.mjs";

const DIR = ".github/workflows";
const SHA = "a".repeat(40);

const base = (extra = "") => `permissions:
  contents: read
jobs:
  build:
    runs-on: ubuntu-latest
    timeout-minutes: 10
${extra}`;

test("合规 workflow 无问题；仓库内 workflow 全部通过", () => {
  assert.deepEqual(checkWorkflowSource(base()), []);
  for (const file of readdirSync(DIR).filter((f) => f.endsWith(".yml"))) {
    assert.deepEqual(checkWorkflowSource(readFileSync(join(DIR, file), "utf8")), [], `${file} 应通过结构门禁`);
  }
});

test("uses 未按 SHA 固定会被拦下", () => {
  const bad = base(`    steps:
      - uses: actions/checkout@v4
`);
  assert.ok(checkWorkflowSource(bad).some((p) => p.includes("未按 SHA 固定")));
  const ok = base(`    steps:
      - uses: actions/checkout@${SHA}
      - uses: ./.github/actions/setup-env
`);
  assert.deepEqual(checkWorkflowSource(ok), []);
});

test("pull_request_target 与缺少 permissions 会被拦下", () => {
  assert.ok(checkWorkflowSource("on:\n  pull_request_target:\n    branches: [main]\njobs:\n  a:\n    timeout-minutes: 5\n").some((p) => p.includes("pull_request_target")));
  const noPerm = `jobs:
  build:
    runs-on: ubuntu-latest
    timeout-minutes: 10
`;
  assert.ok(checkWorkflowSource(noPerm).some((p) => p.includes("permissions")));
});

test("job 缺 timeout 与 needs 指向不存在 job 会被拦下", () => {
  const noTimeout = `permissions:
  contents: read
jobs:
  build:
    runs-on: ubuntu-latest
`;
  assert.ok(checkWorkflowSource(noTimeout).some((p) => p.includes("timeout-minutes")));
  const badNeeds = base().replace("jobs:", "jobs:").concat(`  release:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    needs: [deploy]
`);
  assert.ok(checkWorkflowSource(badNeeds).some((p) => p.includes("needs 指向不存在的 job")));
});
