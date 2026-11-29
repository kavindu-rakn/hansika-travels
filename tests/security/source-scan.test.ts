import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Guard rails that hold for every source file, including .astro files ESLint cannot parse yet
 * (ADR-0005). Cheap, fast and independent of any lint plugin.
 */

const ROOT = join(import.meta.dirname, '..', '..');
const SRC = join(ROOT, 'src');

interface SourceFile {
  readonly path: string;
  readonly text: string;
}

const files: SourceFile[] = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.(astro|ts|tsx|js|mjs|md|mdx)$/.test(file))
  .map((file) => ({
    path: relative(ROOT, join(SRC, file)).replaceAll('\\', '/'),
    text: readFileSync(join(SRC, file), 'utf8'),
  }));

function offenders(pattern: RegExp, scope: (file: SourceFile) => boolean = () => true): string[] {
  return files.filter((file) => scope(file) && pattern.test(file.text)).map((file) => file.path);
}

const IMPORT_FROM = /\bfrom\s+['"]([^'"]+)['"]/g;
const SIDE_EFFECT_IMPORT = /^\s*import\s+['"]([^'"]+)['"]/gm;

function importSpecifiers(text: string): string[] {
  return [...text.matchAll(IMPORT_FROM), ...text.matchAll(SIDE_EFFECT_IMPORT)].map(
    (match) => match[1] ?? '',
  );
}

function layerViolations(fromPrefix: string, forbidden: RegExp): string[] {
  return files
    .filter((file) => file.path.startsWith(fromPrefix) && file.path.endsWith('.astro'))
    .flatMap((file) =>
      importSpecifiers(file.text)
        .filter((spec) => forbidden.test(spec))
        .map((spec) => `${file.path} -> ${spec}`),
    );
}

describe('source scan', () => {
  it('finds the source files', () => {
    expect(files.length).toBeGreaterThan(5);
  });

  it('never injects raw HTML (AGENTS.md §11.5)', () => {
    expect(
      offenders(
        /set:html|dangerouslySetInnerHTML|\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML|document\.write\s*\(/,
      ),
    ).toEqual([]);
  });

  it('never evaluates strings as code (CSP forbids unsafe-eval)', () => {
    expect(offenders(/\beval\s*\(|new\s+Function\s*\(/)).toEqual([]);
  });

  it('never hardcodes a phone or WhatsApp number: contact details come from brand.config.ts', () => {
    expect(offenders(/wa\.me\/\+?\d|tel:\+?\d|api\.whatsapp\.com\/send\?phone=\d/)).toEqual([]);
  });

  it('keeps pages out of infrastructure (they go through the container)', () => {
    expect(layerViolations('src/pages/', /\/infrastructure\//)).toEqual([]);
  });

  it('keeps UI components free of use cases, adapters and server code', () => {
    expect(layerViolations('src/ui/', /\/(application|infrastructure|server|interface)\//)).toEqual(
      [],
    );
  });

  it('keeps client-visible env access to PUBLIC_ variables', () => {
    expect(
      offenders(/import\.meta\.env\.(?!PUBLIC_|DEV\b|PROD\b|MODE\b|SSR\b|BASE_URL\b|SITE\b)\w+/),
    ).toEqual([]);
  });
});

describe('invisible characters ("Trojan Source", CVE-2021-42574)', () => {
  // Bidi overrides make code read differently from how it runs; U+2028/U+2029 silently end lines
  // inside regex literals. Tests and fixtures must write them as \u escapes.
  const INVISIBLE = new Set([
    0x2028, 0x2029, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069,
  ]);
  const SCANNED_DIRS = ['src', 'tests', 'integrations', 'scripts'];
  const SCANNED_ROOT_FILES = [
    'brand.config.ts',
    'astro.config.ts',
    'eslint.config.js',
    'vitest.config.ts',
    'playwright.config.ts',
  ];

  function allFiles(): string[] {
    const inDirs = SCANNED_DIRS.flatMap((dir) =>
      readdirSync(join(ROOT, dir), { recursive: true, encoding: 'utf8' })
        .filter((file) => /\.(astro|ts|tsx|js|cjs|mjs|css|json|md)$/.test(file))
        .map((file) => join(dir, file)),
    );
    return [...inDirs, ...SCANNED_ROOT_FILES];
  }

  function containsInvisible(text: string): boolean {
    for (const character of text) {
      if (INVISIBLE.has(character.codePointAt(0) ?? 0)) return true;
    }
    return false;
  }

  it('appear nowhere in source as raw characters', () => {
    const hits = allFiles().filter((file) =>
      containsInvisible(readFileSync(join(ROOT, file), 'utf8')),
    );
    expect(hits).toEqual([]);
  });
});
