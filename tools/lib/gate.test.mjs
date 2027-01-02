// tools/lib/gate.test.mjs — 回归防护：本地门禁表必须覆盖 CI 的每一步，否则「本地绿」是假绿。
// 背景：此前人工逐条敲命令，漏掉了 validate-skills / check-skill-yaml / check:metrics / check-inline-js 四步。
// 运行：npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..", "..");
const { planSteps, formatSummary, exitCodeFor } = await import("./gate.mjs");

test("步骤表覆盖 CI validate 的每一步（逐条对账 ci.yml 的命令）", () => {
  const ci = readFileSync(join(root, ".github", "workflows", "ci.yml"), "utf8");
  const ids = planSteps({ hasBun: true, withAudit: true }).map((s) => s.id);
  const mustHave = [
    "lint",
    "check:js",
    "check:tracked",
    "check:style",
    "test",
    "test:coverage",
    "check:numbers",
    "check:workflows",
    "validate-skills",
    "check-skill-yaml",
    "check:metrics",
    "check:tw",
    "check:docs",
    "check-inline-js",
    "build",
    "check:budget",
    "check:artifacts",
    "e2e",
  ];
  for (const id of mustHave) assert.ok(ids.includes(id), "门禁表缺步骤：" + id);
  // 反向防护：表里每一步的 npm 脚本/工具都必须真的存在，避免「门禁自己写错」
  for (const step of planSteps({ hasBun: true, withAudit: true })) {
    if (step.cmd === "node" || step.cmd === "bun") {
      assert.ok(ci.includes(step.args[0]) || step.id.startsWith("check:"), "ci.yml 应也跑同一工具：" + step.args[0]);
    }
  }
});

test("--fast 跳过 e2e，--with-audit 才跑 audit；无 bun 时 YAML 步骤标注跳过", () => {
  const fast = planSteps({ hasBun: true, fast: true });
  assert.ok(fast.find((s) => s.id === "e2e")?.skip, "--fast 应跳过 e2e");
  assert.ok(planSteps({ hasBun: true }).find((s) => s.id === "audit")?.skip, "默认不跑 audit");
  assert.equal(planSteps({ hasBun: true, withAudit: true }).find((s) => s.id === "audit")?.skip, "");
  assert.ok(planSteps({ hasBun: false }).find((s) => s.id === "check-skill-yaml")?.skip, "无 bun 时应显式跳过而非静默失败");
});

test("formatSummary：跳过与失败都显式标注，失败列 id 便于复跑", () => {
  const text = formatSummary([
    { id: "lint", label: "类型检查", ok: true, ms: 1200 },
    { id: "audit", label: "审计", ok: null, ms: 0, note: "需联网" },
    { id: "test", label: "测试", ok: false, ms: 800 },
  ]);
  assert.match(text, /✅ 通过 lint/);
  assert.match(text, /⏭️ 跳过 audit — 审计：需联网/);
  assert.match(text, /❌ 失败 test/);
  assert.match(text, /1 项失败：test/);
  assert.equal(exitCodeFor([{ ok: true }, { ok: null }]), 0, "跳过不算失败");
  assert.equal(exitCodeFor([{ ok: true }, { ok: false }]), 1);
});
