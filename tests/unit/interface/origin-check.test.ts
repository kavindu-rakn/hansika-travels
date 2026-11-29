import { describe, expect, it } from 'vitest';
import { isSameOriginRequest, SAFE_METHODS } from '../../../src/interface/http/origin-check';

const SITE = 'https://hansika.example';

function request(headers: Record<string, string>): Request {
  return new Request(`${SITE}/api/enquiries`, { method: 'POST', headers });
}

describe('isSameOriginRequest', () => {
  it.each<[string, Record<string, string>, boolean]>([
    ['same origin, with fetch metadata', { Origin: SITE, 'Sec-Fetch-Site': 'same-origin' }, true],
    ['same origin, older browser without fetch metadata', { Origin: SITE }, true],
    ['no Origin header at all', {}, false],
    [
      'a cross-site form post',
      { Origin: 'https://evil.example', 'Sec-Fetch-Site': 'cross-site' },
      false,
    ],
    ['a sibling subdomain', { Origin: SITE, 'Sec-Fetch-Site': 'same-site' }, false],
    ['a typed-in URL claiming the right origin', { Origin: SITE, 'Sec-Fetch-Site': 'none' }, false],
    ['the opaque "null" origin', { Origin: 'null' }, false],
    ['the right host over plain http', { Origin: 'http://hansika.example' }, false],
    ['the right host on another port', { Origin: `${SITE}:8443` }, false],
    ['a look-alike host', { Origin: 'https://hansika.example.evil.example' }, false],
  ])('%s → %s', (_label, headers, expected) => {
    expect(isSameOriginRequest(request(headers))).toBe(expected);
  });
});

describe('SAFE_METHODS', () => {
  it('lists only methods that cannot change state', () => {
    expect([...SAFE_METHODS].sort()).toEqual(['GET', 'HEAD', 'OPTIONS']);
  });
});
