// tools/lib/scripts-data.test.mjs — scripts/ 下数据脚本的纯函数契约（v1.21.41）
// 目的：把「只在 CI 里作为 CLI 跑一次」的脚本逻辑变成可单测的纯函数，覆盖率可计量（§2.2 的 scripts ≥60%）。
import { test } from "node:test";
import assert from "node:assert/strict";
import { stripEdgeQuotes, cleanSkills } from "../../scripts/clean-data-quotes.mjs";
import { shapeSkill, deriveTwData, FIELD_ORDER } from "../../scripts/sync-tw.mjs";
import { isMain } from "../../scripts/_main.mjs";

test("stripEdgeQuotes：只去首尾成对直引号，内部与不成对保持原样", () => {
  assert.equal(stripEdgeQuotes('"Pattern: 用 X 做 Y"'), "Pattern: 用 X 做 Y");
  assert.equal(stripEdgeQuotes("'单引号包裹'"), "单引号包裹");
  assert.equal(stripEdgeQuotes('"只包一边'), '"只包一边');
  assert.equal(stripEdgeQuotes('内部含 "引号" 但首尾无'), '内部含 "引号" 但首尾无');
  assert.equal(stripEdgeQuotes('""旁边有空格" '), '""旁边有空格" ');
  assert.equal(stripEdgeQuotes('"'), '"');
  assert.equal(stripEdgeQuotes('「中文引号」'), '「中文引号」');
  assert.equal(stripEdgeQuotes(undefined), undefined);
});

test("cleanSkills：仅清理 description / enDescription，返回变更清单且幂等", () => {
  const data = {
    skills: [
      { name: "a", description: '"带引号"', enDescription: '"quoted"', zh: '"不动"' },
      { name: "b", description: "干净", enDescription: "clean" },
      { name: "c", enDescription: 42 },
    ],
  };
  const changed = cleanSkills(data);
  assert.deepEqual(changed, ["a.description", "a.enDescription"]);
  assert.equal(data.skills[0].zh, '"不动"', "只处理两个描述字段");
  assert.equal(data.skills[2].enDescription, 42, "非字符串原样保留");
  assert.deepEqual(cleanSkills(data), [], "二次执行应无变更（幂等）");
});

test("shapeSkill：按固定字段序重排，未知字段追加尾部且不丢数据", () => {
  const skill = { name: "x", githubDir: "skills/x", extra: "keep", zh: "技能", description: "描述" };
  const shaped = shapeSkill(skill, "技能", "描述");
  assert.deepEqual(Object.keys(shaped), ["name", "description", "twDescription", "zh", "tw", "githubDir", "extra"]);
  assert.equal(shaped.tw, "技能");
  assert.equal(shaped.extra, "keep");
  assert.deepEqual(FIELD_ORDER.slice(0, 2), ["name", "description"]);
});

test("deriveTwData：简中优先派生，缺简中回退现有繁体值，并统计变更条数", () => {
  const convert = (t) => `TW(${t})`;
  const data = {
    skills: [
      { name: "a", zh: "投票", description: "计票", tw: "投票", twDescription: "OLD" },
      { name: "b", tw: "既有", twDescription: "既有描述" },
    ],
  };
  const { skills, changed } = deriveTwData(data, convert);
  assert.equal(changed, 1, "仅 a 的 twDescription 发生变化");
  assert.equal(skills[0].tw, "TW(投票)");
  assert.equal(skills[0].twDescription, "TW(计票)");
  assert.equal(skills[1].tw, "既有", "缺 zh 时回退现有值");
  assert.equal(skills[1].twDescription, "既有描述");
});

test("isMain：非入口调用返回 false，import 不触发脚本主体（不写盘）", () => {
  assert.equal(isMain(new URL("file:///__not_the_entry__.mjs")), false);
  assert.equal(isMain(import.meta.url), true, "测试进程的 argv[1] 即当前测试文件");
  assert.equal(isMain("不是 URL"), false, "非法入参不抛错");
});
