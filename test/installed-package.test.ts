import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { compilers, createProject, installPackage, tsc } from "./helpers/project.ts";

interface Variant {
  path: string;
  files: Record<string, string>;
  types: string[];
  compilerOptions?: Record<string, unknown>;
}

const variants: Variant[] = [
  {
    path: "@sheplu/tsconfig/base",
    types: [],
    files: {
      "src/index.ts": 'export const add = (a: number, b: number): number => a + b;\n',
    },
  },
  {
    path: "@sheplu/tsconfig/node",
    types: ["@types/node"],
    files: {
      "src/index.ts":
        'import { readFileSync } from "node:fs";\n\nexport const read = (path: string): string => readFileSync(path, "utf8");\n',
    },
  },
  {
    path: "@sheplu/tsconfig/native",
    types: ["@types/node"],
    files: {
      "src/index.ts":
        'import { readFileSync } from "node:fs";\nimport { normalize } from "./normalize.ts";\n\nexport const read = (path: string): string => normalize(readFileSync(path, "utf8"));\n',
      "src/normalize.ts": 'export const normalize = (content: string): string => content.trim();\n',
    },
  },
  {
    path: "@sheplu/tsconfig/browser",
    types: [],
    files: {
      "src/index.ts": 'export const title = (): string => document.querySelector("h1")?.textContent ?? "";\n',
    },
  },
  {
    path: "@sheplu/tsconfig/react",
    types: ["@types/react"],
    files: {
      "src/index.tsx": 'export const Hello = ({ name }: { name: string }) => <span>Hello, {name}!</span>;\n',
    },
    compilerOptions: { types: ["react"] },
  },
];

for (const compiler of compilers) {
  for (const variant of variants) {
    test(`${compiler.name}: ${variant.path}`, (t) => {
      const directory = createProject(t, {
        files: {
          "tsconfig.json": JSON.stringify({
            extends: variant.path,
            compilerOptions: { outDir: "dist", rootDir: "src", ...variant.compilerOptions },
            include: ["src"],
          }),
          ...variant.files,
        },
        types: variant.types,
      });
      installPackage(directory);
      const result = tsc(compiler, directory);
      assert.equal(result.status, 0, result.output);
    });
  }

  test(`${compiler.name}: monorepo, node_modules only at the root`, (t) => {
    const directory = createProject(t, {
      files: {
        "packages/a/tsconfig.json": JSON.stringify({
          extends: "@sheplu/tsconfig/node",
          compilerOptions: { outDir: "dist", rootDir: "src" },
          include: ["src"],
        }),
        "packages/a/src/index.ts":
          'import { readFileSync } from "node:fs";\n\nexport const read = (path: string): string => readFileSync(path, "utf8");\n',
      },
      types: ["@types/node"],
    });
    installPackage(directory);
    const result = tsc(compiler, join(directory, "packages", "a"));
    assert.equal(result.status, 0, result.output);
  });
}
