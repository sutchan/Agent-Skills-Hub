// tools/lib/ci-status.mjs — 云端 CI 状态回看（判定逻辑集中在此，网络由调用方注入）
// 背景：本地门禁全绿不等于 GitHub Actions 绿。此前每轮推送后只能靠网页肉眼看，容易被「红了却没人知道」蒙混。
// 口径：只做只读判断——取最近一次运行结论 + 列失败作业/步骤，不触发、不重跑、不改仓库设置。

/** GitHub REST 前缀 */
export const API = "https://api.github.com";

/**
 * 只读请求头：公共仓库无需 token；私有仓库或触发限流时由 GITHUB_TOKEN 提供
 * @param {Record<string, string | undefined>} [env]
 * @returns {Record<string, string>}
 */
export function authHeaders(env = process.env) {
  /** @type {Record<string, string>} */
  const headers = { Accept: "application/vnd.github+json", "User-Agent": "agent-skills-hub-ci-status" };
  if (env.GITHUB_TOKEN) headers.Authorization = `Bearer ${env.GITHUB_TOKEN}`;
  return headers;
}

/**
 * 归一化一次 workflow run（GitHub REST /actions/runs 列表项）
 * @param {Record<string, any>} run
 * @returns {Record<string, any>}
 */
export function summarizeRun(run) {
  return {
    id: Number(run?.id || 0),
    name: String(run?.name || ""),
    sha: String(run?.head_sha || "").slice(0, 8),
    status: String(run?.status || ""),
    conclusion: run?.conclusion == null ? "" : String(run.conclusion),
    createdAt: String(run?.created_at || ""),
    url: String(run?.html_url || ""),
  };
}

/**
 * 异常步骤：跳过 step=null 与 success / skipped（skipped 常因前置条件不满足，不算失败）
 * @param {Record<string, any>} jobsPayload /actions/runs/{id}/jobs 响应
 * @returns {Array<{ job: string, step: string, conclusion: string }>}
 */
export function failingSteps(jobsPayload) {
  /** @type {Array<{ job: string, step: string, conclusion: string }>} */
  const out = [];
  for (const job of jobsPayload?.jobs || []) {
    if (job?.conclusion && job.conclusion !== "success" && job.conclusion !== "skipped") {
      out.push({ job: String(job.name || ""), step: "(作业整体)", conclusion: String(job.conclusion) });
    }
    for (const step of job?.steps || []) {
      if (step?.conclusion && step.conclusion !== "success" && step.conclusion !== "skipped") {
        out.push({ job: String(job.name || ""), step: String(step.name || ""), conclusion: String(step.conclusion) });
      }
    }
  }
  return out;
}

/**
 * 按结论给退出码：success→0；failure/timed_out/cancelled→1；仍在跑或未知→2
 * @param {Record<string, any> | undefined} summary summarizeRun 的结果
 * @returns {number}
 */
export function exitCodeFor(summary) {
  if (summary?.conclusion === "success") return 0;
  if (["failure", "timed_out", "cancelled", "startup_failure"].includes(summary?.conclusion)) return 1;
  return 2;
}

/**
 * 人读报告：最新一次运行 + 更早运行的结论行
 * @param {Array<Record<string, any>>} runs summarizeRun 结果数组（新→旧）
 * @param {Array<{ job: string, step: string, conclusion: string }>} [failures] 最新运行的异常步骤
 * @returns {string}
 */
export function formatReport(runs, failures = []) {
  if (!runs.length) return "未查到任何 workflow run（仓库未启用 Actions 或 API 无权限）";
  const latest = runs[0];
  const lines = [
    `最新运行：${latest.name} ${latest.sha} → ${latest.conclusion || latest.status}`,
    `创建时间：${latest.createdAt}`,
    `链接：${latest.url}`,
  ];
  if (failures.length) {
    lines.push("", "异常作业/步骤：");
    for (const f of failures) lines.push(`- [${f.conclusion}] ${f.job} / ${f.step}`);
  }
  const rest = runs.slice(1, 6);
  if (rest.length) {
    lines.push("", "更早运行：");
    for (const r of rest) lines.push(`- ${r.sha} ${r.conclusion || r.status} ${r.createdAt}`);
  }
  return lines.join("\n");
}

/**
 * 采集一次回看结果：最近 N 次 run + 最新 run 的异常步骤（网络通过 getJson 注入，便于单测）
 * @param {{ repo: string, getJson: (url: string) => Promise<any>, perPage?: number }} opts
 * @returns {Promise<{ runs: Array<Record<string, any>>, failures: Array<{ job: string, step: string, conclusion: string }> }>}
 */
export async function collectStatus({ repo, getJson, perPage = 5 }) {
  const runsPayload = await getJson(`${API}/repos/${repo}/actions/runs?per_page=${perPage}`);
  const runs = (runsPayload?.workflow_runs || []).map(summarizeRun);
  const latest = runs[0];
  // 只有「已完成且非 success」才值得再拉 /jobs：仍在跑时拉 jobs 只会拿到一堆半成品状态
  const needJobs = latest && latest.conclusion && latest.conclusion !== "success";
  const failures = needJobs ? failingSteps(await getJson(`${API}/repos/${repo}/actions/runs/${latest.id}/jobs`)) : [];
  return { runs, failures };
}
