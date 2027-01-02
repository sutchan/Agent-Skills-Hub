// scripts/_main.mjs — 判断「本文件是否被作为 CLI 直接执行」
// 用途：让 scripts/*.mjs 既能被单测 import（不触发读写磁盘的副作用），又能被 `node scripts/x.mjs` 直接跑。
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * @param {string | URL} importMetaUrl 调用方的 `import.meta.url`（或等价的 URL）
 * @returns {boolean} 为 true 时才应执行脚本主体
 */
export function isMain(importMetaUrl) {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return path.resolve(entry) === path.resolve(fileURLToPath(importMetaUrl));
  } catch {
    return false;
  }
}
