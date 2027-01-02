// tools/lib/gate.mjs — 本地全量门禁的步骤表与汇总（纯函数，便于单测）
// 背景：此前「本地全量门禁」是人工逐条敲命令，且**漏掉 CI 的 4 个步骤**
// （validate-skills / check-skill-yaml / check:metrics / check-inline-js），
// 导致「本地绿」与「云端绿」不是同一件事。这里把 CI validate+build+e2e 的顺序固化成表。

/**
 * 步骤表：id / 标签 / 命令（顺序与 .github/workflows/ci.yml 一致，便于逐条对账）
 * @param {{ hasBun?: boolean, fast?: boolean, withAudit?: boolean }} [opts]
 * @returns {Array<{ id: string, label: string, cmd: string, args: string[], skip?: string }>}
 */
export function planSteps({ hasBun = true, fast = false, withAudit = false } = {}) {
  /** @type {Array<{ id: string, label: string, cmd: string, args: string[], skip?: string }>} */
  const steps = [
    { id: "audit", label: "依赖漏洞审计（高危阻断）", cmd: "npm", args: ["audit", "--audit-level=high"], skip: withAudit ? "" : "需联网；--with-audit 才跑（CI 每次跑）" },
    { id: "lint", label: "类型检查 strict", cmd: "npm", args: ["run", "lint"] },
    { id: "check:js", label: "JS 侧类型检查 checkJs", cmd: "npm", args: ["run", "check:js"] },
    { id: "check:tracked", label: "入库完整性", cmd: "npm", args: ["run", "check:tracked"] },
    { id: "check:style", label: "风格门禁", cmd: "npm", args: ["run", "check:style"] },
    { id: "test", label: "单元 + 集成测试", cmd: "npm", args: ["test"] },
    { id: "test:coverage", label: "覆盖率门禁", cmd: "npm", args: ["run", "test:coverage"] },
    { id: "check:numbers", label: "数据型数字实算", cmd: "npm", args: ["run", "check:numbers"] },
    { id: "check:workflows", label: "Workflow 结构门禁", cmd: "npm", args: ["run", "check:workflows"] },
    { id: "validate-skills", label: "SKILL.md frontmatter 契约", cmd: "node", args: ["tools/validate-skills.mjs"] },
    { id: "check-skill-yaml", label: "frontmatter YAML 合法性", cmd: hasBun ? "bun" : "node", args: ["tools/check-skill-yaml.mjs"], skip: hasBun ? "" : "该工具依赖 Bun.Glob，无 bun 时跳过（CI 用 bun 跑）" },
    { id: "check:metrics", label: "技能指标与磁盘一致", cmd: "npm", args: ["run", "check:metrics"] },
    { id: "check:tw", label: "繁体派生一致性", cmd: "npm", args: ["run", "check:tw"] },
    { id: "check:docs", label: "版本 / 文档链接一致性", cmd: "npm", args: ["run", "check:docs"] },
    { id: "check-inline-js", label: "产物级内联脚本解析", cmd: "node", args: ["tools/check-inline-js.mjs"] },
    { id: "build", label: "生产构建", cmd: "npm", args: ["run", "build"] },
    { id: "check:budget", label: "资源预算", cmd: "npm", args: ["run", "check:budget"] },
    { id: "check:artifacts", label: "离线产物自检", cmd: "npm", args: ["run", "check:artifacts"] },
    { id: "e2e", label: "E2E 冒烟 + 性能门禁", cmd: "npm", args: ["run", "e2e"], skip: fast ? "--fast 跳过（约 3 分钟）" : "" },
  ];
  return steps;
}

/**
 * 汇总文本：逐条状态 + 失败清单（失败步骤要可复制复跑）
 * @param {Array<{ id: string, label: string, ok: boolean | null, ms: number, note?: string }>} results
 * @returns {string}
 */
export function formatSummary(results) {
  const lines = ["", "门禁结果："];
  for (const r of results) {
    const mark = r.ok === null ? "⏭️ 跳过" : r.ok ? "✅ 通过" : "❌ 失败";
    const dur = r.ms > 0 ? `（${(r.ms / 1000).toFixed(1)}s）` : "";
    lines.push(`- ${mark} ${r.id} — ${r.label}${dur}${r.note ? "：" + r.note : ""}`);
  }
  const failed = results.filter((r) => r.ok === false);
  lines.push("");
  lines.push(failed.length ? `❌ ${failed.length} 项失败：${failed.map((r) => r.id).join("、")}` : "✅ 全部通过（跳过项见上）");
  return lines.join("\n");
}

/**
 * 退出码：任一步失败 → 1；全绿/跳过 → 0
 * @param {Array<{ ok: boolean | null }>} results
 * @returns {number}
 */
export function exitCodeFor(results) {
  return results.some((r) => r.ok === false) ? 1 : 0;
}
