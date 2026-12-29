/**
 * Reads the release registry (`src/releases.ts`): which pages are new or
 * updated, and the links that list them. Pure, so it is tested without Astro.
 */
import type { Release } from "../releases.ts";

export type PageStatus = "new" | "updated";

export interface ReleaseLink {
  title: string;
  href: string;
  /** The sidebar section the page sits in: `"Primitives"`. */
  section: string;
  status: PageStatus;
}

/** The part of a version its patches share: `"0.18.2"` is in `"0.18"`. */
export function minorOf(version: string): string {
  return version.split(".").slice(0, 2).join(".");
}

/** The newest minor: its version, and its releases merged into one. */
export function currentRelease(releases: readonly Release[]): Release | undefined {
  if (!releases[0]) return undefined;
  const version = minorOf(releases[0].version);
  const line = releases.filter((r) => minorOf(r.version) === version);
  const added = [...new Set(line.flatMap((r) => r.added))];
  // A page added in this minor stays new when a patch updates it.
  const updated = [...new Set(line.flatMap((r) => r.updated))].filter((p) => !added.includes(p));
  return { version, added, updated };
}

export function pageStatus(release: Release | undefined, href: string): PageStatus | undefined {
  if (release?.added.includes(href)) return "new";
  if (release?.updated.includes(href)) return "updated";
  return undefined;
}

/** A status in words, for its icon's tooltip and for screen readers. */
export function statusLabel(status: PageStatus, href: string): string {
  if (status === "updated") return "Recently updated";
  return href.startsWith("/api/primitives/") ? "New primitive" : "New page";
}

/** A release's pages as links: new before updated, primitives before other pages, then by title. */
export function releaseLinks(
  release: Release,
  pages: readonly { title: string; url: string; section: string }[],
): ReleaseLink[] {
  const byUrl = new Map(pages.map((page) => [page.url, page]));
  const links = (hrefs: readonly string[], status: PageStatus): ReleaseLink[] =>
    hrefs
      .map((href) => {
        const page = byUrl.get(href);
        if (!page) throw new Error(`Release ${release.version} lists ${href}, which has no page.`);
        return { title: page.title, href, section: page.section.replace(/^\w+: /, ""), status };
      })
      .sort(
        (a, b) =>
          Number(b.section === "Primitives") - Number(a.section === "Primitives") ||
          a.title.localeCompare(b.title),
      );
  return [...links(release.added, "new"), ...links(release.updated, "updated")];
}
