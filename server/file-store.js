// server/file-store.js — 通用文件服务核心（Vercel Blob / 本地文件回退）
//
// 与投票/收藏（server/blob-store.js 的单对象 kv-store.json）隔离：所有用户文件
// 前缀为 FILES_PREFIX（默认 files/），避免列表/删除操作误伤状态对象。
//
// 环境行为：
//   - 生产（VERCEL=1）/ 预览（VERCEL_ENV=preview）且 token 有效 → 真实 Vercel Blob
//   - 本地无 token → 回退本地 data/uploads/ 目录（保留全部 API 语义，便于开发验证）
//
// 策略：
//   - 容量：单文件 ≤ MAX_FILE_BYTES（默认 10MB，可通过 BLOB_MAX_FILE_BYTES 调整）
//   - 类型：白名单 MIME（BLOB_ALLOWED_MIME，逗号分隔；默认覆盖图片/文本/PDF/JSON/压缩包）
//   - 访问：put 时 access = public | private（由请求或 BLOB_ACCESS 决定，默认 private）
//   - 缓存：public 对象走 Vercel CDN + 浏览器缓存（cacheControlMaxAge 默认 30 天）；
//           private 对象不缓存（Cache-Control: private, no-store），读取一律经服务端签名 URL
import fs from 'node:fs';
import path from 'node:path';
import { isBlobEnabled } from './blob-store.js';
import { ROOT_DIR } from './config.js';
import {
  FILES_PREFIX, CACHE_MAX_AGE, DEFAULT_ACCESS,
  FileStoreError, safePathname, assertUpload,
} from './file-validation.js';

export { errorResponse, FILE_STORE_CONFIG } from './file-validation.js';

const DEFAULT_LOCAL_DIR = path.join(ROOT_DIR, 'data', 'uploads');

/** 本地回退目录：默认 `data/uploads`，可用 `FILE_STORE_DIR` 覆盖（单测隔离 / 运维改盘位） */
function localDir() {
  return process.env.FILE_STORE_DIR || DEFAULT_LOCAL_DIR;
}

function localPath(fullPathname) {
  const rel = fullPathname.startsWith(FILES_PREFIX) ? fullPathname.slice(FILES_PREFIX.length) : fullPathname;
  return path.join(localDir(), rel);
}

/**
 * 上传文件：body 为 Buffer/Uint8Array；返回统一元数据
 * @param {{pathname: string, body: Buffer|Uint8Array, contentType?: string, access?: string}} input
 * @param {any} [sdk] 可注入的 Blob SDK（仅单测用，生产不传）
 */
export async function uploadFile({ pathname, body, contentType, access }, sdk = null) {
  const full = safePathname(pathname);
  const bytes = Buffer.isBuffer(body) ? body : Buffer.from(body || []);
  const mime = assertUpload(bytes, contentType);
  const mode = access === 'public' ? 'public' : access === 'private' ? 'private' : DEFAULT_ACCESS;

  if (!isBlobEnabled()) {
    const target = localPath(full);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, bytes);
    return {
      pathname: full,
      url: `/api/files?name=${encodeURIComponent(full)}`,
      contentType: mime,
      size: bytes.length,
      access: mode,
      storage: 'local',
    };
  }

  const { put } = /** @type {any} */ (sdk || (await import('@vercel/blob')));
  const result = await put(full, bytes, {
    access: mode,
    contentType: mime,
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: mode === 'public' ? CACHE_MAX_AGE : 1,
  });
  return {
    pathname: result.pathname,
    url: result.url,
    downloadUrl: result.downloadUrl,
    contentType: result.contentType,
    size: bytes.length,
    access: mode,
    etag: result.etag,
    storage: 'vercel-blob',
  };
}

/** 列出文件（仅 files/ 前缀，排除投票状态对象）
 * @param {{prefix?: string, limit?: number|string}} [options]
 * @param {any} [sdk] 可注入的 Blob SDK（仅单测用）
 */
