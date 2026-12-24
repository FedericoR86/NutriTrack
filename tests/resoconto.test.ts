import { describe, expect, it } from 'vitest';
import type { Voce } from '../src/lib/db/db';
import type { Nutrienti } from '../src/lib/foods/types';
import { ALIMENTI } from '../src/lib/foods';
import { DEL_NUTRIENTE, esitoObiettivo, nomeCorto, nomeEPeso, riepilogoPasti, segnoEsito, valoreVoce } from '../src/lib/resoconto';

const n = (p: Partial<Nutrienti>): Nutrienti => ({
  kcal: 100, proteine: 10, carboidrati: 10, zuccheri: 5, grassi: 5, fibra: 2, sodio: 100, ...p,
});

const voce = (pasto: Voce['pasto'], grammi: number, per100g: Nutrienti): Voce => ({
  giorno: '2026-12-21', pasto, alimentoId: 'x', nome: 'x', grammi, stimato: false, per100g, fonte: 'prova', testoOriginale: '', creatoIl: '',
});

describe('resoconto del giorno', () => {
  it('esito degli obiettivi: minimi, limiti, passato e presente', () => {
    expect(esitoObiettivo(72, { tipo: 'min', valore: 100 }, 'g', true)).toEqual({ ok: false, testo: 'mancavano 28 g', verso: 'sotto' });
    expect(esitoObiettivo(72, { tipo: 'min', valore: 100 }, 'g', false)).toEqual({ ok: false, testo: 'mancano 28 g', verso: 'sotto' });
    expect(esitoObiettivo(100, { tipo: 'min', valore: 100 }, 'g', true)).toEqual({ ok: true, testo: 'raggiunto', verso: null });
    expect(esitoObiettivo(1500, { tipo: 'max', valore: 2200 }, 'kcal', true)).toEqual({ ok: true, testo: 'entro il limite', verso: null });
    expect(esitoObiettivo(56, { tipo: 'max', valore: 50 }, 'g', true)).toEqual({ ok: false, testo: 'superato di 6 g', verso: 'sopra' });
    expect(esitoObiettivo(10, { tipo: 'nessuno', valore: null }, 'g', true)).toBeNull();
  });

  it('simboli: ✓ raggiunto, ↓ minimo mancato, ↑ limite superato', () => {
    expect(segnoEsito(esitoObiettivo(100, { tipo: 'min', valore: 100 }, 'g', true)!)).toEqual({ simbolo: '✓', classe: 'ok' });
    expect(segnoEsito(esitoObiettivo(72, { tipo: 'min', valore: 100 }, 'g', true)!)).toEqual({ simbolo: '↓', classe: 'sotto' });
    expect(segnoEsito(esitoObiettivo(56, { tipo: 'max', valore: 50 }, 'g', true)!)).toEqual({ simbolo: '↑', classe: 'sopra' });
  });

  it('pasti: totale e quota del nutriente scelto', () => {
    const voci = [voce('colazione', 100, n({ proteine: 10, kcal: 100 })), voce('cena', 300, n({ proteine: 10, kcal: 100 }))];
    const kcal = riepilogoPasti(voci, 'kcal');
    expect(kcal.map((p) => p.pasto)).toEqual(['colazione', 'pranzo', 'cena', 'spuntini', 'extra']);
    expect(kcal.map((p) => p.quota)).toEqual([25, 0, 75, 0, 0]);
    expect(riepilogoPasti(voci, 'proteine')[2]).toMatchObject({ totale: 30, quota: 75, parziale: false });
  });

  it('un dato mancante non conta come zero e lo segnala', () => {
    const v = voce('pranzo', 200, n({ fibra: null }));
    expect(valoreVoce(v, 'fibra')).toBeNull();
    expect(valoreVoce(v, 'sale')).toBeCloseTo(0.5); // 200 mg sodio × 2,5
    expect(riepilogoPasti([v], 'fibra')[1]).toMatchObject({ totale: 0, parziale: true });
  });

  it('giorno vuoto: quote a zero, niente divisioni per zero', () => {
    expect(riepilogoPasti([], 'kcal').every((p) => p.quota === 0 && p.voci.length === 0)).toBe(true);
  });

  it('crudo: "prima della cottura" solo per i cibi che si cuociono', () => {
    const cerca = (id: string) => ALIMENTI.find((a) => a.id === id)!;
    const prova = (id: string) => nomeEPeso(cerca(id).nome, cerca(id), ALIMENTI);
    expect(prova('petto-pollo-crudo')).toEqual({ nome: 'Petto di pollo', primaDellaCottura: true });
    expect(prova('pasta-cruda').primaDellaCottura).toBe(true);
    expect(prova('manzo-magro-crudo').primaDellaCottura).toBe(true);
    expect(prova('patate-crude').primaDellaCottura).toBe(true); // c'è anche la versione lessata
    expect(prova('pomodori')).toEqual({ nome: 'Pomodori', primaDellaCottura: false });
    expect(prova('carote').primaDellaCottura).toBe(false);
    expect(prova('pane')).toEqual({ nome: cerca('pane').nome, primaDellaCottura: false });
    // prodotto non più in archivio: si toglie la parola e si resta prudenti
    expect(nomeEPeso('Salmone, crudo', undefined, ALIMENTI)).toEqual({ nome: 'Salmone', primaDellaCottura: true });
  });

  it('hamburger solo carne: "(a crudo)" nel nome resta anche nel nome corto', () => {
    const h = ALIMENTI.find((a) => a.id === 'hamburger-pollo')!;
    expect(h.nome).toBe('Hamburger di pollo, solo carne (a crudo)');
    // niente doppione con "peso prima della cottura"
    expect(nomeEPeso(h.nome, h, ALIMENTI)).toEqual({ nome: h.nome, primaDellaCottura: false });
    expect(nomeCorto(h.nome)).toBe('Hamburger di pollo, solo carne (a crudo)');
    expect(nomeCorto('Mozzarella vaccina (fior di latte)')).toBe('Mozzarella vaccina');
  });

  it('frasi grammaticalmente giuste per ogni nutriente', () => {
    expect(DEL_NUTRIENTE.proteine).toBe('delle proteine');
    expect(DEL_NUTRIENTE.zuccheri).toBe('degli zuccheri');
    expect(DEL_NUTRIENTE.sale).toBe('del sale');
  });
});
