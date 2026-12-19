import { describe, expect, it } from 'vitest';
import { ALIMENTI } from '../src/lib/foods';
import type { Nutrienti } from '../src/lib/foods/types';
import { calcolaTotali, descriviObiettivo, statoObiettivo, suggerimento, valore100g } from '../src/lib/nutrients';

const n = (p: Partial<Nutrienti>): Nutrienti => ({
  kcal: 100,
  proteine: 10,
  carboidrati: 10,
  zuccheri: 1,
  grassi: 5,
  fibra: 2,
  sodio: 400,
  ...p,
});

describe('calcolaTotali', () => {
  it('somma in proporzione ai grammi', () => {
    const t = calcolaTotali([
      { grammi: 200, per100g: n({}) },
      { grammi: 50, per100g: n({ proteine: 20 }) },
    ]);
    expect(t.kcal.valore).toBe(250);
    expect(t.proteine.valore).toBe(30);
    expect(t.proteine.parziale).toBe(false);
  });

  it('un dato sconosciuto non diventa zero: il totale è segnato come parziale', () => {
    const t = calcolaTotali([
      { grammi: 100, per100g: n({ fibra: null }) },
      { grammi: 100, per100g: n({}) },
    ]);
    expect(t.fibra.valore).toBe(2);
    expect(t.fibra.parziale).toBe(true);
  });

  it('diario vuoto: tutto zero, niente parziale', () => {
    const t = calcolaTotali([]);
    expect(t.kcal).toEqual({ valore: 0, parziale: false });
  });
});

describe('sale', () => {
  it('sale = sodio × 2,5 (mg → g)', () => {
    expect(valore100g(n({ sodio: 400 }), 'sale')).toBe(1);
    expect(valore100g(n({ sodio: null }), 'sale')).toBeNull();
  });
});

describe('obiettivi', () => {
  it('minimo: mancano / raggiunto', () => {
    expect(statoObiettivo(82, { tipo: 'min', valore: 100 }, 'g')).toMatchObject({ percentuale: 82, messaggio: 'Ne mancano 18 g' });
    expect(statoObiettivo(120, { tipo: 'min', valore: 100 }, 'g')).toMatchObject({ percentuale: 100, raggiunto: true });
  });

  it('massimo: restano / superato in rosso', () => {
    expect(statoObiettivo(1420, { tipo: 'max', valore: 2200 }, 'kcal').messaggio).toBe('Ne restano 780 kcal');
    expect(statoObiettivo(56, { tipo: 'max', valore: 50 }, 'g')).toMatchObject({ superato: true, messaggio: 'Superato di 6 g' });
  });

  it('nessun obiettivo: niente barra', () => {
    expect(statoObiettivo(10, { tipo: 'nessuno', valore: null }, 'g').percentuale).toBeNull();
  });

  it('descrizioni per la pagina Obiettivi', () => {
    expect(descriviObiettivo({ tipo: 'min', valore: 100 }, 'g')).toBe('Obiettivo: almeno 100 g');
    expect(descriviObiettivo({ tipo: 'max', valore: 50 }, 'g')).toBe('Limite: massimo 50 g');
    expect(descriviObiettivo({ tipo: 'nessuno', valore: null }, 'g')).toBe('Nessun obiettivo');
  });
});

describe('suggerimento', () => {
  it('calcola i grammi dai valori reali, arrotondati per eccesso a 5 g', () => {
    // petto di pollo crudo: 22,5 g/100 g → 18 g mancanti = 80 g
    expect(suggerimento('proteine', 18, ALIMENTI)).toMatch(/^Circa 80 g di petto di pollo, crudo, oppure \d+ g di yogurt greco/);
  });

  it('niente suggerimento se non manca niente o per nutrienti da limitare', () => {
    expect(suggerimento('proteine', 0, ALIMENTI)).toBeNull();
    expect(suggerimento('zuccheri', 10, ALIMENTI)).toBeNull();
  });
});
