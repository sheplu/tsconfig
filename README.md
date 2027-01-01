# @sheplu/tsconfig

Reusable, fully-descriptive TypeScript 6 and 7 `tsconfig` bases.

Every compiler option that works on both versions is set **explicitly** in the base or a variant, even when the value matches the default, or [named below](#what-is-intentionally-omitted) with the reason it is left out. Extending a config tells you at a glance exactly what is enforced — no hidden defaults, no guessing which flag changed between TS versions.

## Why

Most shared tsconfigs set only a handful of "interesting" fields and inherit the rest from TypeScript's defaults. That is compact, but the defaults change between versions (TS 6 flipped `strict`, `module`, `target`, `noUncheckedSideEffectImports`, and more), so two years from now you can't tell whether a flag is deliberate or just what the compiler happened to default to.

This package takes the opposite stance: the base is long on purpose. If a flag is in the file, a human chose its value.

## Requirements

- TypeScript `^6.0.0 || ^7.0.0` (peer dependency — `outFile`, `moduleResolution: classic`, and the `amd`/`umd`/`systemjs`/`none` module kinds are deprecated in TS 6 and removed in TS 7, so this package leaves them out)

## Install

```sh
npm install --save-dev @sheplu/tsconfig typescript
```

The package is not on npm yet ([#3](https://github.com/sheplu/tsconfig/issues/3)). Until the first release, run `npm pack` in a clone of this repository and install the `.tgz` file it creates.

## Variants

| Variant    | Extends   | `target` | `lib`                         | `module`   | `moduleResolution` | Emits       | Use for                                                             |
| ---------- | --------- | -------- | ----------------------------- | ---------- | ------------------ | ----------- | ------------------------------------------------------------------- |
| `base`     | —         | es2025   | es2025                        | nodenext   | nodenext           | yes         | Starting point for custom variants                                  |
| `node`     | base      | es2025   | es2025                        | nodenext   | nodenext           | yes         | Node.js libraries, services, CLIs (build → `dist/`)                 |
| `native`   | node      | es2025   | es2025                        | nodenext   | nodenext           | **no**      | Projects run directly by Node, bun or tsx — no build step           |
| `browser`  | base      | es2022   | es2022 + dom                  | preserve   | bundler            | **no**      | Browser apps processed by a bundler (Vite, esbuild, webpack, Rollup) |
| `react`    | browser   | es2022   | es2022 + dom                  | preserve   | bundler            | **no**      | React apps (automatic JSX runtime, `jsxImportSource: react`)        |

## Quick start

The Node and native examples need two things in your project:

- the Node types: `npm install --save-dev @types/node`
- `"type": "module"` in your `package.json`. Without it, TypeScript treats `.ts` files as CommonJS and rejects `import` and `export` (`TS1295`, `TS1287`).

### Node library (emits `dist/`)

```jsonc
{
  "extends": "@sheplu/tsconfig/node",
  "include": ["src/**/*"],
  "exclude": ["${configDir}/dist", "${configDir}/coverage"],
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src"
  }
}
```

### Native TS execution (no build step, relative imports end in `.ts`)

```jsonc
{
  "extends": "@sheplu/tsconfig/native",
  "include": ["src/**/*.ts"],
  "exclude": ["${configDir}/dist", "${configDir}/coverage"]
}
```

Run it directly:

```sh
node src/index.ts
# or
bun src/index.ts
# or
tsx src/index.ts
```

Node runs `.ts` files without a flag since 22.18 and 23.6. `ts-node` doesn't work with this package.

### Browser app with a bundler

```jsonc
{
  "extends": "@sheplu/tsconfig/browser",
  "include": ["src/**/*"]
}
```

### React app

```sh
npm install react react-dom
npm install --save-dev @types/react @types/react-dom
```

```jsonc
{
  "extends": "@sheplu/tsconfig/react",
  "include": ["src/**/*"]
}
```

## What the base enforces

What `base` turns on. Each variant section below says what it changes:

- **All strict checks** — `strict: true` plus every individual `strict*` flag explicitly set, so nothing relies on a future default change
- **Extra soundness** — `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `noPropertyAccessFromIndexSignature`, `useUnknownInCatchVariables`
- **Hygiene** — `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters`, `allowUnreachableCode: false`, `allowUnusedLabels: false`
- **Module safety** — `isolatedModules` + `verbatimModuleSyntax` (forces explicit `import type`, keeps files transpilable by swc/esbuild/Node's strip-types), `moduleDetection: force`, `noUncheckedSideEffectImports`, `forceConsistentCasingInFileNames`
- **Emit safety** — `noEmitOnError: true`, declarations + source maps on by default (`native` turns them off)
- **Same result on TypeScript 6 and 7** — `stableTypeOrdering: true` makes TypeScript 6 order union types like TypeScript 7, so the same code gives the same declarations more often

## What each variant adds on top

### `node`

- `types: ["node"]` — you still need to install `@types/node`

Everything else comes from the base, which already targets Node: `target: es2025`, `lib: ["es2025"]`, and `nodenext` modules, which follow the `type`, `exports` and `imports` fields of `package.json`.

For a library:

- `stripInternal` is off. It removes everything marked `@internal` from the `.d.ts` files without checking that the public types still work. If you turn it on, also check the `.d.ts` files with `skipLibCheck: false`.
- Don't export a `const enum`. Projects with `verbatimModuleSyntax`, which the base turns on, can't use it (`TS2748`). Export a normal enum or a constant object.

### `native`

Extends `node` and flips the emit-related flags so tsc acts as a pure type-checker:

| Flag | Value | Why |
| --- | --- | --- |
| `noEmit` | `true` | No build step — the runtime strips types |
| `allowImportingTsExtensions` | `true` | Source files write `./foo.ts` directly |
| `rewriteRelativeImportExtensions` | `true` | If you ever *do* emit, rewrites `./foo.ts` → `./foo.js` |
| `erasableSyntaxOnly` | `true` | Forbids TypeScript syntax that Node can't erase: enums, namespaces that contain code, parameter properties, `import =` |
| `sourceMap`, `declaration`, `declarationMap` | `false` | Redundant when nothing is emitted |

Use this when Node, `bun` or `tsx` runs your `.ts` files, so you never ship compiled `.js`.

Two mistakes pass the type check and then fail in Node:

- **A relative import that ends in `.js`** while only the `.ts` file exists (`ERR_MODULE_NOT_FOUND`). Write `./file.ts`.
- **Decorators** (`SyntaxError`). Node doesn't support them yet.

### `browser`

- `target: es2022` (widely supported by evergreen browsers without polyfills)
- `lib: ["es2022", "dom"]` — the same level as `target`, because TypeScript does not add polyfills. If your browsers or polyfills provide newer APIs, set a newer `lib` in your own config. `dom.iterable` is not needed: since TypeScript 6, `dom` contains it
- `module: preserve`, `moduleResolution: bundler` — tells tsc that a bundler owns the module system
- `noEmit: true` — tsc only checks types, the bundler writes the output. To write files with tsc, for example for a component library, set `noEmit: false`, `outDir` and `rootDir` in your own config

### `react`

Extends `browser` and turns on the automatic JSX runtime:

- `jsx: react-jsx`
- `jsxImportSource: react`

The options of the classic JSX runtime (`jsxFactory`, `jsxFragmentFactory`, `reactNamespace`) don't apply to the automatic runtime, so they are left out.

## What is intentionally omitted

The base leaves these options alone. A test compares this list with the options of both compilers.

- **Project-local paths** (you set these in your own `tsconfig.json`): `rootDir`, `outDir`, `declarationDir`, `tsBuildInfoFile`, `mapRoot`, `sourceRoot`, `files`, `include`, `exclude`, `references`
- **Lookup of type packages**: `typeRoots` — it is relative to the file that sets it, so in a shared config it points inside the installed package
- **Project-specific lists**: `paths`, `rootDirs`, `moduleSuffixes`, `customConditions`, `plugins` — an empty value in the base would erase the one from a config listed before this package. `types` is the exception: the base sets it to `[]` on purpose, so that installed `@types` packages are not all included
- **No effect here**: `skipDefaultLibCheck` — `skipLibCheck: true` already covers it
- **Depends on where tsc runs**: `pretty` — `true` would write color codes into files and CI logs
- **Set by another option**: `incremental` — `composite: true` needs it on, and fails with `TS6379` if the base sets it to `false`
- **Classic JSX runtime**: `jsxFactory`, `jsxFragmentFactory`, `reactNamespace` — not used by the automatic runtime of the `react` variant
- **Deprecated in TypeScript 6, removed in 7**: `baseUrl`, `outFile`, `downlevelIteration`
- **Already removed in TypeScript 6**: `charset`, `importsNotUsedAsValues`, `keyofStringsOnly`, `noImplicitUseStrict`, `noStrictGenericChecks`, `out`, `preserveValueImports`, `suppressExcessPropertyErrors`, `suppressImplicitAnyIndexErrors`
- **Diagnostics** (useful for one run, on the command line): `diagnostics`, `explainFiles`, `extendedDiagnostics`, `generateCpuProfile`, `generateTrace`, `listEmittedFiles`, `listFiles`, `traceResolution`
- **Watch and editor tuning** (each project decides): `preserveWatchOutput`, `assumeChangesOnlyAffectDirectDependencies`, `watchOptions`, `typeAcquisition`
- **Migration**: `ignoreDeprecations` — it hides the messages that tell you to update a config
- **TypeScript 7 only**: `deduplicatePackages`, `disableDynamicImportExtensionRewriting`, `checkers`, `singleThreaded`, `quiet`, `pprofDir` — TypeScript 6 rejects them

## Common overrides

Whatever the variant, these belong in your own `tsconfig.json` and not in the shared base:

| Option | Typical value | Why |
| --- | --- | --- |
| `include` | `["src/**/*"]` | Which files are part of the program |
| `exclude` | `["${configDir}/dist", "${configDir}/coverage"]` | `${configDir}` is the folder of your own `tsconfig.json`, even when a config you extend uses it |
| `outDir` | `"dist"` | Where `.js` is emitted |
| `rootDir` | `"src"` | Controls the layout inside `outDir` |
| `types` | `["node", "vitest", ...]` | The base leaves this empty to avoid pulling in unwanted ambient types |
| `paths` | your alias map | Project-local aliases |

### Extending several configs

When two configs set the same option, the last one in the list wins. Put this package first and your own configs after it:

```jsonc
{
  "extends": ["@sheplu/tsconfig/node", "./tsconfig.aliases.json"]
}
```

## Opting out

### Need to relax a strict rule

The base sets `strict` and each of its rules, so `"strict": false` alone changes almost nothing. Turn off the rule you mean:

```jsonc
{
  "extends": "@sheplu/tsconfig/node",
  "compilerOptions": {
    "noPropertyAccessFromIndexSignature": false
  }
}
```

### Need to pin a specific Node version

The base uses `module: nodenext` and `moduleResolution: nodenext`, which follow the newest Node behavior supported by your TypeScript version. To keep the module rules of Node 20, override both:

```jsonc
{
  "extends": "@sheplu/tsconfig/node",
  "compilerOptions": {
    "module": "node20",
    "moduleResolution": "node16"
  }
}
```

There is no `node20` value for `moduleResolution`: `node16` is the one that goes with it.

This only changes the module rules. If your code runs on an older Node version, also set a matching `target` and `lib`, and install the `@types/node` version for it. The base accepts ES2025 APIs, and an older Node version may not have all of them.

## Versions and updates

A stricter option can break the build of a project, so the version number tells you what to expect:

| Change | Before 1.0 | From 1.0 |
| --- | --- | --- |
| Can cause new type errors, or changes the files that `tsc` writes | minor (`0.1.0` → `0.2.0`) | major |
| New variant, or support for a new TypeScript version | minor | minor |
| Anything else | patch | patch |

The [changelog](CHANGELOG.md) lists the changes of each version.

Projects don't get a new version by themselves: the lock file keeps the installed one, and `^0.1.0` doesn't accept `0.2.0`. To update a project:

1. Read the changelog.
2. Run `npm install --save-dev @sheplu/tsconfig@latest`.
3. Run the type check and the build of the project.

To keep many projects in sync, let Dependabot or Renovate open these updates as pull requests, so the CI of each project checks them.

To prepare a release of this package, open a pull request that updates `version` in `package.json` and the changelog.

## Validating the configs locally

```sh
npm test
```

Packs the package, installs it in temporary projects outside the repository, and uses it there with TypeScript 6 and TypeScript 7:

- every variant compiles real code; the compiled output of a `node` project runs, and a `native` project runs from its `.ts` files
- the examples of this README compile
- code that breaks a rule is rejected with the expected error

The tests need Node.js 24 or later. They don't run on Windows.
