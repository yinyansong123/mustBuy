import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeAccount, makeCategory } from '../../domain/test-fixtures';
import { EMPTY_LAST_USED, getBrowserStore, loadLastUsed, resolveDefaults, saveLastUsed, type KeyValueStore } from './lastUsed';

function memoryStore(initial: Record<string, string> = {}): KeyValueStore & { readonly data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

const throwingStore: KeyValueStore = {
  getItem: () => {
    throw new Error('denied');
  },
  setItem: () => {
    throw new Error('denied');
  },
};

describe('loadLastUsed / saveLastUsed', () => {
  it('returns empty memory when nothing stored', () => {
    expect(loadLastUsed(memoryStore())).toEqual(EMPTY_LAST_USED);
  });

  it('round-trips account and per-kind category', () => {
    const store = memoryStore();
    saveLastUsed(store, { accountId: 'a1', categoryKind: 'expense', categoryId: 'c1' });
    saveLastUsed(store, { accountId: 'a2', categoryKind: 'income', categoryId: 'c2' });
    expect(loadLastUsed(store)).toEqual({ accountId: 'a2', categoryByKind: { expense: 'c1', income: 'c2' } });
  });

  it('keeps previous category when saving a transfer (no category)', () => {
    const store = memoryStore();
    saveLastUsed(store, { accountId: 'a1', categoryKind: 'expense', categoryId: 'c1' });
    saveLastUsed(store, { accountId: 'a2' });
    expect(loadLastUsed(store)).toEqual({ accountId: 'a2', categoryByKind: { expense: 'c1', income: null } });
  });

  it('ignores corrupted payloads', () => {
    expect(loadLastUsed(memoryStore({ 'mustbuy.entry.lastUsed': '{bad' }))).toEqual(EMPTY_LAST_USED);
    expect(loadLastUsed(memoryStore({ 'mustbuy.entry.lastUsed': '{"accountId":5}' }))).toEqual(EMPTY_LAST_USED);
  });

  it('degrades silently when storage throws or is missing', () => {
    expect(loadLastUsed(throwingStore)).toEqual(EMPTY_LAST_USED);
    expect(() => saveLastUsed(throwingStore, { accountId: 'a1' })).not.toThrow();
    expect(loadLastUsed(null)).toEqual(EMPTY_LAST_USED);
    expect(() => saveLastUsed(null, { accountId: 'a1' })).not.toThrow();
  });
});

describe('loadLastUsed with malformed shapes', () => {
  const key = 'mustbuy.entry.lastUsed';

  it('treats a non-object categoryByKind as no category memory', () => {
    const store = memoryStore({ [key]: '{"accountId":"a1","categoryByKind":"oops"}' });
    expect(loadLastUsed(store)).toEqual({ accountId: 'a1', categoryByKind: { expense: null, income: null } });
    const nullish = memoryStore({ [key]: '{"accountId":"a1","categoryByKind":null}' });
    expect(loadLastUsed(nullish)).toEqual({ accountId: 'a1', categoryByKind: { expense: null, income: null } });
  });

  it('treats empty-string ids as missing', () => {
    const store = memoryStore({ [key]: '{"accountId":"","categoryByKind":{"expense":"","income":""}}' });
    expect(loadLastUsed(store)).toEqual(EMPTY_LAST_USED);
  });

  it('returns empty memory for non-object JSON', () => {
    expect(loadLastUsed(memoryStore({ [key]: 'null' }))).toEqual(EMPTY_LAST_USED);
    expect(loadLastUsed(memoryStore({ [key]: '42' }))).toEqual(EMPTY_LAST_USED);
  });
});

describe('getBrowserStore', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns null when localStorage is undefined', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(getBrowserStore()).toBeNull();
  });

  it('returns null when reading localStorage throws', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('SecurityError');
      },
    });
    try {
      expect(getBrowserStore()).toBeNull();
    } finally {
      Reflect.deleteProperty(globalThis, 'localStorage');
    }
  });

  it('returns the global store when available', () => {
    const fake = memoryStore();
    vi.stubGlobal('localStorage', fake);
    expect(getBrowserStore()).toBe(fake);
  });
});

describe('resolveDefaults', () => {
  const accounts = [
    makeAccount({ id: 'a1' }),
    makeAccount({ id: 'a2' }),
    makeAccount({ id: 'a3', archived: true }),
  ];
  const categories = [
    makeCategory({ id: 'c1', kind: 'expense' }),
    makeCategory({ id: 'c2', kind: 'income' }),
    makeCategory({ id: 'c3', kind: 'expense', archived: true }),
  ];

  it('falls back to first non-archived account and no category', () => {
    expect(resolveDefaults(accounts, categories, EMPTY_LAST_USED, 'expense')).toEqual({ accountId: 'a1', categoryId: null });
  });

  it('uses remembered account and category when valid', () => {
    const memory = { accountId: 'a2', categoryByKind: { expense: 'c1', income: 'c2' } };
    expect(resolveDefaults(accounts, categories, memory, 'expense')).toEqual({ accountId: 'a2', categoryId: 'c1' });
    expect(resolveDefaults(accounts, categories, memory, 'income')).toEqual({ accountId: 'a2', categoryId: 'c2' });
  });

  it('rejects archived, missing or wrong-kind memory', () => {
    const memory = { accountId: 'a3', categoryByKind: { expense: 'c3', income: 'c1' } };
    expect(resolveDefaults(accounts, categories, memory, 'expense')).toEqual({ accountId: 'a1', categoryId: null });
    expect(resolveDefaults(accounts, categories, memory, 'income')).toEqual({ accountId: 'a1', categoryId: null });
    expect(resolveDefaults([], categories, { accountId: 'zz', categoryByKind: { expense: null, income: null } }, 'expense')).toEqual({
      accountId: null,
      categoryId: null,
    });
  });
});
