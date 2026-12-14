import { describe, expect, it } from 'vitest';
import { DISMISS_DISTANCE, DISMISS_MIN_FLING, DISMISS_VELOCITY, releaseVelocity, shouldDismiss, VELOCITY_STALE_MS } from './sheetDrag';

describe('shouldDismiss', () => {
  it('dismisses when dragged past the distance threshold', () => {
    expect(shouldDismiss(120, 0)).toBe(true);
    expect(shouldDismiss(300, 0)).toBe(true);
  });

  it('snaps back for short slow drags', () => {
    expect(shouldDismiss(60, 0.1)).toBe(false);
    expect(shouldDismiss(0, 0)).toBe(false);
  });

  it('dismisses on a fast fling with enough travel', () => {
    expect(shouldDismiss(50, 0.8)).toBe(true);
  });

  it('ignores a fast jitter with tiny travel', () => {
    expect(shouldDismiss(10, 2)).toBe(false);
  });
});

describe('shouldDismiss thresholds', () => {
  it('dismisses exactly at the distance threshold but not just below', () => {
    expect(shouldDismiss(DISMISS_DISTANCE, 0)).toBe(true);
    expect(shouldDismiss(DISMISS_DISTANCE - 1, 0)).toBe(false);
  });

  it('dismisses a fling exactly at velocity and min-travel thresholds', () => {
    expect(shouldDismiss(DISMISS_MIN_FLING, DISMISS_VELOCITY)).toBe(true);
    expect(shouldDismiss(DISMISS_MIN_FLING - 1, DISMISS_VELOCITY)).toBe(false);
    expect(shouldDismiss(DISMISS_MIN_FLING, DISMISS_VELOCITY - 0.01)).toBe(false);
  });

  it('never dismisses on upward drags (negative velocity, zero distance)', () => {
    expect(shouldDismiss(0, -2)).toBe(false);
    expect(shouldDismiss(DISMISS_MIN_FLING, -DISMISS_VELOCITY)).toBe(false);
  });
});

describe('releaseVelocity', () => {
  it('keeps the velocity when the release follows the last move closely', () => {
    expect(releaseVelocity(0.8, 16)).toBe(0.8);
  });

  it('keeps the velocity exactly at the stale threshold', () => {
    expect(releaseVelocity(0.8, VELOCITY_STALE_MS)).toBe(0.8);
  });

  it('zeroes the velocity once the pause exceeds the threshold', () => {
    expect(releaseVelocity(0.8, VELOCITY_STALE_MS + 1)).toBe(0);
  });

  it('keeps an upward (negative) velocity while fresh and zeroes it when stale', () => {
    expect(releaseVelocity(-1.2, 20)).toBe(-1.2);
    expect(releaseVelocity(-1.2, 500)).toBe(0);
  });

  it('a stale fling no longer dismisses', () => {
    expect(shouldDismiss(50, releaseVelocity(0.9, 300))).toBe(false);
  });
});
