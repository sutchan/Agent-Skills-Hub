// tools/lib/ci-status.test.mjs — 回归防护：云端 CI 回看的判定口径不得漂移。
// 背景：本地门禁全绿 ≠ GitHub Actions 绿；此前每轮推送后只能靠网页肉眼看。
// 运行：npm test
import { test } from "node:test";
import assert from "node:assert/strict";

const { summarizeRun, failingSteps, exitCodeFor, formatReport, collectStatus, authHeaders, API } = await import("./ci-status.mjs");

test("summarizeRun：截短 sha、null conclusion 归一为空串、保留 id", () => {
  const s = summarizeRun({
    id: 53276604510,
    name: "CI/CD",
    head_sha: "a319cdd8f00db00b",
    status: "in_progress",
    conclusion: null,
    created_at: "2027-01-02T09:10:38Z",
    html_url: "https://github.com/o/r/actions/runs/53276604510",
  });
  assert.equal(s.sha, "a319cdd8");
  assert.equal(s.conclusion, "");
  assert.equal(s.id, 53276604510);
  assert.equal(exitCodeFor(s), 2, "仍在跑应为 2（未知），不能当绿");
});

test("failingSteps：区分 skipped 与 failure，作业整体失败也要列", () => {
  const payload = {
    jobs: [
      {
        name: "校验",
        conclusion: "success",
        steps: [{ name: "a", conclusion: "success" }, { name: "b", conclusion: "skipped" }],
      },
      {
        name: "部署（Vercel）",
        conclusion: "failure",
        steps: [
          { name: "记录基线", conclusion: "skipped" },
          { name: "生产环境缺少部署密钥则硬失败", conclusion: "failure" },
        ],
      },
    ],
  };
  const out = failingSteps(payload);
  assert.deepEqual(out, [
    { job: "部署（Vercel）", step: "(作业整体)", conclusion: "failure" },
    { job: "部署（Vercel）", step: "生产环境缺少部署密钥则硬失败", conclusion: "failure" },
  ]);
});

test("exitCodeFor：success=0 / failure=1 / 未知=2", () => {
  assert.equal(exitCodeFor({ conclusion: "success" }), 0);
  assert.equal(exitCodeFor({ conclusion: "failure" }), 1);
  assert.equal(exitCodeFor({ conclusion: "cancelled" }), 1);
  assert.equal(exitCodeFor({ conclusion: "" }), 2);
  assert.equal(exitCodeFor(undefined), 2);
});

test("formatReport：空列表给可读提示，失败时列出异常步骤", () => {
  assert.match(formatReport([]), /未查到任何 workflow run/);
  const text = formatReport(
    [
      { name: "CI/CD", sha: "a319cdd8", status: "completed", conclusion: "failure", createdAt: "t0", url: "u0" },
      { name: "CI/CD", sha: "340150cb", status: "completed", conclusion: "failure", createdAt: "t1", url: "u1" },
    ],
    [{ job: "部署（Vercel）", step: "x", conclusion: "failure" }]
  );
  assert.match(text, /最新运行：CI\/CD a319cdd8 → failure/);
  assert.match(text, /- \[failure\] 部署（Vercel） \/ x/);
  assert.match(text, /更早运行：\n- 340150cb failure t1/);
});

test("collectStatus：只拉一次 runs，success 不再拉 jobs", async () => {
  const calls = [];
  const getJson = async (url) => {
    calls.push(url);
    return { workflow_runs: [{ id: 7, name: "CI/CD", head_sha: "abcdef1234", status: "completed", conclusion: "success", created_at: "t", html_url: "u" }] };
  };
  const { runs, failures } = await collectStatus({ repo: "o/r", getJson });
  assert.equal(runs.length, 1);
  assert.equal(runs[0].sha, "abcdef12");
  assert.deepEqual(failures, []);
  assert.equal(calls.length, 1, "success 时不应再请求 /jobs");
  assert.match(calls[0], /\/repos\/o\/r\/actions\/runs\?per_page=5$/);
});

test("collectStatus：failure 时按 id 拉 jobs 并回传异常步骤", async () => {
  const calls = [];
  const getJson = async (url) => {
    calls.push(url);
    if (url.includes("/jobs")) {
      return { jobs: [{ name: "部署（Vercel）", conclusion: "failure", steps: [{ name: "x", conclusion: "failure" }] }] };
    }
    return { workflow_runs: [{ id: 42, name: "CI/CD", head_sha: "a319cdd8ff", status: "completed", conclusion: "failure", created_at: "t", html_url: "u" }] };
  };
  const { failures } = await collectStatus({ repo: "o/r", getJson });
  assert.match(calls[1], /\/actions\/runs\/42\/jobs$/);
  assert.deepEqual(failures[0], { job: "部署（Vercel）", step: "(作业整体)", conclusion: "failure" });
});

test("collectStatus：仍在跑（conclusion 空）不拉 jobs，runs 为空也不报错", async () => {
  const calls = [];
  const running = await collectStatus({
    repo: "o/r",
    getJson: async (url) => {
      calls.push(url);
      return { workflow_runs: [{ id: 9, name: "CI/CD", head_sha: "abc", status: "in_progress", conclusion: null, created_at: "t", html_url: "u" }] };
    },
  });
  assert.deepEqual(running.failures, []);
  assert.equal(calls.length, 1);
  const empty = await collectStatus({ repo: "o/r", getJson: async () => ({ workflow_runs: [] }) });
  assert.deepEqual(empty.runs, []);
  assert.deepEqual(empty.failures, []);
});

test("authHeaders：无 token 不带 Authorization，有 token 才带", () => {
  assert.equal(authHeaders({}).Authorization, undefined);
  assert.equal(authHeaders({ GITHUB_TOKEN: "t0ken" }).Authorization, "Bearer t0ken");
  assert.equal(authHeaders({}).Accept, "application/vnd.github+json");
});
