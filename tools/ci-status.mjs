// tools/ci-status.mjs — 云端 CI 状态回看 CLI（只读）
// 用法：npm run ci:status            打印最近 runs + 最新一次的异常步骤
//       npm run ci:status -- --strict  最新一次非 success 则退出码 1（仍在跑则 2）
// 依赖：GitHub 公共 REST（未认证即可读公共仓库）；私有仓库或限流时设 GITHUB_TOKEN。
// 判定与请求头都在 tools/lib/ci-status.mjs，CLI 只负责取数与打印（便于单测覆盖判定分支）。
import { API, authHeaders, collectStatus, exitCodeFor, formatReport } from "./lib/ci-status.mjs";

const REPO = process.env.GITHUB_REPO || "sutchan/Agent-Skills-Hub";
const STRICT = process.argv.includes("--strict");

/**
 * 读 JSON（10s 超时；非 2xx 抛出带状态码的错误）
 * @param {string} url
 * @returns {Promise<any>}
 */
async function getJson(url) {
  const res = await fetch(url, { headers: authHeaders(), signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} — ${url}`);
  return res.json();
}

const { runs, failures } = await collectStatus({ repo: REPO, getJson });
console.log(formatReport(runs, failures));
if (STRICT) process.exit(exitCodeFor(runs[0]));
