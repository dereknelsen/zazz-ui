# zazz-ui

The CLI for the [Zazz Design System](https://zazz.sh). It copies primitives from [`@zazz-ui/core`](https://www.npmjs.com/package/@zazz-ui/core) into your project so you own the code, and it records where every file came from so future updates can merge instead of overwrite.

```bash
pnpm dlx zazz-ui init
pnpm dlx zazz-ui add button combobox
```

(`npx zazz-ui …` works too.)

## What init does

`init` vendors the base platform into `zazz/` (or `--dir <path>`): the css layers (tokens, reset, typography, generated utilities), the core runtime scripts (plus the scroll-state polyfill, which `index.js` loads only in browsers without container scroll-state queries), an `index.css` and `index.js` entry pair, and a `head.html` snippet to paste into your `<head>` (fonts, import map, polyfills, theme persistence). It also writes `zazz.json`, which records the kit version and a hash of every vendored file's original bytes.

Flags: `--dir <path>`, `--name <name>` (see [rename](#what-rename-does)), `--ts` (vendor TypeScript sources instead of compiled js, plus the kit's ambient `globals.d.ts`), `--legacy <path>` (wire an existing stylesheet into the `legacy.imports` cascade sublayer), `--no-fonts`, `--no-theme-script`. Re-running `init` repairs the tree: missing files come back, files you edited are left alone.

## What add does

`add <primitive...>` resolves the primitives you ask for plus everything they depend on (adding `combobox` brings `select`, `fields`, `popover`, `button`, `kbd`, and `badge`), copies the files at your project's recorded kit version (with each primitive's data file, `primitives/<name>/<name>.json`, from kits that ship one), and inserts the entry imports at the right cascade position. Your edits to vendored files are never touched. `--examples` also copies the primitive's example markup. `--font` also copies a primitive's optional font and imports it (`codearea` has one, 0.9 MB); run it later on a primitive you already have to add the font then.

## What update does

`update [@version]` moves the whole project to a new kit version (default latest). Because `zazz.json` records the pristine hash of every file at vendor time, update knows exactly which files you've touched: unedited files silently take the new version, files you edited where upstream didn't move stay yours, and non-overlapping changes merge automatically. Only a real conflict asks you anything, with four ways out: write git-style conflict markers to resolve in your editor, keep your version, take theirs, or skip. Skipping rolls back that whole primitive (or the base platform) so a re-run offers the merge again, and the command exits 2 so CI can tell "needs a human" from "broken". Non-interactive runs skip conflicts unless you pass `--keep`, `--theirs`, or `--markers`.

Naming primitives narrows the update (`update @0.5.0 button`): only those move, the base platform stays put, and `zazz.json` records the version skew per primitive. New dependencies a primitive gains are vendored automatically, files removed upstream are cleaned up (or kept, if you edited them), and the relevant slice of the kit's changelog prints before anything happens, breaking changes flagged.

`diff [@version] [name...]` shows all of it read-only: your files against the target version's exact bytes, plus the changelog slice. `--upstream` compares pristine-to-pristine instead, ignoring your edits.

## What rename does

`rename <name>` replaces the name "zazz" in a vendored kit, for white-label work. To start a project that way, use `init --name <name>`.

```bash
zazz-ui rename acme --dir acme
```

It renames files (`base/acme-element.js`), events (`acme:dialog-open`), the runtime API (`window.Acme`), storage keys, and comments. Edits you made to vendored files are kept. In your own code it updates the kit's events, `window.Zazz`, storage keys, and imports, under the project root or the paths you name. It lists other files that mention "zazz" and leaves them alone. `add`, `update`, and `diff` use the new name from then on.

- `--dir <path>` also moves the vendored directory, which must stay beside the old one. Links to the kit's files in your code follow.
- `--dry-run` writes nothing.
- `rename zazz` restores the original name.

Names are lowercase words joined with hyphens (`acme-shop` gives `window.AcmeShop`). Afterward, paste `head.html` into your `<head>` again. On a live site, sizes visitors saved in a resizable layout reset once, because the storage key changed.

`zazz.json` keeps its name, because the CLI finds your project by it; it doesn't need to be deployed. `data-ui`, `<ui-*>`, and `--ui-*` don't change.

## What codemod does

`codemod data-font [@version] [paths...]` moves a project to typography roles in `data-font`. It rewrites `data-ui="text-sm"` to `data-font="sm"` and `data-ui="text-link"` to `data-ui="link"`, keeps any identity that shared the attribute (`data-ui="badge text-xs"` becomes `data-ui="badge" data-font="xs"`), and rewrites quoted selectors (`[data-ui~="text-sm"]` becomes `[data-font="sm"]`).

It reads markup, templates, scripts, and stylesheets under the project root, or under the paths you name. It skips every vendored kit directory, `node_modules` and other dependency and build folders, dot-directories, a top-level `vendor` or `tmp`, minified files, and plain Markdown. Name a file to rewrite it anyway; a vendored kit file is never rewritten.

In a vendored project it handles the kit as well. If the recorded kit predates `data-font`, it runs `update` first, to latest or to the `@version` you pass. That update brings the new `_variables.css` and `_typography.css`, and `--keep`, `--theirs`, and `--markers` answer its conflicts. Then it runs `add` for the primitives your markup uses: `font`, and `link` and `prose` where they appear. Without a `zazz.json` it rewrites the markup and leaves the kit to you.

It only moves what it can move safely. It leaves these as written, lists the ones it finds, and exits with code 2:

- an element with two roles, or one that already has `data-font`
- a value with template syntax among its tokens (`data-ui="text-sm {{ extra }}"`)
- a role set from script (`el.setAttribute("data-ui", "text-xs")`, `data-ui={…}`)
- an unquoted selector (`[data-ui~=text-sm]`)
- a file that is not UTF-8 or is over 2 MB

The list covers the common ways a role is set, not every one; search for `text-` afterward if your templates build `data-ui` in unusual ways. `--dry-run` prints the files and counts and writes nothing. A second run changes nothing.

### small-sizes

`codemod small-sizes [paths...]` handles the small control sizes the kit removed: `data-button-size` and `data-toggle-size` no longer take `"sm"` or `"icon-sm"`. It asks what to do; removing them is the default, and it is the answer under `-y` or without a terminal.

- **Remove**: rewrites the markup. `"sm"` is dropped and `"icon-sm"` becomes `"icon"`, quoted or not, with or without spaces around `=`. A selector (`[data-button-size="sm"]`), a size set from script, or a template value is listed for review, left as written, and the command exits with code 2.
- **Keep** (`--restore`, or pick it at the prompt): leaves the markup alone and adds the removed rules back. In a vendored project they go at the end of the vendored `button.css` and `toggle.css`, where `update` merges them like any edit of yours. Without a `zazz.json`, and for button or toggle when it isn't vendored, they go in `zazz-small-sizes.css` at the project root (added to the end if the file exists), which you load after the kit's stylesheet. It recognizes its own rules by their header, so running it again adds nothing twice, and on a vendored kit old enough to still have the sizes it adds them anyway, so the next `update` can't drop them. Inside an input group or a password group a small size wins over the size the group gives its buttons.

Fields never had a small size and are not touched. `--dry-run` writes nothing.

### lightbox

`codemod lightbox [@version] [paths...]` moves a lightbox to the markup `@zazz-ui/core` 0.18 uses: triggers in the page, targets in a stage, and thumbnails as a variant of the carousel's dots. It renames the slots, the `data-carousel-thumbs-*` options, quoted selectors, and the `--ui-lightbox-thumb-*` and `--ui-lightbox-slide-*` hooks. It connects each slide in the page to the one in the dialog with an `id`.

In a vendored project whose lightbox or carousel is older than 0.18 it runs `update` first, to latest or to the `@version` you pass. If that kit still has no stage, it stops and rewrites nothing.

It converts a lightbox whole or leaves it exactly as written. It lists these and exits with code 2:

- slides written by a loop or a template block, or a computed slot or id
- a page and a dialog with different numbers of slides
- a dialog with no `id`, or a lightbox split across files
- a slot set from script, an unquoted selector, and the hooks with no replacement (`--ui-lightbox-aspect`, `--ui-lightbox-object-fit`)

It also lists what now looks different and needs a check by eye: images that were cropped to 3:2, and a stage with no name. Those don't change the exit code. `--dry-run` writes nothing, and a second run changes nothing. The full guide is [Upgrading a lightbox](https://zazz.sh/docs/concepts/upgrading-lightbox/).

### hook-lengths

`codemod hook-lengths [paths...]` moves scale numbers off the kit's hooks. From `@zazz-ui/core` 0.18, only style utilities take a number (`--px: 2`); a `--ui-*` hook that holds a length drops one. A number on the space or radius scale becomes its token (`--ui-button-px: 2` becomes `var(--space-xs)`), and any other becomes a multiple (`calc(var(--spacing) * 3)`). `0` stays, because it is a length too.

It rewrites `style` attributes, stylesheets, quoted object keys (`{ "--ui-button-px": 2 }`), and `setProperty()` calls. It also rewrites your edits inside a vendored kit, which the other codemods leave alone. Hooks that hold a plain number (`--ui-carousel-slides`, a `-leading` or `-opacity`) and your own `--ui-*` properties are not touched. A value built by a template or a script is listed for review, and the command exits with code 2.

The rewritten values work on older kits as well, so you can run it before you update. It does not update the kit. `--dry-run` writes nothing.

## Owning the code

There is no runtime dependency on `@zazz-ui/core`. The files in `zazz/` are yours: edit them, delete what you don't want, commit them like any other source. `zazz.json` is what makes that safe, and `update` is what makes it cheap.

## Requirements

Node 22.22+ (or 24.15+). Works with `@zazz-ui/core` 0.1 through 0.18 (manifest v1–v2); given a newer kit, the CLI tells you to upgrade it. Works offline once a kit version is cached; respects your `.npmrc` (registries, proxies, auth). `--registry`, `--offline`, and `--prefer-offline` are available on every command.

## License

MIT. Part of the [zazz-ui](https://github.com/dereknelsen/zazz-ui) monorepo.
