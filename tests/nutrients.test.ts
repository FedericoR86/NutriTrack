import { describe, expect, it } from 'vitest';
import { ALIMENTI } from '../src/lib/foods';
import type { Nutrienti } from '../src/lib/foods/types';
import { calcolaTotali, descriviObiettivo, statoObiettivo, valore100g } from '../src/lib/nutrients';
import { LISTE_IDEE, ideeCheChiudono, ideePossibili, scegliIdee, testoIdea } from '../src/lib/suggerimenti';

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

describe('idee per arrivare all\'obiettivo', () => {
  const pollo = () => ideePossibili('proteine', 90, ALIMENTI).find((i) => i.alimento.id === 'petto-pollo-crudo')!;

  it('ogni lista ha circa 10 cibi, tutti presenti nell\'archivio con valore e porzione', () => {
    for (const key of ['proteine', 'fibra', 'carboidrati', 'kcal'] as const) {
      const ids = LISTE_IDEE[key]!;
      expect(ids.length).toBeGreaterThanOrEqual(10);
      expect(ideePossibili(key, 10_000, ALIMENTI).map((i) => i.alimento.id)).toEqual(ids);
    }
  });

  it('se manca tanto: una porzione standard CREA, non 1000 g', () => {
    // petto di pollo: porzione CREA 100 g, 23,3 g di proteine per 100 g
    expect(pollo()).toMatchObject({ grammi: 100, porzioneIntera: true });
    expect(pollo().apporto).toBeCloseTo(23.3, 5);
    for (const i of ideePossibili('proteine', 90, ALIMENTI)) expect(i.grammi).toBeLessThanOrEqual(150);
  });

  it('se manca poco: i grammi che bastano, arrotondati per eccesso a 5 g', () => {
    const [p] = ideePossibili('proteine', 8, ALIMENTI).filter((i) => i.alimento.id === 'petto-pollo-crudo');
    // 8 / 23,3 × 100 = 34,3 g → 35 g
    expect(p).toMatchObject({ grammi: 35, porzioneIntera: false });
  });

  it('testo chiaro: "peso prima della cottura", mai "pollo, crudo"', () => {
    const testo = (key: 'proteine' | 'fibra' | 'carboidrati' | 'kcal', id: string, mancante = 1000) =>
      testoIdea(ideePossibili(key, mancante, ALIMENTI).find((i) => i.alimento.id === id)!);
    expect(testo('proteine', 'petto-pollo-crudo')).toBe('100 g di petto di pollo (peso prima della cottura, 1 porzione)');
    expect(testo('proteine', 'petto-pollo-crudo', 8)).toBe('35 g di petto di pollo (peso prima della cottura)');
    expect(testo('carboidrati', 'pasta-cruda')).toBe('80 g di pasta di semola (peso prima della cottura, 1 porzione)');
    expect(testo('fibra', 'piselli')).toBe('150 g di piselli surgelati (peso prima della cottura, 1 porzione)');
    expect(testo('proteine', 'lenticchie-cotte')).toBe('150 g di lenticchie lessate (1 porzione)');
    expect(testo('proteine', 'uovo')).toBe('1 uovo intero (50 g)');
    expect(testo('proteine', 'bresaola')).toBe('50 g di bresaola (1 porzione)');
    expect(testo('proteine', 'mozzarella')).toBe('100 g di mozzarella vaccina (fior di latte), 1 porzione');
    for (const key of ['proteine', 'fibra', 'carboidrati', 'kcal'] as const) {
      for (const i of ideePossibili(key, 1000, ALIMENTI)) expect(testoIdea(i)).not.toMatch(/crud/);
    }
  });

  it('in home solo idee concrete: compaiono quando una porzione basta a chiudere l\'obiettivo', () => {
    // a inizio giornata (mancano 90 g) nessun cibo della lista ci arriva con una porzione
    expect(ideeCheChiudono('proteine', 90, ALIMENTI)).toEqual([]);
    // mancano 13 g: il tonno (50 g = 12,6 g) non basta, il petto di pollo sì
    const verso = ideeCheChiudono('proteine', 13, ALIMENTI);
    expect(verso.map((i) => i.alimento.id)).not.toContain('tonno-naturale');
    expect(verso.find((i) => i.alimento.id === 'petto-pollo-crudo')).toMatchObject({ grammi: 60 });
    for (const i of verso) {
      expect(i.apporto).toBeGreaterThanOrEqual(13);
      expect(i.porzioneIntera).toBe(false);
    }
  });

  it('niente idee se non manca niente, né per sale, grassi e zuccheri', () => {
    expect(ideePossibili('proteine', 0, ALIMENTI)).toEqual([]);
    expect(ideePossibili('sale', 5, ALIMENTI)).toEqual([]);
    expect(ideePossibili('grassi', 20, ALIMENTI)).toEqual([]);
    expect(ideePossibili('zuccheri', 20, ALIMENTI)).toEqual([]);
  });

  it('3 idee a caso; evita quelle già mostrate e i cibi mangiati oggi', () => {
    const tutte = ideePossibili('proteine', 90, ALIMENTI);
    const prime = scegliIdee(tutte);
    expect(prime).toHaveLength(3);
    const ids = new Set(prime.map((i) => i.alimento.id));
    const seconde = scegliIdee(tutte, { evita: ids, gia: new Set(['bresaola']) });
    expect(seconde.some((i) => ids.has(i.alimento.id) || i.alimento.id === 'bresaola')).toBe(false);
    // se restano pochi cibi, si ripetono quelli già visti invece di mostrarne meno
    expect(scegliIdee(tutte.slice(0, 4), { evita: new Set(tutte.slice(0, 3).map((i) => i.alimento.id)) })).toHaveLength(3);
  });
});
