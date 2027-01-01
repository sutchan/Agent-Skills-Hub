// server/ratelimit.js
// 按 IP 限流：内存计数 + 周期落盘持久化（重启或共享卷部署下可延续计数窗口）。
import { RATELIMIT_FILE } from './config.js';
import { readJsonFile, writeJsonAtomic } from './fs-util.js';
import { resolveClientIp, platformIpTrusted } from './client-ip.js';
import { logEvent, errorFields } from './log.js';
import { rateLimitedBody, RATE_LIMITED_RETRY_AFTER } from './api-contract.js';

const WINDOW_MS = 60_000; // 计数窗口：1 分钟
const MAX_REQUESTS = 120; // 每 IP 每窗口上限
const MAX_RATELIMIT_ENTRIES = 50_000; // 限流表条目上限：防止伪造 XFF 或海量唯一 IP 导致内存/磁盘无限膨胀

/** IP → { start, count }；启动时从磁盘恢复上次采样值 */
const stored = readJsonFile(RATELIMIT_FILE, []);
export const rateLimitMap = new Map(Array.isArray(stored) ? stored : []);

/** 清理已过期窗口：超出一个窗口的计数已无意义，可安全删除 */
function sweepExpiredEntries() {
  const now = Date.now();
  for (const [ip, record] of rateLimitMap) {
    if (now - record.start > WINDOW_MS) rateLimitMap.delete(ip);
  }
}

// 周期清理过期条目，避免 rateLimitMap 随唯一 IP 数量持续增长（内存 + ratelimit.json 膨胀）；
// unref 确保该定时器不阻塞进程退出
setInterval(sweepExpiredEntries, WINDOW_MS).unref();

let ratelimitSaveTimer = null;
let lastSweepAt = Date.now();

/** 1s 节流落盘：已有待写入任务时直接返回，避免持续流量把定时器无限后推导致计数永不持久化 */
function saveRatelimitAtomic() {
  if (ratelimitSaveTimer) return;
  ratelimitSaveTimer = setTimeout(() => {
    ratelimitSaveTimer = null;
    try {
      writeJsonAtomic(RATELIMIT_FILE, [...rateLimitMap], 0);
    } catch (e) {
      logEvent('warn', 'ratelimit.save_failed', errorFields(e));
    }
  }, 1000);
}

/** 进程退出前强制落盘，避免丢失当前窗口计数 */
export function flushRatelimit() {
  try {
    writeJsonAtomic(RATELIMIT_FILE, [...rateLimitMap], 0);
  } catch (e) {
    /* 退出阶段忽略写入失败 */
  }
}

process.on('SIGINT', () => {
  flushRatelimit();
  process.exit(0);
});
process.on('SIGTERM', () => {
  flushRatelimit();
  process.exit(0);
});

/**
 * 判断是否放行：无记录或窗口已过期则重置并放行，否则累加后与上限比较。
 * @param {string} ip 客户端 IP
 * @returns {boolean} 是否放行
 */
export function checkRateLimit(ip) {
  const now = Date.now();
  // 定期清理过期 IP：原先只重置不删除，唯一 IP 数量无上界增长
  if (now - lastSweepAt >= WINDOW_MS) {
    for (const [key, rec] of rateLimitMap) {
      if (now - rec.start > WINDOW_MS) rateLimitMap.delete(key);
    }
    lastSweepAt = now;
  }
  const record = rateLimitMap.get(ip);
  if (!record || now - record.start > WINDOW_MS) {
    // 超上限时先清过期、再淘汰最旧条目（Map 迭代序 = 插入序），保证内存/磁盘有界
    if (rateLimitMap.size >= MAX_RATELIMIT_ENTRIES) {
      sweepExpiredEntries();
      if (rateLimitMap.size >= MAX_RATELIMIT_ENTRIES) {
        rateLimitMap.delete(rateLimitMap.keys().next().value);
      }
    }
    rateLimitMap.set(ip, { start: now, count: 1 });
    saveRatelimitAtomic();
    return true;
  }
  record.count++;
  saveRatelimitAtomic();
  return record.count <= MAX_REQUESTS;
}

/** express 中间件：超过配额返回 429 JSON（响应体与其余入口同源：server/api-contract.js） */
export function rateLimitMiddleware(req, res, next) {
  const ip = resolveClientIp(req.headers, req.socket, {
    trustPlatformHeaders: platformIpTrusted(),
  });
  if (!checkRateLimit(ip)) {
    res.setHeader('Retry-After', RATE_LIMITED_RETRY_AFTER);
    return res.status(429).json(rateLimitedBody());
  }
  next();
}
