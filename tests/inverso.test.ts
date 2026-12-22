import { describe, expect, it } from 'vitest';
import { ALIMENTI } from '../src/lib/foods';
import { quantitaPer } from '../src/lib/inverso';

const byId = (id: string) => ALIMENTI.find((x) => x.id === id)!;

describe('calcolo inverso (quanto ne posso mangiare)', () => {
  it('100 kcal di fiocchi di latte = 100 / kcal per 100 g × 100', () => {
    const a = byId('fiocchi-di-latte');
    const r = quantitaPer(a, 'kcal', 100);
    if (r.tipo !== 'ok') throw new Error(r.tipo);
    expect(r.grammi).toBeCloseTo((100 / a.per100g.kcal!) * 100, 6);
    // controprova: quella quantità dà davvero 100 kcal
    expect(r.valori.kcal).toBeCloseTo(100, 6);
    expect(r.valori.proteine).toBeCloseTo((a.per100g.proteine! * r.grammi) / 100, 6);
    expect(r.ml).toBeNull();
  });

  it('banana: le kcal di 200 g danno 200 g, cioè 200/118 banane (1 banana = 118 g, peso USDA)', () => {
    const banana = byId('banana');
    const r = quantitaPer(banana, 'kcal', banana.per100g.kcal! * 2);
    if (r.tipo !== 'ok') throw new Error(r.tipo);
    expect(r.grammi).toBeCloseTo(200, 6);
    expect(r.pezzi).toMatchObject({ unita: 'pezzo', grammiPezzo: 118 });
    expect(r.pezzi!.quantita).toBeCloseTo(200 / 118, 6);
  });

  it('funziona anche con le proteine e coi liquidi (ml dalla densità)', () => {
    const latte = byId('latte-parz-scremato');
    const r = quantitaPer(latte, 'proteine', 10);
    if (r.tipo !== 'ok') throw new Error(r.tipo);
    expect(r.valori.proteine).toBeCloseTo(10, 6);
    expect(r.ml).toBeCloseTo(r.grammi / latte.densita!.gPerMl, 6);
  });

  it('nutriente assente (zero) o sconosciuto: nessuna quantità inventata', () => {
    expect(quantitaPer(byId('petto-pollo-crudo'), 'carboidrati', 20)).toEqual({ tipo: 'zero' });
    // USDA non riporta gli zuccheri della pasta fresca
    expect(quantitaPer(byId('pasta-fresca-cruda'), 'zuccheri', 5)).toEqual({ tipo: 'sconosciuto' });
  });
});
