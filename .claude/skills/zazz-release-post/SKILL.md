---
name: zazz-release-post
description: Write a Zazz release post (apps/docs/src/content/blog/zazz-0-N.mdoc) in Derek's voice and structure, from the version's CHANGELOG entry. Use when drafting, revising, or reviewing a release post, release notes, or a blog announcement for a @zazz-ui/core minor release, including as step 4 of zazz-version-bump.
metadata:
  internal: true
---

# Zazz release post

A release post tells someone who already uses Zazz what changed, why, and what they have to do about it. It is written by Derek, in the first person singular when he speaks at all. The model posts are `zazz-0-10.mdoc` (big, opinionated), `zazz-0-16.mdoc` (mostly breaking), and `zazz-0-17.mdoc` / `zazz-0-15.mdoc` (small). Read the newest one before writing. Ignore `zazz-0-5-alpha.mdoc`: it predates the style.

## 1. Gather

1. Read the version's section in `packages/core/CHANGELOG.md`, and the diff since the last `core-v*` tag for anything the changelog states too tersely.
2. Sort every entry into one of three piles:
   - **Headline**: changes a reader would notice or act on. 1–4 of them, each gets its own `##` section.
   - **Smaller things**: real but minor changes a user can see (a new variant, a fixed bug, a keyboard fix).
   - **Skip**: internal refactors, tests, tooling, anything with no effect on markup, CSS, or behavior.
3. Every BREAKING entry goes in the Migrating list, whichever pile it is in.

## 2. Frontmatter

```yaml
---
title: "Zazz 0.N alpha"
description: "Zazz 0.N alpha <verb>s <headline 1>, <verb>s <headline 2>, and <verb>s <headline 3>."
date: YYYY-MM-DD # the release date
draft: true # Derek flips it; ask before setting false unless he asked for the post
tags: ["release"]
release: "0.N.0" # lists the release's pages below the post
---
```

The description is one sentence. It starts with "Zazz 0.N alpha", then a verb per headline change in plain words (gives, moves, drops, adds, lets, fixes, renames, retires). No adjectives about the release itself.

## 3. Structure

In this order:

1. **Bold lede paragraph.** The whole paragraph is wrapped in `**…**`. Formula:
   - Sentence 1 names the release's character: "Zazz 0.N alpha is a small release about X." / "is a cleanup release, and most of it breaks something." / "is a phone release." / "is mostly about grids." / "is about things you drag." Or it opens with the main verb: "Zazz 0.10 alpha removes the switches."
   - Then one short sentence per headline change, in the order the sections appear.
   - Last sentence counts the breaking changes and points to the end: "One change breaks themes that styled the meter through the progress hooks; the migration note at the end covers it." / "Three changes need attention when you update; the migration list at the end covers them." Use "note" for one item, "list" for several. If nothing breaks, say so plainly.
2. **One `##` section per headline change.** See section formula below.
3. **`## Smaller things`** (optional): bullets, one or two sentences each. Lead with a bold name (`**Avatar** is a primitive: …`) when the bullets cover different primitives. A fix can end on a bare "Fixed."
4. **`## Migrating`**: always last among the sections (only when something breaks or needs action). Bullets, imperative, one change each. Start with "Update the CLI first (`zazz-ui` X.Y.Z), then run `npx zazz-ui update` in a vendored project." when a CLI release goes with it.
5. **Closing line** (optional): "The [changelog](https://github.com/dereknelsen/zazz-ui/blob/main/packages/core/CHANGELOG.md) has every entry." Add that `npx zazz-ui update` prints the slice for vendored files when it is useful.

Length follows the release: about 550 words for a small one, 900–1200 for a big one. Don't pad a small release.

Don't write a list of updated primitives or pages yourself. The site adds it below the post, from the `release` version's entry in `apps/docs/src/releases.ts` (step 4 of `zazz-version-bump`). Without that entry the build fails, so add it with the post.

## 4. Headings

Name the outcome in plain words, as a phrase a user would say. Sentence case. Code in backticks is fine.

- Good: "One track for three controls", "Switches are gone", "`data-theme` is back", "A grid that counts its children", "Touch spacing, take two", "Typography roles get their own attribute", "Back and Forward have one owner", "Opt a region out".
- Not: "Introducing …", "New: …", "Improvements to …", "Track tokens", a bare primitive name with no claim.

## 5. Section formula

Each headline section moves through these beats, skipping any that don't apply:

