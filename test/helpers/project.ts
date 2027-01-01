import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { TestContext } from "node:test";
import { fileURLToPath } from "node:url";

export interface Compiler {
  name: string;
  bin: string;
}

export interface ProjectOptions {
  files: Record<string, string>;
  types?: string[];
}

export interface TscResult {
  status: number;
  output: string;
}

const root = fileURLToPath(new URL("../../", import.meta.url));

export const compilers: Compiler[] = [
  { name: "TypeScript 6", bin: join(root, "node_modules/@typescript/typescript6/bin/tsc6") },
  { name: "TypeScript 7", bin: join(root, "node_modules/typescript/bin/tsc") },
];

let tarball: string | undefined;

function pack(): string {
  if (tarball === undefined) {
    const destination = mkdtempSync(join(tmpdir(), "tsconfig-pack-"));
    process.on("exit", () => rmSync(destination, { recursive: true, force: true }));
    const stdout = execFileSync("npm", ["pack", "--json", "--pack-destination", destination], {
      cwd: root,
      encoding: "utf8",
    });
    const [info] = JSON.parse(stdout) as { filename: string }[];
    if (info === undefined) {
      throw new Error("npm pack --json returned no file info");
    }
    tarball = join(destination, info.filename);
  }
  return tarball;
}

export function createProject(t: TestContext, options: ProjectOptions): string {
  const directory = mkdtempSync(join(tmpdir(), "tsconfig-test-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const files = { ...options.files };
  if (!("package.json" in files)) {
    files["package.json"] = JSON.stringify({ type: "module" });
  }
  for (const [name, content] of Object.entries(files)) {
    const path = join(directory, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  for (const name of options.types ?? []) {
    const link = join(directory, "node_modules", name);
    mkdirSync(dirname(link), { recursive: true });
    symlinkSync(join(root, "node_modules", name), link, "dir");
  }
  return directory;
}

export function installPackage(directory: string): void {
  const destination = join(directory, "node_modules", "@sheplu", "tsconfig");
  mkdirSync(destination, { recursive: true });
  execFileSync("tar", ["xzf", pack(), "-C", destination, "--strip-components=1"]);
}

export function tsc(compiler: Compiler, cwd: string, ...args: string[]): TscResult {
  const result = spawnSync(process.execPath, [compiler.bin, "--pretty", "false", ...args], {
    cwd,
    encoding: "utf8",
  });
  return {
    status: result.status ?? 1,
    output: result.stdout + result.stderr + (result.error?.message ?? ""),
  };
}
