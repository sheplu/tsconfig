import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { compilers, createProject, installPackage, tsc } from "./helpers/project.ts";

interface Rule {
  option: string;
  error: string;
  source: string;
}

const baseRules: Rule[] = [
  { option: "noImplicitAny", error: "TS7006", source: "export const same = (value) => value;" },
  { option: "noImplicitThis", error: "TS2683", source: "export function read() {\n  return this.size;\n}" },
  { option: "strictNullChecks", error: "TS2322", source: "export const text: string = null;" },
  {
    option: "strictFunctionTypes",
    error: "TS2322",
    source: "const narrow = (value: string): number => value.length;\nexport const wide: (value: string | number) => number = narrow;",
  },
  {
    option: "strictBindCallApply",
    error: "TS2345",
    source: 'const double = (value: number): number => value * 2;\nexport const result = double.call(undefined, "2");',
  },
  { option: "strictPropertyInitialization", error: "TS2564", source: "export class Box {\n  size: number;\n}" },
  {
    option: "strictBuiltinIteratorReturn",
    error: "TS2322",
    source: "export const first: string = new Set<number>().values().next().value;",
  },
  {
    option: "useUnknownInCatchVariables",
    error: "TS18046",
    source: 'export const run = (): string => {\n  try {\n    return "";\n  } catch (error) {\n    return error.message;\n  }\n};',
  },
  {
    option: "exactOptionalPropertyTypes",
    error: "TS2375",
    source: "export const options: { size?: number } = { size: undefined };",
  },
  {
    option: "noImplicitOverride",
    error: "TS4114",
    source: "class Parent {\n  run(): void {}\n}\nexport class Child extends Parent {\n  run(): void {}\n}",
  },
  {
    option: "noImplicitReturns",
    error: "TS7030",
    source: "export function pick(value: boolean) {\n  if (value) {\n    return 1;\n  }\n}",
  },
  {
    option: "noFallthroughCasesInSwitch",
    error: "TS7029",
    source:
      "export const count = (value: number): number => {\n  let total = 0;\n  switch (value) {\n    case 1:\n      total += 1;\n    case 2:\n      total += 2;\n  }\n  return total;\n};",
  },
  {
    option: "noPropertyAccessFromIndexSignature",
    error: "TS4111",
    source: "export const read = (values: Record<string, number>) => values.size;",
  },
  {
    option: "noUncheckedIndexedAccess",
    error: "TS2532",
    source: "export const size = (values: string[]): number => values[0].length;",
  },
  { option: "noUnusedLocals", error: "TS6133", source: "const unused = 1;\nexport {};" },
  { option: "noUnusedParameters", error: "TS6133", source: "export const zero = (unused: number): number => 0;" },
  {
    option: "allowUnreachableCode",
    error: "TS7027",
    source: "export const one = (): number => {\n  return 1;\n  console;\n};\ndeclare const console: unknown;",
  },
  {
    option: "allowUnusedLabels",
    error: "TS7028",
    source: "export const run = (): void => {\n  label: for (const _ of [1]) {\n  }\n};",
  },
  { option: "noUncheckedSideEffectImports", error: "TS2882", source: 'import "./missing.js";' },
  {
    option: "verbatimModuleSyntax",
    error: "TS1484",
    source: 'import { Size } from "./valid.js";\nexport const size: Size = 1;',
  },
  {
    option: "allowImportingTsExtensions",
    error: "TS5097",
    source: 'import { one } from "./valid.ts";\nexport const two = one + one;',
  },
  { option: "types", error: "TS2591", source: "export const version = process.version;" },
  { option: "lib", error: "TS2584", source: "export const { title } = document;" },
];

const nativeRules: Rule[] = [
  { option: "erasableSyntaxOnly", error: "TS1294", source: "export enum Level {\n  Low,\n}" },
];

const suites = [
  { variant: "base", rules: baseRules },
  { variant: "native", rules: nativeRules },
];

for (const compiler of compilers) {
  for (const { variant, rules } of suites) {
    test(`${compiler.name}: ${variant} rejects`, async (t) => {
      const directory = createProject(t, {
        files: {
          "tsconfig.json": JSON.stringify({
            extends: `@sheplu/tsconfig/${variant}`,
            compilerOptions: { outDir: "dist", rootDir: "src" },
            include: ["src"],
          }),
          "src/valid.ts": "export type Size = number;\nexport const one = 1;\n",
          ...Object.fromEntries(rules.map(({ option, source }) => [`src/${option}.ts`, `${source}\n`])),
        },
        types: ["@types/node"],
      });
      installPackage(directory);
      const result = tsc(compiler, directory);
      const errors = [...result.output.matchAll(/^src\/(\w+)\.ts\(.* error (TS\d+):/gm)];

      for (const { option, error } of rules) {
        await t.test(`${option} (${error})`, () => {
          const codes = errors.filter(([, file]) => file === option).map(([, , code]) => code);
          assert.deepEqual(codes, [error], result.output);
        });
      }
      await t.test("nothing else", () => {
        assert.equal(errors.length, rules.length, result.output);
      });
      if (variant === "base") {
        await t.test("and writes no file because of the errors", () => {
          assert.ok(!existsSync(join(directory, "dist")));
        });
      }
    });
  }
}