1. **Before.** What the kit did through the last version, stated concretely, and why that was a problem. Name the exact difference ("the progress bar had a 1px border the slider didn't"), the symptom a user saw ("pressing Back redrew the page twice, and whichever finished last won"), or the design reason ("`data-ui` was meant to say what an element is").
2. **The change.** Open with "In 0.N …" or "0.N adds …". One or two sentences.
3. **Code.** The smallest example that shows it:
   - Markup changes: before and after in one `html` block, labelled with comments `<!-- 0.15 -->` / `<!-- 0.16 -->`.
   - New hooks or tokens: a `css` block of `:root { … }` with the real defaults (use `…` for a computed value).
   - A command: a `bash` block with the exact `npx zazz-ui …` line.
4. **Consequences.** What still works and what wins ("Each control's own hooks … still work and still win"), how to keep the old look ("Set `--ui-meter-corner-shape: round` to keep pill ends"), browser fallback ("In a browser without it, the attribute does nothing"), and anything that got worse.
5. **Clip** (optional): when a concept moves (a drag, a layout or state change), build one with the `zazz-release-clip` skill and place its tag (`{% name-clip /%}`) after the paragraph that explains it.
6. **Link** (optional): a relative link to the reference page for details, e.g. `The [navigation reference](/api/javascript/navigation/#…) has the details.`

## 6. Migrating bullets

- One action per bullet, imperative: "Rename …", "Replace …", "Set …", "Drop it."
- Write old → new with both names in backticks: `` `data-ui-no-drag` → `data-draggable="false"` ``. Many renames can share one bullet as a comma list.
- Say what breaks if they do nothing when it isn't obvious: "An old name is ignored, so a page on `data-ui-navigation="swap"` goes back to full page loads."
- Give the way to keep the old look for every visual change: the exact hook and value.
- Name the codemod or audit that finds leftovers when one exists (`npx zazz-ui codemod …`, `<ui-debug>`, the ESLint plugin).

## 7. Voice

This is the quiet, technical register of Derek's voice. His full profile is the personal `write-like-derek` skill (register D). Where the two disagree, this file wins for release posts. Social cues (a joke kicker, a wry parenthetical, a "Third time." beat) are allowed but rare: at most one or two per post, and none is fine.

- **Plain, short, declarative sentences.** Present tense for the kit now, past tense for how it was. One idea per sentence.
- **"You" for the reader.** "I" for Derek's reasoning and taste, sparingly (zero to a few times a post): "The idea never sat right with me.", "I like it more every day.", "I think that's the better curve." Never "we", never "the team".
- **Explain why.** Every change gets its reason, in terms of what a user hit, not internal architecture.
- **Admit costs and reversals.** "One thing got worse." "This attribute has moved twice before … Third time." "0.6 walks back one experiment from 0.5." Dry, brief, no apology.
- **Concrete over general.** Real numbers (44px, 4.5:1, 10 spacing steps), real names (`--ui-field-track-h`), real browsers (Safari, Firefox), real libraries (htmx, Turbo). Describe things by what a user sees: "a button inside an input group", "a drawer with a text field".
- **Contractions** are fine: it's, doesn't, won't, didn't.
- **Versions** as "0.17", "through 0.16", "since 0.12". The product is "the kit" or "Zazz". Primitive names lowercase in prose ("the slider, progress bar, and meter").
- **Code names in backticks**, every time: attributes, hooks, tokens, utilities, files, commands.

## 8. Never

- **No em dashes.** None of the published posts has one. Use a colon, semicolon, comma, parentheses, or a new sentence.
- No marketing words: huge, powerful, seamless, robust, exciting, game-changing, effortless, simply, just (as a softener), "we're thrilled".
- No "Introducing", "under the hood", "out of the box", "level up", "it's not X, it's Y", "no X, no Y, no Z".
- No rule-of-three padding, no closing summary paragraph, no "In conclusion" or "Happy building".
- No emoji, no exclamation marks.
- No claims the changelog and diff don't support.
- No `packages/` repo paths as instructions to the reader; point to vendored file names (`fields.css`, `button.css`) or docs URLs.

## 9. Finish

1. Check every relative link resolves to a page under `apps/docs/src/content`, and every hook, attribute, and command in the post exists in the release (`rg` the kit for each name).
2. Check every BREAKING changelog entry appears in Migrating.
3. Reread the post against section 8.
4. **Final humanizer pass (required, always last).** Invoke the `humanizer` skill on the finished post and fix every AI pattern it finds, without touching code blocks, names in backticks, or the facts checked in steps 1–2. Then confirm `grep -c '—' <file>` prints 0. If you edit the post again for any reason after this pass, run the humanizer again. The post is done only when a humanizer pass finds nothing left to change.
5. Leave `draft: true` and tell Derek it's ready for his pass, unless he asked for it published.
