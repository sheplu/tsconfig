import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { compilers, createProject, installPackage, tsc } from "./helpers/project.ts";

const files = {
  "src/enum.ts": "export enum Level {\n  Low,\n  High,\n}\n",
  "src/decorator.ts": `const keep = <T>(value: T, _context: ClassDecoratorContext): T => value;

@keep
export class Service {}
`,
  "src/script-one.ts": "const sameName = 1;\nsameName.toFixed();\n",
  "src/script-two.ts": "const sameName = 2;\nsameName.toFixed();\n",
  "src/comment.ts": "/** Kept for editors. */\nexport const documented = 1;\n",
  "src/library.ts": 'import { value } from "broken-library";\n\nexport const text = value.toFixed();\n',
  "node_modules/broken-library/package.json": '{ "name": "broken-library", "type": "module", "types": "index.d.ts" }',
  "node_modules/broken-library/index.d.ts": "export declare const value: number;\nexport declare const broken: Missing;\n",
};

for (const compiler of compilers) {
  test(`${compiler.name}: base accepts enums, decorators, files without imports and broken library types`, (t) => {
    const directory = createProject(t, {
      files: {
        "tsconfig.json": JSON.stringify({
          extends: "@sheplu/tsconfig/base",
          compilerOptions: { outDir: "dist", rootDir: "src" },
          include: ["src"],
        }),
        ...files,
      },
    });
    installPackage(directory);
    const result = tsc(compiler, directory);
    assert.equal(result.status, 0, result.output);
    for (const output of ["comment.js", "comment.d.ts"]) {
      assert.ok(readFileSync(join(directory, "dist", output), "utf8").startsWith("/** Kept for editors. */\n"));
    }
  });
}
