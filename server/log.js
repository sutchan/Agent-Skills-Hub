// server/log.js — 结构化日志（v1.21.21）
// 单行 JSON 输出，字段固定为 time / level / event + 业务字段，便于平台日志检索与聚合。
// 安全红线：禁止写入 token / Cookie / Authorization / 密码 / secret / PII；超长值截断。
// 本地 Express 与 Vercel Serverless Functions 共用本模块（边缘函数 edge-worker.js 为单文件回退，单独保留）。
import { randomUUID } from 'node:crypto';
import { appendFileSync } from 'node:fs';

/** 命中即脱敏的字段名（大小写不敏感） */
const SENSITIVE_KEY = /token|cookie|authorization|password|passwd|secret|api[-_]?key/i;

/** 单值最大长度：日志是排查线索，不是数据仓库 */
const MAX_VALUE_LENGTH = 300;

/** 请求日志只记录 API 与错误响应，避免静态资源刷屏 */
const LOGGED_PATH_PREFIX = '/api';

/** 可选落盘路径（v1.21.34）：设置 LOG_FILE 时同一条日志追加写入 NDJSON，供 `npm run report:logs` 聚合 */
export const LOG_FILE = process.env.LOG_FILE || '';

/** 每次落盘读取当前 LOG_FILE（v1.21.43：改为调用时读取，便于测试与运行时切换） */
function sinkPath() {
  return process.env.LOG_FILE || LOG_FILE;
}

/** 同步追加一行到 LOG_FILE；落盘失败不影响请求处理，只在 stderr 提示一次 */
let sinkWarned = false;
function appendToSink(line) {
  const target = sinkPath();
  if (!target) return;
  try {
    appendFileSync(target, line + '\n', 'utf8');
  } catch (err) {
    if (sinkWarned) return;
    sinkWarned = true;
    process.stderr.write(JSON.stringify({ level: 'warn', event: 'log.sink_failed', errorMessage: String(err?.message || err) }) + '\n');
  }
}

/**
 * 脱敏 + 截断：只保留可安全落日志的字段值。
 * @param {Record<string, unknown>} fields
 * @returns {Record<string, unknown>}
 */
export function safeFields(fields = {}) {
  /** @type {Record<string, unknown>} */
  const out = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null) continue;
    if (SENSITIVE_KEY.test(key)) {
      out[key] = '[redacted]';
      continue;
    }
    if (typeof value === 'string') {
      out[key] = value.length > MAX_VALUE_LENGTH ? value.slice(0, MAX_VALUE_LENGTH) + '…' : value;
      continue;
    }
    if (typeof value === 'number' || typeof value === 'boolean') {
      out[key] = value;
      continue;
    }
    out[key] = String(value).slice(0, MAX_VALUE_LENGTH);
  }
  return out;
}

/**
 * 输出一条单行 JSON 日志。
 * @param {'info'|'warn'|'error'} level
 * @param {string} event 事件名（点分，如 `api.votes.write`）
 * @param {Record<string, unknown>} [fields]
 * @returns {string} 实际写入的日志行（便于测试与二次聚合）
 */
export function logEvent(level, event, fields = {}) {
  const line = JSON.stringify({
    time: new Date().toISOString(),
    level,
    event,
    ...safeFields(fields),
  });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
  appendToSink(line);
  return line;
}

/** 短请求 ID（16 位十六进制），用于把同一条请求的多行日志串联起来 */
export function newRequestId() {
  return randomUUID().replace(/-/g, '').slice(0, 16);
}

/**
 * 错误对象的可日志字段：只取错误类型与消息，不写堆栈到日志（堆栈由平台采集）。
 * @param {unknown} err
 */
export function errorFields(err) {
  if (err instanceof Error) {
    return { errorName: err.name, errorMessage: err.message };
  }
  return { errorMessage: String(err) };
}

/**
 * Express 请求日志中间件：注入 `req.requestId`、回写 `X-Request-Id`，
 * 响应结束时按 status 记一行（仅 API 路径或 ≥400 的响应）。
 * @returns {import('express').RequestHandler}
 */
export function requestLogger() {
  return (req, res, next) => {
    const requestId = newRequestId();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      const path = req.path || req.url || '';
      if (!path.startsWith(LOGGED_PATH_PREFIX) && res.statusCode < 400) return;
      const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
      logEvent(res.statusCode >= 500 ? 'error' : 'info', 'http.request', {
        requestId,
        method: req.method,
        path,
        status: res.statusCode,
        durationMs: Math.round(durationMs),
      });
    });
    next();
  };
}
