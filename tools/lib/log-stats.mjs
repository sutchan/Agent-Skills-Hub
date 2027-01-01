// tools/lib/log-stats.mjs — 结构化日志聚合（production-readiness §4.3 / §5.2 的本地可落地部分）
// 输入：`server/log.js` 输出的单行 JSON（NDJSON）。输出：5xx 比率、429 计数、p50/p95、热门事件与路径。
// 纯函数，无 IO，便于单测；CLI 见 tools/report-logs.mjs。

/** 解析 NDJSON 文本，丢弃坏行（日志是稀疏输入，不能因一行损坏而整段失败） */
export function parseLines(text) {
  const out = [];
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    try {
      const obj = JSON.parse(line);
      if (obj && typeof obj === 'object') out.push(obj);
    } catch {
      /* 忽略截断/损坏行 */
    }
  }
  return out;
}

const percentile = (sorted, q) => {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
};

/**
 * 聚合日志记录。
 * @param {Array<Record<string, any>>} records
 * @returns {{
 *   total: number, byLevel: Record<string, number>, statusCounts: Record<string, number>,
 *   requests: number, serverErrors: number, errorRate: number, rateLimited: number,
 *   latencyP50: number, latencyP95: number, topEvents: Array<[string, number]>,
 *   topPaths: Array<[string, number]>, sampleRequestIds: string[]
 * }}
 */
export function summarize(records = []) {
  /** @type {Record<string, number>} */
  const byLevel = {};
  /** @type {Record<string, number>} */
  const statusCounts = {};
  const eventCounts = new Map();
  const pathCounts = new Map();
  const latencies = [];
  const samples = [];
  let requests = 0;
  let serverErrors = 0;
  let rateLimited = 0;

  for (const rec of records) {
    const level = String(rec.level || 'unknown');
    byLevel[level] = (byLevel[level] || 0) + 1;
    const event = String(rec.event || 'unknown');
    eventCounts.set(event, (eventCounts.get(event) || 0) + 1);

    if (event === 'http.request') {
      requests += 1;
      const status = Number(rec.status) || 0;
      const bucket = `${Math.floor(status / 100)}xx`;
      statusCounts[bucket] = (statusCounts[bucket] || 0) + 1;
      // 429 是预期行为，不计入错误率（production-readiness §4.3）
      if (status === 429) rateLimited += 1;
      else if (status >= 500) serverErrors += 1;
      if (typeof rec.durationMs === 'number') latencies.push(rec.durationMs);
      if (rec.path) pathCounts.set(String(rec.path), (pathCounts.get(String(rec.path)) || 0) + 1);
    }

    // 采样失败请求的 requestId，便于到平台日志里按 id 追一条链路
    if (rec.requestId && (Number(rec.status) >= 500 || level === 'error')) {
      const id = String(rec.requestId);
      if (!samples.includes(id) && samples.length < 10) samples.push(id);
    }
  }

  latencies.sort((a, b) => a - b);
  const counted = requests - rateLimited; // 错误率分母：排除被限流的预期请求
  return {
    total: records.length,
    byLevel,
    statusCounts,
    requests,
    serverErrors,
    errorRate: counted > 0 ? serverErrors / counted : 0,
    rateLimited,
    latencyP50: Math.round(percentile(latencies, 0.5)),
    latencyP95: Math.round(percentile(latencies, 0.95)),
    topEvents: [...eventCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
    topPaths: [...pathCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
    sampleRequestIds: samples,
  };
}
