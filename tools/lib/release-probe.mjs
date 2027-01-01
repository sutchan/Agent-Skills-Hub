// tools/lib/release-probe.mjs — 发布复测的纯逻辑（v1.21.45）
// 目的：把「线上/产物版本是否与仓库一致」「产物是否齐备」从人工肉眼比对变成可单测的判定，
// 供 tools/check-production.mjs（--expect-version / --file）与单测共用。
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

/** 从 HTML 文本提取 app-version（缺失返回空串） */
export function extractVersion(html) {
  const m = String(html || '').match(/<meta\s+name="app-version"\s+content="([^"]*)"/i);
  return m ? m[1].trim() : '';
}

/** 从 HTML 文本提取 app-version 与构建号 */
export function extractBuildMeta(html) {
  const text = String(html || '');
  const version = extractVersion(text);
  const build = (text.match(/<meta\s+name="app-build"\s+content="([^"]*)"/i) || [])[1] || '';
  return { version, build: String(build).trim() };
}

/**
 * 比对线上/产物版本与期望版本。
 * @returns {{ok: boolean, actual: string, expected: string, reason: string}}
 */
export function compareVersion(html, expected) {
  const actual = extractVersion(html);
  const want = String(expected || '').trim();
  if (!want) return { ok: false, actual, expected: want, reason: '未提供期望版本' };
  if (!actual) return { ok: false, actual, expected: want, reason: 'HTML 中未找到 app-version 元信息' };
  if (actual !== want) {
    return { ok: false, actual, expected: want, reason: `线上版本落后或超前（差 ${actual === want ? 0 : '1'} 个版本位）` };
  }
  return { ok: true, actual, expected: want, reason: '一致' };
}

/** 仓库版本（package.json） */
export function repoVersion(root) {
  try {
    return JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).version || '';
  } catch {
    return '';
  }
}

/**
 * 离线产物自检：out/ 里的必需文件是否齐备且版本一致（不触网，可在 CI 直接跑）。
 * @param {string} root 仓库根
 * @param {string[]} required 相对 root 的必需文件
 */
export function checkArtifacts(root, required = ['out/index.html', 'out/llms.txt', 'out/data/skills-data.json']) {
  const results = [];
  for (const rel of required) {
    const full = path.join(root, rel);
    results.push({ file: rel, ok: existsSync(full) });
  }
  let version = { ok: false, actual: '', expected: repoVersion(root), reason: '产物缺失' };
  const indexFile = path.join(root, 'out/index.html');
  if (existsSync(indexFile)) version = compareVersion(readFileSync(indexFile, 'utf8'), version.expected);
  return { files: results, version };
}
