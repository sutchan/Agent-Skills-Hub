// server/client-ip.js — 限流专用的可信客户端 IP 解析
//
// 安全约定：x-forwarded-for 首段由客户端任意伪造，绝不可用于限流桶键；
// 只采信平台注入且客户端不可覆盖的头（Vercel: x-real-ip / x-vercel-forwarded-for，
// EdgeOne: 规则引擎配置的 eo-client-ip），且必须带平台环境标识才启用。
// 所有候选 IP 均经 node:net 的 isIP 校验，非法值一律回退到直连 socket 地址。
import { isIP } from 'node:net';

// 平台注入头，按优先级排列；均不含客户端可伪造的 x-forwarded-for。
// 与 edge-worker.js 的直连头优先级保持一致：EdgeOne 优先平台配置的 eo-client-ip，
// 防止平台未覆盖客户端自带的 x-real-ip 时伪造绕过限流；Vercel 则优先 x-real-ip。
const VERCEL_HEADERS = ['x-real-ip', 'x-vercel-forwarded-for'];
const EDGEONE_HEADERS = ['eo-client-ip', 'x-real-ip'];

/** 按当前部署环境取平台可信头顺序（调用时读取 env，便于环境切换与单测） */
function platformHeaders() {
  return process.env.EDGEONE === '1' ? EDGEONE_HEADERS : VERCEL_HEADERS;
}

/**
 * 归一化单个 IP：只取逗号分隔列表首段，校验合法性并统一 IPv4-mapped IPv6。
 * @param {unknown} value 原始头值
 * @returns {string} 合法 IP，非法时返回空串
 */
export function normalizeIp(value) {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== 'string') return '';
  const first = raw.split(',')[0].trim();
  const version = isIP(first);
  if (!version) return '';
  if (version === 6 && first.toLowerCase().startsWith('::ffff:')) {
    const mapped = first.slice(7);
    if (isIP(mapped) === 4) return mapped;
  }
  return first;
}

/**
 * 是否处于平台会覆盖客户端 IP 头的运行环境。
 * 本地裸跑时返回 false，避免客户端自行设置 x-real-ip 绕过限流。
 * @returns {boolean}
 */
export function platformIpTrusted() {
  return process.env.VERCEL === '1'
    || process.env.VERCEL_ENV === 'production'
    || process.env.VERCEL_ENV === 'preview'
    || process.env.EDGEONE === '1';
}

/**
 * 解析可信客户端 IP：平台头（仅可信环境）→ 直连 socket → 'unknown'。
 * @param {Record<string, unknown>} [headers] 请求头（小写键）
 * @param {{ remoteAddress?: string } | null} [socket] 直连 socket
 * @param {{ trustPlatformHeaders?: boolean }} [options] 是否信任平台注入头
 * @returns {string} 合法 IP 或 'unknown'
 */
export function resolveClientIp(headers = {}, socket = null, { trustPlatformHeaders = false } = {}) {
  if (trustPlatformHeaders) {
    for (const key of platformHeaders()) {
      const ip = normalizeIp(headers?.[key]);
      if (ip) return ip;
    }
  }
  return normalizeIp(socket?.remoteAddress) || 'unknown';
}
