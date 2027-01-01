// server/blob-store.js — 投票/收藏数据的统一存储层（Vercel Blob / 本地文件）
//
// 环境判定：
//   - 生产（VERCEL=1）或显式 USE_BLOB=1，且 BLOB_READ_WRITE_TOKEN 为真实 token → 读写 Vercel Blob
//   - 否则回退本地 data/kv-store.json（保持开发 / e2e 既有行为，无需 token 即可运行）
//
// 数据模型：单个私有 blob `kv-store.json` 保存 { votes, favorites } 全量状态。
// 注意：Vercel Blob 不提供原子自增，采用「读-改-写」，高并发下以最后一次写入为准；
//       本项目为展示型投票/收藏，可接受该最终一致性取舍。
import { readJsonFile, writeJsonAtomic } from './fs-util.js';
import { STORE_FILE } from './config.js';

const BLOB_PATH = 'kv-store.json';
const PLACEHOLDER = /^(your|replace|changeme|xxx|<)/i;

// v1.21.49：token 改为调用时读取（此前在模块加载时固化，测试与热更新场景无法切换）。
function blobToken() {
  const raw = process.env.BLOB_READ_WRITE_TOKEN || '';
  if (!raw || PLACEHOLDER.test(raw) || raw.length < 20) return null;
  return raw;
}

/** 是否启用 Vercel Blob（生产或显式开启，且 token 有效） */
export function isBlobEnabled() {
  return Boolean(blobToken()) && (process.env.VERCEL === '1' || process.env.USE_BLOB === '1');
}

/** 生产环境缺少有效 token 时禁止写入只读文件系统，返回可读原因（正常返回 null） */
export function writableStoreIssue() {
  return process.env.VERCEL === '1' && !blobToken()
    ? 'BLOB_READ_WRITE_TOKEN 未配置或无效，生产环境写操作已停用'
    : null;
}

function emptyKv() {
  return { votes: {}, favorites: {} };
}

/**
 * 解析 @vercel/blob get() 的返回值（{ statusCode, stream, headers, blob }）为 KV 对象。
 * 注意：SDK 的 get() 结果没有 .json() 方法，必须用 Response 包装 stream 读取正文；
 * 非 200 / 空流 / 非法 JSON 一律回退空表，避免损坏对象导致接口 500。
 * @param {{ statusCode?: number, stream?: ReadableStream<Uint8Array> | null } | null} res
 */
export async function parseKvResponse(res) {
  if (!res || res.statusCode !== 200 || !res.stream) return emptyKv();
  try {
    const data = await new Response(res.stream).json();
    return data && typeof data === 'object' && !Array.isArray(data) ? data : emptyKv();
  } catch {
    return emptyKv();
  }
}

/**
 * 读取全量投票/收藏状态
 * @param {{ list?: Function, get?: Function }} [sdk] 可注入的 Blob SDK（仅单测用，生产不传）
 */
export async function loadKv(sdk = null) {
  if (!isBlobEnabled()) return readJsonFile(STORE_FILE, emptyKv());
  const { list, get } = sdk || (await import('@vercel/blob'));
  const token = blobToken();
  const { blobs } = await list({ prefix: BLOB_PATH, token });
  const hit = blobs.find((b) => b.pathname === BLOB_PATH);
  if (!hit) return emptyKv();
  // 私有对象必须显式传 access: 'private'（SDK 3.x 中 access 为必填项，缺省会直接抛 BlobError）；
  // useCache: false 绕过 CDN 缓存，确保读到最新一次 saveKv 写入的计数。
  const res = await get(hit.url, { access: 'private', token, useCache: false });
  return parseKvResponse(res);
}

/**
 * 写入全量投票/收藏状态（覆盖同一 pathname，URL 保持稳定）
 * @param {object} data
 * @param {{ put?: Function }} [sdk] 可注入的 Blob SDK（仅单测用）
 */
export async function saveKv(data, sdk = null) {
  const issue = writableStoreIssue();
  if (issue) throw Object.assign(new Error(issue), { code: 'STORE_UNAVAILABLE', status: 503 });
  if (!isBlobEnabled()) {
    writeJsonAtomic(STORE_FILE, data);
    return;
  }
  const { put } = sdk || (await import('@vercel/blob'));
  await put(BLOB_PATH, JSON.stringify(data), {
    access: 'private',
    addRandomSuffix: false,
    // SDK 3.x 默认禁止覆盖同名对象（allowOverwrite 默认 false），必须显式开启，否则第二次写入抛错
    allowOverwrite: true,
    contentType: 'application/json',
    token: blobToken(),
  });
}