export async function listFiles({ prefix, limit } = {}, sdk = null) {
  const take = Math.min(Math.max(Number(limit) || 100, 1), 1000);
  if (!isBlobEnabled()) {
    const out = [];
    const walk = (dir, rel = '') => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const r = rel ? `${rel}/${entry.name}` : entry.name;
        if (entry.isDirectory()) walk(path.join(dir, entry.name), r);
        else {
          const st = fs.statSync(path.join(dir, entry.name));
          out.push({ pathname: FILES_PREFIX + r, size: st.size, uploadedAt: st.mtime.toISOString(), storage: 'local' });
        }
      }
    };
    walk(localDir());
    return out.slice(0, take);
  }
  const { list } = /** @type {any} */ (sdk || (await import('@vercel/blob')));
  const filterPrefix = FILES_PREFIX + String(prefix || '').replace(/^\/+/, '');
  const result = await list({ prefix: filterPrefix, limit: take });
  return result.blobs.map((b) => ({
    pathname: b.pathname,
    url: b.url,
    size: b.size,
    uploadedAt: b.uploadedAt,
    etag: b.etag,
    storage: 'vercel-blob',
  }));
}

/**
 * 读取/下载：public 返回 302 目标；private 返回流 + no-store 头，由服务端代理
 * @param {string} name
 * @param {{ asAttachment?: boolean }} [options]
 * @param {any} [sdk] 可注入的 Blob SDK（仅单测用）
 */
export async function readFile(name, { asAttachment = false } = {}, sdk = null) {
  const full = safePathname(name);
  if (!isBlobEnabled()) {
    const target = localPath(full);
    if (!fs.existsSync(target)) throw new FileStoreError(404, 'NOT_FOUND', '文件不存在');
    const body = fs.readFileSync(target);
    return {
      pathname: full,
      body,
      contentType: 'application/octet-stream',
      size: body.length,
      cacheControl: 'private, no-store',
      storage: 'local',
    };
  }
  const { get, getDownloadUrl, head } = /** @type {any} */ (sdk || (await import('@vercel/blob')));
  let meta;
  try {
    meta = await head(full);
  } catch {
    throw new FileStoreError(404, 'NOT_FOUND', '文件不存在');
  }
  // public 直连 Vercel CDN（长期缓存透传 cacheControl）；private 与附件下载必须服务端代读（no-store）。
  const isPublic = String(meta.cacheControl || '').startsWith('public');
  if (isPublic && !asAttachment) {
    return {
      pathname: full,
      url: meta.url,
      contentType: meta.contentType || 'application/octet-stream',
      size: meta.size,
      etag: meta.etag,
      cacheControl: meta.cacheControl,
      storage: 'vercel-blob',
      redirect: meta.url,
    };
  }
  const streamRes = await get(meta.url, { access: 'private' });
  if (!streamRes || streamRes.statusCode !== 200) throw new FileStoreError(404, 'NOT_FOUND', '文件不存在或无访问权限');
  return {
    pathname: full,
    url: asAttachment ? getDownloadUrl(full) : meta.url,
    body: streamRes.stream,
    contentType: meta.contentType || 'application/octet-stream',
    size: meta.size,
    etag: meta.etag,
    cacheControl: 'private, no-store',
    storage: 'vercel-blob',
  };
}

/**
 * 删除文件（private/public 均可），支持 ifMatch 乐观锁避免误删已变更对象
 * @param {string} name
 * @param {{ ifMatch?: string }} [options]
 * @param {any} [sdk]
 */
export async function deleteFile(name, { ifMatch } = {}, sdk = null) {
  const full = safePathname(name);
  if (!isBlobEnabled()) {
    const target = localPath(full);
    if (!fs.existsSync(target)) throw new FileStoreError(404, 'NOT_FOUND', '文件不存在');
    fs.unlinkSync(target);
    return { pathname: full, deleted: true, storage: 'local' };
  }
  const { list, del } = /** @type {any} */ (sdk || (await import('@vercel/blob')));
  const { blobs } = await list({ prefix: full });
  const hit = blobs.find((b) => b.pathname === full);
  if (!hit) throw new FileStoreError(404, 'NOT_FOUND', '文件不存在');
  await del(hit.url, ifMatch ? { ifMatch } : undefined);
  return { pathname: full, deleted: true, storage: 'vercel-blob' };
}

export const LOCAL_UPLOAD_DIR = DEFAULT_LOCAL_DIR;
