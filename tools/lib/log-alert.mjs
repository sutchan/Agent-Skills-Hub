// tools/lib/log-alert.mjs — 日志阈值判定与告警推送（production-readiness §5.3 的本地可落地部分）
// 输入：`tools/lib/log-stats.mjs` 的 summarize 结果；输出：是否越阈值 + 各通道的 webhook 载荷。
// 纯函数，无 IO；CLI 见 tools/alert-logs.mjs。
// 说明：生产日志无法由本仓库主动拉取（平台侧权限），故这里是「导出日志 → 判定 → 推送」的一段，
//      与 CI 的失败告警共用 `ALERT_WEBHOOK_URL` 通道，避免再引入第二套通知配置。

/** 默认阈值：5xx 比率 1%、5xx 绝对数 5、429 绝对数 50、p95 300ms（与 report-logs 的默认值一致） */
export const DEFAULT_THRESHOLDS = {
  errorRate: 0.01,
  serverErrors: 5,
  rateLimited: 50,
  latencyP95: 300,
};

/**
 * 按阈值判定是否需要告警。
 * @param {{ errorRate: number, serverErrors: number, rateLimited: number, latencyP95: number }} stats
 * @param {Partial<typeof DEFAULT_THRESHOLDS>} [thresholds]
 * @returns {{ tripped: boolean, alerts: Array<{ metric: string, value: number, threshold: number, message: string }> }}
 */
export function detect(stats, thresholds = {}) {
  const t = { ...DEFAULT_THRESHOLDS, ...thresholds };
  const alerts = [];
  const push = (metric, value, threshold, message) => {
    if (value > threshold) alerts.push({ metric, value, threshold, message });
  };

  push('5xx 比率', stats.errorRate, t.errorRate, `5xx 比率 ${(stats.errorRate * 100).toFixed(2)}% > ${(t.errorRate * 100).toFixed(2)}%`);
  push('5xx 次数', stats.serverErrors, t.serverErrors, `5xx 次数 ${stats.serverErrors} > ${t.serverErrors}`);
  push('429 次数', stats.rateLimited, t.rateLimited, `429 次数 ${stats.rateLimited} > ${t.rateLimited}（限流激增，核对客户端或额度）`);
  push('p95', stats.latencyP95, t.latencyP95, `p95 ${stats.latencyP95}ms > ${t.latencyP95}ms`);

  return { tripped: alerts.length > 0, alerts };
}

/**
 * 按 webhook host 归类通道：Slack / 飞书 / 企业微信 / 通用。
 * @param {string} url
 * @returns {'slack' | 'feishu' | 'wecom' | 'generic'}
 */
export function classifyHost(url) {
  const host = (() => {
    try {
      return new URL(url).host.toLowerCase();
    } catch {
      return '';
    }
  })();
  if (host.includes('slack.com') || host.includes('hooks.slack')) return 'slack';
  if (host.includes('feishu') || host.includes('larksuite')) return 'feishu';
  if (host.includes('weixin') || host.includes('qyapi')) return 'wecom';
  return 'generic';
}

/**
 * 构造 webhook 载荷：只放指标与采样 requestId，不带日志原文（避免把 PII 推给第三方通道）。
 * @param {string} url
 * @param {{ alerts: Array<{ metric: string, value: number, threshold: number, message: string }> }} result
 * @param {Record<string, any>} stats
 * @returns {{ channel: string, body: Record<string, unknown> }}
 */
export function buildWebhookPayload(url, result, stats) {
  const channel = classifyHost(url);
  const head = `[Agent Skills Hub] 生产日志阈值告警（${result.alerts.length} 项）`;
  const lines = [
    head,
    ...result.alerts.map((a) => `· ${a.message}`),
    `请求 ${stats.requests} 次；5xx ${stats.serverErrors}；429 ${stats.rateLimited}；p95 ${stats.latencyP95}ms`,
  ];
  if (Array.isArray(stats.sampleRequestIds) && stats.sampleRequestIds.length) {
    lines.push(`采样 requestId：${stats.sampleRequestIds.join(', ')}`);
  }
  const text = lines.join('\n');

  if (channel === 'slack') return { channel, body: { text } };
  if (channel === 'feishu') return { channel, body: { msg_type: 'text', content: { text } } };
  if (channel === 'wecom') return { channel, body: { msgtype: 'text', text: { content: text } } };
  return {
    channel,
    body: {
      text,
      alerts: result.alerts.map((a) => ({ metric: a.metric, value: a.value, threshold: a.threshold })),
      stats: {
        requests: stats.requests,
        serverErrors: stats.serverErrors,
        rateLimited: stats.rateLimited,
        latencyP95: stats.latencyP95,
        sampleRequestIds: stats.sampleRequestIds || [],
      },
    },
  };
}

/**
 * 推送告警：`fetch` 可注入，便于单测（不真的打网络）。
 * @param {string} url
 * @param {{ channel: string, body: Record<string, unknown> }} payload
 * @param {{ fetchImpl?: (url: string, init: any) => Promise<{ ok: boolean, status: number }>, timeoutMs?: number }} [options]
 * @returns {Promise<{ ok: boolean, status: number }>}
 */
export async function sendAlert(url, payload, options = {}) {
  const { fetchImpl = fetch, timeoutMs = 5000 } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload.body),
      signal: controller.signal,
    });
    return { ok: Boolean(res.ok), status: Number(res.status) || 0 };
  } catch {
    return { ok: false, status: 0 };
  } finally {
    clearTimeout(timer);
  }
}
