import { describe, expect, it } from 'vitest';
import { consiglioOms, haConsiglioOms } from '../src/lib/oms';

describe('valori consigliati OMS negli obiettivi', () => {
  it('solo max su sale, zuccheri, grassi e min su fibre', () => {
    expect(haConsiglioOms('sale', 'max')).toBe(true);
    expect(haConsiglioOms('zuccheri', 'max')).toBe(true);
    expect(haConsiglioOms('grassi', 'max')).toBe(true);
    expect(haConsiglioOms('fibra', 'min')).toBe(true);
    expect(haConsiglioOms('sale', 'min')).toBe(false);
    expect(haConsiglioOms('fibra', 'max')).toBe(false);
    expect(haConsiglioOms('proteine', 'min')).toBe(false);
    expect(haConsiglioOms('kcal', 'max')).toBe(false);
    expect(consiglioOms('carboidrati', 'max', 2000)).toBeNull();
  });

  it('sale 5 g e fibre 25 g, anche senza calorie', () => {
    expect(consiglioOms('sale', 'max', null)!.valore).toBe(5);
    expect(consiglioOms('fibra', 'min', null)!.valore).toBe(25);
  });

  it('grassi 30% e zuccheri 10% delle calorie', () => {
    expect(consiglioOms('grassi', 'max', 2000)!.valore).toBe(67); // 600 kcal / 9
    expect(consiglioOms('zuccheri', 'max', 2000)!.valore).toBe(50); // 200 kcal / 4, come la scheda OMS
    expect(consiglioOms('grassi', 'max', 2200)!.valore).toBe(73);
    expect(consiglioOms('zuccheri', 'max', 2200)!.valore).toBe(55);
  });

  it('senza obiettivo di calorie niente numero per grassi e zuccheri', () => {
    expect(consiglioOms('grassi', 'max', null)).toBeNull();
    expect(consiglioOms('zuccheri', 'max', null)).toBeNull();
  });
});
