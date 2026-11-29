import { access, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import { buildStaticHeadersFile } from '../src/interface/http/static-headers';

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function listHtmlFiles(root: string): Promise<string[]> {
  const entries = await readdir(root, { recursive: true });
  return entries.filter((entry) => entry.endsWith('.html')).map((entry) => join(root, entry));
}

/**
 * Writes `_headers` for prerendered pages once they are generated (ADR-0006).
 *
 * Runs in `astro:build:generated`, before the Cloudflare adapter's `astro:build:done`, which then
 * appends its own immutable Cache-Control rule for hashed assets to the same file.
 */
export function staticSecurityHeaders(): AstroIntegration {
  return {
    name: 'hansika:static-security-headers',
    hooks: {
      'astro:build:generated': async ({ dir, logger }) => {
        const root = fileURLToPath(dir);
        const headersPath = join(root, '_headers');
        if (await exists(headersPath)) {
          throw new Error(
            'public/_headers already exists. Static headers are generated: change src/interface/http/security-headers.ts instead.',
          );
        }
        const files = await listHtmlFiles(root);
        const documents = await Promise.all(files.map((file) => readFile(file, 'utf8')));
        await writeFile(headersPath, buildStaticHeadersFile(documents));
        logger.info(
          `Wrote _headers with a CSP built from ${String(files.length)} prerendered page(s).`,
        );
      },
    },
  };
}
