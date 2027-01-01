// bump.mjs — 版本号批量替换（只改文档/源码里的版本标记，CHANGELOG 历史小节不动）
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const [oldV, newV] = process.argv.slice(2);
if (!oldV || !newV) {
  console.error('用法：node bump.mjs <old> <new>');
  process.exit(1);
}

const files = [
  ...readdirSync('docs').filter((f) => f.endsWith('.md')).map((f) => `docs/${f}`),
  ...readdirSync('.github').filter((f) => f.endsWith('.md')).map((f) => `.github/${f}`),
  ...readdirSync('prototype').filter((f) => f.endsWith('.md')).map((f) => `prototype/${f}`),
  'README.md',
  'README.en.md',
  'package.json',
  'src/index.html',
  ...readdirSync('prototype').filter((f) => f.endsWith('.html')).map((f) => `prototype/${f}`),
];

const skips = new Set(['CHANGELOG.md']);
let touched = 0;
for (const file of files) {
  if (skips.has(file)) continue;
  const src = readFileSync(file, 'utf8');
  // 只改版本标记位（文档头、徽章、页面版本号、package.json），历史叙述里的 vX 不动
  const next = src
    .replaceAll(`版本：${oldV}`, `版本：${newV}`)
    .replaceAll(`app-version" content="${oldV}"`, `app-version" content="${newV}"`)
    .replaceAll(`"version": "${oldV}"`, `"version": "${newV}"`)
    .replaceAll(`version-${oldV}-`, `version-${newV}-`)
    .replaceAll(`version-v${oldV}-`, `version-v${newV}-`)
    .replaceAll(`<span class="ver">${oldV}</span>`, `<span class="ver">${newV}</span>`)
    .replaceAll(` v${oldV} —`, ` v${newV} —`)
    // 任务清单的状态头（「当前 **vX**」「最后更新 … （vX）」）也要跟着走，否则状态页落后于 package.json
    .replaceAll(`当前 **v${oldV}**`, `当前 **v${newV}**`)
    .replaceAll(`（v${oldV}）。`, `（v${newV}）。`);
  if (next !== src) {
    writeFileSync(file, next, 'utf8');
    touched += 1;
  }
}
console.log(`✓ 版本标记 ${oldV} → ${newV}：${touched} 个文件已更新`);
