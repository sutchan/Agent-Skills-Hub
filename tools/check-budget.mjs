// tools/check-budget.mjs — 前端资源预算门禁（production-readiness §4.2）
// 校验构建产物：首页 gzip ≤200KB；外链脚本必须 async/defer（禁止阻塞第三方脚本）；
// 首屏不引入未声明的外链样式。低于/超出预算即非 0 退出，CI 下写 Step Summary。
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

/** 预算（字节，gzip 口径） */
const INDEX_GZIP_MAX = 200 * 1024;
/** 只对首屏最大产物做预算；其余资产（字体/图片）由 `out/` 增量评审 */
const INDEX_FILE = 'out/index.html';

if (!existsSync(INDEX_FILE)) {
  console.error(`✗ ${INDEX_FILE} 不存在：请先执行 npm run build`);
  process.exit(1);
}

const html = readFileSync(INDEX_FILE, 'utf8');
const gzipSize = gzipSync(html, { level: 9 }).length;

const problems = [];
if (gzipSize > INDEX_GZIP_MAX) {
  problems.push(`首页 gzip ${(gzipSize / 1024).toFixed(1)}KB 超预算 ${INDEX_GZIP_MAX / 1024}KB`);
}

// 外链脚本：必须 async 或 defer（GA 为 async），否则视为阻塞第三方脚本
const rawScripts = [...html.matchAll(/<script\b[^>]*src="https?:\/\/[^"]+"[^>]*>/gi)].map((m) => m[0]);
const blocking = rawScripts.filter((tag) => !/\b(async|defer)\b/i.test(tag));
if (blocking.length) {
  problems.push(`存在阻塞型外链脚本 ${blocking.length} 个：${blocking.map((t) => t.slice(0, 60)).join(' | ')}`);
}

// 外链样式：首屏不允许阻塞渲染的第三方 CSS
const externalCss = [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="https?:\/\/[^"]+"/gi)].map((m) => m[0]);
if (externalCss.length) {
  problems.push(`存在外链阻塞样式 ${externalCss.length} 个`);
}

const summary = [
  '### 资源预算',
  '',
  '| 项 | 实测 | 预算 | 结果 |',
  '|---|---|---|---|',
  `| 首页 gzip | ${(gzipSize / 1024).toFixed(1)}KB | ≤${INDEX_GZIP_MAX / 1024}KB | ${gzipSize <= INDEX_GZIP_MAX ? '✅' : '❌'} |`,
  `| 外链脚本 | ${rawScripts.length} 个（阻塞 ${blocking.length}） | 全部 async/defer | ${blocking.length === 0 ? '✅' : '❌'} |`,
  `| 外链阻塞样式 | ${externalCss.length} 个 | 0 | ${externalCss.length === 0 ? '✅' : '❌'} |`,
].join('\n');

console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n');

if (problems.length) {
  problems.forEach((p) => console.error(`✗ ${p}`));
  process.exit(1);
}
console.log('✓ 资源预算通过');
