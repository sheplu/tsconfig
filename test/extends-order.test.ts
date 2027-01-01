import assert from "node:assert/strict";
import { test } from "node:test";
import { compilers, createProject, installPackage, tsc } from "./helpers/project.ts";

for (const compiler of compilers) {
  test(`${compiler.name}: aliases from an earlier config are kept`, (t) => {
    const directory = createProject(t, {
      files: {
        "aliases.json": JSON.stringify({ compilerOptions: { paths: { "#lib/*": ["./src/lib/*"] } } }),
        "tsconfig.json": JSON.stringify({
          extends: ["./aliases.json", "@sheplu/tsconfig/node"],
          compilerOptions: { outDir: "dist", rootDir: "src" },
          include: ["src"],
        }),
        "src/index.ts": 'import { one } from "#lib/one.js";\n\nexport const two = one + one;\n',
        "src/lib/one.ts": "export const one = 1;\n",
      },
      types: ["@types/node"],
    });
    installPackage(directory);
    const result = tsc(compiler, directory);
    assert.equal(result.status, 0, result.output);
  });
}
