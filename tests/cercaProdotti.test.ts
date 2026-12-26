import { describe, expect, it } from 'vitest';
import { filtraProdotti } from '../src/lib/cercaProdotti';

const p = (nome: string, codice: string) => ({ nome, fonte: { codice } });
const elenco = [
  p('Nutella (Ferrero)', '3017620422003'),
  p('Arrabbiata (Barilla)', '8076809513388'),
  p('Spaghetti n.5 (Barilla)', '8076800195057'),
  p('Caffè macinato (Lavazza)', '8000070012345'),
];
const nomi = (testo: string) => filtraProdotti(elenco, testo).map((x) => x.nome);

describe('cerca in I miei prodotti', () => {
  it('senza testo li mostra tutti', () => {
    expect(nomi('')).toHaveLength(4);
    expect(nomi('   ')).toHaveLength(4);
  });
  it('per nome o marca, senza badare a maiuscole e accenti', () => {
    expect(nomi('barilla')).toEqual(['Arrabbiata (Barilla)', 'Spaghetti n.5 (Barilla)']);
    expect(nomi('NUTELLA')).toEqual(['Nutella (Ferrero)']);
    expect(nomi('caffe')).toEqual(['Caffè macinato (Lavazza)']);
  });
  it('più parole: devono esserci tutte', () => {
    expect(nomi('barilla spaghetti')).toEqual(['Spaghetti n.5 (Barilla)']);
  });
  it('per codice a barre, anche solo una parte', () => {
    expect(nomi('8076809')).toEqual(['Arrabbiata (Barilla)']);
  });
  it('nessun risultato', () => {
    expect(nomi('pizza')).toEqual([]);
  });
});
