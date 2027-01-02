// 临时诊断：用 v8 coverage 的块级数据算 server/log.js 真实行覆盖，定位「测试跑了但报告说没覆盖」
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cov-"));
const env = { ...process.env, NODE_V8_COVERAGE: dir };
const r = spawnSync(process.execPath, ["--test", "tools/lib/log.test.mjs"], { cwd: process.cwd(), env, encoding: "utf8" });
if (r.status !== 0) console.log(r.stdout.slice(-2000), r.stderr.slice(-2000));

const target = path.join(process.cwd(), "server", "log.js");
const covered = new Set();
const seen = new Set();
for (const f of fs.readdirSync(dir)) {
  const data = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  for (const script of data.result) {
    if (script.url.endsWith("/server/log.js")) {
      seen.add(script.url);
      for (const fn of script.functions) {
        for (const range of fn.ranges) if (range.count > 0) for (let i = range.startOffset; i < range.endOffset; i++) covered.add(i);
      }
      // 记录脚本整体范围，便于把 offset 映射回行号
      script.__src = data["source-map-cache"]?.[script.url]?.lineLengths;
    }
  }
}
const src = fs.readFileSync(target, "utf8");
const lineStarts = [0];
for (let i = 0; i < src.length; i++) if (src[i] === "\n") lineStarts.push(i + 1);
const total = lineStarts.length - 1;
let hit = 0;
const missed = [];
for (let ln = 0; ln < total; ln++) {
  const start = lineStarts[ln];
  const end = ln + 1 < lineStarts.length ? lineStarts[ln + 1] : src.length;
  const text = src.slice(start, end);
  if (!text.trim()) continue;
  let any = false;
  for (let i = start; i < end; i++) if (covered.has(i - 0)) { any = true; break; }
  if (any) hit += 1;
  else missed.push(ln + 1);
}
console.log("脚本实例：", [...seen]);
console.log(`非空行 ${hit} 命中 / 未命中 ${missed.length}`);
console.log("未命中行号：", missed.join(" "));
fs.rmSync(dir, { recursive: true, force: true });
