import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { compilers, createProject, installPackage, tsc } from "./helpers/project.ts";

interface Example {
  title: string;
  config: string;
}

interface Expectation {
  file: string;
  source: string;
  types: string[];
  writes: string[];
}

const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");

function readExamples(section: string): Example[] {
  const body = readme.split(/^## /m).find((part) => part.startsWith(`${section}\n`)) ?? "";
  return body
    .split(/^### /m)
    .slice(1)
    .flatMap((part) => {
      const title = part.slice(0, part.indexOf("\n"));
      return [...part.matchAll(/^```jsonc\n(.*?)^```/gms)].map((match) => ({ title, config: match[1] ?? "" }));
    });
}

const expectations: Record<string, Expectation> = {
  node: {
    file: "src/index.ts",
    source: 'import { cpus } from "node:os";\n\nexport const count = (): number => cpus().length;\n',
    types: ["@types/node"],
    writes: ["dist/index.d.ts", "dist/index.d.ts.map", "dist/index.js", "dist/index.js.map"],
  },
  native: {
    file: "src/index.ts",
    source: 'import { cpus } from "node:os";\n\nexport const count = (): number => cpus().length;\n',
    types: ["@types/node"],
    writes: [],
  },
  browser: {
    file: "src/index.ts",
    source: 'export const title = (): string => document.querySelector("h1")?.textContent ?? "";\n',
    types: [],
    writes: [],
  },
  react: {
    file: "src/index.tsx",
    source:
      'import { createRoot } from "react-dom/client";\n\nconst App = () => <h1>Hello</h1>;\n\ncreateRoot(document.body).render(<App />);\n',
    types: ["@types/react", "@types/react-dom"],
    writes: [],
  },
};

const aliasFiles = {
  "tsconfig.aliases.json": JSON.stringify({ compilerOptions: { paths: { "#lib/*": ["./lib/*"] } } }),
  "lib/one.ts": "export const one = 1;\n",
  "index.ts": 'import { one } from "#lib/one.js";\n\nexport const two = one + one;\n',
};

const listFiles = (directory: string): string[] =>
  globSync("**/*.*", { cwd: directory, exclude: (name) => name === "node_modules" }).toSorted();

const examples = readExamples("Quick start");
const overrides = ["Common overrides", "Opting out"].flatMap(readExamples);

test("the quick start has one example per variant", () => {
  const variants = examples.map(({ config }) => /@sheplu\/tsconfig\/(\w+)/.exec(config)?.[1]);
  assert.deepEqual(variants.toSorted(), Object.keys(expectations).toSorted());
});

for (const compiler of compilers) {
  for (const { title, config } of overrides) {
    test(`${compiler.name}: README example "${title}"`, (t) => {
      const directory = createProject(t, {
        files: {
          "tsconfig.json": config,
          "index.ts": 'import { cpus } from "node:os";\n\nexport const count = (): number => cpus().length;\n',
          ...(config.includes("tsconfig.aliases.json") ? aliasFiles : {}),
        },
        types: ["@types/node"],
      });
      installPackage(directory);
      const result = tsc(compiler, directory);
      assert.equal(result.status, 0, result.output);
    });
  }

  for (const { title, config } of examples) {
    test(`${compiler.name}: README example "${title}"`, (t) => {
      const variant = /@sheplu\/tsconfig\/(\w+)/.exec(config)?.[1] ?? "";
      const expected = expectations[variant];
      assert.ok(expected, `no expectation for "${variant}"`);
      const directory = createProject(t, {
        files: { "tsconfig.json": config, [expected.file]: expected.source },
        types: expected.types,
      });
      installPackage(directory);
      const before = listFiles(directory);
      const result = tsc(compiler, directory);
      assert.equal(result.status, 0, result.output);
      assert.deepEqual(
        listFiles(directory).filter((file) => !before.includes(file)),
        expected.writes,
      );
    });
  }

  for (const { title, config } of examples.filter((example) => /tsconfig\/(node|native)"/.test(example.config))) {
    test(`${compiler.name}: README example "${title}" needs "type": "module"`, (t) => {
      const directory = createProject(t, {
        files: { "package.json": "{}", "tsconfig.json": config, "src/index.ts": expectations["node"]?.source ?? "" },
        types: ["@types/node"],
      });
      installPackage(directory);
      const { output } = tsc(compiler, directory);
      assert.match(output, /error TS1295:/);
      assert.match(output, /error TS1287:/);
    });
  }
}
