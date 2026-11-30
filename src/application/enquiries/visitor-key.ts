/**
 * What a per-visitor rate limit counts (AGENTS.md §11.7).
 *
 * - IPv4 addresses count one by one.
 * - IPv6 addresses count per /64, the block a single home or phone is given, so a visitor cannot
 *   step around the limit by rotating addresses inside their own block.
 * - IPv4 addresses written in IPv6 form (`::ffff:203.0.113.9`) count as IPv4.
 * - Anything else counts as itself. On Cloudflare the address comes from `CF-Connecting-IP`,
 *   which visitors cannot set, so an odd value is still one visitor.
 */
const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const IPV4_MAPPED = /^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/;
const HEXTET = /^[0-9a-f]{1,4}$/;
const HEXTETS = 8;

function ipv4Key(address: string): string | undefined {
  const match = IPV4.exec(address);
  if (match === null) return undefined;
  const octets = match.slice(1).map(Number);
  return octets.every((octet) => octet <= 255) ? `v4:${octets.join('.')}` : undefined;
}

/** The eight groups of an IPv6 address, with `::` expanded, or undefined if it is not one. */
function ipv6Groups(address: string): string[] | undefined {
  const halves = address.split('::');
  if (halves.length > 2) return undefined;
  const groupsOf = (part: string | undefined): string[] =>
    part === undefined || part === '' ? [] : part.split(':');
  const head = groupsOf(halves[0]);
  const tail = groupsOf(halves[1]);
  const missing = HEXTETS - head.length - tail.length;
  const compressed = halves.length === 2;
  if (compressed ? missing < 1 : missing !== 0) return undefined;
  const groups = [...head, ...Array.from({ length: compressed ? missing : 0 }, () => '0'), ...tail];
  return groups.every((group) => HEXTET.test(group)) ? groups : undefined;
}

function ipv6Key(address: string): string | undefined {
  const mapped = IPV4_MAPPED.exec(address);
  if (mapped?.[1] !== undefined) return ipv4Key(mapped[1]);
  const groups = ipv6Groups(address);
  if (groups === undefined) return undefined;
  const block = groups.slice(0, 4).map((group) => Number.parseInt(group, 16).toString(16));
  return `v6:${block.join(':')}::/64`;
}

/** The rate-limit key for a visitor's address. Feed it to the keyed hash, never store it raw. */
export function visitorKey(ip: string | null): string {
  if (ip === null) return 'none';
  // Drop an IPv6 zone such as `%eth0`; it names a local interface, not a visitor.
  const address = ip.trim().toLowerCase().split('%')[0] ?? '';
  const key = address.includes(':') ? ipv6Key(address) : ipv4Key(address);
  return key ?? `raw:${address}`;
}
