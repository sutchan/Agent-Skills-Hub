// tools/check-production.mjs — 生产可达性与接口语义复测（tasks #2 第 ③ 步 / production-readiness §4.4 §6.2）
// 用法：
//   node tools/check-production.mjs                                   # 默认目标 skills.ewuse.com
//   node tools/check-production.mjs --base https://xxx.vercel.app     # 指定部署地址
//   node tools/check-production.mjs --dns-only                        # 只查解析
//   node tools/check-production.mjs --expect-version 1.21.45          # 校验线上版本与仓库/指定版本一致（发布漂移）
//   node tools/check-production.mjs --local                           # 离线自检 out/ 产物是否齐备且版本一致（不触网）
// 退出码：0 全通过；1 有失败；2 参数/目标缺失。只做只读探测，不写生产数据。
import { resolve4, resolveCname } from 'node:dns/promises';
import { appendFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareVersion, checkArtifacts, repoVersion } from './lib/release-probe.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const valueOf = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : '';
};
const HOST = (valueOf('--base') || process.env.PRODUCTION_URL || 'https://skills.ewuse.com').replace(/\/$/, '');
const DNS_ONLY = args.includes('--dns-only');
const LOCAL = args.includes('--local');
const EXPECT_VERSION = valueOf('--expect-version') || '';
const TIMEOUT = Number(process.env.PROBE_TIMEOUT_MS || 10000);
const rows = [];
let failed = 0;

const hostname = (() => {
  try {
    return new URL(HOST).hostname;
  } catch {
    return '';
  }
})();

function record(name, expected, actual, ok) {
  if (!ok) failed += 1;
  rows.push(`| \`${name}\` | ${expected} | ${actual} | ${ok ? '✅' : '❌'} |`);
}

// 1) DNS：解析结果决定后面所有探测是否有意义
async function checkDns() {
  const withTimeout = (p) => Promise.race([p, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 4000))]);
  try {
    const [a, cname] = await Promise.allSettled([withTimeout(resolve4(hostname)), withTimeout(resolveCname(hostname))]);
    const ips = a.status === 'fulfilled' ? a.value : [];
    const cnames = cname.status === 'fulfilled' ? cname.value : [];
    const detail = [ips.length ? `A: ${ips.join(', ')}` : '', cnames.length ? `CNAME: ${cnames.join(', ')}` : ''].filter(Boolean).join('；');
    record(`${hostname} 解析`, '至少一条 A/CNAME', detail || '无记录（NXDOMAIN 或未配置）', ips.length + cnames.length > 0);
    return ips.length + cnames.length > 0;
  } catch (err) {
    record(`${hostname} 解析`, '至少一条 A/CNAME', String(err.message), false);
    return false;
  }
}

// 2) HTTP：与部署后健康检查同口径，另加接口语义（400 校验）
async function probe(path, method, expected) {
  const target = HOST + path;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);
  try {
    const res = await fetch(target, {
      method,
      signal: controller.signal,
      headers: method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
      body: method === 'POST' ? JSON.stringify({ name: 'bad name!!' }) : undefined,
    });
    record(`${method} ${path}`, String(expected), String(res.status), res.status === expected);
  } catch (err) {
    record(`${method} ${path}`, String(expected), `请求失败（${err.name === 'AbortError' ? '超时' : err.message}）`, false);
  } finally {
    clearTimeout(timer);
  }
}

// 3) 版本一致性：线上 HTML 的 app-version 必须与仓库（或用 --expect-version 指定的）版本一致，
//    用于识别「部署成功但产物是旧版」这类静默漂移。
async function checkVersion() {
  const want = EXPECT_VERSION || repoVersion(root);
  if (!want) {
    record('线上版本一致性', '仓库 package.json 版本', '未读到仓库版本', false);
    return;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);
  try {
    const res = await fetch(HOST + '/', { signal: controller.signal });
    const html = await res.text();
    const verdict = compareVersion(html, want);
    record('线上版本一致性', want, verdict.actual || '(缺失)', verdict.ok);
  } catch (err) {
    record('线上版本一致性', want, `请求失败（${err.name === 'AbortError' ? '超时' : err.message}）`, false);
  } finally {
    clearTimeout(timer);
  }
}

if (LOCAL) {
  // 离线自检：CI 的 build 之后即可跑，用来在上线前确认产物齐备且版本已刷新
  const result = checkArtifacts(root);
  for (const f of result.files) record(`产物 ${f.file}`, '存在', f.ok ? '存在' : '缺失', f.ok);
  record('产物版本', result.version.expected || 'package.json', result.version.actual || '(缺失)', result.version.ok);
  const table = ['| 检查 | 期望 | 实际 | 结论 |', '|---|---|---|---|', ...rows].join('\n');
  console.log(`离线产物自检（${root}）\n\n${table}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, '### 离线产物自检\n\n' + table + '\n');
  if (failed) {
    console.error(`\n✗ 离线自检未通过：${failed} 项失败`);
    process.exitCode = 1;
  } else {
    console.log('\n✓ 离线自检通过');
  }
  process.exit(process.exitCode || 0);
}

if (!hostname) {
  console.error('目标地址非法：请传 --base https://host');
  process.exit(2);
}

console.log(`目标：${HOST}\n`);
const dnsOk = await checkDns();
if (!DNS_ONLY && dnsOk) {
  await probe('/', 'GET', 200);
  await probe('/llms.txt', 'GET', 200);
  await probe('/data/skills-data.json', 'GET', 200);
  await probe('/api/votes', 'OPTIONS', 204);
  await probe('/api/favorites', 'OPTIONS', 204);
  await probe('/api/votes', 'GET', 200);
  await probe('/api/favorites', 'GET', 200);
  // 名称非法必须 400（契约：Invalid or missing skill name），验证写接口真的走到校验
  await probe('/api/votes', 'POST', 400);
  await checkVersion();
}

const table = ['| 检查 | 期望 | 实际 | 结论 |', '|---|---|---|---|', ...rows].join('\n');
console.log(table);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, '### 生产复测\n\n' + table + '\n');
if (!dnsOk) console.log('\n解析缺失：先在 DNS 服务商为域名添加指向 Vercel 的记录（见 docs/tasks.md #2）。');
if (failed) {
  console.error(`\n✗ 生产复测未通过：${failed} 项失败`);
  process.exitCode = 1;
} else {
  console.log('\n✓ 生产复测通过');
}
