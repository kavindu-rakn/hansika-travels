/** A parsed CSP: directive name (lower case) to its source list, in declaration order. */
export type CspPolicy = ReadonlyMap<string, readonly string[]>;

const NONE = "'none'";

/** Parses a serialised policy. Per the CSP spec, a repeated directive is ignored after the first. */
export function parseCsp(policy: string): CspPolicy {
  const directives = new Map<string, string[]>();
  for (const part of policy.split(';')) {
    const [name, ...sources] = part
      .trim()
      .split(/\s+/)
      .filter((token) => token.length > 0);
    if (name === undefined) continue;
    const key = name.toLowerCase();
    if (!directives.has(key)) directives.set(key, sources);
  }
  return directives;
}

function unionSources(current: readonly string[], incoming: readonly string[]): string[] {
  const merged = [...new Set([...current, ...incoming])];
  // 'none' combined with any other source is invalid; the other sources win.
  return merged.length > 1 ? merged.filter((source) => source !== NONE) : merged;
}

/**
 * Merges several policies into one that allows exactly what each of them allows.
 * Used to combine the per-page hash lists of every prerendered page into one header.
 */
export function mergeCspPolicies(policies: readonly CspPolicy[]): CspPolicy {
  const merged = new Map<string, string[]>();
  for (const policy of policies) {
    for (const [name, sources] of policy) {
      merged.set(name, unionSources(merged.get(name) ?? [], sources));
    }
  }
  return merged;
}

export function serializeCsp(policy: CspPolicy): string {
  return [...policy]
    .map(([name, sources]) => (sources.length > 0 ? `${name} ${sources.join(' ')}` : name))
    .join('; ');
}

export function directivesToHeader(directives: readonly string[]): string {
  return serializeCsp(parseCsp(directives.join(';')));
}

const ENTITIES: Readonly<Record<string, string>> = {
  '&amp;': '&',
  '&quot;': '"',
  '&#39;': "'",
  '&#x27;': "'",
  '&lt;': '<',
  '&gt;': '>',
};

function decodeAttribute(value: string): string {
  return value.replace(/&(?:amp|quot|#39|#x27|lt|gt);/g, (entity) => ENTITIES[entity] ?? entity);
}

const META_TAG = /<meta\b[^>]*>/gi;
const CSP_EQUIV = /\bhttp-equiv\s*=\s*["']?content-security-policy["']?/i;
const CONTENT_ATTR = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i;

/** Returns every CSP policy found in `<meta http-equiv="content-security-policy">` tags. */
export function extractMetaCspPolicies(html: string): string[] {
  const policies: string[] = [];
  for (const [tag] of html.matchAll(META_TAG)) {
    if (!CSP_EQUIV.test(tag)) continue;
    const match = CONTENT_ATTR.exec(tag);
    const raw = match?.[1] ?? match?.[2];
    if (raw !== undefined) policies.push(decodeAttribute(raw));
  }
  return policies;
}
