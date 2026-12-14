import { describe, expect, it } from 'vitest';
import { generateId } from './id';

describe('generateId', () => {
  it('generates 24-character hex strings that are unique', () => {
    const a = generateId();
    const b = generateId();
    expect(a).toMatch(/^[0-9a-f]{24}$/);
    expect(a).not.toBe(b);
  });
});
