// tools/check-numbers.mjs — 数据型数字实算门禁（production-readiness §8.2）
// 文档里的「N 条技能 / N 可见 / 内联分类键 N 个 / 可见分类 N 个」必须等于 data/skills-data.json 实算值。
// 只校验权威展示位（README、文档索引与契约文档）；历史文档（CHANGELOG / tasks-done）不参与。
import { readFileSync } from 'node:fs';

const data = JSON.parse(readFileSync('data/skills-data.json', 'utf8'));
const records = data.skills.length;
const visibleSkills = data.skills.filter((s) => !s.hidden);
const visible = visibleSkills.length;
const hidden = records - visible;
const inlineKeys = new Set(data.skills.map((s) => s.category)).size;
const visibleKeys = new Set(visibleSkills.map((s) => s.category)).size;

const FILES = [
  'README.md',
  'README.en.md',
  'docs/README.md',
  'docs/AGENTS.md',
  'docs/spec.md',
  'docs/project.md',
];

const patterns = [
  { re: /(\d+)\s*条技能/g, expect: records, label: '条技能' },
  { re: /(\d+)\s*可见/g, expect: visible, label: '可见（条）' },
  { re: /内联分类键\s*(\d+)\s*个/g, expect: inlineKeys, label: '内联分类键' },
  { re: /可见分类\s*(\d+)\s*个/g, expect: visibleKeys, label: '可见分类' },
  { re: /(\d+)\s*records?/g, expect: records, label: 'records' },
  { re: /\((\d+)\s*visible,\s*\d+\s*hidden\)/g, expect: visible, label: 'visible (en)' },
  { re: /\|\s*Total skills\s*\|\s*(\d+)/g, expect: records, label: 'Total skills' },
  { re: /\|\s*Visible skills\s*\|\s*(\d+)/g, expect: visible, label: 'Visible skills' },
  { re: /(\d+)\s*inline (?:category )?keys/g, expect: inlineKeys, label: 'inline keys' },
  { re: /(\d+)\s*visible categories/g, expect: visibleKeys, label: 'visible categories' },
];

const problems = [];
let checked = 0;

for (const file of FILES) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    problems.push(`${file} 读取失败`);
    continue;
  }
  for (const { re, expect, label } of patterns) {
    for (const match of text.matchAll(re)) {
      checked += 1;
      const value = Number(match[1]);
      if (value !== expect) {
        problems.push(`${file}: 「${label}」写作 ${value}，实算应为 ${expect}（片段：${match[0].trim()}）`);
      }
    }
  }
}

const summary = `数据实算口径：${records} 条记录 / ${visible} 可见 / ${hidden} 隐藏；内联分类键 ${inlineKeys} 个 / 可见分类 ${visibleKeys} 个。`;

if (problems.length) {
  console.error('✗ 数据型数字与实算不一致：');
  console.error(summary);
  problems.forEach((p) => console.error('  - ' + p));
  process.exit(1);
}
console.log(`✓ 数据型数字校验通过（${checked} 处断言）。${summary}`);
