// tools/lib/tracked-check.mjs — 入库完整性判定（v1.21.54 收口：把「被 .gitignore 吞掉的源码」也纳入）
// 纯函数，无 IO：git 调用与磁盘解析留在 tools/check-tracked.mjs，便于单测。
//
// 事故背景（v1.21.52）：`scripts/_main.mjs` 撞上 `.gitignore` 的 `_*.mjs`，本地全绿、CI 全新 checkout 直接缺模块。
// 当时的门禁只扫「已跟踪文件」的 import，两处盲区：
//   1. 被 ignore 的源码文件本身不在扫描集合里 → 完全看不见；
//   2. 未入库的新文件作为 import 源也不在集合里 → 它引用的未入库目标同样看不见。

const SOURCE_EXT = /\.(mjs|js|cjs|ts|tsx|mts|cts)$/;

/** 真正的源码根：只有这些目录下的文件被忽略才算事故，`.tmp/` 之类的临时目录不算 */
export const SOURCE_ROOTS = ["server/", "api/", "tools/", "scripts/", "src/", "types/"];

/** 只处理源码文件，跳过依赖与构建产物 */
export function isSourceFile(rel) {
  return SOURCE_EXT.test(rel) && !rel.startsWith("node_modules/") && !rel.startsWith("out/");
}

/** 存在于磁盘、却因 .gitignore 落在源码根里没入库的文件——一律视为事故 */
export function findIgnoredSources(ignoredFiles = []) {
  return ignoredFiles.filter((rel) => isSourceFile(rel) && SOURCE_ROOTS.some((root) => rel.startsWith(root)));
}

/**
 * 逐条 import 对账：解析结果存在但不在 tracked 集合里 → 换机器必缺文件。
 * @param {string[]} sources 待扫描文件（已跟踪 + 未跟踪但未被忽略）
 * @param {Set<string>} tracked 已跟踪文件集合（相对仓库根、正斜杠）
 * @param {(fromFile: string, spec: string) => string | null} resolve 解析为相对仓库根的路径，解析不到回 null
 * @param {(file: string) => string[]} readSpecs 抽取该文件里的相对 import 说明符
 * @returns {string[]} 问题描述列表
 */
export function checkImports(sources, tracked, resolve, readSpecs) {
  const problems = [];
  for (const file of sources) {
    for (const spec of readSpecs(file)) {
      const rel = resolve(file, spec);
      if (!rel) continue; // 解析不到交给 lint / 测试报错，本门禁只管「存在但未入库」
      if (!tracked.has(rel)) problems.push(`${file} → ${spec}（解析为 ${rel}，但未被 git 跟踪）`);
    }
  }
  return problems;
}
