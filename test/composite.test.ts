import assert from "node:assert/strict";
import { test } from "node:test";
import { compilers, createProject, installPackage, tsc } from "./helpers/project.ts";

for (const compiler of compilers) {
  test(`${compiler.name}: project references only need composite`, (t) => {
    const config = (references: { path: string }[]): string =>
      JSON.stringify({
        extends: "@sheplu/tsconfig/node",
        compilerOptions: { composite: true, outDir: "dist", rootDir: "src" },
        include: ["src"],
        references,
      });
    const directory = createProject(t, {
      files: {
        "core/tsconfig.json": config([]),
        "core/src/index.ts": "export const one = 1;\n",
        "app/tsconfig.json": config([{ path: "../core" }]),
        "app/src/index.ts": 'import { one } from "../../core/src/index.js";\n\nexport const two = one + one;\n',
      },
      types: ["@types/node"],
    });
    installPackage(directory);
    const result = tsc(compiler, directory, "--build", "app");
    assert.equal(result.status, 0, result.output);
  });
}
