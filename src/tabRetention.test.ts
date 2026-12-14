import { describe, expect, it } from 'vitest';
import { markVisited, scrollFor, withScroll } from './tabRetention';

describe('markVisited', () => {
  it('appends a tab on first visit', () => {
    expect(markVisited(['home'], 'stats')).toEqual(['home', 'stats']);
  });

  it('returns the same reference when already visited', () => {
    const visited = ['home', 'stats'] as const;
    expect(markVisited(visited, 'home')).toBe(visited);
  });

  it('does not mutate the input list', () => {
    const visited = ['home'] as const;
    markVisited(visited, 'accounts');
    expect(visited).toEqual(['home']);
  });
});

describe('scroll positions', () => {
  it('returns 0 for a tab never recorded', () => {
    expect(scrollFor({}, 'stats')).toBe(0);
  });

  it('stores and reads back a position', () => {
    const next = withScroll({}, 'home', 320);
    expect(scrollFor(next, 'home')).toBe(320);
  });

  it('keeps other tabs and does not mutate the original', () => {
    const base = withScroll({}, 'home', 100);
    const next = withScroll(base, 'stats', 50);
    expect(scrollFor(next, 'home')).toBe(100);
    expect(scrollFor(base, 'stats')).toBe(0);
  });

  it('clamps negative and non-finite values to 0', () => {
    expect(scrollFor(withScroll({}, 'home', -20), 'home')).toBe(0);
    expect(scrollFor(withScroll({}, 'home', Number.NaN), 'home')).toBe(0);
  });
});
