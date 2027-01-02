// types/bun-globals.d.ts — Bun 运行时全局的最小声明（仅用于 tools/check-skill-yaml.mjs 的 checkJs）
// 说明：仓库刻意不引入 @types/bun（几十 MB 依赖，只为三个调用点）；这里只声明用到的那部分形状。
declare const Bun: {
  YAML: {
    parse(input: string): Record<string, unknown> | null;
  };
  Glob: new (pattern: string) => { scan(dir: string): AsyncIterable<string> };
  file(path: string): { text(): Promise<string>; exists(): Promise<boolean> };
};
