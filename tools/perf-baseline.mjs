// tools/perf-baseline.mjs — 性能基线采集（production-readiness §4.1 / §4.3）
// 本地起服务 → Chromium 采 FCP / LCP / CLS（移动端视口 + 4G 限速近似）→ 串行压 20 次
// `/api/votes` 得 p50/p95。输出 Markdown 表，供写入文档；不做门禁（基线会随机器波动）。
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const PORT = Number(process.env.PERF_PORT || 3174);
const BASE = `http://127.0.0.1:${PORT}`;
const RUNS = 3;
const API_SAMPLES = 20;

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
    window.__perf = { lcp: 0, cls: 0 };
    new PerformanceObserver((list) => {
      const entries = list.getEntries();
      window.__perf.lcp = entries[entries.length - 1].startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) window.__perf.cls += entry.value;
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
    return { fcp, lcp: window.__perf.lcp, cls: window.__perf.cls };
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
} finally {
  server.kill();
}
