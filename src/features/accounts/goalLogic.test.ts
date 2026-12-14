import { describe, expect, it } from 'vitest';
import type { KeyValueStore } from '../entry/lastUsed';
import { DEFAULT_GOAL_CENTS, goalProgress, loadGoalCents, saveGoalCents } from './goalLogic';

function memoryStore(initial: Record<string, string> = {}): KeyValueStore {
  const data = { ...initial };
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
}

const throwingStore: KeyValueStore = {
  getItem: () => {
    throw new Error('denied');
  },
  setItem: () => {
    throw new Error('denied');
  },
};

describe('goalProgress', () => {
  it('computes percent with one decimal and remaining amount', () => {
    const p = goalProgress(185_000_00, DEFAULT_GOAL_CENTS);
    expect(p.percentText).toBe('12.3');
    expect(p.ratio).toBeCloseTo(0.1233, 4);
    expect(p.remainingCents).toBe(DEFAULT_GOAL_CENTS - 185_000_00);
    expect(p.reached).toBe(false);
  });

  it('treats negative assets as zero progress', () => {
    const p = goalProgress(-500_00, DEFAULT_GOAL_CENTS);
    expect(p).toMatchObject({ ratio: 0, percentText: '0.0', remainingCents: DEFAULT_GOAL_CENTS, reached: false });
  });

  it('caps the bar at full but keeps the real percent when exceeded', () => {
    const p = goalProgress(DEFAULT_GOAL_CENTS * 2, DEFAULT_GOAL_CENTS);
    expect(p).toMatchObject({ ratio: 1, percentText: '200.0', remainingCents: 0, reached: true });
  });

  it('marks exactly-met goal as reached', () => {
    expect(goalProgress(DEFAULT_GOAL_CENTS, DEFAULT_GOAL_CENTS).reached).toBe(true);
  });

  it('truncates instead of rounding up near the goal', () => {
    expect(goalProgress(DEFAULT_GOAL_CENTS - 1, DEFAULT_GOAL_CENTS).percentText).toBe('99.9');
  });
});

describe('loadGoalCents / saveGoalCents', () => {
  it('falls back to the default when nothing stored or store missing', () => {
    expect(loadGoalCents(memoryStore())).toBe(DEFAULT_GOAL_CENTS);
    expect(loadGoalCents(null)).toBe(DEFAULT_GOAL_CENTS);
  });

  it('round-trips a saved goal', () => {
    const store = memoryStore();
    expect(saveGoalCents(store, 300_000_00)).toBe(true);
    expect(loadGoalCents(store)).toBe(300_000_00);
  });

  it('rejects invalid goals on save', () => {
    const store = memoryStore();
    expect(saveGoalCents(store, 0)).toBe(false);
    expect(saveGoalCents(store, -1)).toBe(false);
    expect(saveGoalCents(store, 1.5)).toBe(false);
    expect(saveGoalCents(store, Number.MAX_SAFE_INTEGER)).toBe(false);
    expect(saveGoalCents(null, 100)).toBe(false);
  });

  it('ignores corrupted stored values', () => {
    expect(loadGoalCents(memoryStore({ 'mustbuy.savingsGoal': 'abc' }))).toBe(DEFAULT_GOAL_CENTS);
    expect(loadGoalCents(memoryStore({ 'mustbuy.savingsGoal': '-5' }))).toBe(DEFAULT_GOAL_CENTS);
    expect(loadGoalCents(memoryStore({ 'mustbuy.savingsGoal': '"x"' }))).toBe(DEFAULT_GOAL_CENTS);
  });

  it('degrades silently when storage throws', () => {
    expect(loadGoalCents(throwingStore)).toBe(DEFAULT_GOAL_CENTS);
    expect(saveGoalCents(throwingStore, 100)).toBe(false);
  });
});
