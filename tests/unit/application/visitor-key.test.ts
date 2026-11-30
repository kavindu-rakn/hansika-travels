import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { visitorKey } from '../../../src/application/enquiries/visitor-key';

describe('visitorKey', () => {
  it.each([
    ['203.0.113.9', 'v4:203.0.113.9'],
    [' 203.0.113.9 ', 'v4:203.0.113.9'],
    ['::ffff:203.0.113.9', 'v4:203.0.113.9'],
    ['2001:db8:85a3:42:1:2:3:4', 'v6:2001:db8:85a3:42::/64'],
    ['2001:0DB8:85A3:0042:ffff:ffff:ffff:ffff', 'v6:2001:db8:85a3:42::/64'],
    ['2001:db8::1', 'v6:2001:db8:0:0::/64'],
    ['::1', 'v6:0:0:0:0::/64'],
    ['fe80::1%eth0', 'v6:fe80:0:0:0::/64'],
  ])('%s counts as %s', (ip, key) => {
    expect(visitorKey(ip)).toBe(key);
  });

  it('puts every address in one /64 into the same bucket', () => {
    const hextet = fc.integer({ min: 0, max: 0xffff }).map((value) => value.toString(16));
    fc.assert(
      fc.property(fc.array(hextet, { minLength: 4, maxLength: 4 }), (interface_) => {
        const address = ['2001', 'db8', 'aa', 'bb', ...interface_].join(':');
        expect(visitorKey(address)).toBe('v6:2001:db8:aa:bb::/64');
      }),
    );
  });

  it('keeps different /64 blocks and different IPv4 addresses apart', () => {
    expect(visitorKey('2001:db8:aa:bb::1')).not.toBe(visitorKey('2001:db8:aa:bc::1'));
    expect(visitorKey('203.0.113.9')).not.toBe(visitorKey('203.0.113.10'));
  });

  it.each(['999.1.1.1', '1.2.3', '2001:db8::1::2', '2001:db8:1:2:3:4:5:6:7', 'gggg::1', 'hello'])(
    'counts the unparseable %s as itself',
    (ip) => {
      expect(visitorKey(ip)).toBe(`raw:${ip.toLowerCase()}`);
    },
  );

  it('gives a missing address its own bucket', () => {
    expect(visitorKey(null)).toBe('none');
  });
});
