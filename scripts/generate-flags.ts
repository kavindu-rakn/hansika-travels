/**
 * Copies a flag for every region in the phone field's country list (src/ui/content/calling-codes.ts)
 * into public/flags/, from the flag-icons project (MIT) at a pinned commit, so the flags are
 * self-hosted (AGENTS.md §11.6) and sourced rather than drawn from memory (ADR-0026).
 *
 * Each file is refused unless it is a plain SVG: no script, event handlers, foreign objects or
 * links outside the file. Pages only ever show them through <img>, which never runs SVG script,
 * and static files carry the site's CSP; this check keeps a compromised upstream out of the repo.
 *
 * Run: node scripts/generate-flags.ts. Bump COMMIT to a release at least two weeks old, and update
 * CREDITS.md.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

/** flag-icons v7.6.0 (released 2026-10-15). */
const COMMIT = '0d8909b00aa8418802a5abf2afa82356b129a7ef';
const SOURCE = `https://raw.githubusercontent.com/lipis/flag-icons/${COMMIT}/flags/4x3`;
const REGIONS_FILE = 'src/ui/content/calling-codes.ts';
const OUTPUT = 'public/flags';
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

const regions = [...readFileSync(REGIONS_FILE, 'utf8').matchAll(/\['([A-Z]{2})'/g)].map(
  ([, region]) => region ?? '',
);
if (regions.length < 240)
  throw new Error(`Only ${String(regions.length)} regions in ${REGIONS_FILE}`);

async function flagFor(region: string): Promise<string> {
  const url = `${SOURCE}/${FILE_NAME[region] ?? region.toLowerCase()}.svg`;
  const response = await fetch(url);
  if (!response.ok)
    throw new Error(`No flag for ${region}: HTTP ${String(response.status)} ${url}`);
  const svg = await response.text();
  if (!svg.trimStart().startsWith('<svg') || svg.length > MAX_BYTES)
    throw new Error(`The flag for ${region} is not a plain SVG of a sensible size.`);
  const unsafe = UNSAFE.find((pattern) => pattern.test(svg));
  if (unsafe !== undefined) throw new Error(`The flag for ${region} matches ${String(unsafe)}.`);
  return svg;
}

mkdirSync(OUTPUT, { recursive: true });
let bytes = 0;
for (let i = 0; i < regions.length; i += 12) {
  const batch = regions.slice(i, i + 12);
  const flags = await Promise.all(batch.map(flagFor));
  batch.forEach((region, k) => {
    const svg = flags[k] ?? '';
    bytes += svg.length;
    writeFileSync(`${OUTPUT}/${region.toLowerCase()}.svg`, svg);
  });
}
// The MIT licence travels with the copies.
const licence = await fetch(`https://raw.githubusercontent.com/lipis/flag-icons/${COMMIT}/LICENSE`);
if (!licence.ok)
  throw new Error(`Could not fetch the flag-icons licence: ${String(licence.status)}`);
writeFileSync(`${OUTPUT}/LICENSE.txt`, await licence.text());
console.log(
  `Wrote ${String(regions.length)} flags (${String(Math.round(bytes / 1024))} KB) to ${OUTPUT}.`,
);
