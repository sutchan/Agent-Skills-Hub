// tools/lib/workflow-rules.mjs — GitHub Actions 结构性规则（纯函数，无 IO）
// 供 tools/check-workflows.mjs 与单测共用。规则见 check-workflows.mjs 顶部注释。
const SHA_RE = /^[0-9a-f]{40}$/;

/**
 * 检查单个 workflow 源码。
 * @param {string} src workflow 文本
 * @returns {string[]} 问题列表（空数组表示通过）
 */
export function checkWorkflowSource(src) {
  const problems = [];
  const text = String(src || '');

  for (const match of text.matchAll(/uses:\s*(\S+)/g)) {
    const ref = match[1].replace(/^["']|["']$/g, '');
    if (ref.startsWith('./') || ref.startsWith('docker://')) continue;
    const at = ref.lastIndexOf('@');
    if (at < 0 || !SHA_RE.test(ref.slice(at + 1))) problems.push(`uses 未按 SHA 固定：${ref}`);
  }

  // 只在「事件键」位置判定，避免命中本仓库里对该词的文档性引用（如步骤名）
  if (/(?:^|\n)\s{0,6}pull_request_target\s*:/m.test(text) || /on:\s*\[[^\]]*pull_request_target/.test(text)) {
    problems.push('禁止使用 pull_request_target');
  }
  if (!/^permissions:/m.test(text)) problems.push('缺少顶层 permissions');

  // 只解析 `jobs:` 之后的段落，避免把 `on:` 下的触发项（push / schedule）当成 job
  const jobsIndex = text.search(/^jobs:\s*$/m);
  const jobsPart = jobsIndex >= 0 ? text.slice(jobsIndex) : '';
  const jobNames = new Set([...jobsPart.matchAll(/^ {2}([A-Za-z0-9_-]+):\s*$/gm)].map((m) => m[1]));
  for (const block of jobsPart.split(/^ {2}(?=[A-Za-z0-9_-]+:\s*$)/gm)) {
    const header = block.match(/^([A-Za-z0-9_-]+):\s*$/m);
    if (!header || !jobNames.has(header[1])) continue;
    const name = header[1];
    if (!/timeout-minutes:/.test(block)) problems.push(`job ${name} 缺少 timeout-minutes`);
    const needs = block.match(/needs:\s*(\[[^\]]*\]|[A-Za-z0-9_-]+)/);
    if (needs) {
      const refs = needs[1].replace(/[[\]]/g, '').split(',').map((s) => s.trim()).filter(Boolean);
      for (const ref of refs) if (!jobNames.has(ref)) problems.push(`job ${name} 的 needs 指向不存在的 job：${ref}`);
    }
  }
  return problems;
}
