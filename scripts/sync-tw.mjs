// scripts/sync-tw.mjs — 数据级繁体化：为每条技能派生 `tw`（繁体显示名）与 `twDescription`（繁体描述）
//
// 背景：界面语言优先级为 简中 > 繁体 > 英语（docs/spec.md §5），但 data/skills-data.json
// 此前只有 `zh` / `description`（简中）与 `enDescription`，繁体态一直靠回退简中显示。
// 本脚本用 OpenCC `s2twp`（简体 → 繁体·台湾正体/台湾用语）从简中派生繁体字段，幂等可重跑；
// 派生值写入权威源 data/skills-data.json，再由 `npm run sync:data` 单向同步内联数据与发布副本。
//
// 运行：`npm run sync:tw`（写入）/ `npm run check:tw`（仅校验，CI 用，不一致即失败）
// 测试：tools/lib/scripts-data.test.mjs（v1.21.41 起 `shapeSkill` / `deriveTwData` 可单测）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as OpenCC from 'opencc-js';
import { isMain } from './_main.mjs';

// 固定字段顺序：繁体字段紧跟对应简中字段，便于人工比对与 diff 阅读
export const FIELD_ORDER = [
  'name',
  'description',
  'twDescription',
  'enDescription',
  'zh',
  'tw',
  'category',
  'enCategory',
  'homepage',
  'allowedTools',
  'tags',
  'hidden',
  'installCommand',
  'githubDir',
];

/** 按固定字段序重排，并把未知字段追加到尾部（不丢数据） */
export function shapeSkill(skill, tw, twDescription) {
  const merged = { ...skill, tw, twDescription };
  const out = {};
  for (const key of FIELD_ORDER) {
    if (merged[key] !== undefined) out[key] = merged[key];
  }
  for (const key of Object.keys(merged)) {
    if (!(key in out)) out[key] = merged[key];
  }
  return out;
}

/**
 * 从简中派生繁体字段（纯函数，convert 由调用方注入，便于单测）。
 * @param {{skills: Array<Record<string, any>>}} data
 * @param {(text: string) => string} convert 简体→繁体转换器
 * @returns {{ skills: Array<Record<string, any>>, changed: number }}
 */
export function deriveTwData(data, convert) {
  let changed = 0;
  const skills = (data.skills || []).map((s) => {
    // 以简中为唯一派生源：`zh` → `tw`，`description` → `twDescription`（缺简中时回退现有值）
    const tw = s.zh ? convert(s.zh) : s.tw;
    const twDescription = s.description ? convert(s.description) : s.twDescription;
    if (s.tw !== tw || s.twDescription !== twDescription) changed += 1;
    return shapeSkill(s, tw, twDescription);
  });
  return { skills, changed };
}

if (isMain(import.meta.url)) {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const dataPath = path.join(path.resolve(__dirname, '..'), 'data', 'skills-data.json');
  const convert = OpenCC.Converter({ from: 'cn', to: 'twp' });

  const raw = fs.readFileSync(dataPath, 'utf8');
  const data = JSON.parse(raw);
  const { skills, changed } = deriveTwData(data, convert);
  const next = JSON.stringify({ ...data, skills }, null, 2) + '\n';
  const checkOnly = process.argv.includes('--check');

  if (checkOnly) {
    if (next !== raw) {
      console.error(`✗ 繁体字段与简中派生结果不一致（${changed} 条技能待更新）`);
      console.error('  运行 `npm run sync:tw` 重新派生后提交');
      process.exit(1);
    }
    console.log(`✓ 繁体字段与简中派生结果一致：${skills.length} 条技能（tw / twDescription）`);
  } else if (next === raw) {
    console.log(`· 繁体字段已是最新，无需变更（${skills.length} 条技能）`);
  } else {
    fs.writeFileSync(dataPath, next, 'utf8');
    console.log(`✓ 已派生繁体字段：${changed} 条技能更新（tw / twDescription，OpenCC s2twp）`);
  }
}
