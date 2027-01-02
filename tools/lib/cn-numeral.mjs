// tools/lib/cn-numeral.mjs — 中文数字互转（v1.21.48）
// 用途：文档里「迭代一至七十一」这类计数用中文数字书写，需与 `## 迭代七十一：…` 标题的最高编号互校，
// 避免「计数只加到 70 而正文已经有 71」这类状态漂移。支持 1–999 的常见写法（含「二十一」「一百零五」）。
const DIGITS = { 零: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const UNITS = { 十: 10, 百: 100 };

/**
 * 中文数字 → 整数；非法或空串返回 0。
 * @param {unknown} text 例如「七十一」「十」「一百零五」（非字符串按空处理）
 * @returns {number}
 */
export function cnToNumber(text) {
  const s = String(text || '').trim();
  if (!s) return 0;
  let total = 0;
  let current = 0;
  for (const ch of s) {
    if (ch in DIGITS) {
      current = DIGITS[ch];
      continue;
    }
    const unit = UNITS[ch];
    if (!unit) return 0;
    // 「十一」的十前面没有数字，按 1 处理
    total += (current || 1) * unit;
    current = 0;
  }
  return total + current;
}

/**
 * 整数 → 中文数字（1–999）；0 或超范围返回空串。
 * @param {number} n
 * @returns {string}
 */
export function numberToCn(n) {
  const value = Number(n);
  if (!Number.isInteger(value) || value <= 0 || value > 999) return '';
  const digit = (d) => '零一二三四五六七八九'[d];
  const hundreds = Math.floor(value / 100);
  const tens = Math.floor((value % 100) / 10);
  const ones = value % 10;
  let out = '';
  if (hundreds) out += digit(hundreds) + '百';
  if (tens) out += (tens === 1 && !hundreds ? '十' : digit(tens) + '十');
  if (ones) out += (hundreds && !tens ? '零' : '') + digit(ones);
  return out;
}
