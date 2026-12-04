/**
 * Generated clips: each folder here with a `gen.py` writes one clip component
 * (its own output path is in its gen.py), usually from a `template.astro.txt`.
 *
 * - `vp run generate:clips` regenerates every clip (this file run directly).
 * - `astro dev` regenerates a clip when a file in its folder changes
 *   (`clipsFromTemplates` in astro.config.ts), and Astro then hot-reloads it.
 */
import { execFile } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);

export const CLIPS_DIR = dirname(fileURLToPath(import.meta.url));

/** Every clip folder, as an absolute path. */
export function clipDirs(): string[] {
  return readdirSync(CLIPS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(CLIPS_DIR, entry.name, "gen.py")))
    .map((entry) => join(CLIPS_DIR, entry.name));
}

/** The clip folder a changed file belongs to, or undefined if it isn't one. */
export function clipDirOf(file: string): string | undefined {
  const rel = relative(CLIPS_DIR, file);
  if (rel.startsWith("..") || !rel.includes(sep)) return undefined;
  const dir = join(CLIPS_DIR, rel.split(sep)[0]);
  return existsSync(join(dir, "gen.py")) ? dir : undefined;
}

/** Runs one clip's generator; resolves to what it printed. */
export async function generateClip(dir: string): Promise<string> {
  // From apps/docs, so the path it prints reads `src/components/clips/…`
  const { stdout } = await run("python3", [join(dir, "gen.py")], { cwd: join(CLIPS_DIR, "../..") });
  return stdout.trim();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const dir of clipDirs()) {
    console.log(`${relative(CLIPS_DIR, dir)}: ${await generateClip(dir)}`);
  }
}
