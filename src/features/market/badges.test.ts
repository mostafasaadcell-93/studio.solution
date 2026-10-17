import { describe, expect, it } from 'vitest';

import { creativeBadges } from './badges';

describe('creativeBadges', () => {
  it('top rated needs ≥ 4.8 and ≥ 10 reviews', () => {
    expect(creativeBadges({ rating_avg: '4.80', rating_count: 10, median_reply_minutes: null })).toEqual(['topRated']);
    expect(creativeBadges({ rating_avg: '4.79', rating_count: 50, median_reply_minutes: null })).toEqual([]);
    expect(creativeBadges({ rating_avg: '5.00', rating_count: 9, median_reply_minutes: null })).toEqual([]);
  });
  it('fast reply is a median under 3 hours', () => {
    expect(creativeBadges({ rating_avg: 0, rating_count: 0, median_reply_minutes: 179 })).toEqual(['fastReply']);
    expect(creativeBadges({ rating_avg: 0, rating_count: 0, median_reply_minutes: 180 })).toEqual([]);
  });
  it('can have both', () => {
    expect(creativeBadges({ rating_avg: 4.9, rating_count: 12, median_reply_minutes: 30 })).toEqual(['topRated', 'fastReply']);
  });
});
