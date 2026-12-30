# White-labeling renames the kit where the CLI reads it

Status: accepted (2026-12-30). Builds on [ADR-0006](./0006-cli-vendors-from-npm-tarball.md) and [ADR-0009](./0009-provenance-recorded-three-way-update.md).

A vendored project can carry another name in place of "zazz": `zazz-ui init --name acme` starts one, `zazz-ui rename acme` converts one that exists. `zazz.json` records `brand: { name }`, and every command reads the kit through that name.

## Context

- Some client work can't show the kit's name. A neutral markup prefix doesn't solve that: the name is in file names (`base/zazz-element.js`), 13 `zazz:*` events, `window.Zazz`, the element classes, storage keys, and comments.
- A one-time search and replace breaks `update`. The merge ancestor and the target come from the tarball under the old name, so every renamed line reads as a local edit and every later change to it as a conflict.

## Decision

- **Rename at the read boundary.** `brandKit` wraps a `ResolvedKit`: its manifest paths, `readFile`, `has`, and `buildHead` all give renamed output. `init`, `add`, `update`, and `diff` need no knowledge of brands. Hashes in `zazz.json` are of the renamed pristine bytes, which any machine can reproduce from the tarball and the name.
- **Rules work within one line.** Renaming an edited file and renaming its pristine copy then agree on every line the user didn't touch, so the edit survives the next merge.
- **The rename is retroactive and reversible.** An unedited file takes the new copy. An edited one is renamed in place when coming from "zazz". From another name the change is merged in, because the word alone is ambiguous there: the kit's examples have an "Acme" of their own.
- **The project's own code follows only where it uses the runtime**: event names, storage keys, `window.Zazz`, the element classes, and imports of the kit's files. Other mentions are listed, not changed.
- **The vendor directory moves only with `--dir`**, because pages link to it.

## Consequences

- `zazz.json` keeps its name; the CLI finds a project by it. It isn't served. A handover can leave it out, at the cost of `update`.
- URLs are never renamed, except the kit's own site in examples, which becomes `example.com`.
- Storage keys change with the name, so sizes a visitor saved in a resizable layout reset once on a live site. A server that reads the `zazz-resizable-*` cookie needs the new name.
- CLIs before 0.3.6 drop `brand` when they rewrite `zazz.json`. Use one at least that new on a renamed project.
- `data-ui`, `<ui-*>`, and `--ui-*` don't change. If the kit gets a markup prefix of its own, `brand` gains a `prefix` beside `name`, applied at the same boundary.
- The rename doesn't alter the license. The kit is MIT, which asks that its notice go with substantial copies.
