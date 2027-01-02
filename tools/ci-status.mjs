// tools/ci-status.mjs — 云端 CI 状态回看 CLI（只读）
// 用法：npm run ci:status            打印最近 runs + 最新一次的异常步骤
//       npm run ci:status -- --strict  最新一次非 success 则退出码 1（仍在跑则 2）
// 依赖：GitHub 公共 REST（未认证即可读公共仓库）；私有仓库需设 GITHUB_TOKEN。
import { summarizeRun, failingSteps, exitCodeFor, formatReport } from "./lib/ci-status.mjs";

const REPO = process.env.GITHUB_REPO || "sutchan/Agent-Skills-Hub";
const API = "https://api.github.com";
const STRICT = process.argv.includes("--strict");

/**
 * 读 JSON（带 UA / 可选 token / 10s 超时）
 * @param {string} url
 * @returns {Promise<any>}
 */
async function getJson(url) {
  /** @type {Record<string, string>} */
  const headers = { Accept: "application/vnd.github+json", "User-Agent": "agent-skills-hub-ci-status" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} — ${url}`);
  return res.json();
}

const runsPayload = await getJson(`${API}/repos/${REPO}/actions/runs?per_page=5`);
const runs = (runsPayload.workflow_runs || []).map(summarizeRun);
const latest = runs[0];
const failures = latest && latest.conclusion !== "success" && latest.conclusion !== ""
  ? failingSteps(await getJson(`${API}/repos/${REPO}/actions/runs/${latest.id}/jobs`))
  : [];

console.log(formatReport(runs, failures));
if (STRICT) process.exit(exitCodeFor(latest || {}));
