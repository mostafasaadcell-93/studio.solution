import { describe, expect, it } from 'vitest';

import { compareVersions, isOutdated } from './version';

describe('versions', () => {
  it('compares numerically, not as text', () => {
    expect(compareVersions('1.10.0', '1.9.0')).toBe(1);
    expect(compareVersions('1.2', '1.2.0')).toBe(0);
    expect(compareVersions('0.9.9', '1.0.0')).toBe(-1);
  });
  it('only blocks when below the minimum', () => {
    expect(isOutdated('1.0.0', '1.0.1')).toBe(true);
    expect(isOutdated('1.0.1', '1.0.1')).toBe(false);
    expect(isOutdated('2.0.0', '1.5.0')).toBe(false);
    expect(isOutdated(null, '1.0.0')).toBe(false);
    expect(isOutdated('1.0.0', '')).toBe(false);
  });
});
