import { describe, expect, it } from 'vitest';
import { inviteFromQuery } from '../../src/study/invite';

describe('the invitation link sets one role (3.9, D-10)', () => {
  const q = (s: string) => new URLSearchParams(s);

  it('reads both spellings of each role', () => {
    expect(inviteFromQuery(q('rolle=fastlege'))).toBe('fastlege');
    expect(inviteFromQuery(q('rolle=GP'))).toBe('fastlege');
    expect(inviteFromQuery(q('rolle=dps'))).toBe('dps-kliniker');
    expect(inviteFromQuery(q('rolle=dps-kliniker'))).toBe('dps-kliniker');
  });

  it('ignores a missing or unknown value, so both cards show', () => {
    expect(inviteFromQuery(q(''))).toBeUndefined();
    expect(inviteFromQuery(q('rolle='))).toBeUndefined();
    expect(inviteFromQuery(q('rolle=lege'))).toBeUndefined();
    expect(inviteFromQuery(q('role=dps'))).toBeUndefined();
  });
});
