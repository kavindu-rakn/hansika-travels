/**
 * Copies a flag for every region in the phone field's country list (src/ui/content/calling-codes.ts)
 * into public/flags/, from the flag-icons project (MIT) at a pinned commit, so the flags are
 * self-hosted (AGENTS.md §11.6) and sourced rather than drawn from memory (ADR-0026).
 *
 * Nothing is written unless every download passes two checks. Each file must be a plain SVG: no
 * script, event handlers, foreign objects, entities or links outside the file. And the whole set
 * (each region with its file, then the licence) must match a reviewed SHA-256, so the repository
 * only ever receives files someone has looked at. Pages show the flags only through <img>, which
 * never runs SVG script, and static files carry the site's CSP.
 *
 * Run: node scripts/generate-flags.ts. To move to a newer release (at least two weeks old), change
 * COMMIT, review the upstream diff, set SHA256 to the digest the script reports, and update
 * CREDITS.md. A change to the region list changes the digest too.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { CALLING_CODES } from '../src/ui/content/calling-codes.ts';

/** flag-icons v7.6.0 (released 2026-10-15). */
const COMMIT = '0d8909b00aa8418802a5abf2afa82356b129a7ef';
const SHA256 = '60e5bd8603481cceb99b185e18c2d7235b680f0571cd66d3284b3e57b93f9843';
const SOURCE = `https://raw.githubusercontent.com/lipis/flag-icons/${COMMIT}`;
const OUTPUT = 'public/flags';
/** Only two capital letters ever go into a download path. */
const REGION = /^[A-Z]{2}$/;
const MAX_BYTES = 256 * 1024;
/** Regions flag-icons files under another name: Ascension and Tristan da Cunha, under St Helena. */
const FILE_NAME: Readonly<Record<string, string>> = { AC: 'sh-ac', TA: 'sh-ta' };
const UNSAFE = [
  /<script/i,
  /<foreignObject/i,
  /\son[a-z]+\s*=/i,
  /javascript:/i,
  /<!ENTITY/i,
  /(?:xlink:)?href\s*=\s*["'](?!#)/i,
];

// The regions come from the typed module the site uses, not from text scraped out of a file.
const regions = CALLING_CODES.map(([region]) => region);
const odd = regions.filter((region) => !REGION.test(region));
if (odd.length > 0 || regions.length < 240)
  throw new Error(
    `Unexpected region list: ${String(regions.length)} regions, odd: ${odd.join(', ')}`,
  );

async function download(path: string): Promise<Uint8Array> {
  const response = await fetch(`${SOURCE}/${path}`);
  if (!response.ok) throw new Error(`Could not fetch ${path}: HTTP ${String(response.status)}`);
  return new Uint8Array(await response.arrayBuffer());
}

async function flagFor(region: string): Promise<Uint8Array> {
  const bytes = await download(`flags/4x3/${FILE_NAME[region] ?? region.toLowerCase()}.svg`);
  const svg = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  if (!svg.trimStart().startsWith('<svg') || bytes.length > MAX_BYTES)
    throw new Error(`The flag for ${region} is not a plain SVG of a sensible size.`);
  const unsafe = UNSAFE.find((pattern) => pattern.test(svg));
  if (unsafe !== undefined) throw new Error(`The flag for ${region} matches ${String(unsafe)}.`);
  return bytes;
}

// Download and check everything first; write only once the whole set is the reviewed one.
const files: (readonly [name: string, bytes: Uint8Array])[] = [];
for (let i = 0; i < regions.length; i += 12) {
  const batch = regions.slice(i, i + 12);
  const flags = await Promise.all(batch.map(flagFor));
  batch.forEach((region, k) => {
    files.push([region, flags[k] ?? new Uint8Array()]);
  });
}
// The MIT licence travels with the copies.
files.push(['LICENSE', await download('LICENSE')]);

const hash = createHash('sha256');
for (const [name, bytes] of files) hash.update(`${name}\n`).update(bytes);
const digest = hash.digest('hex');
if (digest !== SHA256)
  throw new Error(
    `The downloads are not the reviewed set (SHA-256 ${digest}). Nothing was written. Review the upstream change, then update SHA256.`,
  );

mkdirSync(OUTPUT, { recursive: true });
for (const [name, bytes] of files)
  writeFileSync(
    `${OUTPUT}/${name === 'LICENSE' ? 'LICENSE.txt' : `${name.toLowerCase()}.svg`}`,
    bytes,
  );
const total = files.reduce((sum, [, bytes]) => sum + bytes.length, 0);
console.log(
  `Wrote ${String(regions.length)} flags (${String(Math.round(total / 1024))} KB) to ${OUTPUT}.`,
);
