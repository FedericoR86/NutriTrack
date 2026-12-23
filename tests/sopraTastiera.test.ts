import { describe, expect, it } from 'vitest';
import { scorriPerTasto } from '../src/lib/sopraTastiera';

// schermo visibile sopra la tastiera: da 0 a 470
describe('tasto verde sopra la tastiera', () => {
  it('non scorre se il tasto si vede già', () => {
    expect(scorriPerTasto(200, 400, 0, 470)).toBe(0);
  });
  it('scorre quanto basta per mostrare il tasto', () => {
    expect(scorriPerTasto(330, 560, 0, 470)).toBe(102);
  });
  it('con tanti alimenti la casella resta visibile', () => {
    expect(scorriPerTasto(330, 1500, 0, 470)).toBe(318);
  });
  it('conta lo spostamento dello schermo su iPhone', () => {
    expect(scorriPerTasto(330, 560, 50, 520)).toBe(52);
  });
});
