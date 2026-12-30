<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Built-in Commands vs Scripts

`vp <name>` runs a built-in command. `vp run <name>` runs a `package.json` script or a `vite.config.ts` task. Scripts cannot overwrite built-ins, so `vp dev` and `vp run dev` may do different things. Check `package.json` and `vite.config.ts` first, and run `vp run <name>` when the project defines a script or task with that name.

## Imports

Import `defineConfig` from `vite-plus` in `vite.config.ts`. Import test APIs (`describe`, `it`/`test`, `expect`, `vi`, hooks) from `vite-plus/test`, not from `vitest` or `@jest/globals`. A single `vite-plus` install provides them; `vp test` resolves its bundled Vitest 5 even if `vitest` is not in `package.json`, so run `tsc` and `vp lint` to catch leftover `vitest` imports that npm hoisting masks.

- Keep test configuration in the `test` block of `vite.config.ts` and remove `vitest.config.*` — Vitest loads `vitest.config.*` before `vite.config.ts` and ignores `test` settings in `vite.config.ts` while it exists.
- Custom matchers (`expect.extend`): declare methods directly on `interface Matchers<R extends void | Promise<void> = void | Promise<void>, T = unknown>` inside `declare module 'vite-plus/test'` with `import 'vite-plus/test'`. Keeping `declare module 'vitest'` requires a direct `vitest` dependency pinned to Vite+'s exact bundled version. Return `R` for synchronous matchers and `Promise<void>` for asynchronous matchers. Avoid legacy `Assertion<T>` declarations that return the received type, `unknown` or `any`. Keep generic defaults identical or `tsc` reports `TS2428`.
- Register jest-dom matchers with `import '@testing-library/jest-dom/vitest'` in a file listed in `test.setupFiles` or in each test file that uses them. The root entry targets Jest. For type checking, include the TypeScript setup file in `tsconfig.json` or add `@testing-library/jest-dom/vitest` to `compilerOptions.types`. The `types` entry loads declarations only. With jest-dom `<8` or `TS2428`/`TS2320` in `node_modules` `.d.ts` files, set `skipLibCheck: true` and verify matcher types in `.ts` files with `@ts-expect-error` probes. For global test types without a direct `vitest` dependency, use `"vite-plus/test/globals"` in `tsconfig.json` `types` instead of `"vitest/globals"`.
- Migrating from Jest? Follow `node_modules/vite-plus/docs/guide/migrate-jest.md`: `vp migrate` does not convert Jest tests or config. Move `jest.config.*` into `test` in `vite.config.ts` (merge `setupFiles` + `setupFilesAfterEnv` into `test.setupFiles`), convert `jest.*` to `vi` from `vite-plus/test`, rewrite `moduleNameMapper` aliases/extension regexes (anchor with `^.*` and absolute paths), remove `'jest'` from `tsconfig` `types`, and uninstall `jest`, `ts-jest`/`babel-jest`, `@types/jest`, and `jest-environment-*`.

## Running Scripts

Run TypeScript and JavaScript files with `vpx <file>`, for example `vpx ./scripts/seed.ts --dry-run`. It handles enums, decorators, JSX, and tsconfig `paths`, so do not add `tsx` or `ts-node` to run scripts. `vpx --watch <file>` reruns the file when a file it uses changes, in place of `tsx watch`. `vp node <file>` runs plain Node.js.

## Tool Versions

Run `vp toolchain` to show versions and relationships in the active Vite+
release. Add a tool name to select part of the graph. For example, run
`vp toolchain vite`. Use `--global` to ignore the local `vite-plus` package. Use
`vp why <package>` to show the package-manager dependency graph.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->

# Browser support policy

