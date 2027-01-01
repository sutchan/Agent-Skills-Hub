// tools/lib/cn-numeral.test.mjs — 中文数字互转契约（v1.21.48）
import { test } from "node:test";
import assert from "node:assert/strict";
import { cnToNumber, numberToCn } from "./cn-numeral.mjs";

test("cnToNumber：常见写法按位解析（含「十一」「二十一」「一百零五」）", () => {
  assert.equal(cnToNumber("一"), 1);
  assert.equal(cnToNumber("十"), 10);
  assert.equal(cnToNumber("十一"), 11);
  assert.equal(cnToNumber("二十"), 20);
  assert.equal(cnToNumber("二十一"), 21);
  assert.equal(cnToNumber("七十一"), 71);
  assert.equal(cnToNumber("九十九"), 99);
  assert.equal(cnToNumber("一百"), 100);
  assert.equal(cnToNumber("一百零五"), 105);
  assert.equal(cnToNumber("一百一十"), 110);
});

test("cnToNumber：空串与非法字符返回 0", () => {
  assert.equal(cnToNumber(""), 0);
  assert.equal(cnToNumber(undefined), 0);
  assert.equal(cnToNumber("七十x"), 0);
  assert.equal(cnToNumber("1"), 0);
});

test("numberToCn：1–999 常见值，越界与小数返回空串", () => {
  assert.equal(numberToCn(1), "一");
  assert.equal(numberToCn(10), "十");
  assert.equal(numberToCn(11), "十一");
  assert.equal(numberToCn(20), "二十");
  assert.equal(numberToCn(71), "七十一");
  assert.equal(numberToCn(100), "一百");
  assert.equal(numberToCn(105), "一百零五");
  assert.equal(numberToCn(110), "一百一十");
  assert.equal(numberToCn(0), "");
  assert.equal(numberToCn(1000), "");
  assert.equal(numberToCn(1.5), "");
});

test("互转：1–200 全覆盖往返一致", () => {
  for (let n = 1; n <= 200; n += 1) {
    const cn = numberToCn(n);
    assert.equal(cnToNumber(cn), n, `${n} → ${cn}`);
  }
});
