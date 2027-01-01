import assert from "node:assert/strict";
import { test } from "node:test";
import { compilers, createProject, installPackage, tsc } from "./helpers/project.ts";

const source = `/** @internal */
export interface Options {
  size: number;
}

export const double = (options: Options): number => options.size * 2;
`;

for (const compiler of compilers) {
  test(`${compiler.name}: the declarations of a library are valid`, (t) => {
    const directory = createProject(t, {
      files: {
        "tsconfig.json": JSON.stringify({
          extends: "@sheplu/tsconfig/node",
          compilerOptions: { outDir: "dist", rootDir: "src" },
          include: ["src"],
        }),
        "src/index.ts": source,
        "tsconfig.consumer.json": JSON.stringify({
          extends: "@sheplu/tsconfig/node",
          compilerOptions: { noEmit: true, skipLibCheck: false },
          files: ["dist/index.d.ts"],
        }),
      },
      types: ["@types/node"],
    });
    installPackage(directory);
    const build = tsc(compiler, directory);
    assert.equal(build.status, 0, build.output);
    const check = tsc(compiler, directory, "--project", "tsconfig.consumer.json");
    assert.equal(check.status, 0, check.output);
  });
}
