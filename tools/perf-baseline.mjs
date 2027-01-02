// tools/perf-baseline.mjs — 性能基线采集（production-readiness §4.1 / §4.3）
// 本地起服务 → Chromium 采 FCP / LCP / CLS（移动端视口 + 4G 限速近似）→ 串行压 20 次
// `/api/votes` 得 p50/p95。默认只输出 Markdown 表（基线会随机器波动）。
// 加 `--gate`（或 `PERF_GATE=1`）则在超出阈值时非零退出，供 CI 作为性能门禁用（v1.21.32）。
import { spawn } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const PORT = Number(process.env.PERF_PORT || 3174);
const BASE = `http://127.0.0.1:${PORT}`;
const RUNS = 3;
const API_SAMPLES = 20;
const GATE = process.argv.includes('--gate') || process.env.PERF_GATE === '1';
// 阈值：与 production-readiness §4.1 / §4.3 一致，可用环境变量在 CI 侧微调
const LIMITS = {
  fcp: Number(process.env.PERF_MAX_FCP_MS || 1500),
  lcp: Number(process.env.PERF_MAX_LCP_MS || 2500),
  cls: Number(process.env.PERF_MAX_CLS || 0.1),
  p95: Number(process.env.PERF_MAX_P95_MS || 300),
};

const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForServer() {
  for (let i = 0; i < 30; i += 1) {
    try {
      const res = await fetch(`${BASE}/api/votes`);
      if (res.ok) return;
    } catch {
      /* 未就绪 */
    }
    await wait(300);
  }
  throw new Error('本地服务未就绪');
}

async function collectPageMetrics(browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
  });
  const page = await context.newPage();
  await page.addInitScript(() => {
    const perf = /** @type {any} */ (window);
    perf.__perf = { lcp: 0, cls: 0 };
    new PerformanceObserver((list) => {
      const entries = list.getEntries();
      perf.__perf.lcp = entries[entries.length - 1].startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const shift = /** @type {any} */ (entry);
        if (!shift.hadRecentInput) perf.__perf.cls += shift.value;
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
  // 4G 近似：下行 1.6Mbps / 上行 750kbps / RTT 150ms
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForSelector('#grid .card', { timeout: 30000 });
  await wait(1200); // 让 LCP/CLS 观察器收尾
  const metrics = await page.evaluate(() => {
    const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0;
    const perf = /** @type {any} */ (window).__perf;
    return { fcp, lcp: perf.lcp, cls: perf.cls };
  });
  await context.close();
  return metrics;
}

async function apiLatency() {
  const samples = [];
  for (let i = 0; i < API_SAMPLES; i += 1) {
    const t0 = performance.now();
    const res = await fetch(`${BASE}/api/votes`);
    await res.json();
    samples.push(performance.now() - t0);
  }
  samples.sort((a, b) => a - b);
  const pick = (q) => samples[Math.min(samples.length - 1, Math.floor(q * samples.length))];
  return { p50: pick(0.5), p95: pick(0.95), max: samples[samples.length - 1] };
}

const median = (arr) => arr.slice().sort((a, b) => a - b)[Math.floor(arr.length / 2)];

try {
  await waitForServer();
  const browser = await chromium.launch();
  const runs = [];
  for (let i = 0; i < RUNS; i += 1) runs.push(await collectPageMetrics(browser));
  await browser.close();
  const api = await apiLatency();

  const fcp = median(runs.map((r) => r.fcp));
  const lcp = median(runs.map((r) => r.lcp));
  const cls = median(runs.map((r) => r.cls));

  console.log('### 性能基线（本地 Chromium，移动端视口 + 4G 近似）\n');
  console.log('| 指标 | 实测（3 次中位数） | 建议基线 |');
  console.log('|---|---|---|');
  console.log(`| FCP | ${(fcp / 1000).toFixed(2)}s | ≤1.5s |`);
  console.log(`| LCP | ${(lcp / 1000).toFixed(2)}s | ≤2.5s |`);
  console.log(`| CLS | ${cls.toFixed(3)} | ≤0.1 |`);
  console.log(`| API \`/api/votes\` p50 | ${api.p50.toFixed(0)}ms | — |`);
  console.log(`| API \`/api/votes\` p95 | ${api.p95.toFixed(0)}ms | ≤300ms |`);
  console.log(`| API \`/api/votes\` max | ${api.max.toFixed(0)}ms | — |`);

  // 门禁：只判 4 项硬阈值，超出即失败（写 Step Summary 便于 CI 里直接看到数字）
  const checks = [
    ['FCP', fcp, LIMITS.fcp, `${(fcp / 1000).toFixed(2)}s`],
    ['LCP', lcp, LIMITS.lcp, `${(lcp / 1000).toFixed(2)}s`],
    ['CLS', cls, LIMITS.cls, cls.toFixed(3)],
    ['API p95', api.p95, LIMITS.p95, `${api.p95.toFixed(0)}ms`],
  ];
  const failed = checks.filter(([, actual, limit]) => actual > limit);
  const lines = [
    '### 性能门禁',
    '',
    '| 指标 | 实测 | 阈值 | 结论 |',
    '|---|---|---|---|',
    ...checks.map(([name, actual, limit, shown]) => `| ${name} | ${shown} | ≤${limit} | ${actual > limit ? '❌' : '✅'} |`),
  ];
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
  if (GATE && failed.length) {
    for (const [name, actual, limit, shown] of failed) {
      console.error(`::error::性能门禁未通过：${name} 实测 ${shown} 超过阈值 ${limit}`);
    }
    process.exitCode = 1;
  } else if (GATE) {
    console.log('\n✓ 性能门禁通过（FCP/LCP/CLS/API p95 均在阈值内）');
  }
} finally {
  server.kill();
}
