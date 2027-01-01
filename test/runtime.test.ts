import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { compilers, createProject, installPackage, tsc } from "./helpers/project.ts";

const source = (extension: string): string => `import { basename } from "node:path";
import data from "./data.json" with { type: "json" };
import { Counter } from "./counter.${extension}";

const counter = new Counter(data.start);
console.log(basename("/a/b"), counter.next(), counter.next());
`;

const counter = `export class Counter {
  #value: number;

  constructor(start: number) {
    this.#value = start;
  }

  next(): number {
    this.#value += 1;
    return this.#value;
  }
}
`;

const cases = [
  { variant: "node", extension: "js", entry: "dist/index.js", compilerOptions: { outDir: "dist", rootDir: "src" } },
  { variant: "native", extension: "ts", entry: "src/index.ts", compilerOptions: {} },
];

for (const compiler of compilers) {
  for (const { variant, extension, entry, compilerOptions } of cases) {
    test(`${compiler.name}: a ${variant} project compiles and runs`, (t) => {
      const directory = createProject(t, {
        files: {
          "tsconfig.json": JSON.stringify({
            extends: `@sheplu/tsconfig/${variant}`,
            compilerOptions,
            include: ["src"],
          }),
          "src/index.ts": source(extension),
          "src/counter.ts": counter,
          "src/data.json": '{ "start": 1 }',
        },
        types: ["@types/node"],
      });
      installPackage(directory);
      const result = tsc(compiler, directory);
      assert.equal(result.status, 0, result.output);
      assert.equal(existsSync(join(directory, "dist/index.js")), variant === "node");
      assert.ok(!existsSync(join(directory, "src/index.js")));
      assert.equal(execFileSync(process.execPath, [entry], { cwd: directory, encoding: "utf8" }), "b 2 3\n");
    });
  }
}
