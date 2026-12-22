import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { validaBackup } from '../src/lib/db/backup';
import { NutriDB, IMPOSTAZIONI_INIZIALI } from '../src/lib/db/db';
import { aggiungiSushi, modificaQuantita, vociDelGiorno } from '../src/lib/db/diario';
import { calcolaTotali } from '../src/lib/nutrients';
import { creaPdf } from '../src/lib/pdf';
import { eSushiAStima, esitoConStime, estremi, stimaSushi } from '../src/lib/stime';

describe('sushi a stima', () => {
  it('riconosce solo "sushi" da solo', () => {
    expect(eSushiAStima('sushi')).toBe(true);
    expect(eSushiAStima(' Sushi ')).toBe(true);
    expect(eSushiAStima('sushi all you can eat')).toBe(true);
    expect(eSushiAStima('6 sushi')).toBe(false);
    expect(eSushiAStima('pasta e sushi')).toBe(false);
  });

  it('range come nella prova: "Avevo fame" con soia 430–1350 kcal', () => {
    const { stima } = stimaSushi('fame', true);
    expect(Math.round(stima.min.kcal / 10) * 10).toBe(430);
    expect(Math.round(stima.max.kcal / 10) * 10).toBe(1350);
    expect(stima.pezzi).toEqual([20, 30]);
  });

  it('la voce vale il punto di mezzo', () => {
    const s = stimaSushi('bravo', true);
    const t = calcolaTotali([{ grammi: s.grammi, per100g: s.per100g }]);
    for (const k of ['kcal', 'proteine', 'sale'] as const) {
      expect(t[k].valore).toBeCloseTo((s.stima.min[k] + s.stima.max[k]) / 2, 5);
    }
  });

  it('senza soia il sale scende molto, le kcal poco', () => {
    const con = stimaSushi('fame', true).stima, senza = stimaSushi('fame', false).stima;
    expect(senza.max.sale).toBeLessThan(con.max.sale / 1.9);
    expect(con.max.kcal - senza.max.kcal).toBeLessThan(40);
  });

  it('esito incerto se minimo e massimo danno risultati diversi', () => {
    const s = stimaSushi('fame', true);
    const voci = [{ grammi: s.grammi, per100g: s.per100g, stima: s.stima }];
    const t = calcolaTotali(voci);
    // limite 900 kcal: il minimo (430) sta sotto, il massimo (1350) sopra → incerto
    expect(esitoConStime(voci, t.kcal.valore, 'kcal', { tipo: 'max', valore: 900 }, 'kcal', true)!.incerto).toBe(true);
    // limite 2200: anche il massimo sta sotto → ✓ sicuro
    const e = esitoConStime(voci, t.kcal.valore, 'kcal', { tipo: 'max', valore: 2200 }, 'kcal', true)!;
    expect(e.incerto).toBe(false);
    expect(e.ok).toBe(true);
    expect(estremi(voci, 'kcal').max).toBeCloseTo(s.stima.max.kcal);
  });

  it('si salva nel diario, non si modifica a grammi, passa il backup e finisce nel PDF', async () => {
    const db = new NutriDB('test-sushi');
    await aggiungiSushi(db, { giorno: '2026-12-22', pasto: 'pranzo', livello: 'perdere', soia: false, testoOriginale: 'sushi' });
    const [v] = await vociDelGiorno(db, '2026-12-22');
    expect(v!.nome).toBe('Sushi · 🙈 Lasciamo perdere');
    expect(v!.stima!.soia).toBe(false);
    await expect(modificaQuantita(db, v!.id!, 100)).rejects.toThrow('stima');
    const backup = { app: 'NutriTrack', formato: 4, voci: [v], impostazioni: IMPOSTAZIONI_INIZIALI };
    expect(validaBackup(backup)).toEqual([]);
    expect(validaBackup({ ...backup, voci: [{ ...v, stima: { tipo: 'pizza' } }] })).toContain('Voce 1: stima non valida');
    const file = await creaPdf({ giorni: [{ giorno: '2026-12-22', voci: [v!], acquaMl: 0 }], impostazioni: IMPOSTAZIONI_INIZIALI, alimenti: [] });
    expect(file.size).toBeGreaterThan(3000);
    db.close();
  });
});