Target: latest Chrome, Firefox, and Safari, two versions back. For features below that floor: feature-detect and conditionally load a polyfill if one exists; otherwise design a graceful fallback (e.g. customizable `<select>` degrades to the native picker); if neither is practical, the feature is not viable yet. Exceptions are allowed but must be recorded (in an ADR or the component's CSS header).

# Generated files and engines

- After changing a primitive's CSS header, a script's `@fileoverview`, or example HTML, run `vp run generate` (the kit's editor data and each primitive's `src/primitives/<name>/<name>.json`, then the VS Code grammar, Emmet, and snippets). A new or changed `--ui-*` hook or `data-*` attribute needs it too. The generated files' tests compare bytes, so stale output fails `vp run ready`.
- `vp test` runs browser tests in Chromium only. `vp run ready` adds WebKit; run a touched primitive there before calling it done: `ZAZZ_BROWSERS=webkit vp test run <path>` in `packages/core`.
- ESLint lints the HTML (`eslint.config.ts`, `vp run lint:html`), because Oxlint cannot parse it. `vp migrate` replaces that with `vp lint` and an `.oxlintrc.json`, and then no HTML is linted. After running it, restore `eslint.config.ts`, the `eslint` dev dependency, and the `lint:html` and `fmt:html` scripts, and delete `.oxlintrc.json`.

# Repository layout

- `packages/core`: `@zazz-ui/core`, the Zazz Design System (published to npm; releases follow the `zazz-version-bump` skill). Components are co-located under `src/primitives/<name>/` (css + ts + example html); base layers and shared runtime under `src/base/`; entries `src/index.css` / `src/index.ts`. Scripts are TypeScript compiled in-place to readable `.js` + `.d.ts` (gitignored, published). Authoring rules: `packages/core/CONVENTIONS.styles.md` and `packages/core/CONVENTIONS.scripts.md`.
- `packages/cli`: `zazz-ui`, the CLI that vendors the kit into a project (`init`, `add`, `update`, `diff`, `codemod`); ADR-0006 and ADR-0009.
- `packages/eslint-plugin`: `@zazz-ui/eslint-plugin` (private), the `<ui-debug>` audit as html lint rules. Both share `packages/core/src/primitives/debug/audit-core.ts`; identities and hooks come from the generated `packages/core/editor/zazz.lint-data.json`. Wired up in the root `eslint.config.ts` (HTML only; Oxlint owns JS/TS) and run with `vp run lint:html`.
- `packages/language-server`: `@zazz-ui/language-server` (private), an LSP server for Zazz in HTML. `src/html/` is the html-eslint adapter the ESLint plugin also uses; `src/service/` holds one pure module per feature (diagnostics, completion, hover, inlay hints, folding, imports, head-block auto-imports), reading `packages/core/editor/zazz.language-data.json` (identity owners, CSSDoc headers, hook defaults, resolved tokens).
- `packages/vscode`: `zazz-vscode` (private), the VS Code extension: a thin client over the server, plus a generated TextMate injection grammar, fragment snippets, Emmet abbreviations, color swatches, and page templates. `vp run zazz-vscode#package` builds a `.vsix`; the repo's `.vscode/settings.json` assumes it is installed (Zazz squiggles and `source.fixAll.zazz` on save come from it). The `zazz.languages` setting extends the features to templating languages (`astro`, `razor`, `erb`, `phoenix-heex`, …); the server masks their expressions before parsing (`packages/language-server/src/html/holes.ts`).
- `apps/experiments`: a private Vite app (package name `experiments`) for authoring UI patterns against the kit by hand (`vp run playground` alone, or `vp run dev` with the docs site). It imports `@zazz-ui/core` sources from the workspace, so core edits hot-reload; `<ui-debug>` runs in dev.
- `apps/docs`: the documentation site (Astro 7 + Markdoc + Pagefind, built with Zazz itself). Content is `.mdoc` under `src/content/{docs,api,blog}`; the API reference tables are generated at build from the kit's data (`src/lib/api/*`), and `src/pages/zazz/[...path].ts` serves the kit's `src/` and `dist/` at `/zazz/*` for previews and the playground. `vp run docs#dev` / `docs#build` / `docs#test` / `docs#links` / `docs#check` (`astro check`, which runs on the TypeScript 6 pinned in this app only; the rest of the repo uses 7). Astro 7's `dev` and `preview` are daemons (`astro dev stop|status|logs`).

When building or styling UI anywhere in this repo, use the Zazz design system: markup rules in `packages/core/AUTHORING.md` (identities, presets, slots, utilities), design guidance in the `zazz` skill (`skills/zazz/`, symlinked into `.claude/skills/`). `skills/` holds the public agent skills, installed with `npx skills add dereknelsen/zazz-ui`; repo-only skills (such as `zazz-version-bump`) stay in `.claude/skills/` with `metadata.internal: true`. Cursor and Copilot read the same rules through `.cursor/rules/zazz-markup.mdc` and `.github/instructions/zazz-markup.instructions.md`.

## Agent skills

### Issue tracker

Issues live as local markdown files under `.scratch/<feature>/` in this repo. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: one `CONTEXT.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
