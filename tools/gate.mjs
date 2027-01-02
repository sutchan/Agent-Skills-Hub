// tools/gate.mjs — 一条命令跑完「CI validate + build + e2e」的等价链路（本地口径 = 云端口径）
// 用法：npm run gate              全量（含 e2e，约 3 分钟）
//       npm run gate -- --fast   跳过 e2e（改代码时快速自检）
//       npm run gate -- --with-audit  追加 npm audit（需联网，CI 每次跑）
// 说明：失败即停并打印该步输出末尾，避免刷屏；跳过项在汇总里显式标注，不静默当绿。
import { spawnSync } from "node:child_process";
import { planSteps, formatSummary, exitCodeFor } from "./lib/gate.mjs";

const FAST = process.argv.includes("--fast");
const WITH_AUDIT = process.argv.includes("--with-audit");
// Windows 上 bun 常以 .ps1/.cmd shim 存在（ENOENT 于 shell:false），故本机一律走 shell；参数全为静态字面量，无注入面。
const USE_SHELL = process.platform === "win32";
const hasBun = spawnSync("bun", ["--version"], { stdio: "ignore", shell: USE_SHELL }).status === 0;

const steps = planSteps({ hasBun, fast: FAST, withAudit: WITH_AUDIT });
/** @type {Array<{ id: string, label: string, ok: boolean | null, ms: number, note?: string }>} */
const results = [];

for (const step of steps) {
  if (step.skip) {
    results.push({ id: step.id, label: step.label, ok: null, ms: 0, note: step.skip });
    console.log(`⏭️  ${step.id} 跳过：${step.skip}`);
    continue;
  }
  console.log(`▶️  ${step.id} — ${step.label}`);
  const started = Date.now();
  // maxBuffer 必须放大：覆盖率/测试会输出上百 KB（逐行表格 + 每个用例），默认 1MB 会在中途截断，
  // 表现为「能解析但结果错」或「未能解析汇总行」——比直接失败更难查。
  const r = spawnSync(step.cmd, step.args, { stdio: "pipe", encoding: "utf8", shell: USE_SHELL, maxBuffer: 64 * 1024 * 1024 });
  const ms = Date.now() - started;
  const ok = r.status === 0;
  results.push({ id: step.id, label: step.label, ok, ms });
  if (!ok) {
    const tail = `${r.stdout || ""}${r.stderr || ""}`.trim().split("\n").slice(-25).join("\n");
    console.log(`❌ ${step.id} 失败（退出码 ${r.status}），输出末尾：\n${tail}\n`);
    break; // 失败即停：后续步骤依赖前序产物，继续跑只会放大噪音
  }
}

console.log(formatSummary(results));
process.exit(exitCodeFor(results));
