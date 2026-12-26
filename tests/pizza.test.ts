import { describe, expect, it } from 'vitest';
import { ALIMENTI } from '../src/lib/foods';
import { analizza, calcolaGrammi, gustiPizza } from '../src/lib/parser/parse';

const peso = (id: string) => ALIMENTI.find((a) => a.id === id)!.porzioni.find((p) => p.unita === 'pezzo')!.grammi;

describe('pizza: gusto dalla tendina, pizza intera di partenza', () => {
  it('"pizza" da sola: margherita intera, pronta da salvare, tutti i gusti nella tendina', () => {
    const [v] = analizza('pizza', ALIMENTI);
    expect(v!.alimento!.id).toBe('pizza');
    expect(v!.grammi).toBe(peso('pizza'));
    expect(v!.stato).toBe('ok');
    const gusti = gustiPizza(ALIMENTI);
    expect(gusti.length).toBe(17);
    expect(v!.alternative.map((a) => a.id).sort()).toEqual(gusti.filter((a) => a.id !== 'pizza').map((a) => a.id).sort());
  });

  it('"paella": senza grammi chiede la quantità, non è un gusto di pizza', () => {
    const [v] = analizza('paella', ALIMENTI);
    expect(v!.alimento!.id).toBe('paella');
    expect(v!.grammi).toBeNull();
    expect(v!.stato).toBe('manca-quantita');
    expect(v!.alternative.some((a) => a.id.startsWith('pizza'))).toBe(false);
    expect(gustiPizza(ALIMENTI).some((a) => a.id === 'paella')).toBe(false);
    expect(analizza('200 g di paella di pesce', ALIMENTI)[0]).toMatchObject({ grammi: 200, alimento: { id: 'paella' } });
  });

  it('cambiando gusto il peso diventa quello della pizza intera del nuovo gusto', () => {
    const [v] = analizza('pizza', ALIMENTI);
    const capricciosa = ALIMENTI.find((a) => a.id === 'pizza-capricciosa')!;
    expect(calcolaGrammi(v!.quantita, capricciosa).grammi).toBe(peso('pizza-capricciosa'));
  });

  it('metà pizza = metà del peso intero', () => {
    const capricciosa = ALIMENTI.find((a) => a.id === 'pizza-capricciosa')!;
    expect(calcolaGrammi({ numero: 0.5, unita: 'pezzo', fattore: 1 }, capricciosa).grammi).toBe(Math.round(peso('pizza-capricciosa') / 2));
  });

  it('una quantità scritta resta quella', () => {
    const [v] = analizza('200 g pizza capricciosa', ALIMENTI);
    expect(v!.grammi).toBe(200);
  });

  it('gli altri alimenti senza quantità chiedono ancora i grammi', () => {
    const [v] = analizza('pollo', ALIMENTI);
    expect(v!.stato).toBe('manca-quantita');
  });
});
