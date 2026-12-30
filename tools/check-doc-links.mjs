// tools/check-doc-links.mjs v1.21.13
// 校验仓库内 Markdown 文档的相对链接是否可达；外链、纯锚点与代码块/内联代码不参与校验。
// 背景：历史文档中出现过 `.github/CONTRIBUTING.md`（在 docs/ 下应为 ../.github/...）等失效相对路径，
// 本脚本经 `npm run check:docs` 纳入 CI validate job 与提交前门禁，避免跨目录引用随目录调整静默失效。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// 扫描范围：根 README、docs/、.github/ 社区文档与 Issue 模板、prototype/ 设计文档。
// 故意排除 CHANGELOG.md（历史小节与历史 tag 锚点不改写）与历史存档的细节校验。
const SCAN_FILES = [
  'README.md',
  'README.en.md',
  ...listDir('docs', /\.md$/),
  ...listDir('.github', /\.md$/),
  ...listDir('.github/ISSUE_TEMPLATE', /\.ya?ml$/),
  ...listDir('prototype', /\.md$/),
];

function listDir(rel, extRe) {
  const dir = path.join(ROOT, rel);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((name) => extRe.test(name))
    .sort()
    .map((name) => `${rel}/${name}`);
}

/** 抹除围栏代码块与内联代码但保留换行，确保报告行号与源文件一致 */
function stripCode(text) {
  const lines = text.split('\n');
  let inFence = false;
  const cleaned = lines.map((line) => {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      return '';
    }
    if (inFence) return '';
    return line.replace(/`[^`]*`/g, (m) => ' '.repeat(m.length));
  });
  return cleaned.join('\n');
}

/** 外链、mailto、纯锚点不属于仓库内相对链接 */
function isExternal(target) {
  return /^(https?:|mailto:|#|\/\/)/i.test(target);
}

const LINK_RE = /!?\[[^\]]*\]\(<?([^)>]+)>?(?:\s+"[^"]*")?\)/g;
const failures = [];
let checked = 0;

for (const rel of SCAN_FILES) {
  const file = path.join(ROOT, rel);
  const text = fs.readFileSync(file, 'utf8');
  const cleaned = stripCode(text);
  cleaned.split('\n').forEach((line, index) => {
    LINK_RE.lastIndex = 0;
    let match;
    while ((match = LINK_RE.exec(line))) {
      const raw = match[1].trim();
      if (!raw || isExternal(raw)) continue;
      // 去掉锚点与查询串后再解析路径；空路径（纯 #anchor）已由 isExternal 排除
      const pathPart = raw.split('#')[0].split('?')[0];
      if (!pathPart) continue;
      checked++;
      const target = path.resolve(path.dirname(file), decodeURIComponent(pathPart));
      if (!fs.existsSync(target)) {
        failures.push(`${rel}:${index + 1} -> ${raw}（目标不存在：${pathPart}）`);
      }
    }
  });
}

if (failures.length) {
  console.error(`✗ 相对链接校验失败（${failures.length} 项 / 共检查 ${checked} 条）：`);
  failures.forEach((f) => console.error('  - ' + f));
  process.exit(1);
}
console.log(`✓ 相对链接校验通过：${SCAN_FILES.length} 个文档 / ${checked} 条仓库内链接`);
