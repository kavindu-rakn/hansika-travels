/**
 * Lists every placeholder so handover is a checklist (AGENTS.md §12).
 *
 *   pnpm placeholders
 *
 * Finds `PLACEHOLDER` markers in code and `isPlaceholder: true` in data. Runs on plain Node
 * (type stripping), so it imports nothing from src/.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const SCANNED = ['src', 'public', 'drizzle', 'seeds', 'brand.config.ts', 'places.config.ts'];
const TEXT_FILE = /\.(astro|ts|tsx|js|mjs|json|jsonc|md|mdx|css|svg|sql|yaml|yml)$/;
const MARKER = /PLACEHOLDER|isPlaceholder:\s*true/;

function filesUnder(entry: string): string[] {
  const path = join(ROOT, entry);
  try {
    return readdirSync(path, { recursive: true, encoding: 'utf8' })
      .filter((file) => TEXT_FILE.test(file))
      .map((file) => join(path, file));
  } catch {
    // A single file (brand.config.ts) or a directory that does not exist yet.
    return TEXT_FILE.test(entry) ? [path] : [];
  }
}

interface Hit {
  readonly location: string;
  readonly text: string;
}

function findPlaceholders(file: string): Hit[] {
  let content: string;
  try {
    content = readFileSync(file, 'utf8');
  } catch {
    return [];
  }
  return content.split('\n').flatMap((line, index) =>
    MARKER.test(line)
      ? [
          {
            location: `${relative(ROOT, file).replaceAll('\\', '/')}:${String(index + 1)}`,
            text: line.trim(),
          },
        ]
      : [],
  );
}

const hits = SCANNED.flatMap(filesUnder).flatMap(findPlaceholders);

for (const hit of hits) {
  console.log(`${hit.location}\n    ${hit.text}`);
}
console.log(`\n${String(hits.length)} placeholder(s) to replace before handover.`);
