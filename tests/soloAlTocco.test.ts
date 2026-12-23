import { describe, expect, it } from 'vitest';
import { arrivoDaTastiera } from '../src/lib/soloAlTocco';

describe('casella attiva solo con il tocco', () => {
  it('dal tasto Avanti della tastiera (nessun tocco recente): no', () => {
    expect(arrivoDaTastiera(10_000, 2_000, true)).toBe(true);
  });
  it('toccata con il dito: sì', () => {
    expect(arrivoDaTastiera(10_000, 9_900, true)).toBe(false);
  });
  it('prima casella toccata (non arriva da un altra casella): sì', () => {
    expect(arrivoDaTastiera(10_000, 2_000, false)).toBe(false);
  });
});
