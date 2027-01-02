// tools/alert-logs.mjs — 生产日志阈值告警（production-readiness §5.3 本地可落地部分）
// 用法：
//   node tools/alert-logs.mjs <NDJSON 日志文件>            # 只判定，打印结论（越阈值退出码 1）
//   ALERT_WEBHOOK_URL=... node tools/alert-logs.mjs <文件>  # 越阈值时同时推送告警
// 阈值可用 LOG_MAX_ERROR_RATE / LOG_MAX_SERVER_ERRORS / LOG_MAX_RATE_LIMITED / LOG_MAX_P95_MS 覆盖。
// 说明：生产日志由平台保留 30 天（§5.2），本工具吃「从平台导出的 NDJSON」，不主动拉取日志。
import { readFileSync } from 'node:fs';
import { parseLines, summarize } from './lib/log-stats.mjs';
import { detect, buildWebhookPayload, sendAlert } from './lib/log-alert.mjs';

const args = process.argv.slice(2);
const fileArg = args.find((a) => !a.startsWith('--')) || process.env.LOG_FILE || '';
const NO_NOTIFY = args.includes('--no-notify');

if (!fileArg) {
  console.error('用法：node tools/alert-logs.mjs <NDJSON 日志文件> [--no-notify]');
  process.exit(2);
}

let text = '';
try {
  text = readFileSync(fileArg, 'utf8');
} catch (err) {
  console.error(`无法读取日志文件 ${fileArg}：${err.message}`);
  process.exit(2);
}

const stats = summarize(parseLines(text));
const thresholds = {
  errorRate: Number(process.env.LOG_MAX_ERROR_RATE || 0.01),
  serverErrors: Number(process.env.LOG_MAX_SERVER_ERRORS || 5),
  rateLimited: Number(process.env.LOG_MAX_RATE_LIMITED || 50),
  latencyP95: Number(process.env.LOG_MAX_P95_MS || 300),
};
const result = detect(stats, thresholds);

console.log(`日志：${fileArg}　记录 ${stats.total}　请求 ${stats.requests}　5xx ${stats.serverErrors}　429 ${stats.rateLimited}　p95 ${stats.latencyP95}ms`);
if (!result.tripped) {
  console.log('✓ 未越阈值，无需告警');
  process.exit(0);
}

for (const a of result.alerts) console.log(`⚠️ ${a.message}`);

const url = process.env.ALERT_WEBHOOK_URL || '';
if (NO_NOTIFY || !url) {
  console.log(url ? '已按 --no-notify 跳过推送' : '未配置 ALERT_WEBHOOK_URL，仅输出结论');
  process.exit(1);
}

const payload = buildWebhookPayload(url, result, stats);
const sent = await sendAlert(url, payload);
console.log(sent.ok ? `✓ 已推送（${payload.channel}，HTTP ${sent.status}）` : `⚠️ 推送失败（${payload.channel}，HTTP ${sent.status}）`);
process.exit(1);
