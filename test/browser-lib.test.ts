import assert from "node:assert/strict";
import { test } from "node:test";
import { compilers, createProject, installPackage, tsc } from "./helpers/project.ts";

const cases = [
  { name: "loops over a NodeList", source: 'for (const link of document.querySelectorAll("a")) {\n  link.click();\n}\n' },
  { name: "rejects an ES2025 API", source: 'export const pattern = RegExp.escape("a.b");\n', error: "TS2550" },
];

for (const compiler of compilers) {
  for (const variant of ["browser", "react"]) {
    for (const { name, source, error } of cases) {
      test(`${compiler.name}: ${variant} ${name}`, (t) => {
        const directory = createProject(t, {
          files: {
            "tsconfig.json": JSON.stringify({ extends: `@sheplu/tsconfig/${variant}`, include: ["src"] }),
            "src/index.ts": source,
          },
        });
        installPackage(directory);
        const result = tsc(compiler, directory);
        if (error === undefined) {
          assert.equal(result.status, 0, result.output);
        } else {
          assert.notEqual(result.status, 0);
          assert.match(result.output, new RegExp(`^src/index\\.ts.* error ${error}:`, "m"));
        }
      });
    }
  }
}
