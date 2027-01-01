import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { compilers, createProject, installPackage, tsc } from "./helpers/project.ts";

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const optionsOf = (variant: string): string[] => {
  const config = JSON.parse(read(`tsconfig.${variant}.json`)) as { compilerOptions: Record<string, unknown> };
  return Object.keys(config.compilerOptions);
};

const baseOptions = optionsOf("base");
const variantOptions = ["node", "native", "browser", "react"].flatMap(optionsOf);

const omittedSection = /^## What is intentionally omitted\n(.*?)^## /ms.exec(read("README.md"))?.[1] ?? "";
const omittedOptions = [...omittedSection.matchAll(/^- \*\*.*?\*\*.*?: (.*)$/gm)].flatMap(([, list = ""]) =>
  [...(list.split(" — ")[0] ?? "").matchAll(/`(\w+)`/g)].map(([, name = ""]) => name),
);

// Options that tsc refuses in a tsconfig.json, or that only the --watch and --build commands read.
const commandLineOnly = new Set([
  "all",
  "build",
  "builders",
  "clean",
  "dry",
  "excludeDirectories",
  "excludeFiles",
  "fallbackPolling",
  "force",
  "help",
  "ignoreConfig",
  "init",
  "listFilesOnly",
  "locale",
  "project",
  "runExternalCode",
  "showConfig",
  "stopBuildOnErrors",
  "synchronousWatchDirectory",
  "verbose",
  "version",
  "watch",
  "watchDirectory",
  "watchFile",
]);

test("the README does not list an option as omitted when a config sets it", () => {
  assert.ok(omittedOptions.length > 0);
  assert.deepEqual(
    omittedOptions.filter((name) => baseOptions.includes(name) || variantOptions.includes(name)),
    [],
  );
});

for (const compiler of compilers) {
  test(`${compiler.name}: every option is set or named in the README`, (t) => {
    const { output } = tsc(compiler, createProject(t, { files: {} }), "--all");
    const known = [...output.matchAll(/^--(\w+)/gm)].map(([, name = ""]) => name);
    assert.ok(known.includes("strict"), output);
    const explained = new Set([...baseOptions, ...variantOptions, ...omittedOptions, ...commandLineOnly]);
    assert.deepEqual(
      known.filter((name) => !explained.has(name)),
      [],
    );
  });

  test(`${compiler.name}: declarations list union members in a stable order`, (t) => {
    const directory = createProject(t, {
      files: {
        "tsconfig.json": JSON.stringify({
          extends: "@sheplu/tsconfig/base",
          compilerOptions: { outDir: "dist", rootDir: "src" },
          include: ["src"],
        }),
        "src/index.ts":
          "const high = 500;\nexport function pick(low: boolean) {\n  return low ? 100 : high;\n}\n",
      },
    });
    installPackage(directory);
    const result = tsc(compiler, directory);
    assert.equal(result.status, 0, result.output);
    assert.match(readFileSync(join(directory, "dist/index.d.ts"), "utf8"), /: 100 \| 500;/);
  });
}
